<?php
/**
 * PACKTEC ERP — API Handlers: Finished Goods, Shipping (with Quality Gate), Reports & Audit Trail
 */

declare(strict_types=1);

namespace PackTec\Api\Handlers;

use PackTec\Config\Database;
use PackTec\Helpers\Auth;
use PackTec\Helpers\Middleware;
use PackTec\Helpers\Response;
use PackTec\Services\InventoryService;
use PackTec\Services\QualityService;
use PDO;

function handleShippingReportsRoute(string $resource, string $method, ?string $id, ?string $action): void {
    $pdo = Database::getConnection();
    $idempotencyKey = Middleware::requireIdempotencyKey();

    switch ($resource) {
        case 'finished-goods':
            Auth::requireAuth();
            if ($method === 'GET') {
                $lots = $pdo->query('SELECT * FROM `finished_goods_lots` ORDER BY `created_at` DESC LIMIT 200')->fetchAll();
                $deliveries = $pdo->query('SELECT * FROM `finished_goods_deliveries` ORDER BY `created_at` DESC LIMIT 200')->fetchAll();
                Response::json(['lots' => $lots, 'deliveries' => $deliveries], 200, 'Finished goods retrieved');
            }
            if ($method === 'POST' && $id === 'dispatch') {
                $actor = Auth::requireRole(['Admin', 'Warehouse Manager', 'Warehouse Supervisor', 'Shipping Coordinator']);
                $data = Response::getJsonInput();
                $res = Database::transactional(static fn(PDO $tx) => InventoryService::dispatchFinishedGoods($tx, $data, $actor, $idempotencyKey));
                Response::json($res, 201, 'Finished goods dispatched after Quality Release verification');
            }
            Response::error('Method not allowed on /api/finished-goods.', 405);
            break;

        case 'shipping':
            if ($method === 'GET') {
                Auth::requireAuth();
                $shipments = $pdo->query('SELECT * FROM `shipments` ORDER BY `created_at` DESC LIMIT 200')->fetchAll();
                $containers = $pdo->query('SELECT * FROM `export_containers` ORDER BY `created_at` DESC LIMIT 200')->fetchAll();
                Response::json(['shipments' => $shipments, 'containers' => $containers], 200, 'Shipping records retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireRole(['Admin', 'Warehouse Manager', 'Shipping Coordinator', 'Manager']);
                $data = Response::getJsonInput();
                $res = Database::transactional(static fn(PDO $tx) => InventoryService::dispatchFinishedGoods($tx, $data, $actor, $idempotencyKey));
                Response::json($res, 201, 'Shipment verified and dispatched');
            }
            Response::error('Method not allowed on /api/shipping.', 405);
            break;

        case 'reports':
            Auth::requireAuth();
            $type = $id ?: ($_GET['type'] ?? 'overview');
            if ($type === 'quality') {
                Response::json(QualityService::getDashboardAnalytics($pdo, $_GET), 200, 'Quality analytics report retrieved');
            }
            $ordersCount = (int)$pdo->query('SELECT COUNT(*) FROM `orders` WHERE `deleted_at` IS NULL')->fetchColumn();
            $activeJobs  = (int)$pdo->query('SELECT COUNT(*) FROM `planning_jobs` WHERE `status` <> "Completed" AND `deleted_at` IS NULL')->fetchColumn();
            $quality     = QualityService::getDashboardAnalytics($pdo, $_GET);
            Response::json([
                'orders_count'    => $ordersCount,
                'active_jobs'     => $activeJobs,
                'quality_summary' => $quality,
            ], 200, 'ERP Executive Report retrieved');
            break;

        case 'audit':
            Auth::requireRole(['Admin', 'ERP Administrator', 'Manager', 'QA Manager', 'Quality Release Approver']);
            $pg = Response::getPagination();
            $jon = trim($_GET['job_order_number'] ?? '');
            $module = trim($_GET['module'] ?? '');
            $sql = 'SELECT * FROM `audit_logs` WHERE 1=1';
            $params = [];
            if ($jon !== '') { $sql .= ' AND `job_order_number` = :jon'; $params['jon'] = $jon; }
            if ($module !== '') { $sql .= ' AND `module` = :mod'; $params['mod'] = $module; }
            $sql .= ' ORDER BY `created_at` DESC LIMIT :lim OFFSET :off';
            $stmt = $pdo->prepare($sql);
            foreach ($params as $k => $v) { $stmt->bindValue(":{$k}", $v); }
            $stmt->bindValue(':lim', $pg['per_page'], PDO::PARAM_INT);
            $stmt->bindValue(':off', $pg['offset'], PDO::PARAM_INT);
            $stmt->execute();
            Response::json($stmt->fetchAll(), 200, 'Audit logs retrieved', $pg);
            break;
    }
}
