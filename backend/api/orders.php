<?php
/**
 * PackTec ERP & Operations - Orders API Endpoint
 * Handles: GET (list/filter), POST (create order with mandatory carton validation), PUT (update status/specs)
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
        handleGetOrders($pdo);
        break;

    case 'POST':
        handleCreateOrder($pdo);
        break;

    case 'PUT':
        handleUpdateOrder($pdo);
        break;

    default:
        Response::error('Method not allowed', 405);
        break;
}

/**
 * Fetch orders with search, status, and client filters
 */
function handleGetOrders(PDO $pdo): void {
    $search = trim($_GET['search'] ?? '');
    $status = trim($_GET['status'] ?? '');
    $client = trim($_GET['client'] ?? '');

    $sql = "SELECT * FROM `orders` WHERE 1=1";
    $params = [];

    if (!empty($search)) {
        $sql .= " AND (`id` LIKE :search OR `job_order_no` LIKE :search OR `client_name` LIKE :search OR `brand` LIKE :search OR `bag_description` LIKE :search)";
        $params['search'] = "%{$search}%";
    }

    if (!empty($status) && $status !== 'all') {
        $sql .= " AND `status` = :status";
        $params['status'] = $status;
    }

    if (!empty($client)) {
        $sql .= " AND `client_name` = :client";
        $params['client'] = $client;
    }

    $sql .= " ORDER BY `created_at` DESC";

    try {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $orders = $stmt->fetchAll();

        // Decode JSON fields like pantones
        foreach ($orders as &$order) {
            if (!empty($order['pantones']) && is_string($order['pantones'])) {
                $order['pantones'] = json_decode($order['pantones'], true);
            }
            $order['cs_revised'] = (bool)$order['cs_revised'];
            $order['artwork'] = (bool)$order['artwork'];
            $order['mrp'] = (bool)$order['mrp'];
            $order['is_external_printing'] = (bool)$order['is_external_printing'];
        }

        Response::json($orders, 200, 'Orders retrieved successfully');
    } catch (\PDOException $e) {
        Response::error('Failed to query orders: ' . $e->getMessage(), 500);
    }
}

/**
 * Create new order with strict validation on mandatory carton dimensions (Section 4 & 5)
 */
