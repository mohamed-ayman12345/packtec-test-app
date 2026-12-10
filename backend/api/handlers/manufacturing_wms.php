<?php
/**
 * PACKTEC ERP — API Handlers: Planning, Production, MRP, Purchasing, Warehouse, Inventory
 */

declare(strict_types=1);

namespace PackTec\Api\Handlers;

use PackTec\Config\Database;
use PackTec\Helpers\AuditLogger;
use PackTec\Helpers\Auth;
use PackTec\Helpers\Middleware;
use PackTec\Helpers\Response;
use PackTec\Helpers\Validator;
use PackTec\Services\InventoryService;
use PackTec\Services\QualityService;
use PDO;

function handleManufacturingWmsRoute(string $resource, string $method, ?string $id, ?string $action): void {
    $pdo = Database::getConnection();
    $idempotencyKey = Middleware::requireIdempotencyKey();

    switch ($resource) {
        case 'planning':
            require_once __DIR__ . '/../planning.php';
            return;

        case 'production':
            if ($method === 'GET') {
                Auth::requireAuth();
                $jon = trim($_GET['job_order_number'] ?? '');
                $stmt = $jon !== ''
                    ? $pdo->prepare('SELECT * FROM `production_orders` WHERE `job_order_number` = :jon ORDER BY `created_at` DESC')
                    : $pdo->prepare('SELECT * FROM `production_orders` ORDER BY `created_at` DESC LIMIT 150');
                $stmt->execute($jon !== '' ? ['jon' => $jon] : []);
                Response::json($stmt->fetchAll(), 200, 'Production orders retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireRole(['Admin', 'Plant Planner', 'Production Sup', 'Manager']);
                $data = Response::getJsonInput();
                $sub = $id ?: ($data['action'] ?? 'create');

                if ($sub === 'receive-output') {
                    $res = Database::transactional(static fn(PDO $tx) => InventoryService::receiveProductionOutput($tx, $data, $actor, $idempotencyKey));
                    Response::json($res, 201, 'Production output received into Finished Goods (Pending Quality Release)');
                }

                // Enforce Pre-Production Quality Gate before starting production if requested
                $jon = Validator::requireString($data, 'job_order_number', 128);
                if (!empty($data['enforce_preprod_gate'])) {
                    $gate = QualityService::validatePreProductionReadiness($pdo, $jon);
                    if (!$gate['ready']) {
                        Response::error('Production blocked by Pre-Production Quality Gate: ' . implode(' ', $gate['issues']), 409, ['issues' => $gate['issues']]);
                    }
                }

                $poId = 'pord_' . bin2hex(random_bytes(8));
                $stage = Validator::enum($data['stage'] ?? 'Converting', ['Printing', 'Slitting', 'Converting', 'Packing'], 'stage');
                $pdo->prepare(
                    'INSERT INTO `production_orders` (`id`, `job_order_number`, `planning_job_id`, `stage`, `machine_name`, `target_qty`, `status`)
                     VALUES (:id, :jon, :pjid, :st, :mac, :qty, "Ready")'
                )->execute([
                    'id' => $poId, 'jon' => $jon, 'pjid' => Validator::requireString($data, 'planning_job_id', 128),
                    'st' => $stage, 'mac' => $data['machine_name'] ?? null, 'qty' => Validator::nonNegativeNumber($data['target_qty'] ?? 0, 'target_qty'),
                ]);
                AuditLogger::record($pdo, $actor, 'Production', 'CREATE_PRODUCTION_ORDER', 'production_orders', $poId, $jon);
                Response::json(['id' => $poId, 'job_order_number' => $jon, 'stage' => $stage], 201, 'Production order created');
            }
            Response::error('Method not allowed on /api/production.', 405);
            break;

        case 'mrp':
            if ($method === 'GET') {
                Auth::requireAuth();
                $reqs = $pdo->query('SELECT * FROM `material_requirements` ORDER BY `created_at` DESC LIMIT 200')->fetchAll();
                $prs  = $pdo->query('SELECT * FROM `mrp_purchase_requests` ORDER BY `created_at` DESC LIMIT 200')->fetchAll();
                Response::json(['requirements' => $reqs, 'purchase_requests' => $prs], 200, 'MRP data retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireRole(['Admin', 'Plant Planner', 'Inventory Controller', 'Purchasing', 'Manager']);
                $data = Response::getJsonInput();
                $prId = 'mpr_' . bin2hex(random_bytes(8));
                $prNum = 'PR-' . gmdate('ymd') . '-' . strtoupper(substr($prId, 4, 5));
                $pdo->prepare(
                    'INSERT INTO `mrp_purchase_requests` (`id`, `request_number`, `job_order_number`, `item_id`, `requested_qty`, `status`, `requested_by`)
                     VALUES (:id, :num, :jon, :item, :qty, "Pending", :actor)'
                )->execute([
                    'id' => $prId, 'num' => $prNum, 'jon' => $data['job_order_number'] ?? null,
                    'item' => Validator::requireString($data, 'item_id', 128),
                    'qty' => Validator::nonNegativeNumber($data['requested_qty'] ?? 0, 'requested_qty'),
                    'actor' => (string)$actor['name'],
                ]);
                AuditLogger::record($pdo, $actor, 'MRP', 'CREATE_PURCHASE_REQUEST', 'mrp_purchase_requests', $prId, $data['job_order_number'] ?? null);
                Response::json(['id' => $prId, 'request_number' => $prNum], 201, 'MRP Purchase Request created');
            }
            Response::error('Method not allowed on /api/mrp.', 405);
            break;

        case 'purchasing':
            if ($method === 'GET') {
                Auth::requireAuth();
                $pos = $pdo->query('SELECT * FROM `purchase_orders` ORDER BY `created_at` DESC LIMIT 200')->fetchAll();
                Response::json($pos, 200, 'Purchase orders retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireRole(['Admin', 'Purchasing', 'Inventory Controller', 'Manager']);
                $data = Response::getJsonInput();
                $poId = 'po_' . bin2hex(random_bytes(8));
                $poNum = trim((string)($data['po_number'] ?? ('PO-' . gmdate('ymd') . '-' . strtoupper(substr($poId, 3, 5)))));
                $pdo->prepare(
                    'INSERT INTO `purchase_orders` (`id`, `po_number`, `supplier_id`, `supplier_name`, `job_order_number`, `origin`, `expected_date`, `status`, `created_by`)
                     VALUES (:id, :num, :sid, :sname, :jon, :orig, :edate, "Open", :actor)'
                )->execute([
                    'id' => $poId, 'num' => $poNum, 'sid' => $data['supplier_id'] ?? null, 'sname' => $data['supplier_name'] ?? null,
                    'jon' => $data['job_order_number'] ?? null,
                    'orig' => ($data['origin'] ?? 'Local') === 'Foreign' ? 'Foreign' : 'Local',
                    'edate' => $data['expected_date'] ?? null, 'actor' => (string)$actor['name'],
                ]);
                AuditLogger::record($pdo, $actor, 'Purchasing', 'CREATE_PO', 'purchase_orders', $poId, $data['job_order_number'] ?? null);
                Response::json(['id' => $poId, 'po_number' => $poNum], 201, 'Purchase Order created');
            }
            Response::error('Method not allowed on /api/purchasing.', 405);
            break;

        case 'warehouse':
            if ($method === 'GET') {
                Auth::requireAuth();
                $whs   = $pdo->query('SELECT * FROM `warehouses` ORDER BY `name` ASC')->fetchAll();
                $items = $pdo->query('SELECT * FROM `warehouse_items` ORDER BY `name` ASC')->fetchAll();
                $reels = $pdo->query('SELECT * FROM `paper_reels` ORDER BY `created_at` DESC LIMIT 300')->fetchAll();
                Response::json(['warehouses' => $whs, 'items' => $items, 'paper_reels' => $reels], 200, 'Warehouse master data retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireRole(['Admin', 'Warehouse Manager', 'Warehouse Supervisor', 'Inventory Controller']);
                $data = Response::getJsonInput();
                $wid = 'wh_' . bin2hex(random_bytes(6));
                $code = Validator::requireString($data, 'code', 40);
                $name = Validator::requireString($data, 'name', 150);
                $pdo->prepare('INSERT INTO `warehouses` (`id`, `code`, `name`, `warehouse_type`, `is_quarantine`) VALUES (:id, :code, :name, :wt, :iq)')
                    ->execute(['id' => $wid, 'code' => $code, 'name' => $name, 'wt' => (string)($data['warehouse_type'] ?? 'General'), 'iq' => !empty($data['is_quarantine']) ? 1 : 0]);
                AuditLogger::record($pdo, $actor, 'WMS', 'CREATE_WAREHOUSE', 'warehouses', $wid);
                Response::json(['id' => $wid, 'code' => $code, 'name' => $name], 201, 'Warehouse created');
            }
            Response::error('Method not allowed on /api/warehouse.', 405);
            break;

        case 'inventory':
            if ($method === 'GET') {
                Auth::requireAuth();
                $balances = $pdo->query('SELECT b.*, wi.item_code, wi.name AS item_name, wi.base_unit, w.code AS warehouse_code FROM `inventory_balances` b JOIN `warehouse_items` wi ON wi.id = b.item_id JOIN `warehouses` w ON w.id = b.warehouse_id ORDER BY wi.name ASC')->fetchAll();
                $txs      = $pdo->query('SELECT * FROM `wms_inventory_transactions` ORDER BY `created_at` DESC LIMIT 200')->fetchAll();
                $lots     = $pdo->query('SELECT * FROM `inventory_lots` ORDER BY `created_at` DESC LIMIT 200')->fetchAll();
                Response::json(['balances' => $balances, 'transactions' => $txs, 'lots' => $lots], 200, 'Inventory balances & ledger retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireRole(['Admin', 'Warehouse Manager', 'Warehouse Supervisor', 'Inventory Controller', 'Plant Planner']);
                $data = Response::getJsonInput();
                $op = $id ?: ($data['action'] ?? '');

                $res = Database::transactional(static function (PDO $tx) use ($op, $data, $actor, $idempotencyKey): array {
                    return match ($op) {
                        'receive', 'goods-receipt' => InventoryService::postGoodsReceipt($tx, $data, $actor, $idempotencyKey),
                        'issue', 'goods-issue'     => InventoryService::issueMaterial($tx, $data, $actor, $idempotencyKey),
                        'production-receipt'       => InventoryService::receiveProductionOutput($tx, $data, $actor, $idempotencyKey),
                        default                    => Response::error("Unsupported inventory operation '{$op}'. Expected receive, issue, or production-receipt.", 400),
                    };
                });
                Response::json($res, 200, 'Inventory transaction posted atomically');
            }
            Response::error('Method not allowed on /api/inventory.', 405);
            break;
    }
}
