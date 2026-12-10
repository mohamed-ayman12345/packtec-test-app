<?php
/**
 * PACKTEC ERP — Canonical Job Order Service
 * Single source of truth for generating, registering, validating, and resolving Job Order Numbers.
 */

declare(strict_types=1);

namespace PackTec\Services;

use PackTec\Helpers\AuditLogger;
use PackTec\Helpers\Response;
use PDO;

class JobOrderService {
    /**
     * Atomically generates the next sequential canonical Job Order Number (e.g. 26100001).
     * Uses SELECT ... FOR UPDATE on `job_order_sequences` to prevent race-condition duplicates.
     */
    public static function generateNextJobOrderNumber(PDO $pdo, ?string $yearSuffix = null): string {
        $yy = $yearSuffix ?: date('y');
        $stmt = $pdo->prepare('SELECT `last_seq` FROM `job_order_sequences` WHERE `seq_year` = :yy FOR UPDATE');
        $stmt->execute(['yy' => $yy]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$row) {
            $nextSeq = 100001;
            $ins = $pdo->prepare('INSERT INTO `job_order_sequences` (`seq_year`, `last_seq`) VALUES (:yy, :seq)');
            $ins->execute(['yy' => $yy, 'seq' => $nextSeq]);
        } else {
            $nextSeq = ((int)$row['last_seq']) + 1;
            $upd = $pdo->prepare('UPDATE `job_order_sequences` SET `last_seq` = :seq WHERE `seq_year` = :yy');
            $upd->execute(['seq' => $nextSeq, 'yy' => $yy]);
        }

        $candidate = $yy . str_pad((string)$nextSeq, 6, '0', STR_PAD_LEFT);
        // Ensure generated candidate does not collide with legacy manual numbers
        while (self::existsInDatabase($pdo, $candidate)) {
            $nextSeq++;
            $upd = $pdo->prepare('UPDATE `job_order_sequences` SET `last_seq` = :seq WHERE `seq_year` = :yy');
            $upd->execute(['seq' => $nextSeq, 'yy' => $yy]);
            $candidate = $yy . str_pad((string)$nextSeq, 6, '0', STR_PAD_LEFT);
        }

        return $candidate;
    }

    public static function existsInDatabase(PDO $pdo, string $jobOrderNumber): bool {
        $stmt = $pdo->prepare(
            'SELECT 1 FROM `orders` WHERE `job_order_number` = :j1 OR `job_order_no` = :j2 OR `id` = :j3
             UNION ALL
             SELECT 1 FROM `job_orders` WHERE `job_order_number` = :j4
             LIMIT 1'
        );
        $stmt->execute([
            'j1' => $jobOrderNumber,
            'j2' => $jobOrderNumber,
            'j3' => $jobOrderNumber,
            'j4' => $jobOrderNumber,
        ]);
        return (bool)$stmt->fetchColumn();
    }

    /**
     * Registers or synchronizes the canonical `job_orders` master record and history entry.
     */
    public static function registerOfficialJobOrder(
        PDO $pdo,
        array $orderData,
        array $actor,
        string $eventType = 'CREATED'
    ): array {
        $orderId = (string)($orderData['id'] ?? '');
        $jobOrderNumber = trim((string)($orderData['job_order_number'] ?? $orderData['job_order_no'] ?? $orderId));
        if ($orderId === '' || $jobOrderNumber === '') {
            Response::error('Order ID and canonical job_order_number are required.', 422);
        }

        $chk = $pdo->prepare('SELECT * FROM `job_orders` WHERE `sales_order_id` = :oid OR `job_order_number` = :jon LIMIT 1 FOR UPDATE');
        $chk->execute(['oid' => $orderId, 'jon' => $jobOrderNumber]);
        $existing = $chk->fetch(PDO::FETCH_ASSOC);

        if ($existing) {
            if ((string)$existing['sales_order_id'] !== $orderId) {
                Response::error("Duplicate Job Order number '{$jobOrderNumber}' already belongs to order '{$existing['sales_order_id']}'.", 409);
            }
            return $existing;
        }

        $joId = 'jo_' . preg_replace('/[^a-zA-Z0-9_-]/', '_', $jobOrderNumber);
        $ins = $pdo->prepare(
            'INSERT INTO `job_orders` (
                `id`, `job_order_number`, `sales_order_id`, `customer_id`, `customer_name`,
                `printed_or_plain`, `target_qty`, `status`, `created_by`
             ) VALUES (
                :id, :job_order_number, :sales_order_id, :customer_id, :customer_name,
                :printed_or_plain, :target_qty, :status, :created_by
             )'
        );
        $ins->execute([
            'id'               => $joId,
            'job_order_number' => $jobOrderNumber,
            'sales_order_id'   => $orderId,
            'customer_id'      => $orderData['customer_id'] ?? null,
            'customer_name'    => (string)($orderData['client_name'] ?? 'Unknown Customer'),
            'printed_or_plain' => ($orderData['printed_or_plain'] ?? 'Printed') === 'Plain' ? 'Plain' : 'Printed',
            'target_qty'       => (float)($orderData['bags_quantity'] ?? $orderData['order_qty'] ?? 0),
            'status'           => (string)($orderData['status'] ?? 'Created'),
            'created_by'       => (string)($actor['name'] ?? $actor['email'] ?? 'System'),
        ]);

