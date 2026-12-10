<?php
/**
 * PackTec ERP & Operations - Planning & Scheduling API Endpoint
 * Enforces authentication, RBAC, transaction integrity, and Printed vs Plain routing:
 * - Printed: Sales Order -> 4 Approvals -> Manufacturing -> Printing -> Converting
 * - Plain:   Sales Order -> 4 Approvals -> Manufacturing -> Converting (never Printing)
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
        handleGetPlanningJobs($pdo);
        break;

    case 'POST':
        $actor = Auth::requireRole(['Admin', 'Plant Planner', 'Manager', 'Production Sup']);
        handlePlanningActions($pdo, $actor);
        break;

    default:
        Response::error('Method not allowed', 405);
        break;
}

function handleGetPlanningJobs(PDO $pdo): void {
    $machine = trim($_GET['machine'] ?? '');
    $status  = trim($_GET['status'] ?? '');

    $sql = 'SELECT * FROM `planning_jobs` WHERE 1=1';
    $params = [];

    if ($machine !== '' && $machine !== 'All Machines') {
        $sql .= ' AND (`machine` = :machine OR `converting_machine` = :machine OR `slitting_machine` = :machine)';
        $params['machine'] = $machine;
    }

    if ($status !== '' && $status !== 'all') {
        $sql .= ' AND `status` = :status';
        $params['status'] = $status;
    }

    $sql .= ' ORDER BY `deadline` ASC, `created_at` DESC';

    try {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $jobs = $stmt->fetchAll();

        $today = new DateTime();

        foreach ($jobs as &$job) {
            if (!empty($job['deadline'])) {
                $deadline = new DateTime($job['deadline']);
                $interval = $today->diff($deadline);
                $daysRemaining = (int)$interval->format('%r%a');
                $job['days_remaining'] = $daysRemaining;

                if ($daysRemaining <= 4 && $job['production_status'] !== 'Completed') {
                    $job['is_high_risk'] = 1;
                    if (empty($job['risk_reason'])) {
                        $job['risk_reason'] = "Delivery in {$daysRemaining} day(s) - High priority schedule needed";
                    }
                }
            }

            $job['qty_bags'] = (int)$job['qty_bags'];
            $job['produced_qty'] = (int)$job['produced_qty'];
            $job['progress_percent'] = (int)$job['progress_percent'];
            $job['cartons_needed'] = (int)$job['cartons_needed'];
            $job['cartons_reserved'] = (int)$job['cartons_reserved'];
            $job['is_high_risk'] = (bool)$job['is_high_risk'];
            $job['is_external_printing'] = (bool)$job['is_external_printing'];
            $job['mrp_paper_ready'] = (bool)$job['mrp_paper_ready'];
            $job['mrp_carton_ready'] = (bool)$job['mrp_carton_ready'];
        }

        Response::json($jobs, 200, 'Planning jobs retrieved successfully');
    } catch (\PDOException $e) {
        error_log('handleGetPlanningJobs error: ' . $e->getMessage());
        Response::error('Failed to query planning jobs.', 500);
    }
}

function handlePlanningActions(PDO $pdo, array $actor): void {
    $data = Response::getJsonInput();
    $action = (string)($data['action'] ?? '');

    if ($action === 'bulk_transfer') {
        $rawJobIds = $data['job_ids'] ?? [];
        $targetMachine = trim((string)($data['target_machine'] ?? ''));
        $machineType = (string)($data['machine_type'] ?? 'converting');

        if (!is_array($rawJobIds) || empty($rawJobIds) || $targetMachine === '') {
            Response::error('Missing job_ids or target_machine for bulk transfer', 400);
        }

        $jobIds = array_values(array_unique(array_filter(array_map('strval', $rawJobIds), static fn($v) => trim($v) !== '')));
        if (empty($jobIds) || count($jobIds) > 200) {
            Response::error('job_ids must contain between 1 and 200 valid IDs.', 422);
        }
        if (!in_array($machineType, ['converting', 'slitting', 'printing'], true)) {
            Response::error('Invalid machine_type. Expected converting, slitting, or printing.', 422);
        }

        try {
            $pdo->beginTransaction();

            $placeholders = implode(',', array_fill(0, count($jobIds), '?'));
            $selStmt = $pdo->prepare("SELECT `id`, `order_id`, `printed_or_plain`, `is_external_printing`, `print_status`, `status` FROM `planning_jobs` WHERE `id` IN ({$placeholders}) FOR UPDATE");
            $selStmt->execute($jobIds);
            $rows = $selStmt->fetchAll();

            if (count($rows) !== count($jobIds)) {
                $pdo->rollBack();
                Response::error('One or more target planning jobs were not found.', 404);
            }

            // Enforce Printed vs Plain routing
            if ($machineType === 'printing') {
                foreach ($rows as $row) {
                    if (($row['printed_or_plain'] ?? 'Printed') === 'Plain' || (int)$row['is_external_printing'] === 1 || $row['print_status'] === 'OUT') {
                        $pdo->rollBack();
                        Response::error("Routing violation: Job #{$row['id']} is Plain or External Printing and cannot enter the internal Printing stage.", 422);
                    }
                }
            }

            $column = $machineType === 'converting' ? 'converting_machine' : ($machineType === 'slitting' ? 'slitting_machine' : 'machine');
            $nextStage = $machineType === 'printing' ? 'Printing' : 'Converting';

            $updSql = "UPDATE `planning_jobs` SET `{$column}` = ?, `machine` = ?, `status` = ? WHERE `id` IN ({$placeholders})";
            $updStmt = $pdo->prepare($updSql);
            $updStmt->execute(array_merge([$targetMachine, $targetMachine, $nextStage], $jobIds));

            // Sync parent Sales Orders phase & machine
            $orderIds = array_values(array_filter(array_map(static fn($r) => $r['order_id'] ?: $r['id'], $rows)));
            if (!empty($orderIds)) {
                $ordPh = implode(',', array_fill(0, count($orderIds), '?'));
                $ordStmt = $pdo->prepare("UPDATE `orders` SET `phase` = ?, `machine` = ? WHERE `id` IN ({$ordPh})");
                $ordStmt->execute(array_merge([$nextStage, $targetMachine], $orderIds));
            }

            $pdo->commit();
            Response::json([
                'updated_count'  => count($jobIds),
                'target_machine' => $targetMachine,
                'stage'          => $nextStage,
            ], 200, "Successfully routed " . count($jobIds) . " job(s) to {$nextStage} ({$targetMachine})");
        } catch (\PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('bulk_transfer error: ' . $e->getMessage());
            Response::error('Bulk transfer failed.', 500);
        }
    }

    if ($action === 'update_job') {
        $jobId = trim((string)($data['job_id'] ?? ''));
        if ($jobId === '') {
            Response::error('job_id is required', 400);
        }

        try {
            $pdo->beginTransaction();

            $jobStmt = $pdo->prepare('SELECT * FROM `planning_jobs` WHERE `id` = :job_id FOR UPDATE');
            $jobStmt->execute(['job_id' => $jobId]);
            $existing = $jobStmt->fetch();
            if (!$existing) {
                $pdo->rollBack();
                Response::error("Planning job #{$jobId} not found.", 404);
            }

            if (isset($data['status']) && $data['status'] === 'Printing' && (($existing['printed_or_plain'] ?? 'Printed') === 'Plain' || (int)$existing['is_external_printing'] === 1)) {
                $pdo->rollBack();
                Response::error("Routing violation: Plain or External-Print job #{$jobId} cannot be moved to Printing.", 422);
            }

            $fields = [];
            $params = ['job_id' => $jobId];

            foreach (['machine', 'converting_machine', 'slitting_machine', 'production_status', 'status'] as $col) {
                if (isset($data[$col])) {
                    $fields[] = "`{$col}` = :{$col}";
                    $params[$col] = (string)$data[$col];
                }
            }

            if (empty($fields)) {
                $pdo->rollBack();
                Response::error('No fields provided to update', 400);
            }

            $sql = 'UPDATE `planning_jobs` SET ' . implode(', ', $fields) . ' WHERE `id` = :job_id';
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);

            $orderId = $existing['order_id'] ?: $jobId;
            if (isset($data['status'])) {
                $phaseMap = [
                    'Unscheduled' => 'Waiting',
                    'Printing'    => 'Printing',
                    'Converting'  => 'Converting',
                    'Completed'   => 'Completed',
                ];
                $nextPhase = $phaseMap[$data['status']] ?? 'Waiting';
                $syncStmt = $pdo->prepare('UPDATE `orders` SET `phase` = :phase, `machine` = COALESCE(:machine, `machine`) WHERE `id` = :oid');
                $syncStmt->execute([
                    'phase'   => $nextPhase,
                    'machine' => $data['machine'] ?? $data['converting_machine'] ?? null,
                    'oid'     => $orderId,
                ]);
            }

            $pdo->commit();
            Response::json(['job_id' => $jobId], 200, "Planning job #{$jobId} updated successfully");
        } catch (\PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('update_job error: ' . $e->getMessage());
            Response::error('Update failed.', 500);
        }
    }

    Response::error("Unknown action: {$action}", 400);
}
