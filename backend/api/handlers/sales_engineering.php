<?php
/**
 * PACKTEC ERP — API Handlers: Customers, Sales Orders, Job Orders, Products, Artwork, Approvals
 */

declare(strict_types=1);

namespace PackTec\Api\Handlers;

use PackTec\Config\Database;
use PackTec\Helpers\AuditLogger;
use PackTec\Helpers\Auth;
use PackTec\Helpers\Response;
use PackTec\Helpers\Validator;
use PackTec\Services\JobOrderService;
use PDO;

function handleSalesEngineeringRoute(string $resource, string $method, ?string $id, ?string $action): void {
    $pdo = Database::getConnection();

    switch ($resource) {
        case 'customers':
            if ($method === 'GET') {
                Auth::requireAuth();
                $rows = $pdo->query('SELECT * FROM `customers` WHERE `deleted_at` IS NULL ORDER BY `name` ASC')->fetchAll();
                Response::json($rows, 200, 'Customers retrieved');
            }
            if ($method === 'POST' || $method === 'PUT') {
                $actor = Auth::requireRole(['Admin', 'CS Agent', 'Sales Manager', 'Sales Rep', 'QA Manager']);
                $data = Response::getJsonInput();
                $name = Validator::requireString($data, 'name', 180);
                $cid = (string)($id ?: ($data['id'] ?? ('cust_' . bin2hex(random_bytes(8)))));
                $code = (string)($data['customer_code'] ?? ('CUST-' . strtoupper(substr(bin2hex(random_bytes(3)), 0, 5))));
                $pdo->prepare(
                    'INSERT INTO `customers` (`id`, `customer_code`, `name`, `brand`, `country`, `city`, `address`, `contact_phone`, `contact_email`, `default_aql_level`)
                     VALUES (:id, :code, :name, :brand, :country, :city, :addr, :phone, :email, :aql)
                     ON DUPLICATE KEY UPDATE `name` = VALUES(`name`), `brand` = VALUES(`brand`), `country` = VALUES(`country`), `contact_phone` = VALUES(`contact_phone`), `contact_email` = VALUES(`contact_email`), `default_aql_level` = VALUES(`default_aql_level`)'
                )->execute([
                    'id' => $cid, 'code' => $code, 'name' => $name,
                    'brand' => $data['brand'] ?? null, 'country' => $data['country'] ?? null, 'city' => $data['city'] ?? null,
                    'addr' => $data['address'] ?? null, 'phone' => $data['contact_phone'] ?? null, 'email' => $data['contact_email'] ?? null,
                    'aql' => (string)($data['default_aql_level'] ?? '1.5'),
                ]);
                AuditLogger::record($pdo, $actor, 'Sales', 'UPSERT_CUSTOMER', 'customers', $cid);
                Response::json(['id' => $cid, 'customer_code' => $code, 'name' => $name], $method === 'POST' ? 201 : 200, 'Customer saved');
            }
            Response::error('Method not allowed on /api/customers.', 405);
            break;

        case 'sales-orders':
            if ($method === 'GET') {
                Auth::requireAuth();
                if ($id) {
                    $stmt = $pdo->prepare('SELECT * FROM `orders` WHERE (`id` = :id OR `job_order_number` = :jon) AND `deleted_at` IS NULL LIMIT 1');
                    $stmt->execute(['id' => $id, 'jon' => $id]);
                    $ord = $stmt->fetch();
                    if (!$ord) Response::error('Sales Order not found.', 404);
                    Response::json($ord, 200, 'Sales Order retrieved');
                }
                $pg = Response::getPagination();
                $stmt = $pdo->prepare('SELECT * FROM `orders` WHERE `deleted_at` IS NULL ORDER BY `created_at` DESC LIMIT :lim OFFSET :off');
                $stmt->bindValue(':lim', $pg['per_page'], PDO::PARAM_INT);
                $stmt->bindValue(':off', $pg['offset'], PDO::PARAM_INT);
                $stmt->execute();
                Response::json($stmt->fetchAll(), 200, 'Sales Orders retrieved', $pg);
            }
            if ($method === 'POST') {
                $actor = Auth::requireRole(['Admin', 'CS Agent', 'Sales Manager', 'Sales Rep', 'Plant Planner', 'Manager']);
                $data = Response::getJsonInput();
                $clientName = Validator::requireString($data, 'client_name', 200);
                $result = Database::transactional(static function (PDO $tx) use ($data, $clientName, $actor): array {
                    $requestedJon = trim((string)($data['job_order_number'] ?? $data['job_order_no'] ?? $data['id'] ?? ''));
                    if ($requestedJon !== '' && JobOrderService::existsInDatabase($tx, $requestedJon)) {
                        Response::error("Duplicate Job Order number '{$requestedJon}' already exists.", 409);
                    }
                    $jon = $requestedJon !== '' ? $requestedJon : JobOrderService::generateNextJobOrderNumber($tx);
                    $orderId = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($data['id'] ?? $jon)) ?: $jon;
                    $qty = Validator::nonNegativeNumber($data['bags_quantity'] ?? $data['order_qty'] ?? 0, 'bags_quantity');

                    $tx->prepare(
                        'INSERT INTO `orders` (
                            `id`, `job_order_number`, `job_order_no`, `date`, `customer_id`, `client_name`, `brand`,
                            `job_type`, `printed_or_plain`, `delivery_type`, `delivery_date`, `sales_person`, `prepared_by`,
                            `width`, `gast`, `length`, `sealing`, `bag_description`, `carton_width`, `carton_length`, `carton_height`,
                            `bags_quantity`, `order_qty`, `remaining_qty`, `is_draft`, `status`
                         ) VALUES (
                            :id, :jon1, :jon2, :dt, :cid, :cname, :brand,
                            :jtype, :pop, :dtype, :ddate, :sp, :pb,
                            :w, :g, :l, :s, :desc, :cw, :cl, :ch,
                            :bq, :oq, :rq, :draft, "Waiting Materials"
                         )'
                    )->execute([
                        'id' => $orderId, 'jon1' => $jon, 'jon2' => $jon, 'dt' => (string)($data['date'] ?? gmdate('Y-m-d')),
                        'cid' => $data['customer_id'] ?? null, 'cname' => $clientName, 'brand' => (string)($data['brand'] ?? $clientName),
                        'jtype' => (string)($data['job_type'] ?? 'Twist Bag'),
                        'pop' => ($data['printed_or_plain'] ?? 'Printed') === 'Plain' ? 'Plain' : 'Printed',
                        'dtype' => in_array(($data['delivery_type'] ?? 'Scheduled'), ['Direct', 'Scheduled', 'Export'], true) ? $data['delivery_type'] : 'Scheduled',
                        'ddate' => $data['delivery_date'] ?? gmdate('Y-m-d', strtotime('+14 days')),
                        'sp' => (string)($data['sales_person'] ?? $actor['name']),
                        'pb' => (string)$actor['name'],
                        'w' => Validator::nonNegativeNumber($data['width'] ?? 0, 'width'),
                        'g' => Validator::nonNegativeNumber($data['gast'] ?? 0, 'gast'),
                        'l' => Validator::nonNegativeNumber($data['length'] ?? 0, 'length'),
                        's' => Validator::nonNegativeNumber($data['sealing'] ?? 2, 'sealing'),
                        'desc' => (string)($data['bag_description'] ?? 'Paper Bag'),
                        'cw' => Validator::nonNegativeNumber($data['carton_width'] ?? 0, 'carton_width'),
                        'cl' => Validator::nonNegativeNumber($data['carton_length'] ?? 0, 'carton_length'),
                        'ch' => Validator::nonNegativeNumber($data['carton_height'] ?? 0, 'carton_height'),
                        'bq' => $qty, 'oq' => $qty, 'rq' => $qty,
                        'draft' => !empty($data['is_draft']) ? 1 : 0,
                    ]);

                    // Seed all 4 department approval rows cleanly in Pending state
                    foreach (['cs', 'artwork', 'plate', 'mrp'] as $dept) {
                        $tx->prepare(
                            'INSERT INTO `order_department_approvals` (`id`, `cs_order_id`, `job_order_number`, `department`, `status`)
                             VALUES (:id, :oid, :jon, :dept, "Pending")'
                        )->execute(['id' => "oda_{$orderId}_{$dept}", 'oid' => $orderId, 'jon' => $jon, 'dept' => $dept]);
                    }

                    JobOrderService::registerOfficialJobOrder($tx, [
                        'id' => $orderId, 'job_order_number' => $jon, 'customer_id' => $data['customer_id'] ?? null,
                        'client_name' => $clientName, 'printed_or_plain' => $data['printed_or_plain'] ?? 'Printed',
                        'bags_quantity' => $qty, 'status' => 'Waiting Materials',
                    ], $actor);

                    return ['id' => $orderId, 'job_order_number' => $jon];
                });
                Response::json($result, 201, 'Sales Order created with canonical Job Order');
            }
            Response::error('Method not allowed on /api/sales-orders.', 405);
            break;

        case 'job-orders':
            Auth::requireAuth();
            if ($method === 'GET') {
                if ($id) {
                    $dossier = JobOrderService::getFullDossier($pdo, $id);
                    if (!$dossier) Response::error("Job Order '{$id}' not found.", 404);
                    Response::json($dossier, 200, 'Job Order dossier retrieved');
                }
                $q = trim($_GET['q'] ?? $_GET['search'] ?? '');
                $sql = 'SELECT * FROM `job_orders` WHERE 1=1';
                $params = [];
                if ($q !== '') {
                    $sql .= ' AND (`job_order_number` LIKE :q OR `customer_name` LIKE :q2)';
                    $params['q'] = "%{$q}%";
                    $params['q2'] = "%{$q}%";
                }
                $sql .= ' ORDER BY `created_at` DESC LIMIT 100';
                $stmt = $pdo->prepare($sql);
                $stmt->execute($params);
                Response::json($stmt->fetchAll(), 200, 'Job Orders retrieved');
            }
            if ($method === 'POST' && $id === 'next-number') {
                $actor = Auth::requireRole(['Admin', 'CS Agent', 'Sales Manager', 'Plant Planner']);
                $jon = Database::transactional(static fn(PDO $tx) => JobOrderService::generateNextJobOrderNumber($tx));
                Response::json(['job_order_number' => $jon], 200, 'Next sequential Job Order generated');
            }
            Response::error('Method not allowed on /api/job-orders.', 405);
            break;

        case 'products':
            if ($method === 'GET') {
                Auth::requireAuth();
                $rows = $pdo->query('SELECT * FROM `products` ORDER BY `created_at` DESC')->fetchAll();
                Response::json($rows, 200, 'Products retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireRole(['Admin', 'CS Agent', 'ArtWork', 'Plant Planner']);
                $data = Response::getJsonInput();
                $pid = 'prod_' . bin2hex(random_bytes(8));
                $code = Validator::requireString($data, 'product_code', 80);
                $name = Validator::requireString($data, 'name', 220);
                $pdo->prepare('INSERT INTO `products` (`id`, `product_code`, `name`, `customer_id`, `bag_type`, `handle_type`) VALUES (:id, :code, :name, :cid, :bt, :ht)')
                    ->execute(['id' => $pid, 'code' => $code, 'name' => $name, 'cid' => $data['customer_id'] ?? null, 'bt' => (string)($data['bag_type'] ?? 'Twist Bag'), 'ht' => $data['handle_type'] ?? 'Twist']);
                AuditLogger::record($pdo, $actor, 'Engineering', 'CREATE_PRODUCT', 'products', $pid);
                Response::json(['id' => $pid, 'product_code' => $code], 201, 'Product created');
            }
            Response::error('Method not allowed on /api/products.', 405);
            break;

        case 'artwork':
            if ($method === 'GET') {
                Auth::requireAuth();
                $jon = trim($_GET['job_order_number'] ?? '');
                $stmt = $jon !== ''
                    ? $pdo->prepare('SELECT * FROM `artwork_versions` WHERE `job_order_number` = :jon ORDER BY `version_number` DESC')
                    : $pdo->prepare('SELECT * FROM `artwork_versions` ORDER BY `created_at` DESC LIMIT 100');
                $stmt->execute($jon !== '' ? ['jon' => $jon] : []);
                Response::json($stmt->fetchAll(), 200, 'Artwork versions retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireRole(['Admin', 'ArtWork', 'CS Agent', 'QA Manager']);
                $data = Response::getJsonInput();
                $aid = 'art_' . bin2hex(random_bytes(8));
                $jon = Validator::requireString($data, 'job_order_number', 128);
                $oid = Validator::requireString($data, 'cs_order_id', 128);
                $pdo->prepare(
                    'INSERT INTO `artwork_versions` (`id`, `cs_order_id`, `job_order_number`, `version_number`, `files_json`, `notes`, `approval_status`, `created_by`)
                     VALUES (:id, :oid, :jon, :ver, :files, :notes, :st, :actor)'
                )->execute([
                    'id' => $aid, 'oid' => $oid, 'jon' => $jon, 'ver' => (int)($data['version_number'] ?? 1),
                    'files' => json_encode($data['files'] ?? []), 'notes' => $data['notes'] ?? null,
                    'st' => (string)($data['approval_status'] ?? 'Pending'), 'actor' => (string)$actor['name'],
                ]);
                AuditLogger::record($pdo, $actor, 'Artwork', 'CREATE_ARTWORK_VERSION', 'artwork_versions', $aid, $jon);
                Response::json(['id' => $aid, 'job_order_number' => $jon], 201, 'Artwork version registered');
            }
            Response::error('Method not allowed on /api/artwork.', 405);
            break;

        case 'approvals':
            Auth::requireAuth();
            if ($method === 'GET') {
                $jon = trim($_GET['job_order_number'] ?? '');
                $stmt = $jon !== ''
                    ? $pdo->prepare('SELECT * FROM `order_department_approvals` WHERE `job_order_number` = :jon')
                    : $pdo->prepare('SELECT * FROM `order_department_approvals` ORDER BY `decided_at` DESC LIMIT 200');
                $stmt->execute($jon !== '' ? ['jon' => $jon] : []);
                Response::json($stmt->fetchAll(), 200, 'Department approvals retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireRole(['Admin', 'CS Agent', 'ArtWork', 'Plant Planner', 'Inventory Controller', 'Manager']);
                $data = Response::getJsonInput();
                $oid = Validator::requireString($data, 'cs_order_id', 128);
                $jon = Validator::requireString($data, 'job_order_number', 128);
                $dept = Validator::enum($data['department'] ?? 'cs', ['cs', 'artwork', 'plate', 'mrp'], 'department');
                $status = Validator::enum($data['status'] ?? 'Approved', ['Pending', 'Approved', 'Rejected', 'ReapprovalRequired'], 'status');

                Database::transactional(static function (PDO $tx) use ($oid, $jon, $dept, $status, $data, $actor): void {
                    $tx->prepare(
                        'INSERT INTO `order_department_approvals` (`id`, `cs_order_id`, `job_order_number`, `department`, `status`, `actor_name`, `reason`, `decided_at`)
                         VALUES (:id, :oid, :jon, :dept, :st, :actor, :rsn, NOW())
                         ON DUPLICATE KEY UPDATE `status` = VALUES(`status`), `actor_name` = VALUES(`actor_name`), `reason` = VALUES(`reason`), `decided_at` = NOW()'
                    )->execute([
                        'id' => "oda_{$oid}_{$dept}", 'oid' => $oid, 'jon' => $jon, 'dept' => $dept,
                        'st' => $status, 'actor' => (string)$actor['name'], 'rsn' => $data['reason'] ?? null,
                    ]);

                    $colMap = ['cs' => 'cs_revised', 'artwork' => 'artwork', 'plate' => 'plate_arrived', 'mrp' => 'mrp'];
                    $col = $colMap[$dept];
                    $tx->prepare("UPDATE `orders` SET `{$col}` = :v WHERE `id` = :oid")
                        ->execute(['v' => $status === 'Approved' ? 1 : 0, 'oid' => $oid]);

                    AuditLogger::record($tx, $actor, 'Approvals', 'DECIDE_APPROVAL', 'order_department_approvals', "oda_{$oid}_{$dept}", $jon, null, ['department' => $dept, 'status' => $status]);
                });

                Response::json(['cs_order_id' => $oid, 'department' => $dept, 'status' => $status], 200, 'Approval updated');
            }
            Response::error('Method not allowed on /api/approvals.', 405);
            break;
    }
}
