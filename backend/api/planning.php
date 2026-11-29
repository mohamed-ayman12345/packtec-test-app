<?php
/**
 * PackTec ERP & Operations - Planning & Scheduling API Endpoint
 * Handles:
 * - GET: Fetch scheduling queue, machine assignments, high-risk detection
 * - POST: Bulk machine transfer, material reservation, schedule updating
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
        handleGetPlanningJobs($pdo);
        break;

    case 'POST':
        handlePlanningActions($pdo);
        break;

    default:
        Response::error('Method not allowed', 405);
        break;
}

/**
 * Get planning jobs with automatic high-risk evaluation (≤ 4 days deadline)
 */
function handleGetPlanningJobs(PDO $pdo): void {
    $machine = trim($_GET['machine'] ?? '');
    $status  = trim($_GET['status'] ?? '');

    $sql = "SELECT * FROM `planning_jobs` WHERE 1=1";
    $params = [];

    if (!empty($machine) && $machine !== 'All Machines') {
        $sql .= " AND (`machine` = :machine OR `converting_machine` = :machine OR `slitting_machine` = :machine)";
        $params['machine'] = $machine;
    }

    if (!empty($status) && $status !== 'all') {
        $sql .= " AND `status` = :status";
        $params['status'] = $status;
    }

    $sql .= " ORDER BY `deadline` ASC, `created_at` DESC";

    try {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $jobs = $stmt->fetchAll();

        $today = new DateTime();

        foreach ($jobs as &$job) {
            // Requirement 5: High Risk Calculation (Delivery within <= 4 days)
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

            // Type casts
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
        Response::error('Failed to query planning jobs: ' . $e->getMessage(), 500);
    }
}

/**
 * Handle bulk transfer or specific planning action
 */
function handlePlanningActions(PDO $pdo): void {
    $data = Response::getJsonInput();
    $action = $data['action'] ?? '';

    // Action 1: Bulk Machine Transfer (Requirement 2 & 5)
    if ($action === 'bulk_transfer') {
        $jobIds = $data['job_ids'] ?? [];
        $targetMachine = $data['target_machine'] ?? '';
        $machineType = $data['machine_type'] ?? 'converting'; // 'converting', 'slitting', 'printing'

        if (empty($jobIds) || empty($targetMachine)) {
            Response::error('Missing job_ids or target_machine for bulk transfer', 400);
        }

        $column = $machineType === 'converting' ? 'converting_machine' : ($machineType === 'slitting' ? 'slitting_machine' : 'machine');

        $inClause = implode(',', array_fill(0, count($jobIds), '?'));
        $sql = "UPDATE `planning_jobs` SET `{$column}` = ?, `status` = 'Converting' WHERE `id` IN ({$inClause})";

        try {
            $stmt = $pdo->prepare($sql);
            $params = array_merge([$targetMachine], $jobIds);
            $stmt->execute($params);

            Response::json([
                'updated_count' => count($jobIds),
                'target_machine' => $targetMachine
            ], 200, "Successfully transferred " . count($jobIds) . " jobs to {$targetMachine}");
        } catch (\PDOException $e) {
            Response::error('Bulk transfer failed: ' . $e->getMessage(), 500);
        }
    }

    // Action 2: Update Single Job Machine / Status
    if ($action === 'update_job') {
        $jobId = $data['job_id'] ?? null;
        if (!$jobId) {
            Response::error('job_id is required', 400);
        }

        $fields = [];
        $params = ['job_id' => $jobId];

        if (isset($data['machine'])) {
            $fields[] = "`machine` = :machine";
            $params['machine'] = $data['machine'];
        }
        if (isset($data['converting_machine'])) {
            $fields[] = "`converting_machine` = :converting_machine";
            $params['converting_machine'] = $data['converting_machine'];
        }
        if (isset($data['slitting_machine'])) {
            $fields[] = "`slitting_machine` = :slitting_machine";
            $params['slitting_machine'] = $data['slitting_machine'];
        }
        if (isset($data['production_status'])) {
            $fields[] = "`production_status` = :production_status";
            $params['production_status'] = $data['production_status'];
        }
        if (isset($data['status'])) {
            $fields[] = "`status` = :status";
            $params['status'] = $data['status'];
        }

        if (empty($fields)) {
            Response::error('No fields provided to update', 400);
        }

        $sql = "UPDATE `planning_jobs` SET " . implode(', ', $fields) . " WHERE `id` = :job_id";

        try {
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            Response::json(['job_id' => $jobId], 200, "Planning job #{$jobId} updated successfully");
        } catch (\PDOException $e) {
            Response::error('Update failed: ' . $e->getMessage(), 500);
        }
    }

    Response::error("Unknown action: {$action}", 400);
}
