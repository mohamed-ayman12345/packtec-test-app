<?php
/**
 * PACKTEC ERP — API Handlers: Auth, Users, Roles, Permissions
 */

declare(strict_types=1);

namespace PackTec\Api\Handlers;

use PackTec\Config\Database;
use PackTec\Helpers\AuditLogger;
use PackTec\Helpers\Auth;
use PackTec\Helpers\Response;
use PackTec\Helpers\Validator;
use PDO;

function handleCoreAdminRoute(string $resource, string $method, ?string $id, ?string $action): void {
    $pdo = Database::getConnection();

    switch ($resource) {
        case 'auth':
            if ($method === 'GET' && ($id === 'me' || $id === null)) {
                $actor = Auth::requireAuth();
                Response::json($actor, 200, 'Authenticated profile resolved');
            }
            if ($method === 'POST' && $id === 'verify') {
                $actor = Auth::requireAuth();
                Response::json(['authenticated' => true, 'actor' => $actor], 200, 'Token verified');
            }
            Response::error('Unsupported auth route.', 404);
            break;

        case 'users':
            if ($method === 'GET') {
                Auth::requireRole(['Admin', 'ERP Administrator', 'Manager', 'QA Manager']);
                $pg = Response::getPagination();
                $stmt = $pdo->prepare('SELECT `id`, `firebase_uid`, `username`, `name`, `email`, `initials`, `role`, `planning_role`, `cs_role`, `warehouse_role`, `warehouse_permissions_json`, `quality_role`, `quality_permissions_json`, `department`, `status`, `is_active`, `created_at` FROM `users` WHERE `deleted_at` IS NULL ORDER BY `name` ASC LIMIT :lim OFFSET :off');
                $stmt->bindValue(':lim', $pg['per_page'], PDO::PARAM_INT);
                $stmt->bindValue(':off', $pg['offset'], PDO::PARAM_INT);
                $stmt->execute();
                Response::json($stmt->fetchAll(), 200, 'Users retrieved', $pg);
            }
            if ($method === 'POST' || $method === 'PUT' || $method === 'PATCH') {
                $actor = Auth::requireRole(['Admin', 'ERP Administrator']);
                $data = Response::getJsonInput();
                $email = strtolower(Validator::requireString($data, 'email', 180));
                $name = Validator::requireString($data, 'name', 150);
                $uid = (string)($id ?: ($data['id'] ?? ('usr_' . bin2hex(random_bytes(8)))));

                Database::transactional(static function (PDO $tx) use ($uid, $email, $name, $data, $actor): void {
                    $tx->prepare(
                        'INSERT INTO `users` (`id`, `firebase_uid`, `username`, `name`, `email`, `role`, `planning_role`, `cs_role`, `warehouse_role`, `warehouse_permissions_json`, `quality_role`, `quality_permissions_json`, `department`, `status`, `is_active`)
                         VALUES (:id, :fuid, :uname, :name, :email, :role, :prole, :crole, :wrole, :wperms, :qrole, :qperms, :dept, :st, :act)
                         ON DUPLICATE KEY UPDATE
                            `name` = VALUES(`name`), `role` = VALUES(`role`), `planning_role` = VALUES(`planning_role`),
                            `cs_role` = VALUES(`cs_role`), `warehouse_role` = VALUES(`warehouse_role`),
                            `warehouse_permissions_json` = VALUES(`warehouse_permissions_json`),
                            `quality_role` = VALUES(`quality_role`), `quality_permissions_json` = VALUES(`quality_permissions_json`),
                            `department` = VALUES(`department`), `status` = VALUES(`status`), `is_active` = VALUES(`is_active`)'
                    )->execute([
                        'id'     => $uid,
                        'fuid'   => $data['firebase_uid'] ?? null,
                        'uname'  => (string)($data['username'] ?? explode('@', $email)[0]),
                        'name'   => $name,
                        'email'  => $email,
                        'role'   => (string)($data['role'] ?? 'Viewer'),
                        'prole'  => (string)($data['planning_role'] ?? $data['role'] ?? 'Viewer'),
                        'crole'  => (string)($data['cs_role'] ?? 'None (Planning Only)'),
                        'wrole'  => (string)($data['warehouse_role'] ?? 'None'),
                        'wperms' => json_encode($data['warehouse_permissions'] ?? []),
                        'qrole'  => (string)($data['quality_role'] ?? 'None'),
                        'qperms' => json_encode($data['quality_permissions'] ?? []),
                        'dept'   => (string)($data['department'] ?? 'Operations'),
                        'st'     => ($data['status'] ?? 'Active') === 'Inactive' ? 'Inactive' : 'Active',
                        'act'    => ($data['status'] ?? 'Active') === 'Inactive' ? 0 : 1,
                    ]);
                    AuditLogger::record($tx, $actor, 'Admin', 'UPSERT_USER', 'users', $uid, null, null, ['email' => $email, 'quality_role' => $data['quality_role'] ?? 'None']);
                });

                Response::json(['id' => $uid, 'email' => $email], $method === 'POST' ? 201 : 200, 'User saved');
            }
            if ($method === 'DELETE' && $id) {
                $actor = Auth::requireRole(['Admin', 'ERP Administrator']);
                $pdo->prepare('UPDATE `users` SET `deleted_at` = NOW(), `status` = "Inactive", `is_active` = 0 WHERE `id` = :id')->execute(['id' => $id]);
                AuditLogger::record($pdo, $actor, 'Admin', 'DEACTIVATE_USER', 'users', $id);
                Response::json(['id' => $id, 'deactivated' => true], 200, 'User deactivated');
            }
            Response::error('Method not allowed on /api/users.', 405);
            break;

        case 'roles':
            Auth::requireAuth();
            if ($method === 'GET') {
                $rows = $pdo->query('SELECT * FROM `roles` WHERE `is_active` = 1 ORDER BY `module_scope`, `name`')->fetchAll();
                Response::json($rows, 200, 'Roles retrieved');
            }
            if ($method === 'POST') {
                $actor = Auth::requireRole(['Admin', 'ERP Administrator']);
                $data = Response::getJsonInput();
                $rid = 'role_' . bin2hex(random_bytes(6));
                $code = Validator::requireString($data, 'code', 64);
                $name = Validator::requireString($data, 'name', 120);
                $scope = Validator::enum($data['module_scope'] ?? 'core', ['core', 'planning', 'cs', 'warehouse', 'quality'], 'module_scope');
                $pdo->prepare('INSERT INTO `roles` (`id`, `code`, `name`, `module_scope`, `description`) VALUES (:id, :code, :name, :scope, :desc)')
                    ->execute(['id' => $rid, 'code' => $code, 'name' => $name, 'scope' => $scope, 'desc' => $data['description'] ?? null]);
                AuditLogger::record($pdo, $actor, 'Admin', 'CREATE_ROLE', 'roles', $rid, null, null, ['code' => $code]);
                Response::json(['id' => $rid, 'code' => $code], 201, 'Role created');
            }
            Response::error('Method not allowed on /api/roles.', 405);
            break;

        case 'permissions':
            Auth::requireAuth();
            if ($method === 'GET') {
                $rows = $pdo->query('SELECT * FROM `permissions` ORDER BY `module`, `perm_key`')->fetchAll();
                Response::json($rows, 200, 'Permissions retrieved');
            }
            Response::error('Method not allowed on /api/permissions.', 405);
            break;
    }
}