        self::recordHistory($pdo, $joId, $jobOrderNumber, $eventType, null, (string)($orderData['status'] ?? 'Created'), $actor, 'Official Job Order registered.');

        AuditLogger::record(
            $pdo,
            $actor,
            'Sales',
            'REGISTER_JOB_ORDER',
            'job_orders',
            $joId,
            $jobOrderNumber,
            null,
            ['sales_order_id' => $orderId, 'job_order_number' => $jobOrderNumber]
        );

        return [
            'id'               => $joId,
            'job_order_number' => $jobOrderNumber,
            'sales_order_id'   => $orderId,
        ];
    }

    public static function recordHistory(
        PDO $pdo,
        string $jobOrderId,
        string $jobOrderNumber,
        string $eventType,
        ?string $previousStatus,
        string $newStatus,
        array $actor,
        ?string $notes = null
    ): void {
        $stmt = $pdo->prepare(
            'INSERT INTO `job_order_history` (`id`, `job_order_id`, `job_order_number`, `event_type`, `previous_status`, `new_status`, `actor_name`, `notes`)
             VALUES (:id, :jo_id, :jon, :evt, :prev, :next, :actor, :notes)'
        );
        $stmt->execute([
            'id'    => 'joh_' . bin2hex(random_bytes(8)),
            'jo_id' => $jobOrderId,
            'jon'   => $jobOrderNumber,
            'evt'   => $eventType,
            'prev'  => $previousStatus,
            'next'  => $newStatus,
            'actor' => (string)($actor['name'] ?? $actor['email'] ?? 'System'),
            'notes' => $notes,
        ]);
    }

    /**
     * Cross-module aggregated dossier for a canonical Job Order Number.
     */
    public static function getFullDossier(PDO $pdo, string $jobOrderNumber): ?array {
        $stmt = $pdo->prepare('SELECT * FROM `orders` WHERE `job_order_number` = :j1 OR `job_order_no` = :j2 OR `id` = :j3 LIMIT 1');
        $stmt->execute(['j1' => $jobOrderNumber, 'j2' => $jobOrderNumber, 'j3' => $jobOrderNumber]);
        $order = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$order) {
            return null;
        }
        $jon = (string)$order['job_order_number'];

        $fetchAll = static function (string $sql, array $params) use ($pdo): array {
            $s = $pdo->prepare($sql);
            $s->execute($params);
            return $s->fetchAll(PDO::FETCH_ASSOC);
        };

        return [
            'job_order_number'      => $jon,
            'order'                 => $order,
            'job_order'             => $fetchAll('SELECT * FROM `job_orders` WHERE `job_order_number` = :jon', ['jon' => $jon])[0] ?? null,
            'department_approvals'  => $fetchAll('SELECT * FROM `order_department_approvals` WHERE `job_order_number` = :jon', ['jon' => $jon]),
            'planning_jobs'         => $fetchAll('SELECT * FROM `planning_jobs` WHERE `job_order_number` = :jon OR `order_id` = :oid', ['jon' => $jon, 'oid' => $order['id']]),
            'production_orders'     => $fetchAll('SELECT * FROM `production_orders` WHERE `job_order_number` = :jon', ['jon' => $jon]),
            'shift_logs'            => $fetchAll('SELECT * FROM `production_shift_logs` WHERE `job_order_number` = :jon ORDER BY `created_at` DESC', ['jon' => $jon]),
            'material_reservations' => $fetchAll('SELECT * FROM `material_reservations` WHERE `job_order_number` = :jon', ['jon' => $jon]),
            'quality_inspections'   => $fetchAll('SELECT * FROM `quality_inspections` WHERE `job_order_number` = :jon ORDER BY `inspected_at` DESC', ['jon' => $jon]),
            'quality_nonconformances'=> $fetchAll('SELECT * FROM `quality_nonconformances` WHERE `job_order_number` = :jon ORDER BY `created_at` DESC', ['jon' => $jon]),
            'quality_holds'         => $fetchAll('SELECT * FROM `quality_holds` WHERE `job_order_number` = :jon ORDER BY `placed_at` DESC', ['jon' => $jon]),
            'quality_releases'      => $fetchAll('SELECT * FROM `quality_releases` WHERE `job_order_number` = :jon ORDER BY `created_at` DESC', ['jon' => $jon]),
            'finished_goods_lots'   => $fetchAll('SELECT * FROM `finished_goods_lots` WHERE `job_order_number` = :jon', ['jon' => $jon]),
            'deliveries'            => $fetchAll('SELECT * FROM `finished_goods_deliveries` WHERE `job_order_number` = :jon', ['jon' => $jon]),
            'history'               => $fetchAll('SELECT * FROM `job_order_history` WHERE `job_order_number` = :jon ORDER BY `created_at` DESC', ['jon' => $jon]),
        ];
    }
}
