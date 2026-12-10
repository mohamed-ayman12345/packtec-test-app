<?php
/**
 * PackTec ERP & Operations - Orders API Endpoint
 * Handles:
 * - GET: List/filter Sales Orders
 * - POST: Create order with unique Job Order validation & 4-stage approval tracking
 * - PUT: Update specs, approvals (CS, Artwork, Plate, MRP), audit logs, and atomic auto-transfer on 4/4 approvals
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/middleware.php';
require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/validator.php';
require_once __DIR__ . '/../helpers/audit.php';
require_once __DIR__ . '/../services/JobOrderService.php';

use PackTec\Config\Database;
use PackTec\Helpers\AuditLogger;
use PackTec\Helpers\Auth;
use PackTec\Helpers\Middleware;
use PackTec\Helpers\Response;
use PackTec\Services\JobOrderService;

Middleware::registerExceptionHandler();
Response::enableCors();
Middleware::enforceRateLimit(240);
$pdo = Database::getConnection();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

switch ($method) {
    case 'GET':
        Auth::requireAuth();
        handleGetOrders($pdo);
        break;

    case 'POST':
        $actor = Auth::requireRole(['Admin', 'CS Agent', 'ArtWork', 'Manager', 'Plant Planner', 'Sales Manager', 'Sales Rep']);
        handleCreateOrder($pdo, $actor);
        break;

    case 'PUT':
        $actor = Auth::requireRole(['Admin', 'CS Agent', 'ArtWork', 'Manager', 'Plant Planner', 'Inventory Controller', 'Warehouse Manager']);
        handleUpdateOrder($pdo, $actor);
        break;

    default:
        Response::error('Method not allowed', 405);
        break;
}

function handleGetOrders(PDO $pdo): void {
    $search = trim($_GET['search'] ?? '');
    $status = trim($_GET['status'] ?? '');
    $client = trim($_GET['client'] ?? '');

    $sql = 'SELECT * FROM `orders` WHERE 1=1';
    $params = [];

    if ($search !== '') {
        $sql .= ' AND (`id` LIKE :search OR `job_order_no` LIKE :search OR `client_name` LIKE :search OR `brand` LIKE :search OR `bag_description` LIKE :search)';
        $params['search'] = "%{$search}%";
    }

    if ($status !== '' && $status !== 'all') {
        $sql .= ' AND `status` = :status';
        $params['status'] = $status;
    }

    if ($client !== '') {
        $sql .= ' AND `client_name` = :client';
        $params['client'] = $client;
    }

    $sql .= ' ORDER BY `created_at` DESC';

    try {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $orders = $stmt->fetchAll();

        foreach ($orders as &$order) {
            if (!empty($order['pantones']) && is_string($order['pantones'])) {
                $order['pantones'] = json_decode($order['pantones'], true);
            }
            $order['cs_revised'] = (bool)$order['cs_revised'];
            $order['artwork'] = (bool)$order['artwork'];
            $order['plate_arrived'] = (bool)($order['plate_arrived'] ?? false);
            $order['mrp'] = (bool)$order['mrp'];
            $order['is_external_printing'] = (bool)$order['is_external_printing'];
            $order['transferred_to_manufacturing'] = (bool)($order['transferred_to_manufacturing'] ?? false);
            $order['is_draft'] = (bool)($order['is_draft'] ?? false);
            $order['is_cancelled'] = (bool)($order['is_cancelled'] ?? false);
        }

        Response::json($orders, 200, 'Orders retrieved successfully');
    } catch (\PDOException $e) {
        error_log('handleGetOrders error: ' . $e->getMessage());
        Response::error('Failed to query orders.', 500);
    }
}

function areAllFourApprovalsReady(array $order): bool {
    if (!empty($order['is_draft']) || !empty($order['is_cancelled'])) {
        return false;
    }
    $reqCs  = !isset($order['requires_cs_approval']) || (int)$order['requires_cs_approval'] === 1;
    $reqArt = !isset($order['requires_artwork_approval']) || (int)$order['requires_artwork_approval'] === 1;
    $reqMrp = !isset($order['requires_mrp_approval']) || (int)$order['requires_mrp_approval'] === 1;
    $isPlain = ($order['printed_or_plain'] ?? 'Printed') === 'Plain';

    $csOk    = !$reqCs || (int)($order['cs_revised'] ?? 0) === 1;
    $artOk   = !$reqArt || $isPlain || (int)($order['artwork'] ?? 0) === 1;
    $plateOk = !$reqArt || $isPlain || (int)($order['plate_arrived'] ?? 0) === 1;
    $mrpOk   = !$reqMrp || (int)($order['mrp'] ?? 0) === 1;

    return $csOk && $artOk && $plateOk && $mrpOk;
}

/**
 * Idempotently transfer a fully-approved order into `planning_jobs` inside an active transaction.
 * Enforces Printed vs Plain initial print status and prevents duplicate Manufacturing records.
 */
