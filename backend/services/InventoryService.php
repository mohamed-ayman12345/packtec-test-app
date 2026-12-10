<?php
/**
 * PACKTEC ERP — Authoritative Inventory & Warehouse Engine Service
 * All stock mutations (Receiving, Issue, Quality Hold, Release, Scrap, Production Receipt, FG Dispatch)
 * MUST flow exclusively through this service using row-level locking (`FOR UPDATE`) and ledger entries.
 */

declare(strict_types=1);

namespace PackTec\Services;

use PackTec\Helpers\AuditLogger;
use PackTec\Helpers\Response;
use PDO;

class InventoryService {
    /**
     * Checks idempotency key on `wms_inventory_transactions` to prevent duplicate stock postings.
     */
    private static function findExistingByIdempotencyKey(PDO $pdo, ?string $idempotencyKey): ?array {
        if (!$idempotencyKey) {
            return null;
        }
        $stmt = $pdo->prepare('SELECT * FROM `wms_inventory_transactions` WHERE `idempotency_key` = :k LIMIT 1');
        $stmt->execute(['k' => $idempotencyKey]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    private static function ensureBalanceRow(PDO $pdo, string $warehouseId, string $itemId): array {
        $stmt = $pdo->prepare('SELECT * FROM `inventory_balances` WHERE `warehouse_id` = :wh AND `item_id` = :it LIMIT 1 FOR UPDATE');
        $stmt->execute(['wh' => $warehouseId, 'it' => $itemId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($row) {
            return $row;
        }
        $balId = "bal_{$warehouseId}_{$itemId}";
        $ins = $pdo->prepare(
            'INSERT INTO `inventory_balances` (`id`, `warehouse_id`, `item_id`, `on_hand_qty`, `reserved_qty`, `quality_hold_qty`)
             VALUES (:id, :wh, :it, 0, 0, 0)'
        );
        $ins->execute(['id' => $balId, 'wh' => $warehouseId, 'it' => $itemId]);
        $stmt->execute(['wh' => $warehouseId, 'it' => $itemId]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    private static function appendLedgerTx(
        PDO $pdo,
        string $txType,
        string $itemId,
        string $warehouseId,
        float $qtyIn,
        float $qtyOut,
        float $balanceAfter,
        ?string $jobOrderNumber,
        ?string $lotId,
        ?string $refDocType,
        ?string $refDocId,
        ?string $idempotencyKey,
        array $actor
    ): string {
        $txId = 'tx_' . bin2hex(random_bytes(8));
        $txNumber = 'TX-' . gmdate('ymd') . '-' . strtoupper(substr($txId, 3, 6));
        $stmt = $pdo->prepare(
            'INSERT INTO `wms_inventory_transactions` (
                `id`, `tx_number`, `tx_type`, `item_id`, `warehouse_id`, `lot_id`, `job_order_number`,
                `qty_in`, `qty_out`, `balance_after`, `ref_doc_type`, `ref_doc_id`, `idempotency_key`, `created_by`
             ) VALUES (
                :id, :tx_number, :tx_type, :item_id, :warehouse_id, :lot_id, :jon,
                :qty_in, :qty_out, :bal, :ref_type, :ref_id, :idem, :actor
             )'
        );
        $stmt->execute([
            'id'           => $txId,
            'tx_number'    => $txNumber,
            'tx_type'      => $txType,
            'item_id'      => $itemId,
            'warehouse_id' => $warehouseId,
            'lot_id'       => $lotId,
            'jon'          => $jobOrderNumber,
            'qty_in'       => $qtyIn,
            'qty_out'      => $qtyOut,
            'bal'          => $balanceAfter,
            'ref_type'     => $refDocType,
            'ref_id'       => $refDocId,
            'idem'         => $idempotencyKey,
            'actor'        => (string)($actor['name'] ?? $actor['email'] ?? 'System'),
        ]);
        return $txId;
    }

    /**
     * Posts a Goods Receipt into inventory. If item requires IQC, places lot in `Pending IQC`
     * and locks received quantity under `quality_hold_qty` until IQC approves it.
     */
    public static function postGoodsReceipt(PDO $pdo, array $payload, array $actor, ?string $idempotencyKey = null): array {
        if ($dup = self::findExistingByIdempotencyKey($pdo, $idempotencyKey)) {
            return ['idempotent_replay' => true, 'transaction' => $dup];
        }

        $itemId = trim((string)($payload['item_id'] ?? ''));
        $warehouseId = trim((string)($payload['warehouse_id'] ?? ''));
        $qty = (float)($payload['qty'] ?? 0);
        if ($itemId === '' || $warehouseId === '' || $qty <= 0) {
            Response::error('item_id, warehouse_id, and positive qty are required for goods receipt.', 422);
        }

        $itemStmt = $pdo->prepare('SELECT * FROM `warehouse_items` WHERE `id` = :id FOR UPDATE');
        $itemStmt->execute(['id' => $itemId]);
        $item = $itemStmt->fetch(PDO::FETCH_ASSOC);
        if (!$item) {
            Response::error("Warehouse item '{$itemId}' not found.", 404);
        }

        $requiresIqc = ((int)($item['requires_iqc'] ?? 1)) === 1 && empty($payload['bypass_iqc']);
        $lotId = 'lot_' . bin2hex(random_bytes(8));
        $lotNumber = trim((string)($payload['lot_number'] ?? ('LOT-' . gmdate('ymd') . '-' . strtoupper(substr($lotId, 4, 5)))));
        $qcStatus = $requiresIqc ? 'Pending IQC' : 'Accepted';

        $lotIns = $pdo->prepare(
            'INSERT INTO `inventory_lots` (`id`, `lot_number`, `item_id`, `warehouse_id`, `supplier_id`, `qty_received`, `qty_available`, `qty_held`, `qc_status`)
             VALUES (:id, :ln, :item, :wh, :sup, :qr, :qa, :qh, :qcs)'
        );
        $lotIns->execute([
            'id'   => $lotId,
            'ln'   => $lotNumber,
            'item' => $itemId,
            'wh'   => $warehouseId,
            'sup'  => $payload['supplier_id'] ?? null,
            'qr'   => $qty,
            'qa'   => $requiresIqc ? 0 : $qty,
            'qh'   => $requiresIqc ? $qty : 0,
            'qcs'  => $qcStatus,
        ]);

        $bal = self::ensureBalanceRow($pdo, $warehouseId, $itemId);
        $newOnHand = (float)$bal['on_hand_qty'] + $qty;
        $newHold = (float)$bal['quality_hold_qty'] + ($requiresIqc ? $qty : 0);

        $txId = self::appendLedgerTx(
            $pdo,
            'RECEIPT',
            $itemId,
            $warehouseId,
            $qty,
            0.0,
            $newOnHand,
            $payload['job_order_number'] ?? null,
            $lotId,
            'goods_receipt',
            $payload['goods_receipt_id'] ?? $lotId,
            $idempotencyKey,
            $actor
        );

        $upd = $pdo->prepare(
            'UPDATE `inventory_balances` SET `on_hand_qty` = :oh, `quality_hold_qty` = :qh, `last_tx_id` = :tx WHERE `id` = :id'
        );
        $upd->execute(['oh' => $newOnHand, 'qh' => $newHold, 'tx' => $txId, 'id' => $bal['id']]);

        AuditLogger::record($pdo, $actor, 'WMS', 'GOODS_RECEIPT', 'inventory_lots', $lotId, $payload['job_order_number'] ?? null, null, ['qty' => $qty, 'requires_iqc' => $requiresIqc]);

        return [
            'lot_id'       => $lotId,
            'lot_number'   => $lotNumber,
            'qc_status'    => $qcStatus,
            'tx_id'        => $txId,
            'on_hand_qty'  => $newOnHand,
            'available_qty'=> max(0, $newOnHand - (float)$bal['reserved_qty'] - $newHold),
        ];
    }

    /**
     * Issues material to production. HARD-BLOCKS Quarantined, On-Hold, Rejected, or Pending-IQC lots/reels.
     */
    public static function issueMaterial(PDO $pdo, array $payload, array $actor, ?string $idempotencyKey = null): array {
        if ($dup = self::findExistingByIdempotencyKey($pdo, $idempotencyKey)) {
            return ['idempotent_replay' => true, 'transaction' => $dup];
        }

        $itemId = trim((string)($payload['item_id'] ?? ''));
        $warehouseId = trim((string)($payload['warehouse_id'] ?? ''));
        $jobOrderNumber = trim((string)($payload['job_order_number'] ?? ''));
        $qty = (float)($payload['qty'] ?? 0);
        $lotId = !empty($payload['lot_id']) ? (string)$payload['lot_id'] : null;
        $reelId = !empty($payload['reel_id']) ? (string)$payload['reel_id'] : null;

        if ($itemId === '' || $warehouseId === '' || $jobOrderNumber === '' || $qty <= 0) {
            Response::error('item_id, warehouse_id, job_order_number, and positive qty are required for material issue.', 422);
        }

        if ($reelId !== null) {
            $rStmt = $pdo->prepare('SELECT * FROM `paper_reels` WHERE `id` = :id FOR UPDATE');
            $rStmt->execute(['id' => $reelId]);
            $reel = $rStmt->fetch(PDO::FETCH_ASSOC);
            if (!$reel) {
                Response::error("Paper reel '{$reelId}' not found.", 404);
            }
            if (in_array($reel['status'], ['Quarantined', 'Rejected'], true)) {
                Response::error("Quality Block: Paper reel '{$reel['reel_number']}' is {$reel['status']} and cannot be issued to production.", 409);
            }
            if ((float)$reel['remaining_weight_kg'] < $qty) {
                Response::error("Insufficient weight on paper reel '{$reel['reel_number']}'.", 409);
            }
            $rem = (float)$reel['remaining_weight_kg'] - $qty;
            $nextReelStatus = $rem <= 0.001 ? 'Consumed' : 'Partially Consumed';
            $pdo->prepare('UPDATE `paper_reels` SET `remaining_weight_kg` = :rem, `status` = :st WHERE `id` = :id')
                ->execute(['rem' => max(0, $rem), 'st' => $nextReelStatus, 'id' => $reelId]);
        }

        if ($lotId !== null) {
            $lStmt = $pdo->prepare('SELECT * FROM `inventory_lots` WHERE `id` = :id FOR UPDATE');
            $lStmt->execute(['id' => $lotId]);
            $lot = $lStmt->fetch(PDO::FETCH_ASSOC);
            if (!$lot) {
                Response::error("Inventory lot '{$lotId}' not found.", 404);
            }
            if (in_array($lot['qc_status'], ['Pending IQC', 'On Hold', 'Rejected'], true)) {
                Response::error("Quality Block: Lot '{$lot['lot_number']}' has QC status '{$lot['qc_status']}' and cannot be issued.", 409);
            }
            if ((float)$lot['qty_available'] < $qty) {
                Response::error("Insufficient approved available quantity on lot '{$lot['lot_number']}'.", 409);
            }
            $pdo->prepare('UPDATE `inventory_lots` SET `qty_available` = `qty_available` - :q WHERE `id` = :id')
                ->execute(['q' => $qty, 'id' => $lotId]);
        }

        $bal = self::ensureBalanceRow($pdo, $warehouseId, $itemId);
        $available = (float)$bal['on_hand_qty'] - (float)$bal['reserved_qty'] - (float)$bal['quality_hold_qty'];
        if ($available + 0.0001 < $qty && empty($payload['consume_reservation'])) {
            Response::error("Insufficient available stock (excluding Quality Hold and Reserved stock). Available: {$available}, Requested: {$qty}", 409);
        }

        $newOnHand = (float)$bal['on_hand_qty'] - $qty;
        if ($newOnHand < -0.0001) {
            Response::error("Insufficient on-hand stock. On hand: {$bal['on_hand_qty']}, Requested: {$qty}", 409);
        }

        $newReserved = !empty($payload['consume_reservation'])
            ? max(0.0, (float)$bal['reserved_qty'] - $qty)
            : (float)$bal['reserved_qty'];

        $txId = self::appendLedgerTx(
            $pdo,
            'ISSUE',
            $itemId,
            $warehouseId,
            0.0,
            max(0.0, $newOnHand) < 0 ? 0.0 : $qty,
            max(0.0, $newOnHand),
            $jobOrderNumber,
            $lotId,
            'goods_issue',
            $payload['issue_id'] ?? $jobOrderNumber,
            $idempotencyKey,
            $actor
        );

        $pdo->prepare('UPDATE `inventory_balances` SET `on_hand_qty` = :oh, `reserved_qty` = :res, `last_tx_id` = :tx WHERE `id` = :id')
            ->execute(['oh' => max(0.0, $newOnHand), 'res' => $newReserved, 'tx' => $txId, 'id' => $bal['id']]);

        AuditLogger::record($pdo, $actor, 'WMS', 'ISSUE_MATERIAL', 'inventory_balances', $bal['id'], $jobOrderNumber, ['on_hand_qty' => $bal['on_hand_qty']], ['on_hand_qty' => max(0.0, $newOnHand), 'issued_qty' => $qty]);

        return ['tx_id' => $txId, 'on_hand_qty' => max(0.0, $newOnHand)];
    }

    /**
     * Places stock under Quality Hold without directly deleting balances.
     */
    public static function placeQualityHold(PDO $pdo, array $payload, array $actor): string {
        $itemId = (string)$payload['item_id'];
        $warehouseId = (string)$payload['warehouse_id'];
        $qty = (float)$payload['held_qty'];
        $jobOrderNumber = $payload['job_order_number'] ?? null;
        $holdId = (string)$payload['hold_id'];

        $bal = self::ensureBalanceRow($pdo, $warehouseId, $itemId);
        $newHold = (float)$bal['quality_hold_qty'] + $qty;

        if (!empty($payload['material_lot_id'])) {
            $pdo->prepare('UPDATE `inventory_lots` SET `qc_status` = "On Hold", `qty_held` = `qty_held` + :q1, `qty_available` = GREATEST(0, `qty_available` - :q2) WHERE `id` = :id')
                ->execute(['q1' => $qty, 'q2' => $qty, 'id' => $payload['material_lot_id']]);
        }
        if (!empty($payload['reel_id'])) {
            $pdo->prepare('UPDATE `paper_reels` SET `status` = "Quarantined" WHERE `id` = :id')
                ->execute(['id' => $payload['reel_id']]);
        }
        if (!empty($payload['finished_goods_lot_id'])) {
            $pdo->prepare('UPDATE `finished_goods_lots` SET `release_status` = "On Hold", `qty_held` = `qty_held` + :q WHERE `id` = :id')
                ->execute(['q' => $qty, 'id' => $payload['finished_goods_lot_id']]);
        }

        $txId = self::appendLedgerTx($pdo, 'QUALITY_HOLD', $itemId, $warehouseId, 0.0, $qty, (float)$bal['on_hand_qty'], $jobOrderNumber, $payload['material_lot_id'] ?? null, 'quality_hold', $holdId, null, $actor);
        $pdo->prepare('UPDATE `inventory_balances` SET `quality_hold_qty` = :qh, `last_tx_id` = :tx WHERE `id` = :id')
            ->execute(['qh' => $newHold, 'tx' => $txId, 'id' => $bal['id']]);

        return $txId;
    }

    /**
     * Releases previously held stock back to Available balance.
     */
    public static function releaseQualityHold(PDO $pdo, array $holdRow, float $releaseQty, array $actor): string {
        $bal = self::ensureBalanceRow($pdo, (string)$holdRow['warehouse_id'], (string)$holdRow['item_id']);
        $newHold = max(0.0, (float)$bal['quality_hold_qty'] - $releaseQty);

        if (!empty($holdRow['material_lot_id'])) {
            $pdo->prepare('UPDATE `inventory_lots` SET `qc_status` = "Accepted", `qty_held` = GREATEST(0, `qty_held` - :q1), `qty_available` = `qty_available` + :q2 WHERE `id` = :id')
                ->execute(['q1' => $releaseQty, 'q2' => $releaseQty, 'id' => $holdRow['material_lot_id']]);
        }
        if (!empty($holdRow['reel_id'])) {
            $pdo->prepare('UPDATE `paper_reels` SET `status` = IF(`remaining_weight_kg` < `original_weight_kg`, "Partially Consumed", "Available") WHERE `id` = :id')
                ->execute(['id' => $holdRow['reel_id']]);
        }
        if (!empty($holdRow['finished_goods_lot_id'])) {
            $pdo->prepare('UPDATE `finished_goods_lots` SET `qty_held` = GREATEST(0, `qty_held` - :q1), `qty_released` = `qty_released` + :q2, `release_status` = "Approved" WHERE `id` = :id')
                ->execute(['q1' => $releaseQty, 'q2' => $releaseQty, 'id' => $holdRow['finished_goods_lot_id']]);
        }

        $txId = self::appendLedgerTx($pdo, 'QUALITY_RELEASE', (string)$holdRow['item_id'], (string)$holdRow['warehouse_id'], $releaseQty, 0.0, (float)$bal['on_hand_qty'], $holdRow['job_order_number'] ?? null, $holdRow['material_lot_id'] ?? null, 'quality_hold', (string)$holdRow['id'], null, $actor);
        $pdo->prepare('UPDATE `inventory_balances` SET `quality_hold_qty` = :qh, `last_tx_id` = :tx WHERE `id` = :id')
            ->execute(['qh' => $newHold, 'tx' => $txId, 'id' => $bal['id']]);

        return $txId;
    }

    /**
     * Permanently scraps nonconforming held or on-hand inventory and records `scrap_records` + ledger tx.
     */
    public static function postQualityScrap(PDO $pdo, array $payload, array $actor): string {
        $itemId = (string)$payload['item_id'];
        $warehouseId = (string)$payload['warehouse_id'];
        $qty = (float)$payload['scrap_qty'];
        $jobOrderNumber = (string)($payload['job_order_number'] ?? 'GENERAL');

        $bal = self::ensureBalanceRow($pdo, $warehouseId, $itemId);
        $newOnHand = max(0.0, (float)$bal['on_hand_qty'] - $qty);
        $newHold = !empty($payload['from_hold']) ? max(0.0, (float)$bal['quality_hold_qty'] - $qty) : (float)$bal['quality_hold_qty'];

        if (!empty($payload['material_lot_id'])) {
            $pdo->prepare('UPDATE `inventory_lots` SET `qc_status` = "Rejected", `qty_held` = GREATEST(0, `qty_held` - :q) WHERE `id` = :id')
                ->execute(['q' => $qty, 'id' => $payload['material_lot_id']]);
        }
        if (!empty($payload['reel_id'])) {
            $pdo->prepare('UPDATE `paper_reels` SET `status` = "Rejected" WHERE `id` = :id')
                ->execute(['id' => $payload['reel_id']]);
        }
        if (!empty($payload['finished_goods_lot_id'])) {
            $pdo->prepare('UPDATE `finished_goods_lots` SET `release_status` = "Rejected", `qty_held` = GREATEST(0, `qty_held` - :q) WHERE `id` = :id')
                ->execute(['q' => $qty, 'id' => $payload['finished_goods_lot_id']]);
        }

        $txId = self::appendLedgerTx($pdo, 'QUALITY_SCRAP', $itemId, $warehouseId, 0.0, $qty, $newOnHand, $jobOrderNumber, $payload['material_lot_id'] ?? null, 'quality_scrap', $payload['ncr_id'] ?? $payload['hold_id'] ?? null, null, $actor);
        $pdo->prepare('UPDATE `inventory_balances` SET `on_hand_qty` = :oh, `quality_hold_qty` = :qh, `last_tx_id` = :tx WHERE `id` = :id')
            ->execute(['oh' => $newOnHand, 'qh' => $newHold, 'tx' => $txId, 'id' => $bal['id']]);

        $pdo->prepare(
            'INSERT INTO `scrap_records` (`id`, `job_order_number`, `stage`, `item_id`, `scrap_qty`, `unit`, `reason`, `recorded_by`)
             VALUES (:id, :jon, :stage, :item, :qty, :unit, :reason, :actor)'
        )->execute([
            'id'     => 'scr_' . bin2hex(random_bytes(8)),
            'jon'    => $jobOrderNumber,
            'stage'  => (string)($payload['stage'] ?? 'Quality'),
            'item'   => $itemId,
            'qty'    => $qty,
            'unit'   => (string)($payload['unit'] ?? 'PCS'),
            'reason' => (string)($payload['reason'] ?? 'Quality Scrap Disposition'),
            'actor'  => (string)($actor['name'] ?? $actor['email'] ?? 'System'),
        ]);

        AuditLogger::record($pdo, $actor, 'QC', 'QUALITY_SCRAP', 'inventory_balances', $bal['id'], $jobOrderNumber, ['on_hand_qty' => $bal['on_hand_qty']], ['on_hand_qty' => $newOnHand, 'scrapped_qty' => $qty]);
        return $txId;
    }

    /**
     * Receives Finished Goods from Manufacturing into WMS in `Pending` Quality Release state.
     */
    public static function receiveProductionOutput(PDO $pdo, array $payload, array $actor, ?string $idempotencyKey = null): array {
        if ($dup = self::findExistingByIdempotencyKey($pdo, $idempotencyKey)) {
            return ['idempotent_replay' => true, 'transaction' => $dup];
        }

        $jobOrderNumber = trim((string)($payload['job_order_number'] ?? ''));
        $itemId = trim((string)($payload['item_id'] ?? ''));
        $warehouseId = trim((string)($payload['warehouse_id'] ?? ''));
        $qty = (float)($payload['qty'] ?? 0);
        if ($jobOrderNumber === '' || $itemId === '' || $warehouseId === '' || $qty <= 0) {
            Response::error('job_order_number, item_id, warehouse_id, and positive qty are required.', 422);
        }

        $fgLotId = 'fglot_' . bin2hex(random_bytes(8));
        $fgLotNumber = 'FG-' . $jobOrderNumber . '-' . strtoupper(substr($fgLotId, 6, 4));
        $pdo->prepare(
            'INSERT INTO `finished_goods_lots` (`id`, `lot_number`, `job_order_number`, `item_id`, `warehouse_id`, `qty_total`, `qty_released`, `qty_held`, `release_status`)
             VALUES (:id, :ln, :jon, :item, :wh, :qt, 0, :qh, "Pending")'
        )->execute([
            'id'   => $fgLotId,
            'ln'   => $fgLotNumber,
            'jon'  => $jobOrderNumber,
            'item' => $itemId,
            'wh'   => $warehouseId,
            'qt'   => $qty,
            'qh'   => $qty,
        ]);

        $receiptId = 'pr_' . bin2hex(random_bytes(8));
        $pdo->prepare(
            'INSERT INTO `production_receipts` (`id`, `receipt_number`, `job_order_number`, `item_id`, `warehouse_id`, `produced_qty`, `qc_status`, `receipt_date`, `created_by`)
             VALUES (:id, :rn, :jon, :item, :wh, :qty, "Pending QC", :rdate, :actor)'
        )->execute([
            'id'    => $receiptId,
            'rn'    => 'PR-' . gmdate('ymd') . '-' . strtoupper(substr($receiptId, 3, 5)),
            'jon'   => $jobOrderNumber,
            'item'  => $itemId,
            'wh'    => $warehouseId,
            'qty'   => $qty,
            'rdate' => gmdate('Y-m-d'),
            'actor' => (string)($actor['name'] ?? 'System'),
        ]);

        $bal = self::ensureBalanceRow($pdo, $warehouseId, $itemId);
        $newOnHand = (float)$bal['on_hand_qty'] + $qty;
        $newHold = (float)$bal['quality_hold_qty'] + $qty;

        $txId = self::appendLedgerTx($pdo, 'PRODUCTION_RECEIPT', $itemId, $warehouseId, $qty, 0.0, $newOnHand, $jobOrderNumber, $fgLotId, 'production_receipt', $receiptId, $idempotencyKey, $actor);
        $pdo->prepare('UPDATE `inventory_balances` SET `on_hand_qty` = :oh, `quality_hold_qty` = :qh, `last_tx_id` = :tx WHERE `id` = :id')
            ->execute(['oh' => $newOnHand, 'qh' => $newHold, 'tx' => $txId, 'id' => $bal['id']]);

        return [
            'finished_goods_lot_id' => $fgLotId,
            'lot_number'            => $fgLotNumber,
            'receipt_id'            => $receiptId,
            'tx_id'                 => $txId,
            'release_status'        => 'Pending',
        ];
    }

    /**
     * Dispatches Finished Goods ONLY if:
     * 1. No Active Quality Hold exists on the Job Order (FinishedGoods/Shipping)
     * 2. An Approved `quality_releases` record covers the requested quantity (Shipping Quality Gate)
     * 3. Sufficient on-hand & non-held FG balance exists.
     */
    public static function dispatchFinishedGoods(PDO $pdo, array $payload, array $actor, ?string $idempotencyKey = null): array {
        if ($dup = self::findExistingByIdempotencyKey($pdo, $idempotencyKey)) {
            return ['idempotent_replay' => true, 'transaction' => $dup];
        }

        $jobOrderNumber = trim((string)($payload['job_order_number'] ?? ''));
        $itemId = trim((string)($payload['item_id'] ?? ''));
        $warehouseId = trim((string)($payload['warehouse_id'] ?? ''));
        $qty = (float)($payload['qty'] ?? 0);
        if ($jobOrderNumber === '' || $itemId === '' || $warehouseId === '' || $qty <= 0) {
            Response::error('job_order_number, item_id, warehouse_id, and positive qty are required for dispatch.', 422);
        }

        // Gate 1: Block dispatch if active FG/Shipping Quality Hold exists
        $holdStmt = $pdo->prepare(
            'SELECT `hold_number`, `reason` FROM `quality_holds`
             WHERE `job_order_number` = :jon AND `hold_scope` IN ("FinishedGoods", "Shipping")
               AND `status` IN ("Active", "Partially Released") LIMIT 1 FOR UPDATE'
        );
        $holdStmt->execute(['jon' => $jobOrderNumber]);
        if ($activeHold = $holdStmt->fetch(PDO::FETCH_ASSOC)) {
            Response::error("Shipping Quality Gate Blocked: Active Quality Hold '{$activeHold['hold_number']}' ({$activeHold['reason']}) prevents dispatch of Job Order {$jobOrderNumber}.", 409);
        }

        // Gate 2: Require Approved Quality Release covering dispatched quantity
        $relStmt = $pdo->prepare(
            'SELECT `id`, `release_number`, `released_qty`, `status` FROM `quality_releases`
             WHERE `job_order_number` = :jon AND `status` = "Approved"
             ORDER BY `approved_at` DESC FOR UPDATE'
        );
        $relStmt->execute(['jon' => $jobOrderNumber]);
        $releases = $relStmt->fetchAll(PDO::FETCH_ASSOC);
        if (empty($releases)) {
            Response::error("Shipping Quality Gate Blocked: Job Order {$jobOrderNumber} has no Approved Quality Release.", 409);
        }

        $totalReleased = array_sum(array_map(static fn($r) => (float)$r['released_qty'], $releases));
        $prevDispatchedStmt = $pdo->prepare(
            'SELECT COALESCE(SUM(`dispatched_qty`), 0) FROM `finished_goods_deliveries`
             WHERE `job_order_number` = :jon AND `status` <> "Cancelled"'
        );
        $prevDispatchedStmt->execute(['jon' => $jobOrderNumber]);
        $alreadyDispatched = (float)$prevDispatchedStmt->fetchColumn();

        if (($alreadyDispatched + $qty) > ($totalReleased + 0.0001)) {
            $remainingApproved = max(0.0, $totalReleased - $alreadyDispatched);
            Response::error("Shipping Quality Gate Blocked: Requested dispatch ({$qty}) exceeds remaining Quality-Released quantity ({$remainingApproved}).", 409);
        }

        $bal = self::ensureBalanceRow($pdo, $warehouseId, $itemId);
        $dispatchable = (float)$bal['on_hand_qty'] - (float)$bal['quality_hold_qty'];
        if ($dispatchable + 0.0001 < $qty) {
            Response::error("Insufficient released Finished Goods stock. Dispatchable: {$dispatchable}, Requested: {$qty}", 409);
        }

        $newOnHand = max(0.0, (float)$bal['on_hand_qty'] - $qty);
        $deliveryId = 'fgd_' . bin2hex(random_bytes(8));
        $deliveryNumber = 'DEL-' . gmdate('ymd') . '-' . strtoupper(substr($deliveryId, 4, 5));
        $primaryReleaseId = (string)$releases[0]['id'];

        $pdo->prepare(
            'INSERT INTO `finished_goods_deliveries` (`id`, `delivery_number`, `job_order_number`, `item_id`, `warehouse_id`, `quality_release_id`, `dispatched_qty`, `status`, `delivery_date`, `created_by`)
             VALUES (:id, :dn, :jon, :item, :wh, :qrid, :qty, "Dispatched", :ddate, :actor)'
        )->execute([
            'id'    => $deliveryId,
            'dn'    => $deliveryNumber,
            'jon'   => $jobOrderNumber,
            'item'  => $itemId,
            'wh'    => $warehouseId,
            'qrid'  => $primaryReleaseId,
            'qty'   => $qty,
            'ddate' => gmdate('Y-m-d'),
            'actor' => (string)($actor['name'] ?? 'System'),
        ]);

        $txId = self::appendLedgerTx($pdo, 'DISPATCH', $itemId, $warehouseId, 0.0, $qty, $newOnHand, $jobOrderNumber, null, 'finished_goods_delivery', $deliveryId, $idempotencyKey, $actor);
        $pdo->prepare('UPDATE `inventory_balances` SET `on_hand_qty` = :oh, `last_tx_id` = :tx WHERE `id` = :id')
            ->execute(['oh' => $newOnHand, 'tx' => $txId, 'id' => $bal['id']]);

        AuditLogger::record($pdo, $actor, 'Shipping', 'DISPATCH_FINISHED_GOODS', 'finished_goods_deliveries', $deliveryId, $jobOrderNumber, null, ['qty' => $qty, 'quality_release_id' => $primaryReleaseId]);

        return [
            'delivery_id'        => $deliveryId,
            'delivery_number'    => $deliveryNumber,
            'quality_release_id' => $primaryReleaseId,
            'tx_id'              => $txId,
            'on_hand_qty'        => $newOnHand,
        ];
    }
}
