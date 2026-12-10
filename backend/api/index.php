<?php
/**
 * PACKTEC ERP — Central API Front Controller
 * Routes all 25 unified REST domains:
 *   /api/auth, /api/users, /api/roles, /api/permissions,
 *   /api/customers, /api/sales-orders, /api/job-orders, /api/products, /api/artwork, /api/approvals,
 *   /api/planning, /api/production, /api/mrp, /api/purchasing, /api/warehouse, /api/inventory,
 *   /api/quality, /api/inspections, /api/ncr, /api/capa, /api/quality-releases,
 *   /api/finished-goods, /api/shipping, /api/reports, /api/audit
 */

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../helpers/response.php';
require_once __DIR__ . '/../helpers/middleware.php';
require_once __DIR__ . '/../helpers/auth.php';
require_once __DIR__ . '/../helpers/validator.php';
require_once __DIR__ . '/../helpers/audit.php';
require_once __DIR__ . '/../services/JobOrderService.php';
require_once __DIR__ . '/../services/InventoryService.php';
require_once __DIR__ . '/../services/QualityService.php';

require_once __DIR__ . '/handlers/core_admin.php';
require_once __DIR__ . '/handlers/sales_engineering.php';
require_once __DIR__ . '/handlers/manufacturing_wms.php';
require_once __DIR__ . '/handlers/quality.php';
require_once __DIR__ . '/handlers/shipping_reports.php';

use PackTec\Helpers\Middleware;
use PackTec\Helpers\Response;
use function PackTec\Api\Handlers\handleCoreAdminRoute;
use function PackTec\Api\Handlers\handleManufacturingWmsRoute;
use function PackTec\Api\Handlers\handleQualityRoute;
use function PackTec\Api\Handlers\handleSalesEngineeringRoute;
use function PackTec\Api\Handlers\handleShippingReportsRoute;

Middleware::registerExceptionHandler();
Response::enableCors();
Middleware::enforceRateLimit(240);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$rawUri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$routeParam = trim((string)($_GET['route'] ?? ''), '/');

$path = $routeParam !== ''
    ? $routeParam
    : trim((string)preg_replace('#^.*/api(?:/index\.php)?/?#i', '', $rawUri), '/');

if ($path === '' || $path === 'health') {
    Response::json([
        'service'   => 'PACKTEC ERP Unified API',
        'version'   => '4.0.0',
        'endpoints' => [
            'auth', 'users', 'roles', 'permissions', 'customers', 'sales-orders', 'job-orders',
            'products', 'artwork', 'approvals', 'planning', 'production', 'mrp', 'purchasing',
            'warehouse', 'inventory', 'quality', 'inspections', 'ncr', 'capa', 'quality-releases',
            'finished-goods', 'shipping', 'reports', 'audit',
        ],
    ], 200, 'PackTec ERP API Ready');
}

$segments = array_values(array_filter(explode('/', $path), static fn($s) => $s !== ''));
$resource = strtolower($segments[0] ?? '');
$id       = $segments[1] ?? null;
$action   = $segments[2] ?? null;

if (in_array($resource, ['auth', 'users', 'roles', 'permissions'], true)) {
    handleCoreAdminRoute($resource, $method, $id, $action);
} elseif (in_array($resource, ['customers', 'sales-orders', 'job-orders', 'products', 'artwork', 'approvals'], true)) {
    handleSalesEngineeringRoute($resource, $method, $id, $action);
} elseif (in_array($resource, ['planning', 'production', 'mrp', 'purchasing', 'warehouse', 'inventory'], true)) {
    handleManufacturingWmsRoute($resource, $method, $id, $action);
} elseif (in_array($resource, ['quality', 'inspections', 'ncr', 'capa', 'quality-releases'], true)) {
    handleQualityRoute($resource, $method, $id, $action);
} elseif (in_array($resource, ['finished-goods', 'shipping', 'reports', 'audit'], true)) {
    handleShippingReportsRoute($resource, $method, $id, $action);
} else {
    Response::error("Unknown API resource '/api/{$resource}'.", 404);
}