function transferOrderToPlanningIfReady(PDO $pdo, array $order, string $actorName): bool {
    if (!areAllFourApprovalsReady($order)) {
        return false;
    }

    $orderId = (string)$order['id'];
    $jobOrderNo = (string)($order['job_order_no'] ?: $orderId);

    $dupStmt = $pdo->prepare(
        'SELECT `id` FROM `planning_jobs` WHERE `id` = :id OR `order_id` = :oid OR `job_order_number` = :jon LIMIT 1 FOR UPDATE'
    );
    $dupStmt->execute([
        'id'  => $orderId,
        'oid' => $orderId,
        'jon' => $jobOrderNo,
    ]);
    $existingJob = $dupStmt->fetch();

    $isPlain = ($order['printed_or_plain'] ?? 'Printed') === 'Plain';
    $isExtPrint = !$isPlain && ((int)($order['is_external_printing'] ?? 0) === 1 || ($order['print_status'] ?? '') === 'OUT');
    $printStatus = $isPlain ? 'Pending' : ($isExtPrint ? 'OUT' : 'In House');

    if (!$existingJob) {
        $qtyBags = max(0, (int)($order['bags_quantity'] ?? $order['order_qty'] ?? 0));
        $bagsPerPack = max(1, (int)($order['bags_per_pack'] ?? 500));
        $cartonsNeeded = (int)ceil($qtyBags / $bagsPerPack);
        $deliveryDate = !empty($order['delivery_date']) ? $order['delivery_date'] : date('Y-m-d', strtotime('+14 days'));
        $rawDeliveryType = (string)($order['delivery_type'] ?? 'Scheduled');
        $deliveryType = in_array($rawDeliveryType, ['Direct', 'Scheduled', 'Export'], true) ? $rawDeliveryType : 'Scheduled';

        $insJob = $pdo->prepare(
            'INSERT INTO `planning_jobs` (
                `id`, `order_id`, `job_order_number`, `cs_order_id`, `sales_order_id`, `printed_or_plain`,
                `po_number`, `customer`, `bag_description`, `qty_bags`, `on_hand`, `produced_qty`, `scrap_qty`, `progress_percent`,
                `job_order_date`, `delivery_type`, `delivery_date`, `deadline`, `cylinder`, `bag_type`, `hand_color`,
                `status`, `production_status`, `print_status`, `is_external_printing`,
                `carton_width`, `carton_length`, `carton_height`, `carton_tolerance`, `cartons_needed`,
                `mrp_paper_ready`, `mrp_carton_ready`
            ) VALUES (
                :id, :order_id, :job_order_number, :cs_order_id, :sales_order_id, :printed_or_plain,
                :po_number, :customer, :bag_description, :qty_bags, 0, 0, 0, 0,
                :job_order_date, :delivery_type, :delivery_date, :deadline, :cylinder, :bag_type, :hand_color,
                "Unscheduled", "Not Started", :print_status, :is_external_printing,
                :carton_width, :carton_length, :carton_height, :carton_tolerance, :cartons_needed,
                :mrp_ready, :mrp_ready
            )'
        );
        $insJob->execute([
            'id'                   => $orderId,
            'order_id'             => $orderId,
            'job_order_number'     => $jobOrderNo,
            'cs_order_id'          => $orderId,
            'sales_order_id'       => $orderId,
            'printed_or_plain'     => $isPlain ? 'Plain' : 'Printed',
            'po_number'            => "PO-{$jobOrderNo}",
            'customer'             => (string)$order['client_name'],
            'bag_description'      => (string)($order['bag_description'] ?: 'Paper Bag'),
            'qty_bags'             => $qtyBags,
            'job_order_date'       => date('Y-m-d'),
            'delivery_type'        => $deliveryType,
            'delivery_date'        => $deliveryDate,
            'deadline'             => $deliveryDate,
            'cylinder'             => (string)($order['cylinder'] ?: '30'),
            'bag_type'             => (string)($order['job_type'] ?: 'Bag'),
            'hand_color'           => (string)($order['hand_color'] ?: 'White'),
            'print_status'         => $printStatus,
            'is_external_printing' => $isExtPrint ? 1 : 0,
            'carton_width'         => (float)($order['carton_width'] ?: 40),
            'carton_length'        => (float)($order['carton_length'] ?: 50),
            'carton_height'        => (float)($order['carton_height'] ?: 35),
            'carton_tolerance'     => (float)($order['carton_tolerance'] ?? 1.5),
            'cartons_needed'       => $cartonsNeeded,
            'mrp_ready'            => (int)($order['mrp'] ?? 0),
        ]);
    }

    $markTrf = $pdo->prepare(
        'UPDATE `orders` SET `transferred_to_manufacturing` = 1, `transferred_at` = COALESCE(`transferred_at`, NOW()), `transferred_by` = COALESCE(`transferred_by`, :actor), `status` = IF(`status` = "Waiting Materials", "Ready to Run", `status`) WHERE `id` = :id'
    );
    $markTrf->execute(['actor' => $actorName, 'id' => $orderId]);
    return true;
}

