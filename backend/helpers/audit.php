<?php
/**
 * PACKTEC ERP — Immutable Centralized Audit Trail Logger
 */

declare(strict_types=1);

namespace PackTec\Helpers;

use PDO;

class AuditLogger {
    public static function record(
        PDO $pdo,
        array $actor,
        string $module,
        string $action,
        string $entity,
        string $entityId,
        ?string $jobOrderNumber = null,
        ?array $previousValues = null,
        ?array $newValues = null,
        ?string $reason = null
    ): void {
        $id = 'aud_' . bin2hex(random_bytes(8));
        $stmt = $pdo->prepare(
            'INSERT INTO `audit_logs` (
                `id`, `user_id`, `username`, `user_role`, `module`, `action`,
                `entity`, `entity_id`, `job_order_number`, `previous_values`, `new_values`, `reason`, `ip_address`
             ) VALUES (
                :id, :user_id, :username, :user_role, :module, :action,
                :entity, :entity_id, :job_order_number, :previous_values, :new_values, :reason, :ip_address
             )'
        );
        $stmt->execute([
            'id'               => $id,
            'user_id'          => $actor['uid'] ?? null,
            'username'         => (string)($actor['name'] ?? $actor['email'] ?? 'System'),
            'user_role'        => (string)($actor['role'] ?? ''),
            'module'           => $module,
            'action'           => $action,
            'entity'           => $entity,
            'entity_id'        => $entityId,
            'job_order_number' => $jobOrderNumber,
            'previous_values'  => $previousValues !== null ? json_encode($previousValues, JSON_UNESCAPED_UNICODE) : null,
            'new_values'       => $newValues !== null ? json_encode($newValues, JSON_UNESCAPED_UNICODE) : null,
            'reason'           => $reason,
            'ip_address'       => $_SERVER['REMOTE_ADDR'] ?? null,
        ]);
    }
}
