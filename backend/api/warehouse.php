<?php
/**
 * PackTec ERP & Operations - Warehouse & Material Reservation API
 * Handles:
 * - GET: Live warehouse stock balances (Paper Reels, Cartons, Handles)
 * - POST: Thread-safe material reservation with atomic SQL transactions & stock locking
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
        handleGetStock($pdo);
        break;

    case 'POST':
        handleReserveMaterials($pdo);
        break;

    default:
        Response::error('Method not allowed', 405);
        break;
}

/**
 * Get all warehouse items and stock balances
 */
function handleGetStock(PDO $pdo): void {
    $category = trim($_GET['category'] ?? '');

    $sql = "SELECT * FROM `warehouse_stock` WHERE 1=1";
    $params = [];

    if (!empty($category) && $category !== 'All') {
        $sql .= " AND `category` = :category";
        $params['category'] = $category;
    }

    $sql .= " ORDER BY `category` ASC, `description` ASC";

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
        Response::error('Failed to query warehouse stock: ' . $e->getMessage(), 500);
    }
}

/**
 * Reserve materials with atomic transactions (Requirements Section 1 & 4)
 */
function handleReserveMaterials(PDO $pdo): void {
    $data = Response::getJsonInput();

    $jobId = $data['job_id'] ?? null;
    $cartonsToReserve = (int)($data['cartons_reserved'] ?? 0);
    $paperToReserve   = (int)($data['paper_stock_reserved'] ?? 0);
    $cartonItemCode   = $data['carton_item_code'] ?? null;

    if (!$jobId) {
        Response::error('job_id is required for material reservation', 400);
    }

    try {
        // Start atomic transaction
        $pdo->beginTransaction();

        // 1. If carton item code specified, check available stock
        if ($cartonItemCode && $cartonsToReserve > 0) {
            $checkStmt = $pdo->prepare("SELECT `total_stock`, `reserved_stock` FROM `warehouse_stock` WHERE `item_code` = :code FOR UPDATE");
            $checkStmt->execute(['code' => $cartonItemCode]);
            $stock = $checkStmt->fetch();

            if ($stock) {
                $available = (int)$stock['total_stock'] - (int)$stock['reserved_stock'];
                if ($available < $cartonsToReserve) {
                    $pdo->rollBack();
                    Response::error("Insufficient carton stock for {$cartonItemCode}. Available: {$available}, Requested: {$cartonsToReserve}", 409);
                }

                // Increment reserved stock
                $updStockStmt = $pdo->prepare("UPDATE `warehouse_stock` SET `reserved_stock` = `reserved_stock` + :qty WHERE `item_code` = :code");
                $updStockStmt->execute(['qty' => $cartonsToReserve, 'code' => $cartonItemCode]);
            }
        }

        // 2. Update Job Order reservation status
        $resStatus = ($cartonsToReserve > 0 && $paperToReserve > 0) ? 'Reserved' : ($cartonsToReserve > 0 || $paperToReserve > 0 ? 'Partial' : 'Not Reserved');

        $jobStmt = $pdo->prepare("UPDATE `planning_jobs` SET
            `cartons_reserved` = :c_res,
            `paper_stock_reserved` = :p_res,
            `material_reservation_status` = :res_status,
            `mrp_paper_ready` = :paper_ready,
            `mrp_carton_ready` = :carton_ready
            WHERE `id` = :job_id");

        $jobStmt->execute([
            'c_res'        => $cartonsToReserve,
            'p_res'        => $paperToReserve,
            'res_status'   => $resStatus,
            'paper_ready'  => $resStatus === 'Reserved' ? 1 : 0,
            'carton_ready' => $cartonsToReserve > 0 ? 1 : 0,
            'job_id'       => $jobId
        ]);

        $pdo->commit();

        Response::json([
            'job_id'             => $jobId,
            'reservation_status' => $resStatus,
            'cartons_reserved'   => $cartonsToReserve,
            'paper_reserved'     => $paperToReserve
        ], 200, "Materials locked and reserved successfully for Job #{$jobId}");

    } catch (\PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        Response::error('Reservation transaction failed: ' . $e->getMessage(), 500);
    }
}