function recordApprovalAuditRow(PDO $pdo, string $orderId, string $jobOrderNo, string $dept, string $status, string $actorName, ?string $reason): void {
    $stmt = $pdo->prepare(
        'INSERT INTO `order_department_approvals` (`id`, `cs_order_id`, `job_order_number`, `department`, `status`, `actor_name`, `reason`, `decided_at`)
         VALUES (:id, :cs_order_id, :job_order_number, :department, :status, :actor_name, :reason, NOW())
         ON DUPLICATE KEY UPDATE `status` = VALUES(`status`), `actor_name` = VALUES(`actor_name`), `reason` = VALUES(`reason`), `decided_at` = NOW()'
    );
    $stmt->execute([
        'id'               => "oda_{$orderId}_{$dept}",
        'cs_order_id'      => $orderId,
        'job_order_number' => $jobOrderNo,
        'department'       => $dept,
        'status'           => $status,
        'actor_name'       => $actorName,
        'reason'           => $reason,
    ]);
}

function handleCreateOrder(PDO $pdo, array $actor): void {
    $data = Response::getJsonInput();

    $clientName = trim((string)($data['client_name'] ?? $data['client'] ?? ''));
    if ($clientName === '') {
        Response::error('Client name is required', 422);
    }

    $brand = trim((string)($data['brand'] ?? $clientName));
    $requestedJon = trim((string)($data['job_order_number'] ?? $data['job_order_no'] ?? $data['jobOrderNumber'] ?? $data['id'] ?? ''));

    $cartonWidth     = (float)($data['carton_width'] ?? $data['cartonWidth'] ?? 0);
    $cartonLength    = (float)($data['carton_length'] ?? $data['cartonLength'] ?? 0);
    $cartonHeight    = (float)($data['carton_height'] ?? $data['cartonHeight'] ?? 0);
    $cartonTolerance = (float)($data['carton_tolerance'] ?? $data['cartonTolerance'] ?? 1.5);
    $isDraft         = !empty($data['is_draft']) || !empty($data['isDraft']);

    if (!$isDraft && ($cartonWidth <= 0 || $cartonLength <= 0 || $cartonHeight <= 0)) {
        Response::error(
            'Validation Error: All carton dimensions (Width, Length, Height) are mandatory for finalized orders.',
            422,
            ['carton_width' => $cartonWidth, 'carton_length' => $cartonLength, 'carton_height' => $cartonHeight]
        );
    }

    $width   = max(0, (float)($data['width'] ?? 0));
    $gast    = max(0, (float)($data['gast'] ?? 0));
    $length  = max(0, (float)($data['length'] ?? 0));
    $sealing = max(0, (float)($data['sealing'] ?? 2));

    $handType       = (string)($data['hand_type'] ?? $data['handType'] ?? 'Twist');
    $printedOrPlain = ($data['printed_or_plain'] ?? $data['printedOrPlain'] ?? 'Printed') === 'Plain' ? 'Plain' : 'Printed';
    $cylinder       = (string)($data['cylinder'] ?? ($length > 0 ? (string)($length + $sealing) : '30'));
    $paperWidth     = (string)($data['paper_width'] ?? ($width > 0 ? (string)(2 * $width + 2 * $gast + 2) : '66'));
    $bagDesc        = (string)($data['bag_description'] ?? $data['bagDescription'] ?? "{$handType},Bag,{$brand},{$width}*{$gast}*{$length}");

    try {
        $pdo->beginTransaction();

        if ($requestedJon !== '' && JobOrderService::existsInDatabase($pdo, $requestedJon)) {
            $pdo->rollBack();
            Response::error("Duplicate Job Order number or ID: {$requestedJon}", 409);
        }

        $jobOrderNo = $requestedJon !== '' ? $requestedJon : JobOrderService::generateNextJobOrderNumber($pdo);
        $id = !empty($data['id'])
            ? (preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$data['id']) ?: $jobOrderNo)
            : $jobOrderNo;

        $csRevised    = !empty($data['cs_revised']) || !empty($data['csRevised']) ? 1 : 0;
        $artwork      = !empty($data['artwork']) ? 1 : 0;
        $plateArrived = !empty($data['plate_arrived']) || !empty($data['plateArrived']) ? 1 : 0;
        $mrp          = !empty($data['mrp']) ? 1 : 0;

        $sql = 'INSERT INTO `orders` (
            `id`, `job_order_number`, `job_order_no`, `date`, `client_name`, `brand`, `job_type`, `printed_or_plain`,
            `delivery_type`, `width`, `gast`, `length`, `sealing`, `cylinder`, `paper_width`, `bag_description`,
            `paper_type`, `gmm2`, `paper_color`, `hand_type`, `hand_color`, `number_of_colors`,
            `carton_width`, `carton_length`, `carton_height`, `carton_tolerance`, `carton_dimension`,
            `bags_quantity`, `order_qty`, `remaining_qty`, `sales_person`, `prepared_by`, `delivery_date`,
            `cs_revised`, `artwork`, `plate_arrived`, `mrp`, `is_draft`, `status`, `print_status`, `is_external_printing`
        ) VALUES (
            :id, :job_order_number, :job_order_no, :date, :client_name, :brand, :job_type, :printed_or_plain,
            :delivery_type, :width, :gast, :length, :sealing, :cylinder, :paper_width, :bag_description,
            :paper_type, :gmm2, :paper_color, :hand_type, :hand_color, :number_of_colors,
            :carton_width, :carton_length, :carton_height, :carton_tolerance, :carton_dimension,
            :bags_quantity, :order_qty, :remaining_qty, :sales_person, :prepared_by, :delivery_date,
            :cs_revised, :artwork, :plate_arrived, :mrp, :is_draft, :status, :print_status, :is_external_printing
        )';

        $qtyBags = max(0, (int)($data['bags_quantity'] ?? $data['bagsQuantity'] ?? $data['order_qty'] ?? 0));
        $deliveryType = in_array((string)($data['delivery_type'] ?? 'Scheduled'), ['Direct', 'Scheduled', 'Export'], true)
            ? (string)$data['delivery_type']
            : 'Scheduled';
        $paperColor = in_array((string)($data['paper_color'] ?? 'White'), ['White', 'Brown', 'Wtk'], true)
            ? (string)$data['paper_color']
            : 'White';

        $stmt = $pdo->prepare($sql);
        $stmt->execute([
            'id'                   => $id,
            'job_order_number'     => $jobOrderNo,
            'job_order_no'         => $jobOrderNo,
            'date'                 => (string)($data['date'] ?? date('Y-m-d')),
            'client_name'          => $clientName,
            'brand'                => $brand,
            'job_type'             => (string)($data['job_type'] ?? $data['jobType'] ?? 'Twist Bag'),
            'printed_or_plain'     => $printedOrPlain,
            'delivery_type'        => $deliveryType,
            'width'                => $width,
            'gast'                 => $gast,
            'length'               => $length,
            'sealing'              => $sealing,
            'cylinder'             => $cylinder,
            'paper_width'          => $paperWidth,
            'bag_description'      => $bagDesc,
            'paper_type'           => (string)($data['paper_type'] ?? 'White Kraft 80 GSM'),
            'gmm2'                 => max(0, (int)($data['gmm2'] ?? 80)),
            'paper_color'          => $paperColor,
            'hand_type'            => $handType,
            'hand_color'           => (string)($data['hand_color'] ?? 'White'),
            'number_of_colors'     => $printedOrPlain === 'Plain' ? 0 : max(0, (int)($data['number_of_colors'] ?? 2)),
            'carton_width'         => $cartonWidth,
            'carton_length'        => $cartonLength,
            'carton_height'        => $cartonHeight,
            'carton_tolerance'     => $cartonTolerance,
            'carton_dimension'     => "{$cartonLength}x{$cartonWidth}x{$cartonHeight} cm",
            'bags_quantity'        => $qtyBags,
            'order_qty'            => $qtyBags,
            'remaining_qty'        => $qtyBags,
            'sales_person'         => (string)($data['sales_person'] ?? $actor['name']),
            'prepared_by'          => $actor['name'],
            'delivery_date'        => (string)($data['delivery_date'] ?? date('Y-m-d', strtotime('+14 days'))),
            'cs_revised'           => $csRevised,
            'artwork'              => $artwork,
            'plate_arrived'        => $plateArrived,
            'mrp'                  => $mrp,
            'is_draft'             => $isDraft ? 1 : 0,
            'status'               => 'Waiting Materials',
            'print_status'         => $printedOrPlain === 'Plain' ? 'Pending' : (($data['print_status'] ?? 'In House') === 'OUT' ? 'OUT' : 'In House'),
            'is_external_printing' => ($printedOrPlain !== 'Plain' && !empty($data['is_external_printing'])) ? 1 : 0,
        ]);

        // Seed initial 4-stage department approvals & official Job Order registry
        recordApprovalAuditRow($pdo, $id, $jobOrderNo, 'cs', $csRevised ? 'Approved' : 'Pending', $actor['name'], null);
        recordApprovalAuditRow($pdo, $id, $jobOrderNo, 'artwork', $artwork ? 'Approved' : 'Pending', $actor['name'], null);
        recordApprovalAuditRow($pdo, $id, $jobOrderNo, 'plate', $plateArrived ? 'Approved' : 'Pending', $actor['name'], null);
        recordApprovalAuditRow($pdo, $id, $jobOrderNo, 'mrp', $mrp ? 'Approved' : 'Pending', $actor['name'], null);

        JobOrderService::registerOfficialJobOrder($pdo, [
            'id' => $id, 'job_order_number' => $jobOrderNo, 'client_name' => $clientName,
            'printed_or_plain' => $printedOrPlain, 'bags_quantity' => $qtyBags, 'status' => 'Waiting Materials',
        ], $actor);

        $fetchStmt = $pdo->prepare('SELECT * FROM `orders` WHERE `id` = :id FOR UPDATE');
        $fetchStmt->execute(['id' => $id]);
        $savedOrder = $fetchStmt->fetch();
        $transferred = $savedOrder ? transferOrderToPlanningIfReady($pdo, $savedOrder, $actor['name']) : false;

        AuditLogger::record($pdo, $actor, 'Sales', 'CREATE_ORDER', 'orders', $id, $jobOrderNo, null, ['client_name' => $clientName, 'qty' => $qtyBags]);
        $pdo->commit();
        Response::json([
            'id'                           => $id,
            'job_order_number'             => $jobOrderNo,
            'job_order_no'                 => $jobOrderNo,
            'transferred_to_manufacturing' => $transferred,
        ], 201, "Order #{$id} created successfully.");
    } catch (\PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('handleCreateOrder error: ' . $e->getMessage());
        Response::error('Failed to insert order.', 500);
    }
}

