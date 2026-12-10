<?php
/**
 * PackTec ERP & Operations - Shift Productivity API Endpoint
 * Handles GET shift logs and transactional POST shift recording with
 * stage-preserving Printed vs Plain progression and parent Sales Order sync.
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/middleware.php';
require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/audit.php';

use PackTec\Config\Database;
use PackTec\Helpers\AuditLogger;
use PackTec\Helpers\Auth;
use PackTec\Helpers\Middleware;
use PackTec\Helpers\Response;

Middleware::registerExceptionHandler();
Response::enableCors();
Middleware::enforceRateLimit(240);
$pdo = Database::getConnection();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

switch ($method) {
    case 'GET':
        Auth::requireAuth();
        handleGetShiftLogs($pdo);
        break;

    case 'POST':
        $actor = Auth::requireRole(['Admin', 'Plant Planner', 'Manager', 'Production Sup']);
        handleRecordShifts($pdo, $actor);
        break;

    default:
        Response::error('Method not allowed', 405);
        break;
}

function handleGetShiftLogs(PDO $pdo): void {
    $jobId = trim($_GET['job_id'] ?? '');
    if ($jobId === '') {
        Response::error('job_id parameter is required', 400);
    }

    try {
        $stmt = $pdo->prepare('SELECT * FROM `production_shift_logs` WHERE `job_id` = :job_id ORDER BY `created_at` DESC');
        $stmt->execute(['job_id' => $jobId]);
        $logs = $stmt->fetchAll();
        Response::json($logs, 200, "Shift logs for #{$jobId} retrieved");
    } catch (\PDOException $e) {
        error_log('handleGetShiftLogs error: ' . $e->getMessage());
        Response::error('Failed to get shift logs.', 500);
    }
}

function handleRecordShifts(PDO $pdo, array $actor): void {
    $data = Response::getJsonInput();
    $logs = isset($data['logs']) && is_array($data['logs']) ? $data['logs'] : [$data];

    if (empty($logs) || empty($logs[0]['job_id'])) {
        Response::error('Invalid shift log data: job_id is required', 400);
    }

    try {
        $pdo->beginTransaction();

        $affectedJobs = [];
        foreach ($logs as $log) {
            $jobId = trim((string)($log['job_id'] ?? ''));
            $qty   = (int)($log['quantity'] ?? 0);
            $scrap = (int)($log['scrap'] ?? 0);

            if ($jobId === '' || $qty < 0 || $scrap < 0) {
                $pdo->rollBack();
                Response::error('Validation Error: job_id is required and quantity/scrap must be non-negative.', 422);
            }

            $chkStmt = $pdo->prepare('SELECT `id`, `job_order_number` FROM `planning_jobs` WHERE `id` = :job_id FOR UPDATE');
            $chkStmt->execute(['job_id' => $jobId]);
            $jobRow = $chkStmt->fetch();
            if (!$jobRow) {
                $pdo->rollBack();
                Response::error("Planning job #{$jobId} not found.", 404);
            }

            $logId    = (string)($log['id'] ?? ('log-' . bin2hex(random_bytes(6))));
            $date     = (string)($log['date'] ?? date('Y-m-d'));
            $shift    = in_array(($log['shift'] ?? 'Shift A'), ['Shift A', 'Shift B', 'Shift C'], true) ? $log['shift'] : 'Shift A';
            $operator = (string)($log['operator'] ?? $actor['name']);
            $machine  = (string)($log['machine'] ?? 'Twist1');
            $notes    = (string)($log['notes'] ?? '');

            $insStmt = $pdo->prepare(
                'INSERT INTO `production_shift_logs` (`id`, `job_id`, `job_order_number`, `date`, `shift`, `operator`, `quantity`, `scrap`, `machine`, `notes`)
                 VALUES (:id, :job_id, :jon, :date, :shift, :operator, :quantity, :scrap, :machine, :notes)'
            );
            $insStmt->execute([
                'id'       => $logId,
                'job_id'   => $jobId,
                'jon'      => (string)($jobRow['job_order_number'] ?: $jobId),
                'date'     => $date,
                'shift'    => $shift,
                'operator' => $operator,
                'quantity' => $qty,
                'scrap'    => $scrap,
                'machine'  => $machine,
                'notes'    => $notes,
            ]);

            $affectedJobs[$jobId] = true;
        }

        foreach (array_keys($affectedJobs) as $targetJobId) {
            $sumStmt = $pdo->prepare(
                'SELECT SUM(`quantity`) AS `total_produced`, SUM(`scrap`) AS `total_scrap`
                 FROM `production_shift_logs` WHERE `job_id` = :job_id'
            );
            $sumStmt->execute(['job_id' => $targetJobId]);
            $totals = $sumStmt->fetch();

            $totalProduced = (int)($totals['total_produced'] ?? 0);
            $totalScrap    = (int)($totals['total_scrap'] ?? 0);

            $jobStmt = $pdo->prepare(
                'SELECT `order_id`, `qty_bags`, `status`, `printed_or_plain`, `is_external_printing`, `print_status`
                 FROM `planning_jobs` WHERE `id` = :job_id FOR UPDATE'
            );
            $jobStmt->execute(['job_id' => $targetJobId]);
            $job = $jobStmt->fetch();

            if ($job) {
                $targetQty = (int)$job['qty_bags'];
                $progressPercent = $targetQty > 0 ? (int)round(($totalProduced / $targetQty) * 100) : 0;

                $isPlainOrExt = ($job['printed_or_plain'] ?? 'Printed') === 'Plain'
                    || (int)($job['is_external_printing'] ?? 0) === 1
                    || ($job['print_status'] ?? '') === 'OUT';
                $currentStage = (string)($job['status'] ?? 'Unscheduled');

                $productionStatus = 'Not Started';
                $mainStatus = $currentStage;

                if ($progressPercent >= 110) {
                    $productionStatus = 'Over Production';
                    $mainStatus = 'Completed';
                } elseif ($progressPercent >= 100) {
                    $productionStatus = 'Completed';
                    $mainStatus = 'Completed';
                } elseif ($progressPercent > 0) {
                    $productionStatus = 'In Progress';
                    if ($currentStage === 'Unscheduled') {
                        $mainStatus = $isPlainOrExt ? 'Converting' : 'Printing';
                    } else {
                        // Preserve Printing vs Converting instead of blindly overwriting Printing with Converting
                        $mainStatus = $currentStage;
                    }
                }

                $updJobStmt = $pdo->prepare(
                    'UPDATE `planning_jobs` SET
                        `produced_qty` = :produced,
                        `scrap_qty` = :scrap,
                        `progress_percent` = :prog,
                        `production_status` = :prod_status,
                        `status` = :main_status
                     WHERE `id` = :job_id'
                );
                $updJobStmt->execute([
                    'produced'    => $totalProduced,
                    'scrap'       => $totalScrap,
                    'prog'        => $progressPercent,
                    'prod_status' => $productionStatus,
                    'main_status' => $mainStatus,
                    'job_id'      => $targetJobId,
                ]);

                $orderId = $job['order_id'] ?: $targetJobId;
                $phaseMap = [
                    'Unscheduled' => 'Waiting',
                    'Printing'    => 'Printing',
                    'Converting'  => 'Converting',
                    'Completed'   => 'Completed',
                ];
                $updOrdStmt = $pdo->prepare(
                    'UPDATE `orders` SET
                        `produced_qty` = :produced,
                        `remaining_qty` = GREATEST(0, `order_qty` - :produced_rem),
                        `production_status` = :prod_status,
                        `phase` = :phase,
                        `status` = IF(:is_done = 1, "Completed", `status`)
                     WHERE `id` = :oid'
                );
                $updOrdStmt->execute([
                    'produced'     => $totalProduced,
                    'produced_rem' => $totalProduced,
                    'prod_status'  => $productionStatus,
                    'phase'        => $phaseMap[$mainStatus] ?? 'Waiting',
                    'is_done'      => $mainStatus === 'Completed' ? 1 : 0,
                    'oid'          => $orderId,
                ]);
            }
        }

        $pdo->commit();
        Response::json([
            'recorded_logs' => count($logs),
            'affected_jobs' => array_keys($affectedJobs),
        ], 200, 'Shift productivity recorded and order status recalculated.');
    } catch (\PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('handleRecordShifts error: ' . $e->getMessage());
        Response::error('Failed to record shift logs.', 500);
    }
}