function handleCreateOrder(PDO $pdo): void {
    $data = Response::getJsonInput();

    // 1. Mandatory Client Validation
    if (empty($data['client_name']) && empty($data['client'])) {
        Response::error('Client name is required', 422);
    }

    $clientName = $data['client_name'] ?? $data['client'];
    $brand = $data['brand'] ?? $clientName;
    $id = !empty($data['id']) ? $data['id'] : ('26' . rand(1250, 9999));
    $jobOrderNo = !empty($data['job_order_no']) ? $data['job_order_no'] : $id;

    // 2. Mandatory Carton Dimensions Validation (Planning Requirements Section 4 & 5)
    $cartonWidth  = isset($data['carton_width']) ? (float)$data['carton_width'] : (isset($data['cartonWidth']) ? (float)$data['cartonWidth'] : 0);
    $cartonLength = isset($data['carton_length']) ? (float)$data['carton_length'] : (isset($data['cartonLength']) ? (float)$data['cartonLength'] : 0);
    $cartonHeight = isset($data['carton_height']) ? (float)$data['carton_height'] : (isset($data['cartonHeight']) ? (float)$data['cartonHeight'] : 0);
    $cartonTolerance = isset($data['carton_tolerance']) ? (float)$data['carton_tolerance'] : 1.5;

    if ($cartonWidth <= 0 || $cartonLength <= 0 || $cartonHeight <= 0) {
        Response::error(
            'Validation Error: All carton-related fields (Width, Length, Height) are mandatory before submitting order to Planning.',
            422,
            ['carton_width' => $cartonWidth, 'carton_length' => $cartonLength, 'carton_height' => $cartonHeight]
        );
    }

    // 3. Dynamic Bag & Roll Formula Calculations
    $width   = (float)($data['width'] ?? 22);
    $gast    = (float)($data['gast'] ?? 10);
    $length  = (float)($data['length'] ?? 28);
    $sealing = (float)($data['sealing'] ?? 2);

    $cylinder   = $data['cylinder'] ?? ($length > 0 ? (string)($length + $sealing) : '30');
    $paperWidth = $data['paper_width'] ?? ($width > 0 && $gast > 0 ? (string)(2 * $width + 2 * $gast + 2) : '66');
    $bagDesc    = $data['bag_description'] ?? ("{$data['hand_type']},Bag,{$brand},{$width}*{$gast}*{$length}");

    $sql = "INSERT INTO `orders` (
        `id`, `job_order_no`, `date`, `client_name`, `brand`, `job_type`,
        `width`, `gast`, `length`, `sealing`, `cylinder`, `paper_width`, `bag_description`,
        `paper_type`, `gmm2`, `paper_color`, `hand_type`, `hand_color`, `number_of_colors`,
        `carton_width`, `carton_length`, `carton_height`, `carton_tolerance`, `carton_dimension`,
        `bags_quantity`, `order_qty`, `remaining_qty`, `sales_person`, `delivery_date`,
        `cs_revised`, `artwork`, `mrp`, `status`, `print_status`, `is_external_printing`
    ) VALUES (
        :id, :job_order_no, :date, :client_name, :brand, :job_type,
        :width, :gast, :length, :sealing, :cylinder, :paper_width, :bag_description,
        :paper_type, :gmm2, :paper_color, :hand_type, :hand_color, :number_of_colors,
        :carton_width, :carton_length, :carton_height, :carton_tolerance, :carton_dimension,
        :bags_quantity, :order_qty, :remaining_qty, :sales_person, :delivery_date,
        :cs_revised, :artwork, :mrp, :status, :print_status, :is_external_printing
    )";

    try {
        $stmt = $pdo->prepare($sql);
        $stmt->execute([
            'id'                  => $id,
            'job_order_no'        => $jobOrderNo,
            'date'                => $data['date'] ?? date('d-m-Y'),
            'client_name'         => $clientName,
            'brand'               => $brand,
            'job_type'            => $data['job_type'] ?? 'Twist Bag',
            'width'               => $width,
            'gast'                => $gast,
            'length'              => $length,
            'sealing'             => $sealing,
            'cylinder'            => $cylinder,
            'paper_width'         => $paperWidth,
            'bag_description'     => $bagDesc,
            'paper_type'          => $data['paper_type'] ?? 'White Kraft 80 GSM',
            'gmm2'                => (int)($data['gmm2'] ?? 80),
            'paper_color'         => $data['paper_color'] ?? 'White',
            'hand_type'           => $data['hand_type'] ?? 'Twist',
            'hand_color'          => $data['hand_color'] ?? 'White',
            'number_of_colors'    => (int)($data['number_of_colors'] ?? 2),
            'carton_width'        => $cartonWidth,
            'carton_length'       => $cartonLength,
            'carton_height'       => $cartonHeight,
            'carton_tolerance'    => $cartonTolerance,
            'carton_dimension'    => "{$cartonLength}x{$cartonWidth}x{$cartonHeight} cm",
            'bags_quantity'       => (int)($data['bags_quantity'] ?? $data['bagsQuantity'] ?? 30000),
            'order_qty'           => (int)($data['order_qty'] ?? $data['bagsQuantity'] ?? 30000),
            'remaining_qty'       => (int)($data['bags_quantity'] ?? 30000),
            'sales_person'        => $data['sales_person'] ?? 'Mohamed Ayman',
            'delivery_date'       => $data['delivery_date'] ?? date('Y-m-d', strtotime('+14 days')),
            'cs_revised'          => 1,
            'artwork'             => 0,
            'mrp'                 => 0,
            'status'              => 'Waiting Materials',
            'print_status'        => ($data['print_status'] ?? 'In House') === 'OUT' ? 'OUT' : 'In House',
            'is_external_printing'=> !empty($data['is_external_printing']) ? 1 : 0
        ]);

        Response::json(['id' => $id, 'job_order_no' => $jobOrderNo], 201, "Order #{$id} created successfully and synchronized with MySQL");
    } catch (\PDOException $e) {
        Response::error('Failed to insert order: ' . $e->getMessage(), 500);
    }
}

/**
 * Update order status, approvals, or specs
 */
function handleUpdateOrder(PDO $pdo): void {
    $data = Response::getJsonInput();
    $id = $data['id'] ?? null;

    if (empty($id)) {
        Response::error('Order ID is required for update', 400);
    }

    $fields = [];
    $params = ['id' => $id];

    if (isset($data['cs_revised'])) {
        $fields[] = "`cs_revised` = :cs_revised";
        $params['cs_revised'] = $data['cs_revised'] ? 1 : 0;
    }
    if (isset($data['artwork'])) {
        $fields[] = "`artwork` = :artwork";
        $params['artwork'] = $data['artwork'] ? 1 : 0;
    }
    if (isset($data['mrp'])) {
        $fields[] = "`mrp` = :mrp";
        $params['mrp'] = $data['mrp'] ? 1 : 0;
    }
    if (isset($data['status'])) {
        $fields[] = "`status` = :status";
        $params['status'] = $data['status'];
    }
    if (isset($data['print_status'])) {
        $fields[] = "`print_status` = :print_status";
        $params['print_status'] = $data['print_status'] === 'OUT' ? 'OUT' : 'In House';
    }

    if (empty($fields)) {
        Response::error('No fields provided to update', 400);
    }

    $sql = "UPDATE `orders` SET " . implode(', ', $fields) . " WHERE `id` = :id";

    try {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        Response::json(['id' => $id], 200, "Order #{$id} updated successfully");
    } catch (\PDOException $e) {
        Response::error('Failed to update order: ' . $e->getMessage(), 500);
    }
}
