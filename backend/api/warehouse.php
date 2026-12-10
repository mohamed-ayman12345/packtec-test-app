<?php
/**
 * PackTec ERP & Operations - Warehouse & Material Reservation API
 * Thread-safe delta-based reservation with FOR UPDATE locking and WMS ledger logging.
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
        handleGetStock($pdo);
        break;

    case 'POST':
        $actor = Auth::requireRole(['Admin', 'Warehouse Manager', 'Warehouse Supervisor', 'Inventory Controller', 'Plant Planner', 'Manager']);
        handleReserveMaterials($pdo, $actor);
        break;

    default:
        Response::error('Method not allowed', 405);
        break;
}

function handleGetStock(PDO $pdo): void {
    $category = trim($_GET['category'] ?? '');

    $sql = 'SELECT * FROM `warehouse_stock` WHERE 1=1';
    $params = [];

    if ($category !== '' && $category !== 'All') {
        $sql .= ' AND `category` = :category';
        $params['category'] = $category;
    }

    $sql .= ' ORDER BY `category` ASC, `description` ASC';

    try {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $items = $stmt->fetchAll();

        foreach ($items as &$item) {
            $item['total_stock'] = (int)$item['total_stock'];
            $item['reserved_stock'] = (int)$item['reserved_stock'];
            $item['available_stock'] = max(0, $item['total_stock'] - $item['reserved_stock']);
        }

        Response::json($items, 200, 'Warehouse stock balances retrieved successfully');
    } catch (\PDOException $e) {
        error_log('handleGetStock error: ' . $e->getMessage());
        Response::error('Failed to query warehouse stock.', 500);
    }
}

function handleReserveMaterials(PDO $pdo, array $actor): void {
    $data = Response::getJsonInput();

    $jobId = trim((string)($data['job_id'] ?? ''));
    $cartonsToReserve = isset($data['cartons_reserved']) ? (int)$data['cartons_reserved'] : -1;
    $paperToReserve   = isset($data['paper_stock_reserved']) ? (int)$data['paper_stock_reserved'] : 0;
    $cartonItemCode   = trim((string)($data['carton_item_code'] ?? ''));
    $warehouseId      = trim((string)($data['warehouse_id'] ?? ''));

    if ($jobId === '') {
        Response::error('job_id is required for material reservation', 400);
    }
    if ($cartonsToReserve < 0 || $paperToReserve < 0) {
        Response::error('Reserved quantities must be non-negative.', 422);
    }

    try {
        $pdo->beginTransaction();

        if ($warehouseId === '') {
            $whStmt = $pdo->query('SELECT `id` FROM `warehouses` WHERE `is_active` = 1 ORDER BY `created_at` ASC LIMIT 1');
            $warehouseId = (string)($whStmt ? ($whStmt->fetchColumn() ?: 'WH-RAW') : 'WH-RAW');
        }

        $jobCheck = $pdo->prepare('SELECT `id`, `job_order_number`, `cartons_reserved`, `paper_stock_reserved` FROM `planning_jobs` WHERE `id` = :job_id FOR UPDATE');
        $jobCheck->execute(['job_id' => $jobId]);
        $job = $jobCheck->fetch();
        if (!$job) {
            $pdo->rollBack();
            Response::error("Planning job #{$jobId} not found.", 404);
        }

        $prevCartons = (int)($job['cartons_reserved'] ?? 0);
        $cartonDelta = $cartonsToReserve - $prevCartons;

        if ($cartonItemCode !== '' && $cartonDelta !== 0) {
            $checkStmt = $pdo->prepare('SELECT `id`, `total_stock`, `reserved_stock` FROM `warehouse_stock` WHERE `item_code` = :code FOR UPDATE');
            $checkStmt->execute(['code' => $cartonItemCode]);
            $stock = $checkStmt->fetch();

            if (!$stock) {
                $pdo->rollBack();
                Response::error("Warehouse item {$cartonItemCode} not found.", 404);
            }

            $totalStock = (int)$stock['total_stock'];
            $currentRes = (int)$stock['reserved_stock'];
            $available  = $totalStock - $currentRes;

            if ($cartonDelta > 0 && $available < $cartonDelta) {
                $pdo->rollBack();
                Response::error("Insufficient carton stock for {$cartonItemCode}. Available: {$available}, Additional Requested: {$cartonDelta}", 409);
            }

            $newReserved = max(0, $currentRes + $cartonDelta);
            $updStockStmt = $pdo->prepare('UPDATE `warehouse_stock` SET `reserved_stock` = :new_res WHERE `item_code` = :code');
            $updStockStmt->execute(['new_res' => $newReserved, 'code' => $cartonItemCode]);

            $txId = 'tx-' . bin2hex(random_bytes(8));
            $txStmt = $pdo->prepare(
                'INSERT INTO `wms_inventory_transactions`
                    (`id`, `tx_number`, `tx_type`, `item_id`, `warehouse_id`, `job_order_number`, `qty_in`, `qty_out`, `balance_after`, `created_by`)
                 VALUES (:id, :tx_number, :tx_type, :item_id, :wh_id, :jon, :qty_in, :qty_out, :bal, :actor)'
            );
            $txStmt->execute([
                'id'        => $txId,
                'tx_number' => strtoupper($txId),
                'tx_type'   => $cartonDelta > 0 ? 'RESERVE' : 'UNRESERVE',
                'item_id'   => (string)$stock['id'],
                'wh_id'     => $warehouseId,
                'jon'       => (string)($job['job_order_number'] ?: $jobId),
                'qty_in'    => $cartonDelta < 0 ? abs($cartonDelta) : 0,
                'qty_out'   => $cartonDelta > 0 ? $cartonDelta : 0,
                'bal'       => max(0, $totalStock - $newReserved),
                'actor'     => (string)$actor['name'],
            ]);
        }

        $resStatus = ($cartonsToReserve > 0 && $paperToReserve > 0)
            ? 'Reserved'
            : (($cartonsToReserve > 0 || $paperToReserve > 0) ? 'Partial' : 'Not Reserved');

        $jobStmt = $pdo->prepare(
            'UPDATE `planning_jobs` SET
                `cartons_reserved` = :c_res,
                `paper_stock_reserved` = :p_res,
                `material_reservation_status` = :res_status,
                `mrp_paper_ready` = :paper_ready,
                `mrp_carton_ready` = :carton_ready
             WHERE `id` = :job_id'
        );

        $jobStmt->execute([
            'c_res'        => $cartonsToReserve,
            'p_res'        => $paperToReserve,
            'res_status'   => $resStatus,
            'paper_ready'  => $paperToReserve > 0 ? 1 : 0,
            'carton_ready' => $cartonsToReserve > 0 ? 1 : 0,
            'job_id'       => $jobId,
        ]);

        AuditLogger::record($pdo, $actor, 'WMS', 'RESERVE_MATERIALS', 'planning_jobs', $jobId, (string)($job['job_order_number'] ?: $jobId), null, ['cartons_reserved' => $cartonsToReserve, 'paper_reserved' => $paperToReserve]);
        $pdo->commit();
        Response::json([
            'job_id'             => $jobId,
            'warehouse_id'       => $warehouseId,
            'reservation_status' => $resStatus,
            'cartons_reserved'   => $cartonsToReserve,
            'paper_reserved'     => $paperToReserve,
            'actor'              => $actor['name'],
        ], 200, "Materials locked and reserved successfully for Job #{$jobId}");
    } catch (\PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('handleReserveMaterials error: ' . $e->getMessage());
        Response::error('Reservation transaction failed.', 500);
    }
}
