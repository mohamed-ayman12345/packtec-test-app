<?php
/**
 * PackTec ERP & Operations - Shift Productivity API Endpoint
 * Handles:
 * - GET: Fetch shift logs for an order
 * - POST: Log shift production or Excel batch upload with automatic status transitions (100% Completed, 110%+ Over Production)
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';

use PackTec\Config\Database;
use PackTec\Helpers\Response;

Response::enableCors();
$pdo = Database::getConnection();
$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        handleGetShiftLogs($pdo);
        break;

    case 'POST':
        handleRecordShifts($pdo);
        break;

    default:
        Response::error('Method not allowed', 405);
        break;
}

/**
 * Get shift logs for a specific job order
 */
function handleGetShiftLogs(PDO $pdo): void {
    $jobId = trim($_GET['job_id'] ?? '');

    if (empty($jobId)) {
        Response::error('job_id parameter is required', 400);
    }

    try {
        $stmt = $pdo->prepare("SELECT * FROM `production_shift_logs` WHERE `job_id` = :job_id ORDER BY `created_at` DESC");
        $stmt->execute(['job_id' => $jobId]);
        $logs = $stmt->fetchAll();

        Response::json($logs, 200, "Shift logs for #{$jobId} retrieved");
    } catch (\PDOException $e) {
        Response::error('Failed to get shift logs: ' . $e->getMessage(), 500);
    }
}

/**
 * Record shift productivity (single or batch array from Excel import)
 */
function handleRecordShifts(PDO $pdo): void {
    $data = Response::getJsonInput();

    // Check if batch logs or single log
    $logs = isset($data['logs']) && is_array($data['logs']) ? $data['logs'] : [$data];

    if (empty($logs) || empty($logs[0]['job_id'])) {
        Response::error('Invalid shift log data: job_id is required', 400);
    }

    try {
        $pdo->beginTransaction();

        $affectedJobs = [];

        foreach ($logs as $log) {
            $logId    = $log['id'] ?? ('log-' . uniqid());
            $jobId    = $log['job_id'];
            $date     = $log['date'] ?? date('Y-m-d');
            $shift    = $log['shift'] ?? 'Shift A';
            $operator = $log['operator'] ?? 'Operator 1';
            $qty      = (int)($log['quantity'] ?? 0);
            $scrap    = (int)($log['scrap'] ?? 0);
            $machine  = $log['machine'] ?? 'Twist 1';
            $notes    = $log['notes'] ?? '';

            // 1. Insert shift log record
            $insStmt = $pdo->prepare("INSERT INTO `production_shift_logs` 
                (`id`, `job_id`, `date`, `shift`, `operator`, `quantity`, `scrap`, `machine`, `notes`)
                VALUES (:id, :job_id, :date, :shift, :operator, :quantity, :scrap, :machine, :notes)");
            
            $insStmt->execute([
                'id'       => $logId,
                'job_id'   => $jobId,
                'date'     => $date,
                'shift'    => $shift,
                'operator' => $operator,
                'quantity' => $qty,
                'scrap'    => $scrap,
                'machine'  => $machine,
                'notes'    => $notes
            ]);

            $affectedJobs[$jobId] = true;
        }

        // 2. Recalculate totals and status transitions for all affected jobs (Requirements Section 3 & 5)
        foreach (array_keys($affectedJobs) as $targetJobId) {
            // Sum all shift logs for this job
            $sumStmt = $pdo->prepare("SELECT SUM(`quantity`) AS `total_produced`, SUM(`scrap`) AS `total_scrap` 
                FROM `production_shift_logs` WHERE `job_id` = :job_id");
            $sumStmt->execute(['job_id' => $targetJobId]);
            $totals = $sumStmt->fetch();

            $totalProduced = (int)($totals['total_produced'] ?? 0);
            $totalScrap    = (int)($totals['total_scrap'] ?? 0);

            // Fetch job order target qty
            $jobStmt = $pdo->prepare("SELECT `qty_bags` FROM `planning_jobs` WHERE `id` = :job_id");
            $jobStmt->execute(['job_id' => $targetJobId]);
            $job = $jobStmt->fetch();

            if ($job) {
                $targetQty = (int)$job['qty_bags'];
                $progressPercent = $targetQty > 0 ? (int)round(($totalProduced / $targetQty) * 100) : 0;

                // Automatic Status Rule:
                // >= 110% -> Over Production
                // >= 100% -> Completed
                // > 0%    -> In Progress
                // else    -> Not Started
                $productionStatus = 'Not Started';
                $mainStatus = 'Unscheduled';

                if ($progressPercent >= 110) {
                    $productionStatus = 'Over Production'; // Section 5: Auto Over Production
                    $mainStatus = 'Completed';
                } elseif ($progressPercent >= 100) {
                    $productionStatus = 'Completed'; // Section 3: Auto Completed
                    $mainStatus = 'Completed';
                } elseif ($progressPercent > 0) {
                    $productionStatus = 'In Progress';
                    $mainStatus = 'Converting';
                }

                $updJobStmt = $pdo->prepare("UPDATE `planning_jobs` SET
                    `produced_qty` = :produced,
                    `scrap_qty` = :scrap,
                    `progress_percent` = :prog,
                    `production_status` = :prod_status,
                    `status` = :main_status
                    WHERE `id` = :job_id");

                $updJobStmt->execute([
                    'produced'    => $totalProduced,
                    'scrap'       => $totalScrap,
                    'prog'        => $progressPercent,
                    'prod_status' => $productionStatus,
                    'main_status' => $mainStatus,
                    'job_id'      => $targetJobId
                ]);
            }
        }

        $pdo->commit();

        Response::json([
            'recorded_logs' => count($logs),
            'affected_jobs' => array_keys($affectedJobs)
        ], 200, "Shift productivity recorded and status automatically recalculated!");

    } catch (\PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        Response::error('Failed to record shift logs: ' . $e->getMessage(), 500);
    }
}