function handleUpdateOrder(PDO $pdo, array $actor): void {
    $data = Response::getJsonInput();
    $id = trim((string)($data['id'] ?? ''));

    if ($id === '') {
        Response::error('Order ID is required for update', 400);
    }

    try {
        $pdo->beginTransaction();

        $existingStmt = $pdo->prepare('SELECT * FROM `orders` WHERE `id` = :id FOR UPDATE');
        $existingStmt->execute(['id' => $id]);
        $existing = $existingStmt->fetch();
        if (!$existing) {
            $pdo->rollBack();
            Response::error("Order #{$id} not found.", 404);
        }

        $fields = [];
        $params = ['id' => $id];

        $approvalMap = [
            'cs_revised'    => ['dept' => 'cs',      'reasonKey' => 'cs_rejected_reason'],
            'artwork'       => ['dept' => 'artwork', 'reasonKey' => 'artwork_rejected_reason'],
            'plate_arrived' => ['dept' => 'plate',   'reasonKey' => 'plate_rejected_reason'],
            'mrp'           => ['dept' => 'mrp',     'reasonKey' => 'mrp_rejected_reason'],
        ];

        $auditEvents = [];
        foreach ($approvalMap as $col => $meta) {
            if (array_key_exists($col, $data)) {
                $val = $data[$col] ? 1 : 0;
                $fields[] = "`{$col}` = :{$col}";
                $params[$col] = $val;
                $reasonKey = $meta['reasonKey'];
                $reason = isset($data[$reasonKey]) ? trim((string)$data[$reasonKey]) : null;
                if ($val === 0 && $reason !== null && $reason !== '') {
                    $fields[] = "`{$reasonKey}` = :{$reasonKey}";
                    $params[$reasonKey] = $reason;
                    $auditEvents[] = [$meta['dept'], 'Rejected', $reason];
                } elseif ($val === 1) {
                    $fields[] = "`{$reasonKey}` = NULL";
                    $auditEvents[] = [$meta['dept'], 'Approved', null];
                }
            }
        }

        if (isset($data['status'])) {
            $fields[] = '`status` = :status';
            $params['status'] = (string)$data['status'];
        }
        if (isset($data['print_status'])) {
            $fields[] = '`print_status` = :print_status';
            $params['print_status'] = $data['print_status'] === 'OUT' ? 'OUT' : ($data['print_status'] === 'Pending' ? 'Pending' : 'In House');
        }
        if (isset($data['printed_or_plain'])) {
            $fields[] = '`printed_or_plain` = :printed_or_plain';
            $params['printed_or_plain'] = $data['printed_or_plain'] === 'Plain' ? 'Plain' : 'Printed';
        }
        if (array_key_exists('is_draft', $data)) {
            $fields[] = '`is_draft` = :is_draft';
            $params['is_draft'] = $data['is_draft'] ? 1 : 0;
        }
        if (array_key_exists('is_cancelled', $data)) {
            $fields[] = '`is_cancelled` = :is_cancelled';
            $params['is_cancelled'] = $data['is_cancelled'] ? 1 : 0;
        }

        if (empty($fields)) {
            $pdo->rollBack();
            Response::error('No fields provided to update', 400);
        }

        $sql = 'UPDATE `orders` SET ' . implode(', ', $fields) . ' WHERE `id` = :id';
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);

        foreach ($auditEvents as [$dept, $st, $rsn]) {
            recordApprovalAuditRow($pdo, $id, (string)($existing['job_order_no'] ?: $id), $dept, $st, $actor['name'], $rsn);
        }

        // Re-fetch updated row and auto-transfer atomically if 4/4 approvals are satisfied
        $refetch = $pdo->prepare('SELECT * FROM `orders` WHERE `id` = :id FOR UPDATE');
        $refetch->execute(['id' => $id]);
        $updatedOrder = $refetch->fetch();
        $transferred = $updatedOrder ? transferOrderToPlanningIfReady($pdo, $updatedOrder, $actor['name']) : false;

        $pdo->commit();
        Response::json([
            'id'                           => $id,
            'transferred_to_manufacturing' => $transferred,
        ], 200, $transferred
            ? "Order #{$id} updated and automatically transferred to Manufacturing."
            : "Order #{$id} updated successfully");
    } catch (\PDOException $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        error_log('handleUpdateOrder error: ' . $e->getMessage());
        Response::error('Failed to update order.', 500);
    }
}
