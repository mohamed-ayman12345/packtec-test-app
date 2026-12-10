import { doc, DocumentSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  FinishedGoodsDeliveryRecord,
  GoodsReceiptLine,
  GoodsReceiptRecord,
  InventoryAuditLogRecord,
  InventoryBalanceRecord,
  InventoryTransactionRecord,
  InventoryTxType,
  LedgerSourceModule,
  MaterialIssueLine,
  MaterialIssueRecord,
  MaterialReservationRecord,
  MaterialReturnLine,
  MaterialReturnRecord,
  PaperReelMovementEntry,
  PaperReelRecord,
  ProductionReceiptRecord,
  StockAdjustmentRecord,
  StockTransferRecord,
  UnitOfMeasureRecord,
  UomCode,
  WarehouseItemRecord,
  WarehousePermissionKey,
  WarehouseRecord,
  WipInventoryRecord,
  WipStage,
} from '../types/warehouse';
import { QualityHoldRecord, QualityReleaseRecord } from '../types/quality';
import { hasQualityPermission, hasWarehousePermission, UserPermissions } from '../utils/rbac';
import { convertToBaseUnit, roundInventoryQty } from '../utils/uom';
import { matchRecordToJobOrder, resolveOrderJobNumber } from './jobOrderService';

export interface EngineActor {
  name: string;
  email?: string;
  role?: string;
  permissions: UserPermissions;
}

export function stripUndefinedDeep<T extends Record<string, any>>(obj: T): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'number' && !Number.isFinite(v)) continue;
    if (Array.isArray(v)) {
      out[k] = v
        .filter((item) => item !== undefined && item !== null && !(typeof item === 'number' && !Number.isFinite(item)))
        .map((item) => (item && typeof item === 'object' && !('toDate' in item) ? stripUndefinedDeep(item) : item));
    } else if (v && typeof v === 'object' && !('toDate' in v) && !('_methodName' in v)) {
      out[k] = stripUndefinedDeep(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function sanitizeWmsId(raw: string, prefix = 'WMS'): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || `${prefix}-${Date.now()}`;
}

export function makeBalanceDocId(warehouseId: string, itemId: string): string {
  return sanitizeWmsId(`${warehouseId}__${itemId}`, 'BAL');
}

export function nowDisplay(): string {
  return new Date().toLocaleString('en-GB', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function makeDocNumber(prefix: string): string {
  const d = new Date();
  const y = String(d.getFullYear()).slice(-2);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${y}${m}${day}-${rand}`;
}

export function assertWarehousePermission(actor: EngineActor, perm: WarehousePermissionKey, actionLabel: string): void {
  if (!hasWarehousePermission(actor.permissions, perm)) {
    throw new Error(`Permission denied: "${actionLabel}" requires "${perm}".`);
  }
}

function buildTxId(idempotencyKey?: string, suffix = ''): string {
  if (idempotencyKey) {
    return sanitizeWmsId(`TX-${idempotencyKey}${suffix ? `-${suffix}` : ''}`, 'TX');
  }
  return `TX-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// ============================================================================
// Pure Inventory Selectors (Single Source of Truth)
// ============================================================================
export function getOnHandStock(
  balances: InventoryBalanceRecord[],
  itemId: string,
  warehouseId?: string
): number {
  return roundInventoryQty(
    balances
      .filter((b) => b.itemId === itemId && (!warehouseId || b.warehouseId === warehouseId))
      .reduce((acc, b) => acc + (Number(b.onHandQty) || 0), 0)
  );
}

export function getReservedStock(
  balances: InventoryBalanceRecord[],
  itemId: string,
  warehouseId?: string
): number {
  return roundInventoryQty(
    balances
      .filter((b) => b.itemId === itemId && (!warehouseId || b.warehouseId === warehouseId))
      .reduce((acc, b) => acc + (Number(b.reservedQty) || 0), 0)
  );
}

export function getAvailableStock(
  balances: InventoryBalanceRecord[],
  itemId: string,
  warehouseId?: string
): number {
  return roundInventoryQty(
    balances
      .filter((b) => b.itemId === itemId && (!warehouseId || b.warehouseId === warehouseId))
      .reduce((acc, b) => {
        const onHand = Number(b.onHandQty) || 0;
        const reserved = Number(b.reservedQty) || 0;
        const hold = Number(b.qualityHoldQty) || 0;
        return acc + Math.max(0, onHand - reserved - hold);
      }, 0)
  );
}

export function getStockLedger(
  transactions: InventoryTransactionRecord[],
  filters?: {
    itemId?: string;
    warehouseId?: string;
    txType?: InventoryTxType;
    jobOrderNumber?: string;
    salesOrderId?: string;
    manufacturingOrderId?: string;
    sourceModule?: LedgerSourceModule;
    reelId?: string;
    fromDateMs?: number;
    toDateMs?: number;
  }
): InventoryTransactionRecord[] {
  let list = [...transactions];
  if (filters?.itemId) list = list.filter((t) => t.itemId === filters.itemId);
  if (filters?.warehouseId) list = list.filter((t) => t.warehouseId === filters.warehouseId);
  if (filters?.txType) list = list.filter((t) => t.txType === filters.txType);
  if (filters?.jobOrderNumber) {
    const q = filters.jobOrderNumber.trim().toUpperCase();
    list = list.filter(
      (t) =>
        (t.jobOrderNumber || '').toUpperCase() === q ||
        (t.salesOrderId || '').toUpperCase() === q ||
        (t.manufacturingOrderId || '').toUpperCase() === q
    );
  }
  if (filters?.salesOrderId) list = list.filter((t) => t.salesOrderId === filters.salesOrderId);
  if (filters?.manufacturingOrderId) list = list.filter((t) => t.manufacturingOrderId === filters.manufacturingOrderId);
  if (filters?.sourceModule) list = list.filter((t) => t.sourceModule === filters.sourceModule);
  if (filters?.reelId) list = list.filter((t) => t.reelId === filters.reelId);
  if (filters?.fromDateMs) list = list.filter((t) => t.createdAtMs >= filters.fromDateMs!);
  if (filters?.toDateMs) list = list.filter((t) => t.createdAtMs <= filters.toDateMs!);
  return list.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

/**
 * Pure helper validating and computing delta quantities for partial Goods Receipts
 * and partial Material Issues so re-posts never double-add or double-deduct stock.
 */
export function computePartialPostingDelta(params: {
  targetCumulativeQty: number;
  alreadyPostedQty: number;
  maxAllowedQty?: number;
  itemName?: string;
}): { deltaQty: number; nextPostedQty: number; remainingQty: number; isComplete: boolean } {
  const { targetCumulativeQty, alreadyPostedQty, maxAllowedQty = 0, itemName = 'Item' } = params;
  if (!Number.isFinite(targetCumulativeQty) || targetCumulativeQty < 0) {
    throw new Error(`Invalid quantity for ${itemName}.`);
  }
  if (maxAllowedQty > 0 && targetCumulativeQty > maxAllowedQty) {
    throw new Error(`Quantity (${targetCumulativeQty}) exceeds allowed limit (${maxAllowedQty}) for ${itemName}.`);
  }
  const deltaQty = roundInventoryQty(targetCumulativeQty - (alreadyPostedQty || 0));
  if (deltaQty < 0) {
    throw new Error(`Cannot reduce already posted quantity (${alreadyPostedQty}) for ${itemName}.`);
  }
  const remainingQty = maxAllowedQty > 0 ? roundInventoryQty(Math.max(0, maxAllowedQty - targetCumulativeQty)) : 0;
  return {
    deltaQty,
    nextPostedQty: roundInventoryQty(targetCumulativeQty),
    remainingQty,
    isComplete: maxAllowedQty > 0 ? remainingQty <= 0.0001 : true,
  };
}

// ============================================================================
// Transactional Core Operations (Firestore runTransaction, reads before writes)
// ============================================================================

/**
 * 1. RECEIVE STOCK (Goods Receipt / QC Approval / Supplier Return)
 * Only accepted and approved quantities become available inventory; hold/rejected
 * go into qualityHoldQty or rejected tracking until released.
 */
export async function receiveStock(params: {
  actor: EngineActor;
  receipt: GoodsReceiptRecord;
  itemsCatalog: WarehouseItemRecord[];
  warehouses: WarehouseRecord[];
  uoms?: UnitOfMeasureRecord[];
  approveNow: boolean;
  idempotencyKey?: string;
}): Promise<GoodsReceiptRecord> {
  const { actor, receipt, itemsCatalog, warehouses, uoms, approveNow, idempotencyKey } = params;
  assertWarehousePermission(actor, approveNow ? 'approve_goods_receipt' : 'create_goods_receipt', 'Goods Receipt');

  const wh = warehouses.find((w) => w.id === receipt.warehouseId);
  if (!wh) throw new Error('Selected receiving warehouse does not exist.');
  if (!wh.isActive) throw new Error(`Warehouse "${wh.name}" is inactive.`);

  const receiptId = sanitizeWmsId(receipt.id || receipt.receiptNumber, 'GRN');
  const timestamp = nowDisplay();
  const nowMs = Date.now();
  const isSupplierReturn = receipt.receiptType === 'Supplier Return';

  const normalizedReceipt: GoodsReceiptRecord = {
    ...receipt,
    id: receiptId,
    orgId: 'packtec',
    warehouseName: wh.name,
    status: approveNow
      ? isSupplierReturn
        ? 'Supplier Return'
        : receipt.lines.some((l) => l.acceptedQty < l.expectedQty)
        ? 'Partially Received'
        : 'Approved'
      : 'Pending QC',
    qcStatus: approveNow ? (receipt.lines.some((l) => l.rejectedQty > 0) ? 'Partial QC' : 'Approved') : 'Pending QC',
    approvedBy: approveNow ? actor.name : receipt.approvedBy,
    approvedAtDisplay: approveNow ? timestamp : receipt.approvedAtDisplay,
    createdAtMs: receipt.createdAtMs || nowMs,
  };

  if (!approveNow) {
    // Save draft / Pending QC without posting stock movements
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'goodsReceipts', receiptId);
      tx.set(ref, stripUndefinedDeep({ ...normalizedReceipt, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }), { merge: true });
      const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
      tx.set(
        auditRef,
        stripUndefinedDeep({
          id: auditRef.id,
          orgId: 'packtec',
          timestampDisplay: timestamp,
          createdAtMs: nowMs,
          actorName: actor.name,
          actorEmail: actor.email,
          actorRole: actor.permissions.warehouseRole,
          module: 'Warehouse',
          action: 'Save Goods Receipt (Pending QC)',
          entityType: 'GoodsReceipt',
          entityId: receiptId,
          entityNumber: normalizedReceipt.receiptNumber,
          warehouseId: wh.id,
          details: `Saved ${normalizedReceipt.receiptNumber} (${normalizedReceipt.lines.length} lines) pending QC approval.`,
          status: 'Success',
          createdAt: serverTimestamp(),
        })
      );
    });
    return normalizedReceipt;
  }

  // Atomic transaction posting delta accepted qty to InventoryBalances, PaperReels, and Stock Ledger
  let finalReceipt: GoodsReceiptRecord = normalizedReceipt;
  await runTransaction(db, async (tx) => {
    const receiptRef = doc(db, 'goodsReceipts', receiptId);
    const existingReceiptSnap = await tx.get(receiptRef);
    const existingReceiptData = existingReceiptSnap.exists() ? (existingReceiptSnap.data() as GoodsReceiptRecord) : undefined;
    if (existingReceiptData) {
      if (idempotencyKey && existingReceiptData.processedIdempotencyKeys?.includes(idempotencyKey)) {
        finalReceipt = { ...existingReceiptData, id: receiptId };
        return;
      }
      const prevStatus = existingReceiptData.status;
      if (prevStatus === 'Approved' || prevStatus === 'Supplier Return') {
        throw new Error(`Goods Receipt ${normalizedReceipt.receiptNumber} is already posted. Duplicate posting blocked.`);
      }
    }

    // Collect unique item balances to read BEFORE any writes
    const uniqueItemIds = Array.from(new Set(normalizedReceipt.lines.map((l) => l.itemId)));
    const balSnaps = new Map<string, DocumentSnapshot | any>();
    for (const itemId of uniqueItemIds) {
      const balId = makeBalanceDocId(wh.id, itemId);
      const snap = await tx.get(doc(db, 'inventoryBalances', balId));
      balSnaps.set(itemId, snap);
    }

    // Pre-read any existing reels if specified
    const reelKeys: Array<{ line: GoodsReceiptLine; reelIdx: number; reelId: string }> = [];
    normalizedReceipt.lines.forEach((line) => {
      (line.reels || []).forEach((r, idx) => {
        reelKeys.push({ line, reelIdx: idx, reelId: sanitizeWmsId(r.reelNumber, 'REEL') });
      });
    });
    const reelSnaps = new Map<string, any>();
    for (const rk of reelKeys) {
      if (!reelSnaps.has(rk.reelId)) {
        reelSnaps.set(rk.reelId, await tx.get(doc(db, 'paperReels', rk.reelId)));
      }
    }

    // Track cumulative balance per item in memory across multiple lines
    const runningBalances = new Map<string, { onHand: number; reserved: number; hold: number; item: WarehouseItemRecord }>();
    for (const itemId of uniqueItemIds) {
      const item = itemsCatalog.find((i) => i.id === itemId);
      if (!item) throw new Error(`Item ${itemId} not found in Item Master.`);
      const snap = balSnaps.get(itemId);
      const data = snap?.exists() ? snap.data() : null;
      runningBalances.set(itemId, {
        onHand: Number(data?.onHandQty) || 0,
        reserved: Number(data?.reservedQty) || 0,
        hold: Number(data?.qualityHoldQty) || 0,
        item,
      });
    }

    let lastTxId = existingReceiptData ? '' : '';
    const prevLinesMap = new Map<string, any>();
    (existingReceiptData?.lines || []).forEach((pl, pIdx) => {
      prevLinesMap.set(pl.lineId || `idx-${pIdx}`, pl);
    });

    const updatedReceiptLines = [...normalizedReceipt.lines];

    for (let idx = 0; idx < normalizedReceipt.lines.length; idx++) {
      const line = normalizedReceipt.lines[idx];
      const prevLine = prevLinesMap.get(line.lineId || `idx-${idx}`);
      const prevStatusWasPartial = existingReceiptData?.status === 'Partially Received';
      const alreadyPostedAccepted = prevLine
        ? Number(prevLine.postedQty ?? (prevStatusWasPartial ? prevLine.acceptedQty ?? prevLine.receivedQty ?? 0 : 0)) || 0
        : 0;
      const alreadyPostedHold = prevLine && prevStatusWasPartial ? Number(prevLine.holdQty) || 0 : 0;

      if (line.expectedQty > 0 && line.acceptedQty > line.expectedQty) {
        throw new Error(`Accepted qty (${line.acceptedQty}) exceeds expected qty (${line.expectedQty}) for ${line.itemName}.`);
      }
      const deltaAcceptedInput = roundInventoryQty(line.acceptedQty - alreadyPostedAccepted);
      if (deltaAcceptedInput < 0) {
        throw new Error(`Cannot reduce already posted accepted qty (${alreadyPostedAccepted}) for ${line.itemName}.`);
      }
      const deltaHoldInput = roundInventoryQty(Math.max(0, (line.holdQty || 0) - alreadyPostedHold));

      updatedReceiptLines[idx] = {
        ...line,
        postedQty: line.acceptedQty,
        receivedQty: line.acceptedQty,
        remainingQty: roundInventoryQty(Math.max(0, (line.expectedQty || 0) - line.acceptedQty)),
      };

      if (deltaAcceptedInput === 0 && deltaHoldInput === 0) {
        continue;
      }

      const state = runningBalances.get(line.itemId)!;
      const acceptedConverted = convertToBaseUnit(deltaAcceptedInput, line.unit, state.item, uoms);
      const holdConverted = convertToBaseUnit(deltaHoldInput, line.unit, state.item, uoms);
      const deltaQty = acceptedConverted.qty;

      if (deltaQty < 0) throw new Error(`Accepted qty cannot be negative for ${line.itemName}.`);

      if (isSupplierReturn) {
        const available = state.onHand - state.reserved - state.hold;
        if (deltaQty > available) {
          throw new Error(`Cannot return ${deltaQty} ${state.item.baseUnit} of ${line.itemName} to supplier: only ${available} available.`);
        }
        state.onHand = roundInventoryQty(state.onHand - deltaQty);
      } else {
        state.onHand = roundInventoryQty(state.onHand + deltaQty + holdConverted.qty);
        state.hold = roundInventoryQty(state.hold + holdConverted.qty);
      }

      const txId = buildTxId(idempotencyKey ? `${idempotencyKey}-${idx}` : undefined, `L${idx}`);
      lastTxId = txId;
      const txRef = doc(db, 'inventoryTransactions', txId);

      const ledgerEntry: InventoryTransactionRecord = {
        id: txId,
        orgId: 'packtec',
        txNumber: makeDocNumber(isSupplierReturn ? 'SRT' : 'GRN-TX'),
        txType: isSupplierReturn ? 'SUPPLIER_RETURN' : 'GOODS_RECEIPT',
        itemId: line.itemId,
        itemCode: line.itemCode,
        itemName: line.itemName,
        category: line.category,
        warehouseId: wh.id,
        warehouseName: wh.name,
        locationId: line.locationId,
        locationName: line.locationName,
        qtyIn: isSupplierReturn ? 0 : roundInventoryQty(deltaQty + holdConverted.qty),
        qtyOut: isSupplierReturn ? deltaQty : 0,
        balanceAfter: state.onHand,
        unit: state.item.baseUnit,
        originalQty: deltaAcceptedInput,
        originalUnit: line.unit,
        unitCost: line.unitCost || state.item.unitCost,
        totalValue: roundInventoryQty((line.unitCost || state.item.unitCost || 0) * deltaQty),
        batchNumber: line.batchNumber,
        refDocType: isSupplierReturn ? 'SupplierReturn' : 'GoodsReceipt',
        refDocId: receiptId,
        refDocNumber: normalizedReceipt.receiptNumber,
        jobOrderNumber: normalizedReceipt.jobOrderNumber,
        salesOrderId: normalizedReceipt.salesOrderId,
        sourceModule: normalizedReceipt.purchaseOrderNumber ? 'Procurement' : 'Warehouse',
        idempotencyKey: idempotencyKey ? `${idempotencyKey}-${idx}` : undefined,
        notes: line.notes || normalizedReceipt.notes,
        createdBy: normalizedReceipt.createdBy,
        approvedBy: actor.name,
        timestampDisplay: timestamp,
        createdAtMs: nowMs + idx,
      };
      tx.set(txRef, stripUndefinedDeep({ ...ledgerEntry, createdAt: serverTimestamp() }));

      // Create Paper Reels if provided and not supplier return
      if (!isSupplierReturn && line.reels && line.reels.length > 0) {
        line.reels.forEach((reelInput) => {
          const reelId = sanitizeWmsId(reelInput.reelNumber, 'REEL');
          const existingReelSnap = reelSnaps.get(reelId);
          if (existingReelSnap?.exists()) {
            if (existingReceiptData && existingReelSnap.data()?.lastReceiptId === receiptId) {
              return;
            }
            throw new Error(`Paper Reel ID "${reelInput.reelNumber}" already exists in warehouse.`);
          }
          const movement: PaperReelMovementEntry = {
            id: `RM-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
            timestampDisplay: timestamp,
            txType: 'GOODS_RECEIPT',
            deltaKg: reelInput.netWeightKg,
            remainingAfterKg: reelInput.netWeightKg,
            refDocNumber: normalizedReceipt.receiptNumber,
            jobOrderNumber: normalizedReceipt.jobOrderNumber,
            salesOrderId: normalizedReceipt.salesOrderId,
            warehouseId: wh.id,
            user: actor.name,
            notes: `Received via ${normalizedReceipt.receiptNumber}`,
          };
          const reelDoc: PaperReelRecord = {
            id: reelId,
            orgId: 'packtec',
            reelNumber: reelInput.reelNumber,
            barcode: reelInput.barcode || reelInput.reelNumber,
            itemId: state.item.id,
            itemCode: state.item.itemCode,
            itemName: state.item.name,
            paperType: reelInput.paperType || state.item.paperType || 'Kraft Paper',
            gsm: reelInput.gsm || state.item.gsm || 0,
            widthCm: reelInput.widthCm || state.item.widthCm || 0,
            color: reelInput.color || state.item.color || 'Brown',
            grade: reelInput.grade || state.item.grade || state.item.paperQuality || 'Standard',
            supplier: normalizedReceipt.supplierName || state.item.supplierName || '-',
            batchNumber: reelInput.batchNumber || line.batchNumber || makeDocNumber('BATCH'),
            originalWeightKg: reelInput.netWeightKg,
            grossWeightKg: reelInput.grossWeightKg || reelInput.netWeightKg,
            remainingWeightKg: reelInput.netWeightKg,
            consumedWeightKg: 0,
            reservedWeightKg: 0,
            warehouseId: wh.id,
            warehouseName: wh.name,
            locationId: reelInput.locationId || line.locationId,
            locationName: line.locationName,
            mfgDate: reelInput.mfgDate || line.mfgDate,
            receivingDate: normalizedReceipt.receivedDate,
            status: 'Available',
            lastReceiptId: receiptId,
            movementHistory: [movement],
            createdAtMs: nowMs,
          };
          tx.set(doc(db, 'paperReels', reelId), stripUndefinedDeep({ ...reelDoc, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
        });
      }
    }

    finalReceipt = {
      ...normalizedReceipt,
      lines: updatedReceiptLines,
      status: isSupplierReturn
        ? 'Supplier Return'
        : updatedReceiptLines.some((l) => (l.acceptedQty || 0) < (l.expectedQty || 0))
        ? 'Partially Received'
        : 'Approved',
      processedIdempotencyKeys: idempotencyKey
        ? Array.from(new Set([...(existingReceiptData?.processedIdempotencyKeys || []), idempotencyKey])).slice(-20)
        : existingReceiptData?.processedIdempotencyKeys,
    };

    // Write updated inventory balances
    for (const [itemId, state] of runningBalances.entries()) {
      const balId = makeBalanceDocId(wh.id, itemId);
      const available = roundInventoryQty(Math.max(0, state.onHand - state.reserved - state.hold));
      const balDoc: InventoryBalanceRecord = {
        id: balId,
        orgId: 'packtec',
        warehouseId: wh.id,
        warehouseCode: wh.code,
        warehouseName: wh.name,
        itemId: state.item.id,
        itemCode: state.item.itemCode,
        itemName: state.item.name,
        category: state.item.category,
        baseUnit: state.item.baseUnit,
        onHandQty: state.onHand,
        reservedQty: state.reserved,
        qualityHoldQty: state.hold,
        availableQty: available,
        unitCost: state.item.unitCost,
        totalValue: roundInventoryQty(state.onHand * (state.item.unitCost || 0)),
        reorderLevel: state.item.reorderLevel,
        minStockLevel: state.item.minStockLevel,
        lastTxId: lastTxId || undefined,
        lastTxAtDisplay: timestamp,
      };
      tx.set(doc(db, 'inventoryBalances', balId), stripUndefinedDeep({ ...balDoc, updatedAt: serverTimestamp(), createdAt: serverTimestamp() }), { merge: true });
    }

    tx.set(receiptRef, stripUndefinedDeep({ ...finalReceipt, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }), { merge: true });

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.warehouseRole,
        module: 'Warehouse',
        action: isSupplierReturn ? 'Post Supplier Return' : 'Approve & Post Goods Receipt',
        entityType: 'GoodsReceipt',
        entityId: receiptId,
        entityNumber: finalReceipt.receiptNumber,
        jobOrderNumber: finalReceipt.jobOrderNumber,
        salesOrderId: finalReceipt.salesOrderId,
        warehouseId: wh.id,
        details: `Posted ${finalReceipt.receiptNumber} (${finalReceipt.lines.length} lines, status: ${finalReceipt.status}) in ${wh.name}.`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });

  return finalReceipt;
}

/**
 * 2. RESERVE / RELEASE STOCK
 * Reserves available inventory against Sales Order / Manufacturing Order.
 * Available = On Hand - Reserved - Quality Hold.
 */
export async function reserveStock(params: {
  actor: EngineActor;
  salesOrderId: string;
  manufacturingOrderId?: string;
  item: WarehouseItemRecord;
  warehouse: WarehouseRecord;
  qty: number;
  unit: UomCode;
  reel?: PaperReelRecord;
  notes?: string;
  idempotencyKey?: string;
}): Promise<MaterialReservationRecord> {
  const { actor, salesOrderId, manufacturingOrderId, item, warehouse, qty, unit, reel, notes } = params;
  assertWarehousePermission(actor, 'create_material_issue', 'Reserve Material');

  const normalized = convertToBaseUnit(qty, unit, item, undefined, reel?.remainingWeightKg);
  if (normalized.qty <= 0) throw new Error('Reservation quantity must be greater than zero.');

  const nowMs = Date.now();
  const timestamp = nowDisplay();
  const resId = sanitizeWmsId(`RES-${salesOrderId}-${item.id}-${nowMs}`, 'RES');
  const reservation: MaterialReservationRecord = {
    id: resId,
    orgId: 'packtec',
    reservationNumber: makeDocNumber('RES'),
    salesOrderId,
    manufacturingOrderId,
    itemId: item.id,
    itemCode: item.itemCode,
    itemName: item.name,
    category: item.category,
    warehouseId: warehouse.id,
    warehouseName: warehouse.name,
    reelId: reel?.id,
    reelNumber: reel?.reelNumber,
    reservedQty: normalized.qty,
    issuedQty: 0,
    remainingReservedQty: normalized.qty,
    unit: item.baseUnit,
    status: 'Active',
    createdBy: actor.name,
    createdAtDisplay: timestamp,
    createdAtMs: nowMs,
    notes,
  };

  await runTransaction(db, async (tx) => {
    const balId = makeBalanceDocId(warehouse.id, item.id);
    const balRef = doc(db, 'inventoryBalances', balId);
    const balSnap = await tx.get(balRef);
    const reelRef = reel ? doc(db, 'paperReels', reel.id) : null;
    const reelSnap = reelRef ? await tx.get(reelRef) : null;

    if (!balSnap.exists()) {
      throw new Error(`No inventory balance found for ${item.name} in ${warehouse.name}.`);
    }
    const balData = balSnap.data();
    const onHand = Number(balData.onHandQty) || 0;
    const prevReserved = Number(balData.reservedQty) || 0;
    const hold = Number(balData.qualityHoldQty) || 0;
    const available = roundInventoryQty(onHand - prevReserved - hold);

    if (normalized.qty > available) {
      throw new Error(
        `Insufficient available stock for ${item.name} in ${warehouse.name}. Requested ${normalized.qty} ${item.baseUnit}, Available ${available} ${item.baseUnit}.`
      );
    }

    if (reelRef && reelSnap?.exists()) {
      const rData = reelSnap.data();
      const reelAvail = (Number(rData.remainingWeightKg) || 0) - (Number(rData.reservedWeightKg) || 0);
      if (normalized.qty > reelAvail) {
        throw new Error(`Reel ${rData.reelNumber} only has ${reelAvail} kg unreserved remaining weight.`);
      }
      const nextReelReserved = roundInventoryQty((Number(rData.reservedWeightKg) || 0) + normalized.qty);
      tx.update(
        reelRef,
        stripUndefinedDeep({
          reservedWeightKg: nextReelReserved,
          status: nextReelReserved >= (Number(rData.remainingWeightKg) || 0) ? 'Reserved' : rData.status,
          reservedForSoId: salesOrderId,
          reservedForMoId: manufacturingOrderId,
          updatedAt: serverTimestamp(),
        })
      );
    }

    const nextReserved = roundInventoryQty(prevReserved + normalized.qty);
    const nextAvailable = roundInventoryQty(Math.max(0, onHand - nextReserved - hold));
    tx.update(
      balRef,
      stripUndefinedDeep({
        reservedQty: nextReserved,
        availableQty: nextAvailable,
        updatedAt: serverTimestamp(),
      })
    );

    tx.set(doc(db, 'materialReservations', resId), stripUndefinedDeep({ ...reservation, createdAt: serverTimestamp() }));

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.warehouseRole,
        module: 'MRP',
        action: 'Reserve Stock',
        entityType: 'MaterialReservation',
        entityId: resId,
        entityNumber: reservation.reservationNumber,
        salesOrderId,
        manufacturingOrderId,
        warehouseId: warehouse.id,
        details: `Reserved ${normalized.qty} ${item.baseUnit} of ${item.name} for SO ${salesOrderId}.`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });

  return reservation;
}

export async function releaseReservation(params: {
  actor: EngineActor;
  reservation: MaterialReservationRecord;
  reason?: string;
}): Promise<void> {
  const { actor, reservation, reason } = params;
  assertWarehousePermission(actor, 'create_material_issue', 'Release Reservation');
  if (reservation.status === 'Released' || reservation.status === 'Fulfilled') return;

  const nowMs = Date.now();
  const timestamp = nowDisplay();

  await runTransaction(db, async (tx) => {
    const resRef = doc(db, 'materialReservations', reservation.id);
    const balRef = doc(db, 'inventoryBalances', makeBalanceDocId(reservation.warehouseId, reservation.itemId));
    const reelRef = reservation.reelId ? doc(db, 'paperReels', reservation.reelId) : null;

    const [resSnap, balSnap, reelSnap] = await Promise.all([
      tx.get(resRef),
      tx.get(balRef),
      reelRef ? tx.get(reelRef) : Promise.resolve(null),
    ]);

    if (!resSnap.exists()) throw new Error('Reservation record not found.');
    const curRes = resSnap.data();
    const toRelease = Number(curRes.remainingReservedQty) || 0;

    if (balSnap.exists() && toRelease > 0) {
      const b = balSnap.data();
      const onHand = Number(b.onHandQty) || 0;
      const hold = Number(b.qualityHoldQty) || 0;
      const nextReserved = roundInventoryQty(Math.max(0, (Number(b.reservedQty) || 0) - toRelease));
      const nextAvail = roundInventoryQty(Math.max(0, onHand - nextReserved - hold));
      tx.update(balRef, { reservedQty: nextReserved, availableQty: nextAvail, updatedAt: serverTimestamp() });
    }

    if (reelRef && reelSnap?.exists() && toRelease > 0) {
      const r = reelSnap.data();
      const nextReelReserved = roundInventoryQty(Math.max(0, (Number(r.reservedWeightKg) || 0) - toRelease));
      const nextStatus =
        r.status === 'Reserved'
          ? Number(r.consumedWeightKg) > 0
            ? 'Partially Consumed'
            : 'Available'
          : r.status;
      tx.update(reelRef, { reservedWeightKg: nextReelReserved, status: nextStatus, updatedAt: serverTimestamp() });
    }

    tx.update(
      resRef,
      stripUndefinedDeep({
        remainingReservedQty: 0,
        status: 'Released',
        releasedBy: actor.name,
        releasedAtDisplay: timestamp,
        notes: reason || reservation.notes,
        updatedAt: serverTimestamp(),
      })
    );

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.warehouseRole,
        module: 'Warehouse',
        action: 'Release Reservation',
        entityType: 'MaterialReservation',
        entityId: reservation.id,
        entityNumber: reservation.reservationNumber,
        salesOrderId: reservation.salesOrderId,
        warehouseId: reservation.warehouseId,
        details: `Released ${toRelease} ${reservation.unit} of ${reservation.itemName} (${reason || 'Manual release'}).`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });
}

/**
 * 3. ISSUE STOCK (Material Issue to Manufacturing Order / Sales Order)
 * Never deducts on MO creation; only on approved/posted Material Issue.
 * Partial consumption of a paper reel reduces remainingWeightKg under the SAME Reel ID.
 */
export async function issueStock(params: {
  actor: EngineActor;
  issue: MaterialIssueRecord;
  itemsCatalog: WarehouseItemRecord[];
  warehouses: WarehouseRecord[];
  approveNow: boolean;
  createWipEntry?: boolean;
  idempotencyKey?: string;
  qualityHolds?: QualityHoldRecord[];
}): Promise<MaterialIssueRecord> {
  const { actor, issue, itemsCatalog, warehouses, approveNow, createWipEntry = true, idempotencyKey, qualityHolds = [] } = params;
  assertWarehousePermission(actor, approveNow ? 'approve_material_issue' : 'create_material_issue', 'Material Issue');

  const issueId = sanitizeWmsId(issue.id || issue.issueNumber, 'ISS');
  const nowMs = Date.now();
  const timestamp = nowDisplay();

  const normalizedIssue: MaterialIssueRecord = {
    ...issue,
    id: issueId,
    orgId: 'packtec',
    status: approveNow
      ? issue.lines.some((l) => l.issuedQty < l.requestedQty)
        ? 'Partially Issued'
        : 'Issued'
      : 'Pending Approval',
    approvedBy: approveNow ? actor.name : issue.approvedBy,
    approvedAtDisplay: approveNow ? timestamp : issue.approvedAtDisplay,
    createdAtMs: issue.createdAtMs || nowMs,
  };

  if (!approveNow) {
    await runTransaction(db, async (tx) => {
      tx.set(
        doc(db, 'materialIssues', issueId),
        stripUndefinedDeep({ ...normalizedIssue, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }),
        { merge: true }
      );
      const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
      tx.set(
        auditRef,
        stripUndefinedDeep({
          id: auditRef.id,
          orgId: 'packtec',
          timestampDisplay: timestamp,
          createdAtMs: nowMs,
          actorName: actor.name,
          actorEmail: actor.email,
          actorRole: actor.permissions.warehouseRole,
          module: 'Warehouse',
          action: 'Create Material Issue Request',
          entityType: 'MaterialIssue',
          entityId: issueId,
          entityNumber: normalizedIssue.issueNumber,
          salesOrderId: normalizedIssue.salesOrderId,
          manufacturingOrderId: normalizedIssue.manufacturingOrderId,
          details: `Created issue request ${normalizedIssue.issueNumber} for MO ${normalizedIssue.manufacturingOrderId}.`,
          status: 'Success',
          createdAt: serverTimestamp(),
        })
      );
    });
    return normalizedIssue;
  }

  let finalIssue: MaterialIssueRecord = normalizedIssue;
  await runTransaction(db, async (tx) => {
    const issueRef = doc(db, 'materialIssues', issueId);
    const existingIssueSnap = await tx.get(issueRef);
    const existingIssueData = existingIssueSnap.exists() ? (existingIssueSnap.data() as MaterialIssueRecord) : undefined;
    if (existingIssueData) {
      if (idempotencyKey && existingIssueData.processedIdempotencyKeys?.includes(idempotencyKey)) {
        finalIssue = { ...existingIssueData, id: issueId };
        return;
      }
      if (existingIssueData.status === 'Issued') {
        throw new Error(`Material Issue ${normalizedIssue.issueNumber} is already issued. Duplicate issue blocked.`);
      }
    }

    // All reads BEFORE writes
    const balIds = Array.from(new Set(normalizedIssue.lines.map((l) => makeBalanceDocId(l.warehouseId, l.itemId))));
    const balSnaps = new Map<string, any>();
    for (const bId of balIds) {
      balSnaps.set(bId, await tx.get(doc(db, 'inventoryBalances', bId)));
    }

    const reelIds = Array.from(new Set(normalizedIssue.lines.map((l) => l.reelId).filter(Boolean) as string[]));
    const reelSnaps = new Map<string, any>();
    for (const rId of reelIds) {
      reelSnaps.set(rId, await tx.get(doc(db, 'paperReels', rId)));
    }

    const resIds = Array.from(new Set(normalizedIssue.lines.map((l) => l.reservationId).filter(Boolean) as string[]));
    const resSnaps = new Map<string, any>();
    for (const resId of resIds) {
      resSnaps.set(resId, await tx.get(doc(db, 'materialReservations', resId)));
    }

    // Mutable in-memory trackers
    const balState = new Map<
      string,
      { onHand: number; reserved: number; hold: number; warehouseId: string; item: WarehouseItemRecord; wh?: WarehouseRecord }
    >();
    for (const line of normalizedIssue.lines) {
      const bId = makeBalanceDocId(line.warehouseId, line.itemId);
      if (!balState.has(bId)) {
        const snap = balSnaps.get(bId);
        if (!snap?.exists()) {
          throw new Error(`No inventory balance for "${line.itemName}" in selected warehouse.`);
        }
        const item = itemsCatalog.find((i) => i.id === line.itemId);
        if (!item) throw new Error(`Item ${line.itemCode} not found in Item Master.`);
        const wh = warehouses.find((w) => w.id === line.warehouseId);
        const d = snap.data();
        balState.set(bId, {
          onHand: Number(d.onHandQty) || 0,
          reserved: Number(d.reservedQty) || 0,
          hold: Number(d.qualityHoldQty) || 0,
          warehouseId: line.warehouseId,
          item,
          wh,
        });
      }
    }

    const reelState = new Map<string, PaperReelRecord>();
    for (const rId of reelIds) {
      const snap = reelSnaps.get(rId);
      if (!snap?.exists()) throw new Error(`Paper Reel "${rId}" does not exist.`);
      reelState.set(rId, { ...(snap.data() as PaperReelRecord), id: rId });
    }

    const resState = new Map<string, MaterialReservationRecord>();
    for (const resId of resIds) {
      const snap = resSnaps.get(resId);
      if (snap?.exists()) {
        resState.set(resId, { ...(snap.data() as MaterialReservationRecord), id: resId });
      }
    }

    let lastTxId = '';
    const prevIssueLinesMap = new Map<string, any>();
    (existingIssueData?.lines || []).forEach((pl, pIdx) => {
      prevIssueLinesMap.set(pl.lineId || `idx-${pIdx}`, pl);
    });
    const updatedIssueLines = [...normalizedIssue.lines];

    for (let idx = 0; idx < normalizedIssue.lines.length; idx++) {
      const line = normalizedIssue.lines[idx];
      const prevLine = prevIssueLinesMap.get(line.lineId || `idx-${idx}`);
      const prevWasPartial = existingIssueData?.status === 'Partially Issued';
      const alreadyPostedIssued = prevLine
        ? Number(prevLine.postedQty ?? (prevWasPartial ? prevLine.issuedQty : 0)) || 0
        : 0;

      if (line.requestedQty > 0 && line.issuedQty > line.requestedQty) {
        throw new Error(`Issued qty (${line.issuedQty}) exceeds requested qty (${line.requestedQty}) for ${line.itemName}.`);
      }

      const deltaIssuedInput = roundInventoryQty(line.issuedQty - alreadyPostedIssued);
      if (deltaIssuedInput < 0) {
        throw new Error(`Cannot reduce already posted issued qty (${alreadyPostedIssued}) for ${line.itemName}.`);
      }

      updatedIssueLines[idx] = {
        ...line,
        postedQty: line.issuedQty,
        remainingQty: roundInventoryQty(Math.max(0, (line.requestedQty || 0) - line.issuedQty)),
      };

      if (deltaIssuedInput === 0) {
        if (alreadyPostedIssued === 0 && line.issuedQty <= 0) {
          throw new Error(`Issued qty must be > 0 for ${line.itemName}.`);
        }
        continue;
      }

      const bId = makeBalanceDocId(line.warehouseId, line.itemId);
      const b = balState.get(bId)!;
      const issueQty = convertToBaseUnit(deltaIssuedInput, line.unit, b.item).qty;
      if (issueQty <= 0) throw new Error(`Issued qty must be > 0 for ${line.itemName}.`);

      // If linked to reservation, consume reservation first so reserved stock is allowed
      let consumedFromReservation = 0;
      if (line.reservationId && resState.has(line.reservationId)) {
        const r = resState.get(line.reservationId)!;
        consumedFromReservation = Math.min(issueQty, Number(r.remainingReservedQty) || 0);
        r.issuedQty = roundInventoryQty((Number(r.issuedQty) || 0) + consumedFromReservation);
        r.remainingReservedQty = roundInventoryQty(Math.max(0, (Number(r.remainingReservedQty) || 0) - consumedFromReservation));
        r.status = r.remainingReservedQty === 0 ? 'Fulfilled' : 'Partially Issued';
        b.reserved = roundInventoryQty(Math.max(0, b.reserved - consumedFromReservation));
      }

      const maxIssuable = roundInventoryQty(b.onHand - b.reserved - b.hold);
      if (issueQty > maxIssuable) {
        throw new Error(
          `Negative stock prevented for "${line.itemName}": issuing ${issueQty} ${b.item.baseUnit} exceeds allowable unheld stock (${maxIssuable} ${b.item.baseUnit}).`
        );
      }

      b.onHand = roundInventoryQty(b.onHand - issueQty);

      // Update Paper Reel weight in place (same Reel ID) & enforce Quality Control Quarantine Gate
      if (line.reelId && reelState.has(line.reelId)) {
        const reel = reelState.get(line.reelId)!;
        if (reel.status === 'Quarantined' || reel.status === 'Damaged') {
          throw new Error(
            `Quality Control Gate Blocked: Paper Reel ${reel.reelNumber} is "${reel.status}" and cannot be issued to production.`
          );
        }
        const activeReelHold = qualityHolds.find(
          (h) =>
            (h.status === 'Active' || h.status === 'Partially Released') &&
            h.reelId === reel.id
        );
        if (activeReelHold) {
          throw new Error(
            `Quality Control Gate Blocked: Paper Reel ${reel.reelNumber} is under Quality Hold (${activeReelHold.holdNumber}).`
          );
        }
        if (issueQty > reel.remainingWeightKg) {
          throw new Error(
            `Reel ${reel.reelNumber} only has ${reel.remainingWeightKg} kg remaining; cannot issue ${issueQty} kg.`
          );
        }
        reel.remainingWeightKg = roundInventoryQty(reel.remainingWeightKg - issueQty);
        reel.consumedWeightKg = roundInventoryQty((reel.consumedWeightKg || 0) + issueQty);
        if (consumedFromReservation > 0) {
          reel.reservedWeightKg = roundInventoryQty(Math.max(0, (reel.reservedWeightKg || 0) - consumedFromReservation));
        }
        reel.status = reel.remainingWeightKg <= 0.001 ? 'Consumed' : 'Partially Consumed';
        const mov: PaperReelMovementEntry = {
          id: `RM-${nowMs}-${idx}`,
          timestampDisplay: timestamp,
          txType: 'MATERIAL_ISSUE',
          deltaKg: -issueQty,
          remainingAfterKg: reel.remainingWeightKg,
          refDocNumber: normalizedIssue.issueNumber,
          jobOrderNumber: normalizedIssue.jobOrderNumber,
          manufacturingOrderId: normalizedIssue.manufacturingOrderId,
          salesOrderId: normalizedIssue.salesOrderId,
          warehouseId: line.warehouseId,
          user: actor.name,
          notes: `Issued to MO ${normalizedIssue.manufacturingOrderId}`,
        };
        reel.movementHistory = [...(reel.movementHistory || []).slice(-49), mov];
      }

      const txId = buildTxId(idempotencyKey ? `${idempotencyKey}-${idx}` : undefined, `ISS-${idx}`);
      lastTxId = txId;
      const ledgerEntry: InventoryTransactionRecord = {
        id: txId,
        orgId: 'packtec',
        txNumber: makeDocNumber('ISS-TX'),
        txType: 'MATERIAL_ISSUE',
        itemId: line.itemId,
        itemCode: line.itemCode,
        itemName: line.itemName,
        category: line.category,
        warehouseId: line.warehouseId,
        warehouseName: b.wh?.name || line.warehouseName,
        locationId: line.locationId,
        locationName: line.locationName,
        qtyIn: 0,
        qtyOut: issueQty,
        balanceAfter: b.onHand,
        unit: b.item.baseUnit,
        originalQty: deltaIssuedInput,
        originalUnit: line.unit,
        unitCost: b.item.unitCost,
        totalValue: roundInventoryQty(issueQty * (b.item.unitCost || 0)),
        batchNumber: line.batchNumber,
        reelId: line.reelId,
        reelNumber: line.reelNumber,
        refDocType: 'MaterialIssue',
        refDocId: issueId,
        refDocNumber: normalizedIssue.issueNumber,
        jobOrderNumber: normalizedIssue.jobOrderNumber,
        salesOrderId: normalizedIssue.salesOrderId,
        manufacturingOrderId: normalizedIssue.manufacturingOrderId,
        sourceModule: 'Manufacturing',
        idempotencyKey: idempotencyKey ? `${idempotencyKey}-${idx}` : undefined,
        notes: line.notes || normalizedIssue.notes,
        createdBy: normalizedIssue.createdBy,
        approvedBy: actor.name,
        timestampDisplay: timestamp,
        createdAtMs: nowMs + idx,
      };
      tx.set(doc(db, 'inventoryTransactions', txId), stripUndefinedDeep({ ...ledgerEntry, createdAt: serverTimestamp() }));

      if (createWipEntry && normalizedIssue.manufacturingOrderId) {
        const wipId = sanitizeWmsId(`WIP-${normalizedIssue.manufacturingOrderId}-${issueId}-${idx}-${nowMs}`, 'WIP');
        const wipDoc: WipInventoryRecord = {
          id: wipId,
          orgId: 'packtec',
          wipNumber: makeDocNumber('WIP'),
          jobOrderNumber: normalizedIssue.jobOrderNumber,
          manufacturingOrderId: normalizedIssue.manufacturingOrderId,
          salesOrderId: normalizedIssue.salesOrderId,
          itemId: line.itemId,
          itemCode: line.itemCode,
          itemName: line.itemName,
          stage: normalizedIssue.targetWipStage || 'Raw Material Issued',
          machineName: normalizedIssue.machineName,
          batchNumber: line.batchNumber,
          reelId: line.reelId,
          reelNumber: line.reelNumber,
          quantity: issueQty,
          unit: b.item.baseUnit,
          wasteQty: 0,
          warehouseId: line.warehouseId,
          operatorName: actor.name,
          stageDate: normalizedIssue.issueDate,
          notes: `Issued via ${normalizedIssue.issueNumber}`,
          updatedAtMs: nowMs + idx,
        };
        tx.set(doc(db, 'wipInventory', wipId), stripUndefinedDeep({ ...wipDoc, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      }
    }

    finalIssue = {
      ...normalizedIssue,
      lines: updatedIssueLines,
      status: updatedIssueLines.some((l) => (l.issuedQty || 0) < (l.requestedQty || 0)) ? 'Partially Issued' : 'Issued',
      processedIdempotencyKeys: idempotencyKey
        ? Array.from(new Set([...(existingIssueData?.processedIdempotencyKeys || []), idempotencyKey])).slice(-20)
        : existingIssueData?.processedIdempotencyKeys,
    };

    // Flush updated balances, reels, reservations
    for (const [bId, b] of balState.entries()) {
      const available = roundInventoryQty(Math.max(0, b.onHand - b.reserved - b.hold));
      tx.update(
        doc(db, 'inventoryBalances', bId),
        stripUndefinedDeep({
          onHandQty: b.onHand,
          reservedQty: b.reserved,
          availableQty: available,
          totalValue: roundInventoryQty(b.onHand * (b.item.unitCost || 0)),
          lastTxId: lastTxId || undefined,
          lastTxAtDisplay: timestamp,
          updatedAt: serverTimestamp(),
        })
      );
    }

    for (const [rId, reel] of reelState.entries()) {
      tx.update(
        doc(db, 'paperReels', rId),
        stripUndefinedDeep({
          remainingWeightKg: reel.remainingWeightKg,
          consumedWeightKg: reel.consumedWeightKg,
          reservedWeightKg: reel.reservedWeightKg,
          status: reel.status,
          movementHistory: reel.movementHistory,
          updatedAt: serverTimestamp(),
        })
      );
    }

    for (const [resId, res] of resState.entries()) {
      tx.update(
        doc(db, 'materialReservations', resId),
        stripUndefinedDeep({
          issuedQty: res.issuedQty,
          remainingReservedQty: res.remainingReservedQty,
          status: res.status,
          updatedAt: serverTimestamp(),
        })
      );
    }

    tx.set(issueRef, stripUndefinedDeep({ ...finalIssue, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }), { merge: true });

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.warehouseRole,
        module: 'Manufacturing',
        action: 'Approve & Issue Material',
        entityType: 'MaterialIssue',
        entityId: issueId,
        entityNumber: finalIssue.issueNumber,
        jobOrderNumber: finalIssue.jobOrderNumber,
        salesOrderId: finalIssue.salesOrderId,
        manufacturingOrderId: finalIssue.manufacturingOrderId,
        details: `Issued ${finalIssue.lines.length} line(s) (${finalIssue.status}) to MO ${finalIssue.manufacturingOrderId}.`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });

  return finalIssue;
}

/**
 * 4. RETURN STOCK (Material Return from Manufacturing back to Warehouse)
 * Restores inventory balance and Paper Reel remaining weight under same Reel ID.
 */
export async function returnStock(params: {
  actor: EngineActor;
  materialReturn: MaterialReturnRecord;
  itemsCatalog: WarehouseItemRecord[];
  warehouse: WarehouseRecord;
  approveNow: boolean;
}): Promise<MaterialReturnRecord> {
  const { actor, materialReturn, itemsCatalog, warehouse, approveNow } = params;
  assertWarehousePermission(actor, 'create_material_return', 'Material Return');

  const retId = sanitizeWmsId(materialReturn.id || materialReturn.returnNumber, 'RET');
  const nowMs = Date.now();
  const timestamp = nowDisplay();

  const normalizedReturn: MaterialReturnRecord = {
    ...materialReturn,
    id: retId,
    orgId: 'packtec',
    destinationWarehouseName: warehouse.name,
    status: approveNow ? 'Approved' : 'Pending Approval',
    approvedBy: approveNow ? actor.name : undefined,
    approvedAtDisplay: approveNow ? timestamp : undefined,
    createdAtMs: materialReturn.createdAtMs || nowMs,
  };

  if (!approveNow) {
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'materialReturns', retId), stripUndefinedDeep({ ...normalizedReturn, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }), { merge: true });
    });
    return normalizedReturn;
  }

  await runTransaction(db, async (tx) => {
    const retRef = doc(db, 'materialReturns', retId);
    const existingSnap = await tx.get(retRef);
    if (existingSnap.exists() && existingSnap.data()?.status === 'Approved') {
      throw new Error(`Material Return ${normalizedReturn.returnNumber} already posted.`);
    }

    const itemIds = Array.from(new Set(normalizedReturn.lines.map((l) => l.itemId)));
    const balSnaps = new Map<string, any>();
    for (const itemId of itemIds) {
      balSnaps.set(itemId, await tx.get(doc(db, 'inventoryBalances', makeBalanceDocId(warehouse.id, itemId))));
    }

    const reelIds = Array.from(new Set(normalizedReturn.lines.map((l) => l.reelId).filter(Boolean) as string[]));
    const reelSnaps = new Map<string, any>();
    for (const rId of reelIds) {
      reelSnaps.set(rId, await tx.get(doc(db, 'paperReels', rId)));
    }

    const balState = new Map<string, { onHand: number; reserved: number; hold: number; item: WarehouseItemRecord }>();
    for (const itemId of itemIds) {
      const item = itemsCatalog.find((i) => i.id === itemId);
      if (!item) throw new Error(`Item ${itemId} not found in Item Master.`);
      const snap = balSnaps.get(itemId);
      const d = snap?.exists() ? snap.data() : null;
      balState.set(itemId, {
        onHand: Number(d?.onHandQty) || 0,
        reserved: Number(d?.reservedQty) || 0,
        hold: Number(d?.qualityHoldQty) || 0,
        item,
      });
    }

    let lastTxId = '';

    for (let idx = 0; idx < normalizedReturn.lines.length; idx++) {
      const line = normalizedReturn.lines[idx];
      const b = balState.get(line.itemId)!;
      const retQty = convertToBaseUnit(line.returnedQty, line.unit, b.item).qty;
      if (retQty <= 0) throw new Error(`Returned qty must be > 0 for ${line.itemName}.`);

      b.onHand = roundInventoryQty(b.onHand + retQty);
      if (line.condition !== 'Good') {
        b.hold = roundInventoryQty(b.hold + retQty);
      }

      if (line.reelId && reelSnaps.get(line.reelId)?.exists()) {
        const reel = reelSnaps.get(line.reelId).data() as PaperReelRecord;
        const nextRem = roundInventoryQty((reel.remainingWeightKg || 0) + retQty);
        const nextConsumed = roundInventoryQty(Math.max(0, (reel.consumedWeightKg || 0) - retQty));
        const nextStatus =
          line.condition === 'Damaged'
            ? 'Damaged'
            : line.condition === 'Quarantined'
            ? 'Quarantined'
            : nextConsumed > 0
            ? 'Partially Consumed'
            : 'Available';
        const mov: PaperReelMovementEntry = {
          id: `RM-${nowMs}-${idx}`,
          timestampDisplay: timestamp,
          txType: 'MATERIAL_RETURN',
          deltaKg: retQty,
          remainingAfterKg: nextRem,
          refDocNumber: normalizedReturn.returnNumber,
          manufacturingOrderId: normalizedReturn.manufacturingOrderId,
          salesOrderId: normalizedReturn.salesOrderId,
          warehouseId: warehouse.id,
          user: actor.name,
          notes: `Returned (${line.condition}) from MO ${normalizedReturn.manufacturingOrderId}`,
        };
        tx.update(
          doc(db, 'paperReels', line.reelId),
          stripUndefinedDeep({
            remainingWeightKg: nextRem,
            consumedWeightKg: nextConsumed,
            warehouseId: warehouse.id,
            warehouseName: warehouse.name,
            locationId: line.destinationLocationId || reel.locationId,
            status: nextStatus,
            movementHistory: [...(reel.movementHistory || []).slice(-49), mov],
            updatedAt: serverTimestamp(),
          })
        );
      }

      const txId = buildTxId(undefined, `RET-${idx}`);
      lastTxId = txId;
      const ledgerEntry: InventoryTransactionRecord = {
        id: txId,
        orgId: 'packtec',
        txNumber: makeDocNumber('RET-TX'),
        txType: 'MATERIAL_RETURN',
        itemId: line.itemId,
        itemCode: line.itemCode,
        itemName: line.itemName,
        category: line.category,
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        locationId: line.destinationLocationId,
        qtyIn: retQty,
        qtyOut: 0,
        balanceAfter: b.onHand,
        unit: b.item.baseUnit,
        originalQty: line.returnedQty,
        originalUnit: line.unit,
        unitCost: b.item.unitCost,
        totalValue: roundInventoryQty(retQty * (b.item.unitCost || 0)),
        batchNumber: line.batchNumber,
        reelId: line.reelId,
        reelNumber: line.reelNumber,
        refDocType: 'MaterialReturn',
        refDocId: retId,
        refDocNumber: normalizedReturn.returnNumber,
        salesOrderId: normalizedReturn.salesOrderId,
        manufacturingOrderId: normalizedReturn.manufacturingOrderId,
        sourceModule: 'Manufacturing',
        notes: `${line.condition} return · Ref Issue ${normalizedReturn.originalIssueNumber}`,
        createdBy: normalizedReturn.createdBy,
        approvedBy: actor.name,
        timestampDisplay: timestamp,
        createdAtMs: nowMs + idx,
      };
      tx.set(doc(db, 'inventoryTransactions', txId), stripUndefinedDeep({ ...ledgerEntry, createdAt: serverTimestamp() }));
    }

    for (const [itemId, b] of balState.entries()) {
      const balId = makeBalanceDocId(warehouse.id, itemId);
      const avail = roundInventoryQty(Math.max(0, b.onHand - b.reserved - b.hold));
      tx.set(
        doc(db, 'inventoryBalances', balId),
        stripUndefinedDeep({
          id: balId,
          orgId: 'packtec',
          warehouseId: warehouse.id,
          warehouseCode: warehouse.code,
          warehouseName: warehouse.name,
          itemId: b.item.id,
          itemCode: b.item.itemCode,
          itemName: b.item.name,
          category: b.item.category,
          baseUnit: b.item.baseUnit,
          onHandQty: b.onHand,
          reservedQty: b.reserved,
          qualityHoldQty: b.hold,
          availableQty: avail,
          unitCost: b.item.unitCost,
          totalValue: roundInventoryQty(b.onHand * (b.item.unitCost || 0)),
          reorderLevel: b.item.reorderLevel,
          minStockLevel: b.item.minStockLevel,
          lastTxId,
          lastTxAtDisplay: timestamp,
          updatedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        }),
        { merge: true }
      );
    }

    tx.set(retRef, stripUndefinedDeep({ ...normalizedReturn, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }), { merge: true });

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.warehouseRole,
        module: 'Manufacturing',
        action: 'Approve Material Return',
        entityType: 'MaterialReturn',
        entityId: retId,
        entityNumber: normalizedReturn.returnNumber,
        salesOrderId: normalizedReturn.salesOrderId,
        manufacturingOrderId: normalizedReturn.manufacturingOrderId,
        warehouseId: warehouse.id,
        details: `Returned ${normalizedReturn.lines.length} line(s) from MO ${normalizedReturn.manufacturingOrderId} into ${warehouse.name}.`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });

  return normalizedReturn;
}

/**
 * 5. STOCK TRANSFER (Full state machine without double counting)
 * Draft -> Pending Approval -> Approved -> In Transit (deducts source) -> Partially Received / Completed (adds destination)
 */
export async function transferStock(params: {
  actor: EngineActor;
  transfer: StockTransferRecord;
  action: 'save_draft' | 'submit' | 'approve' | 'dispatch' | 'receive' | 'reject' | 'cancel';
  itemsCatalog: WarehouseItemRecord[];
  warehouses: WarehouseRecord[];
  receiveQuantities?: Record<string, number>; // lineId -> incremental receivedQty
}): Promise<StockTransferRecord> {
  const { actor, transfer, action, itemsCatalog, warehouses, receiveQuantities } = params;
  const needApprovePerm = action === 'approve' || action === 'reject' || action === 'receive';
  assertWarehousePermission(
    actor,
    needApprovePerm ? 'approve_stock_transfer' : 'create_stock_transfer',
    `Stock Transfer (${action})`
  );

  if (transfer.fromWarehouseId === transfer.toWarehouseId) {
    throw new Error('Source and destination warehouses must be different.');
  }

  const fromWh = warehouses.find((w) => w.id === transfer.fromWarehouseId);
  const toWh = warehouses.find((w) => w.id === transfer.toWarehouseId);
  if (!fromWh || !toWh) throw new Error('Source or destination warehouse not found.');

  const trfId = sanitizeWmsId(transfer.id || transfer.transferNumber, 'TRF');
  const nowMs = Date.now();
  const timestamp = nowDisplay();

  if (action === 'save_draft' || action === 'submit' || action === 'approve' || action === 'reject' || action === 'cancel') {
    const nextStatus =
      action === 'save_draft'
        ? 'Draft'
        : action === 'submit'
        ? 'Pending Approval'
        : action === 'approve'
        ? 'Approved'
        : action === 'reject'
        ? 'Rejected'
        : 'Cancelled';

    const updated: StockTransferRecord = {
      ...transfer,
      id: trfId,
      orgId: 'packtec',
      fromWarehouseName: fromWh.name,
      toWarehouseName: toWh.name,
      status: nextStatus,
      approvedBy: action === 'approve' ? actor.name : transfer.approvedBy,
      createdAtMs: transfer.createdAtMs || nowMs,
    };

    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'stockTransfers', trfId), stripUndefinedDeep({ ...updated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }), { merge: true });
      const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
      tx.set(
        auditRef,
        stripUndefinedDeep({
          id: auditRef.id,
          orgId: 'packtec',
          timestampDisplay: timestamp,
          createdAtMs: nowMs,
          actorName: actor.name,
          actorEmail: actor.email,
          actorRole: actor.permissions.warehouseRole,
          module: 'Warehouse',
          action: `Transfer ${nextStatus}`,
          entityType: 'StockTransfer',
          entityId: trfId,
          entityNumber: updated.transferNumber,
          details: `Transfer ${updated.transferNumber} (${fromWh.name} -> ${toWh.name}) marked ${nextStatus}.`,
          status: 'Success',
          createdAt: serverTimestamp(),
        })
      );
    });
    return updated;
  }

  // DISPATCH (Source Warehouse -> In Transit)
  if (action === 'dispatch') {
    const updated: StockTransferRecord = {
      ...transfer,
      id: trfId,
      orgId: 'packtec',
      fromWarehouseName: fromWh.name,
      toWarehouseName: toWh.name,
      status: 'In Transit',
      dispatchedBy: actor.name,
      approvedBy: transfer.approvedBy || actor.name,
      createdAtMs: transfer.createdAtMs || nowMs,
    };

    await runTransaction(db, async (tx) => {
      const trfRef = doc(db, 'stockTransfers', trfId);
      const trfSnap = await tx.get(trfRef);
      if (trfSnap.exists()) {
        const s = trfSnap.data()?.status;
        if (s === 'In Transit' || s === 'Partially Received' || s === 'Completed') {
          throw new Error(`Transfer ${transfer.transferNumber} has already been dispatched.`);
        }
      }

      const itemIds = Array.from(new Set(updated.lines.map((l) => l.itemId)));
      const balSnaps = new Map<string, any>();
      for (const itemId of itemIds) {
        balSnaps.set(itemId, await tx.get(doc(db, 'inventoryBalances', makeBalanceDocId(fromWh.id, itemId))));
      }
      const reelIds = Array.from(new Set(updated.lines.map((l) => l.reelId).filter(Boolean) as string[]));
      const reelSnaps = new Map<string, any>();
      for (const rId of reelIds) {
        reelSnaps.set(rId, await tx.get(doc(db, 'paperReels', rId)));
      }

      const balState = new Map<string, { onHand: number; reserved: number; hold: number; item: WarehouseItemRecord }>();
      for (const itemId of itemIds) {
        const item = itemsCatalog.find((i) => i.id === itemId);
        if (!item) throw new Error(`Item ${itemId} not found.`);
        const snap = balSnaps.get(itemId);
        if (!snap?.exists()) throw new Error(`No stock of ${item.name} in ${fromWh.name}.`);
        const d = snap.data();
        balState.set(itemId, {
          onHand: Number(d.onHandQty) || 0,
          reserved: Number(d.reservedQty) || 0,
          hold: Number(d.qualityHoldQty) || 0,
          item,
        });
      }

      let lastTxId = '';

      updated.lines = updated.lines.map((line, idx) => {
        const b = balState.get(line.itemId)!;
        const dispatchQty = convertToBaseUnit(line.dispatchedQty || line.requestedQty, line.unit, b.item).qty;
        const avail = roundInventoryQty(b.onHand - b.reserved - b.hold);
        if (dispatchQty <= 0) throw new Error(`Dispatch qty must be > 0 for ${line.itemName}.`);
        if (dispatchQty > avail) {
          throw new Error(`Insufficient available stock in ${fromWh.name} for ${line.itemName}: available ${avail}, dispatch ${dispatchQty}.`);
        }
        b.onHand = roundInventoryQty(b.onHand - dispatchQty);

        if (line.reelId && reelSnaps.get(line.reelId)?.exists()) {
          const reel = reelSnaps.get(line.reelId).data() as PaperReelRecord;
          const mov: PaperReelMovementEntry = {
            id: `RM-${nowMs}-${idx}`,
            timestampDisplay: timestamp,
            txType: 'TRANSFER_OUT',
            deltaKg: 0,
            remainingAfterKg: reel.remainingWeightKg,
            refDocNumber: updated.transferNumber,
            warehouseId: fromWh.id,
            user: actor.name,
            notes: `Dispatched to ${toWh.name} (In Transit)`,
          };
          tx.update(
            doc(db, 'paperReels', line.reelId),
            stripUndefinedDeep({
              movementHistory: [...(reel.movementHistory || []).slice(-49), mov],
              updatedAt: serverTimestamp(),
            })
          );
        }

        const txId = buildTxId(undefined, `TRFOUT-${idx}`);
        lastTxId = txId;
        const ledgerEntry: InventoryTransactionRecord = {
          id: txId,
          orgId: 'packtec',
          txNumber: makeDocNumber('TRO-TX'),
          txType: 'TRANSFER_OUT',
          itemId: line.itemId,
          itemCode: line.itemCode,
          itemName: line.itemName,
          category: line.category,
          warehouseId: fromWh.id,
          warehouseName: fromWh.name,
          locationId: line.sourceLocationId,
          qtyIn: 0,
          qtyOut: dispatchQty,
          balanceAfter: b.onHand,
          unit: b.item.baseUnit,
          unitCost: b.item.unitCost,
          totalValue: roundInventoryQty(dispatchQty * (b.item.unitCost || 0)),
          batchNumber: line.batchNumber,
          reelId: line.reelId,
          reelNumber: line.reelNumber,
          refDocType: 'StockTransfer',
          refDocId: trfId,
          refDocNumber: updated.transferNumber,
          sourceModule: 'Warehouse',
          notes: `Transfer out to ${toWh.name}`,
          createdBy: updated.createdBy,
          approvedBy: actor.name,
          timestampDisplay: timestamp,
          createdAtMs: nowMs + idx,
        };
        tx.set(doc(db, 'inventoryTransactions', txId), stripUndefinedDeep({ ...ledgerEntry, createdAt: serverTimestamp() }));

        return { ...line, dispatchedQty: dispatchQty };
      });

      for (const [itemId, b] of balState.entries()) {
        const balId = makeBalanceDocId(fromWh.id, itemId);
        tx.update(
          doc(db, 'inventoryBalances', balId),
          stripUndefinedDeep({
            onHandQty: b.onHand,
            availableQty: roundInventoryQty(Math.max(0, b.onHand - b.reserved - b.hold)),
            totalValue: roundInventoryQty(b.onHand * (b.item.unitCost || 0)),
            lastTxId,
            lastTxAtDisplay: timestamp,
            updatedAt: serverTimestamp(),
          })
        );
      }

      tx.set(trfRef, stripUndefinedDeep({ ...updated, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }), { merge: true });
    });

    return updated;
  }

  // RECEIVE (In Transit -> Destination Warehouse, supports partial receipt)
  const updated: StockTransferRecord = {
    ...transfer,
    id: trfId,
    orgId: 'packtec',
    fromWarehouseName: fromWh.name,
    toWarehouseName: toWh.name,
    receivedBy: actor.name,
    createdAtMs: transfer.createdAtMs || nowMs,
  };

  await runTransaction(db, async (tx) => {
    const trfRef = doc(db, 'stockTransfers', trfId);
    const trfSnap = await tx.get(trfRef);
    const liveTransfer = trfSnap.exists() ? (trfSnap.data() as StockTransferRecord) : updated;
    if (liveTransfer.status === 'Completed') {
      throw new Error(`Transfer ${transfer.transferNumber} is already completed.`);
    }
    if (liveTransfer.status !== 'In Transit' && liveTransfer.status !== 'Partially Received') {
      throw new Error('Transfer must be Dispatched (In Transit) before it can be received at destination.');
    }

    const itemIds = Array.from(new Set(liveTransfer.lines.map((l) => l.itemId)));
    const balSnaps = new Map<string, any>();
    for (const itemId of itemIds) {
      balSnaps.set(itemId, await tx.get(doc(db, 'inventoryBalances', makeBalanceDocId(toWh.id, itemId))));
    }
    const reelIds = Array.from(new Set(liveTransfer.lines.map((l) => l.reelId).filter(Boolean) as string[]));
    const reelSnaps = new Map<string, any>();
    for (const rId of reelIds) {
      reelSnaps.set(rId, await tx.get(doc(db, 'paperReels', rId)));
    }

    const balState = new Map<string, { onHand: number; reserved: number; hold: number; item: WarehouseItemRecord }>();
    for (const itemId of itemIds) {
      const item = itemsCatalog.find((i) => i.id === itemId);
      if (!item) throw new Error(`Item ${itemId} not found.`);
      const snap = balSnaps.get(itemId);
      const d = snap?.exists() ? snap.data() : null;
      balState.set(itemId, {
        onHand: Number(d?.onHandQty) || 0,
        reserved: Number(d?.reservedQty) || 0,
        hold: Number(d?.qualityHoldQty) || 0,
        item,
      });
    }

    let lastTxId = '';

    const nextLines = liveTransfer.lines.map((line, idx) => {
      const remainingToReceive = roundInventoryQty(Math.max(0, (line.dispatchedQty || 0) - (line.receivedQty || 0)));
      const reqInc =
        receiveQuantities && receiveQuantities[line.lineId] !== undefined
          ? Number(receiveQuantities[line.lineId])
          : remainingToReceive;

      if (reqInc <= 0) return line;
      if (reqInc > remainingToReceive) {
        throw new Error(`Cannot receive ${reqInc} for ${line.itemName}: only ${remainingToReceive} in transit.`);
      }

      const b = balState.get(line.itemId)!;
      b.onHand = roundInventoryQty(b.onHand + reqInc);

      if (line.reelId && reelSnaps.get(line.reelId)?.exists()) {
        const reel = reelSnaps.get(line.reelId).data() as PaperReelRecord;
        const mov: PaperReelMovementEntry = {
          id: `RM-${nowMs}-${idx}`,
          timestampDisplay: timestamp,
          txType: 'TRANSFER_IN',
          deltaKg: 0,
          remainingAfterKg: reel.remainingWeightKg,
          refDocNumber: liveTransfer.transferNumber,
          warehouseId: toWh.id,
          user: actor.name,
          notes: `Arrived at ${toWh.name}`,
        };
        tx.update(
          doc(db, 'paperReels', line.reelId),
          stripUndefinedDeep({
            warehouseId: toWh.id,
            warehouseName: toWh.name,
            locationId: line.destinationLocationId || reel.locationId,
            movementHistory: [...(reel.movementHistory || []).slice(-49), mov],
            updatedAt: serverTimestamp(),
          })
        );
      }

      const txId = buildTxId(undefined, `TRFIN-${idx}`);
      lastTxId = txId;
      const ledgerEntry: InventoryTransactionRecord = {
        id: txId,
        orgId: 'packtec',
        txNumber: makeDocNumber('TRI-TX'),
        txType: 'TRANSFER_IN',
        itemId: line.itemId,
        itemCode: line.itemCode,
        itemName: line.itemName,
        category: line.category,
        warehouseId: toWh.id,
        warehouseName: toWh.name,
        locationId: line.destinationLocationId,
        qtyIn: reqInc,
        qtyOut: 0,
        balanceAfter: b.onHand,
        unit: b.item.baseUnit,
        unitCost: b.item.unitCost,
        totalValue: roundInventoryQty(reqInc * (b.item.unitCost || 0)),
        batchNumber: line.batchNumber,
        reelId: line.reelId,
        reelNumber: line.reelNumber,
        refDocType: 'StockTransfer',
        refDocId: trfId,
        refDocNumber: liveTransfer.transferNumber,
        sourceModule: 'Warehouse',
        notes: `Received from ${fromWh.name}`,
        createdBy: liveTransfer.createdBy,
        approvedBy: actor.name,
        timestampDisplay: timestamp,
        createdAtMs: nowMs + idx,
      };
      tx.set(doc(db, 'inventoryTransactions', txId), stripUndefinedDeep({ ...ledgerEntry, createdAt: serverTimestamp() }));

      return { ...line, receivedQty: roundInventoryQty((line.receivedQty || 0) + reqInc) };
    });

    const allReceived = nextLines.every((l) => (l.receivedQty || 0) >= (l.dispatchedQty || 0));
    updated.lines = nextLines;
    updated.status = allReceived ? 'Completed' : 'Partially Received';
    updated.completedAtDisplay = allReceived ? timestamp : undefined;

    for (const [itemId, b] of balState.entries()) {
      const balId = makeBalanceDocId(toWh.id, itemId);
      tx.set(
        doc(db, 'inventoryBalances', balId),
        stripUndefinedDeep({
          id: balId,
          orgId: 'packtec',
          warehouseId: toWh.id,
          warehouseCode: toWh.code,
          warehouseName: toWh.name,
          itemId: b.item.id,
          itemCode: b.item.itemCode,
          itemName: b.item.name,
          category: b.item.category,
          baseUnit: b.item.baseUnit,
          onHandQty: b.onHand,
          reservedQty: b.reserved,
          qualityHoldQty: b.hold,
          availableQty: roundInventoryQty(Math.max(0, b.onHand - b.reserved - b.hold)),
          unitCost: b.item.unitCost,
          totalValue: roundInventoryQty(b.onHand * (b.item.unitCost || 0)),
          reorderLevel: b.item.reorderLevel,
          minStockLevel: b.item.minStockLevel,
          lastTxId,
          lastTxAtDisplay: timestamp,
          updatedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        }),
        { merge: true }
      );
    }

    tx.set(trfRef, stripUndefinedDeep({ ...updated, updatedAt: serverTimestamp() }), { merge: true });
  });

  return updated;
}

/**
 * 6. STOCK ADJUSTMENT / PHYSICAL COUNT APPROVAL
 * Never edits posted balances silently; always posts ADJUSTMENT_IN or ADJUSTMENT_OUT.
 */
export async function adjustStock(params: {
  actor: EngineActor;
  adjustment: StockAdjustmentRecord;
  itemsCatalog: WarehouseItemRecord[];
  warehouse: WarehouseRecord;
  approveNow: boolean;
}): Promise<StockAdjustmentRecord> {
  const { actor, adjustment, itemsCatalog, warehouse, approveNow } = params;
  assertWarehousePermission(
    actor,
    approveNow ? 'approve_stock_adjustment' : 'create_stock_adjustment',
    'Stock Adjustment'
  );

  const adjId = sanitizeWmsId(adjustment.id || adjustment.adjustmentNumber, 'ADJ');
  const nowMs = Date.now();
  const timestamp = nowDisplay();

  const normalized: StockAdjustmentRecord = {
    ...adjustment,
    id: adjId,
    orgId: 'packtec',
    warehouseName: warehouse.name,
    status: approveNow ? 'Approved' : 'Pending Approval',
    approvedBy: approveNow ? actor.name : undefined,
    approvedAtDisplay: approveNow ? timestamp : undefined,
    createdAtMs: adjustment.createdAtMs || nowMs,
  };

  if (!approveNow) {
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'stockAdjustments', adjId), stripUndefinedDeep({ ...normalized, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }), { merge: true });
    });
    return normalized;
  }

  await runTransaction(db, async (tx) => {
    const adjRef = doc(db, 'stockAdjustments', adjId);
    const existingSnap = await tx.get(adjRef);
    if (existingSnap.exists() && existingSnap.data()?.status === 'Approved') {
      throw new Error(`Adjustment ${normalized.adjustmentNumber} is already approved and posted.`);
    }

    const itemIds = Array.from(new Set(normalized.lines.map((l) => l.itemId)));
    const balSnaps = new Map<string, any>();
    for (const itemId of itemIds) {
      balSnaps.set(itemId, await tx.get(doc(db, 'inventoryBalances', makeBalanceDocId(warehouse.id, itemId))));
    }

    const balState = new Map<string, { onHand: number; reserved: number; hold: number; item: WarehouseItemRecord }>();
    for (const itemId of itemIds) {
      const item = itemsCatalog.find((i) => i.id === itemId);
      if (!item) throw new Error(`Item ${itemId} not found.`);
      const snap = balSnaps.get(itemId);
      const d = snap?.exists() ? snap.data() : null;
      balState.set(itemId, {
        onHand: Number(d?.onHandQty) || 0,
        reserved: Number(d?.reservedQty) || 0,
        hold: Number(d?.qualityHoldQty) || 0,
        item,
      });
    }

    let lastTxId = '';

    for (let idx = 0; idx < normalized.lines.length; idx++) {
      const line = normalized.lines[idx];
      const b = balState.get(line.itemId)!;
      const countedBase = convertToBaseUnit(line.countedQty, line.unit, b.item).qty;
      const diff = roundInventoryQty(countedBase - b.onHand);
      if (countedBase < 0) throw new Error(`Counted quantity cannot be negative for ${line.itemName}.`);
      if (countedBase < b.reserved + b.hold) {
        throw new Error(`Cannot adjust ${line.itemName} below reserved (${b.reserved}) + QC hold (${b.hold}).`);
      }

      b.onHand = countedBase;
      if (Math.abs(diff) < 0.0001) continue;

      const txId = buildTxId(undefined, `ADJ-${idx}`);
      lastTxId = txId;
      const ledgerEntry: InventoryTransactionRecord = {
        id: txId,
        orgId: 'packtec',
        txNumber: makeDocNumber('ADJ-TX'),
        txType: diff >= 0 ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
        itemId: line.itemId,
        itemCode: line.itemCode,
        itemName: line.itemName,
        category: line.category,
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        locationId: line.locationId,
        qtyIn: diff > 0 ? diff : 0,
        qtyOut: diff < 0 ? Math.abs(diff) : 0,
        balanceAfter: b.onHand,
        unit: b.item.baseUnit,
        unitCost: b.item.unitCost,
        totalValue: roundInventoryQty(Math.abs(diff) * (b.item.unitCost || 0)),
        reelId: line.reelId,
        reelNumber: line.reelNumber,
        refDocType: 'StockAdjustment',
        refDocId: adjId,
        refDocNumber: normalized.adjustmentNumber,
        sourceModule: 'Warehouse',
        notes: `${normalized.adjustmentType}: ${line.reason}`,
        createdBy: normalized.createdBy,
        approvedBy: actor.name,
        timestampDisplay: timestamp,
        createdAtMs: nowMs + idx,
      };
      tx.set(doc(db, 'inventoryTransactions', txId), stripUndefinedDeep({ ...ledgerEntry, createdAt: serverTimestamp() }));
    }

    for (const [itemId, b] of balState.entries()) {
      const balId = makeBalanceDocId(warehouse.id, itemId);
      tx.set(
        doc(db, 'inventoryBalances', balId),
        stripUndefinedDeep({
          id: balId,
          orgId: 'packtec',
          warehouseId: warehouse.id,
          warehouseCode: warehouse.code,
          warehouseName: warehouse.name,
          itemId: b.item.id,
          itemCode: b.item.itemCode,
          itemName: b.item.name,
          category: b.item.category,
          baseUnit: b.item.baseUnit,
          onHandQty: b.onHand,
          reservedQty: b.reserved,
          qualityHoldQty: b.hold,
          availableQty: roundInventoryQty(Math.max(0, b.onHand - b.reserved - b.hold)),
          unitCost: b.item.unitCost,
          totalValue: roundInventoryQty(b.onHand * (b.item.unitCost || 0)),
          reorderLevel: b.item.reorderLevel,
          minStockLevel: b.item.minStockLevel,
          lastTxId,
          lastTxAtDisplay: timestamp,
          updatedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        }),
        { merge: true }
      );
    }

    tx.set(adjRef, stripUndefinedDeep({ ...normalized, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }), { merge: true });

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.warehouseRole,
        module: 'Warehouse',
        action: 'Approve Stock Adjustment',
        entityType: 'StockAdjustment',
        entityId: adjId,
        entityNumber: normalized.adjustmentNumber,
        warehouseId: warehouse.id,
        details: `Approved ${normalized.adjustmentType} ${normalized.adjustmentNumber} in ${warehouse.name}.`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });

  return normalized;
}

/**
 * 7. RECEIVE PRODUCTION (Manufacturing Output -> Finished Goods Warehouse)
 */
export async function receiveProduction(params: {
  actor: EngineActor;
  receipt: ProductionReceiptRecord;
  item: WarehouseItemRecord;
  warehouse: WarehouseRecord;
}): Promise<ProductionReceiptRecord> {
  const { actor, receipt, item, warehouse } = params;
  assertWarehousePermission(actor, 'manage_finished_goods', 'Receive Finished Goods from Production');

  const recId = sanitizeWmsId(receipt.id || receipt.receiptNumber, 'PREC');
  const nowMs = Date.now();
  const timestamp = nowDisplay();

  const normalized: ProductionReceiptRecord = {
    ...receipt,
    id: recId,
    orgId: 'packtec',
    warehouseName: warehouse.name,
    approvedBy: receipt.qcStatus === 'Approved' ? actor.name : receipt.approvedBy,
    approvedAtDisplay: receipt.qcStatus === 'Approved' ? timestamp : receipt.approvedAtDisplay,
    createdAtMs: receipt.createdAtMs || nowMs,
  };

  await runTransaction(db, async (tx) => {
    const recRef = doc(db, 'productionReceipts', recId);
    const balId = makeBalanceDocId(warehouse.id, item.id);
    const balRef = doc(db, 'inventoryBalances', balId);

    const [recSnap, balSnap] = await Promise.all([tx.get(recRef), tx.get(balRef)]);
    if (recSnap.exists() && recSnap.data()?.qcStatus === 'Approved') {
      throw new Error(`Production receipt ${normalized.receiptNumber} already posted.`);
    }

    const d = balSnap.exists() ? balSnap.data() : null;
    const prevOnHand = Number(d?.onHandQty) || 0;
    const prevReserved = Number(d?.reservedQty) || 0;
    const prevHold = Number(d?.qualityHoldQty) || 0;

    const acceptedBase = convertToBaseUnit(normalized.acceptedQty, normalized.unit, item).qty;
    if (acceptedBase < 0) throw new Error('Accepted quantity cannot be negative.');

    const addToHold = normalized.qcStatus === 'Quality Hold' || normalized.qcStatus === 'Pending QC' ? acceptedBase : 0;
    const nextOnHand = roundInventoryQty(prevOnHand + acceptedBase);
    const nextHold = roundInventoryQty(prevHold + addToHold);
    const nextAvail = roundInventoryQty(Math.max(0, nextOnHand - prevReserved - nextHold));

    const txId = buildTxId(undefined, 'PROD');
    const ledgerEntry: InventoryTransactionRecord = {
      id: txId,
      orgId: 'packtec',
      txNumber: makeDocNumber('FG-TX'),
      txType: 'PRODUCTION_RECEIPT',
      itemId: item.id,
      itemCode: item.itemCode,
      itemName: item.name,
      category: item.category,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      locationId: normalized.locationId,
      qtyIn: acceptedBase,
      qtyOut: 0,
      balanceAfter: nextOnHand,
      unit: item.baseUnit,
      originalQty: normalized.acceptedQty,
      originalUnit: normalized.unit,
      unitCost: item.unitCost,
      totalValue: roundInventoryQty(acceptedBase * (item.unitCost || 0)),
      batchNumber: normalized.batchNumber,
      refDocType: 'ProductionReceipt',
      refDocId: recId,
      refDocNumber: normalized.receiptNumber,
      salesOrderId: normalized.salesOrderId,
      manufacturingOrderId: normalized.manufacturingOrderId,
      sourceModule: 'Manufacturing',
      notes: `QC: ${normalized.qcStatus} · Rejected: ${normalized.rejectedQty} · Pallets: ${normalized.palletsGenerated || 0}`,
      createdBy: normalized.createdBy,
      approvedBy: actor.name,
      timestampDisplay: timestamp,
      createdAtMs: nowMs,
    };

    tx.set(doc(db, 'inventoryTransactions', txId), stripUndefinedDeep({ ...ledgerEntry, createdAt: serverTimestamp() }));
    tx.set(
      balRef,
      stripUndefinedDeep({
        id: balId,
        orgId: 'packtec',
        warehouseId: warehouse.id,
        warehouseCode: warehouse.code,
        warehouseName: warehouse.name,
        itemId: item.id,
        itemCode: item.itemCode,
        itemName: item.name,
        category: item.category,
        baseUnit: item.baseUnit,
        onHandQty: nextOnHand,
        reservedQty: prevReserved,
        qualityHoldQty: nextHold,
        availableQty: nextAvail,
        unitCost: item.unitCost,
        totalValue: roundInventoryQty(nextOnHand * (item.unitCost || 0)),
        reorderLevel: item.reorderLevel,
        minStockLevel: item.minStockLevel,
        lastTxId: txId,
        lastTxAtDisplay: timestamp,
        updatedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      }),
      { merge: true }
    );

    tx.set(recRef, stripUndefinedDeep({ ...normalized, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }), { merge: true });

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.warehouseRole,
        module: 'Manufacturing',
        action: 'Receive Finished Goods',
        entityType: 'ProductionReceipt',
        entityId: recId,
        entityNumber: normalized.receiptNumber,
        salesOrderId: normalized.salesOrderId,
        manufacturingOrderId: normalized.manufacturingOrderId,
        warehouseId: warehouse.id,
        details: `Received ${acceptedBase} ${item.baseUnit} (${normalized.qcStatus}) from MO ${normalized.manufacturingOrderId}.`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });

  return normalized;
}

/**
 * Approve QC on an existing Quality Hold / Pending QC Production Receipt
 */
export async function approveProductionQc(params: {
  actor: EngineActor;
  receipt: ProductionReceiptRecord;
  item: WarehouseItemRecord;
}): Promise<void> {
  const { actor, receipt, item } = params;
  assertWarehousePermission(actor, 'manage_finished_goods', 'Approve Production QC');
  if (receipt.qcStatus === 'Approved') return;

  const nowMs = Date.now();
  const timestamp = nowDisplay();
  const releaseQty = convertToBaseUnit(receipt.acceptedQty, receipt.unit, item).qty;

  await runTransaction(db, async (tx) => {
    const recRef = doc(db, 'productionReceipts', receipt.id);
    const balRef = doc(db, 'inventoryBalances', makeBalanceDocId(receipt.warehouseId, receipt.itemId));
    const [recSnap, balSnap] = await Promise.all([tx.get(recRef), tx.get(balRef)]);
    if (!recSnap.exists()) throw new Error('Production receipt not found.');
    if (balSnap.exists()) {
      const b = balSnap.data();
      const nextHold = roundInventoryQty(Math.max(0, (Number(b.qualityHoldQty) || 0) - releaseQty));
      const nextAvail = roundInventoryQty(Math.max(0, (Number(b.onHandQty) || 0) - (Number(b.reservedQty) || 0) - nextHold));
      tx.update(balRef, { qualityHoldQty: nextHold, availableQty: nextAvail, updatedAt: serverTimestamp() });
    }
    tx.update(recRef, {
      qcStatus: 'Approved',
      approvedBy: actor.name,
      approvedAtDisplay: timestamp,
      updatedAt: serverTimestamp(),
    });
    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.warehouseRole,
        module: 'QC',
        action: 'Approve FG QC Hold',
        entityType: 'ProductionReceipt',
        entityId: receipt.id,
        entityNumber: receipt.receiptNumber,
        salesOrderId: receipt.salesOrderId,
        manufacturingOrderId: receipt.manufacturingOrderId,
        warehouseId: receipt.warehouseId,
        details: `Released ${releaseQty} ${item.baseUnit} from QC Hold to Available Finished Goods.`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });
}

/**
 * Pure Shipping Quality Gate Validator (used by dispatchFinishedGoods & UI/tests).
 */
export function validateShippingQualityGate(params: {
  delivery: Pick<
    FinishedGoodsDeliveryRecord,
    'id' | 'salesOrderId' | 'manufacturingOrderId' | 'jobOrderNumber' | 'itemId' | 'warehouseId' | 'dispatchedQty'
  >;
  dispatchQtyNow: number;
  qualityHolds?: QualityHoldRecord[];
  qualityReleases?: QualityReleaseRecord[];
  requireQualityRelease?: boolean;
  existingDeliveries?: FinishedGoodsDeliveryRecord[];
}): { allowed: boolean; reason?: string; approvedReleaseId?: string } {
  const {
    delivery,
    dispatchQtyNow,
    qualityHolds = [],
    qualityReleases = [],
    requireQualityRelease = true,
    existingDeliveries,
  } = params;

  const target = {
    id: delivery.salesOrderId || delivery.manufacturingOrderId,
    jobOrderNumber: resolveOrderJobNumber(delivery),
    salesOrderId: delivery.salesOrderId,
    manufacturingOrderId: delivery.manufacturingOrderId,
  };

  const blockingHold = qualityHolds.find((h) => {
    if (h.status !== 'Active' && h.status !== 'Partially Released') return false;
    const remainingHold = Math.max(0, (h.heldQty || 0) - (h.releasedQty || 0) - (h.scrappedQty || 0));
    if (remainingHold <= 0) return false;
    const scopeMatch = h.holdScope === 'FinishedGoods' || h.holdScope === 'Shipping';
    if (!scopeMatch) return false;
    const jobMatch = target.jobOrderNumber && h.jobOrderNumber
      ? matchRecordToJobOrder({ jobOrderNumber: h.jobOrderNumber }, target)
      : false;
    const itemWhMatch = h.itemId === delivery.itemId && h.warehouseId === delivery.warehouseId;
    return jobMatch || itemWhMatch;
  });

  if (blockingHold) {
    return {
      allowed: false,
      reason: `Shipping Blocked by Quality Gate: Active Quality Hold ${blockingHold.holdNumber} (${blockingHold.reason}).`,
    };
  }

  if (requireQualityRelease) {
    const matchingApprovedReleases = qualityReleases.filter(
      (r) =>
        r.status === 'Approved' &&
        (matchRecordToJobOrder({ jobOrderNumber: r.jobOrderNumber }, target) ||
          (target.jobOrderNumber && r.jobOrderNumber === target.jobOrderNumber))
    );

    if (matchingApprovedReleases.length === 0) {
      return {
        allowed: false,
        reason: `Shipping Blocked by Quality Gate: Job Order "${target.jobOrderNumber || delivery.salesOrderId}" requires an Approved Final Quality Release before dispatch.`,
      };
    }

    const totalApprovedQty = roundInventoryQty(
      matchingApprovedReleases.reduce((sum, r) => sum + (Number(r.releasedQty) || 0), 0)
    );

    const priorDispatchedOtherDeliveries = existingDeliveries
      ? existingDeliveries
          .filter(
            (d) =>
              d.id !== delivery.id &&
              d.status !== 'Cancelled' &&
              matchRecordToJobOrder(d, target)
          )
          .reduce((sum, d) => sum + (Number(d.dispatchedQty) || 0), 0)
      : 0;

    const totalDispatchedAfter = roundInventoryQty(
      priorDispatchedOtherDeliveries + (Number(delivery.dispatchedQty) || 0) + dispatchQtyNow
    );

    if (totalDispatchedAfter > totalApprovedQty + 0.001) {
      return {
        allowed: false,
        reason: `Shipping Blocked by Quality Gate: Total dispatch (${totalDispatchedAfter}) exceeds Approved Quality Release quantity (${totalApprovedQty}).`,
      };
    }

    return {
      allowed: true,
      approvedReleaseId: matchingApprovedReleases[0].id,
    };
  }

  return { allowed: true };
}

/**
 * 8. DISPATCH FINISHED GOODS (Reserve for SO delivery -> Partial/Full Dispatch -> Delivered)
 */
export async function dispatchFinishedGoods(params: {
  actor: EngineActor;
  delivery: FinishedGoodsDeliveryRecord;
  action: 'create_reservation' | 'dispatch' | 'mark_delivered';
  dispatchQtyNow?: number;
  item: WarehouseItemRecord;
  warehouse: WarehouseRecord;
  qualityHolds?: QualityHoldRecord[];
  qualityReleases?: QualityReleaseRecord[];
  requireQualityRelease?: boolean;
  existingDeliveries?: FinishedGoodsDeliveryRecord[];
}): Promise<FinishedGoodsDeliveryRecord> {
  const {
    actor,
    delivery,
    action,
    dispatchQtyNow,
    item,
    warehouse,
    qualityHolds,
    qualityReleases,
    requireQualityRelease,
    existingDeliveries,
  } = params;
  assertWarehousePermission(actor, 'manage_finished_goods', `Finished Goods Delivery (${action})`);

  const delId = sanitizeWmsId(delivery.id || delivery.deliveryNumber, 'DEL');
  const nowMs = Date.now();
  const timestamp = nowDisplay();

  if (action === 'mark_delivered') {
    const updated: FinishedGoodsDeliveryRecord = {
      ...delivery,
      id: delId,
      status: 'Delivered',
      deliveredQty: delivery.dispatchedQty,
      deliveredAtDisplay: timestamp,
    };
    await runTransaction(db, async (tx) => {
      tx.update(
        doc(db, 'finishedGoodsDeliveries', delId),
        stripUndefinedDeep({
          status: 'Delivered',
          deliveredQty: delivery.dispatchedQty,
          deliveredAtDisplay: timestamp,
          updatedAt: serverTimestamp(),
        })
      );
      const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
      tx.set(
        auditRef,
        stripUndefinedDeep({
          id: auditRef.id,
          orgId: 'packtec',
          timestampDisplay: timestamp,
          createdAtMs: nowMs,
          actorName: actor.name,
          actorEmail: actor.email,
          actorRole: actor.permissions.warehouseRole,
          module: 'SalesOrders',
          action: 'Mark Delivery Delivered',
          entityType: 'FinishedGoodsDelivery',
          entityId: delId,
          entityNumber: delivery.deliveryNumber,
          jobOrderNumber: delivery.jobOrderNumber,
          salesOrderId: delivery.salesOrderId,
          manufacturingOrderId: delivery.manufacturingOrderId,
          warehouseId: warehouse.id,
          details: `Delivery ${delivery.deliveryNumber} marked Delivered (${delivery.dispatchedQty} ${delivery.unit}).`,
          status: 'Success',
          createdAt: serverTimestamp(),
        })
      );
    });
    return updated;
  }

  if (action === 'create_reservation') {
    const resQty = convertToBaseUnit(delivery.reservedQty, delivery.unit, item).qty;
    if (resQty <= 0) throw new Error('Delivery reservation quantity must be > 0.');

    if (qualityHolds) {
      const holdCheck = validateShippingQualityGate({
        delivery,
        dispatchQtyNow: resQty,
        qualityHolds,
        qualityReleases: [],
        requireQualityRelease: false,
      });
      if (!holdCheck.allowed) {
        throw new Error(holdCheck.reason);
      }
    }

    const created: FinishedGoodsDeliveryRecord = {
      ...delivery,
      id: delId,
      orgId: 'packtec',
      warehouseName: warehouse.name,
      reservedQty: resQty,
      dispatchedQty: 0,
      deliveredQty: 0,
      unit: item.baseUnit,
      status: 'Reserved',
      createdAtMs: delivery.createdAtMs || nowMs,
    };

    await runTransaction(db, async (tx) => {
      const balRef = doc(db, 'inventoryBalances', makeBalanceDocId(warehouse.id, item.id));
      const balSnap = await tx.get(balRef);
      if (!balSnap.exists()) throw new Error(`No Finished Goods stock of ${item.name} in ${warehouse.name}.`);
      const b = balSnap.data();
      const onHand = Number(b.onHandQty) || 0;
      const prevRes = Number(b.reservedQty) || 0;
      const hold = Number(b.qualityHoldQty) || 0;
      const avail = roundInventoryQty(onHand - prevRes - hold);
      if (resQty > avail) {
        throw new Error(`Insufficient available Finished Goods in ${warehouse.name}: Available ${avail}, Requested ${resQty}.`);
      }

      const nextRes = roundInventoryQty(prevRes + resQty);
      tx.update(balRef, {
        reservedQty: nextRes,
        availableQty: roundInventoryQty(Math.max(0, onHand - nextRes - hold)),
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, 'finishedGoodsDeliveries', delId), stripUndefinedDeep({ ...created, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    });
    return created;
  }

  // action === 'dispatch'
  const incDispatch = convertToBaseUnit(dispatchQtyNow ?? delivery.reservedQty, delivery.unit, item).qty;
  if (incDispatch <= 0) throw new Error('Dispatch quantity must be > 0.');

  const shouldEnforceQualityRelease = requireQualityRelease ?? qualityReleases !== undefined;
  let approvedQualityReleaseId = delivery.qualityReleaseId;
  if (shouldEnforceQualityRelease || (qualityHolds && qualityHolds.length > 0)) {
    const gateCheck = validateShippingQualityGate({
      delivery,
      dispatchQtyNow: incDispatch,
      qualityHolds,
      qualityReleases,
      requireQualityRelease: shouldEnforceQualityRelease,
      existingDeliveries,
    });
    if (!gateCheck.allowed) {
      throw new Error(gateCheck.reason);
    }
    approvedQualityReleaseId = gateCheck.approvedReleaseId || approvedQualityReleaseId;
  }

  let finalRecord: FinishedGoodsDeliveryRecord = delivery;

  await runTransaction(db, async (tx) => {
    const delRef = doc(db, 'finishedGoodsDeliveries', delId);
    const balRef = doc(db, 'inventoryBalances', makeBalanceDocId(warehouse.id, item.id));
    const [delSnap, balSnap] = await Promise.all([tx.get(delRef), tx.get(balRef)]);
    if (!balSnap.exists()) throw new Error(`No inventory balance for ${item.name} in ${warehouse.name}.`);

    const liveDel = delSnap.exists() ? (delSnap.data() as FinishedGoodsDeliveryRecord) : delivery;
    const isFromReservation = delSnap.exists() && liveDel.status === 'Reserved';
    const b = balSnap.data();
    const prevOnHand = Number(b.onHandQty) || 0;
    const prevRes = Number(b.reservedQty) || 0;
    const prevHold = Number(b.qualityHoldQty) || 0;

    const releasableRes = isFromReservation ? Math.min(incDispatch, Math.max(0, liveDel.reservedQty - liveDel.dispatchedQty)) : 0;
    const nextRes = roundInventoryQty(Math.max(0, prevRes - releasableRes));
    const maxDispatchable = roundInventoryQty(prevOnHand - nextRes - prevHold);
    if (incDispatch > maxDispatchable) {
      throw new Error(`Insufficient stock for dispatch: Available ${maxDispatchable}, Dispatch ${incDispatch}.`);
    }

    const nextOnHand = roundInventoryQty(prevOnHand - incDispatch);
    const nextAvail = roundInventoryQty(Math.max(0, nextOnHand - nextRes - prevHold));
    const nextDispatchedTotal = roundInventoryQty((liveDel.dispatchedQty || 0) + incDispatch);
    const nextStatus =
      nextDispatchedTotal >= (liveDel.reservedQty || incDispatch) ? 'Dispatched' : 'Partially Dispatched';

    finalRecord = {
      ...liveDel,
      id: delId,
      jobOrderNumber: liveDel.jobOrderNumber || delivery.jobOrderNumber,
      qualityReleaseId: approvedQualityReleaseId,
      dispatchedQty: nextDispatchedTotal,
      status: nextStatus,
      dispatchedBy: actor.name,
      dispatchedAtDisplay: timestamp,
    };

    const txId = buildTxId(undefined, 'DISP');
    const ledgerEntry: InventoryTransactionRecord = {
      id: txId,
      orgId: 'packtec',
      txNumber: makeDocNumber('DSP-TX'),
      txType: 'FG_DISPATCH',
      itemId: item.id,
      itemCode: item.itemCode,
      itemName: item.name,
      category: item.category,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      locationId: delivery.locationId,
      qtyIn: 0,
      qtyOut: incDispatch,
      balanceAfter: nextOnHand,
      unit: item.baseUnit,
      unitCost: item.unitCost,
      totalValue: roundInventoryQty(incDispatch * (item.unitCost || 0)),
      refDocType: 'FinishedGoodsDelivery',
      refDocId: delId,
      refDocNumber: liveDel.deliveryNumber,
      salesOrderId: liveDel.salesOrderId,
      manufacturingOrderId: liveDel.manufacturingOrderId,
      sourceModule: 'SalesOrders',
      notes: `Dispatched to ${liveDel.customer} (${liveDel.vehicleOrContainer || 'Truck'})`,
      createdBy: liveDel.createdBy,
      approvedBy: actor.name,
      timestampDisplay: timestamp,
      createdAtMs: nowMs,
    };

    tx.set(doc(db, 'inventoryTransactions', txId), stripUndefinedDeep({ ...ledgerEntry, createdAt: serverTimestamp() }));
    tx.update(balRef, {
      onHandQty: nextOnHand,
      reservedQty: nextRes,
      availableQty: nextAvail,
      totalValue: roundInventoryQty(nextOnHand * (item.unitCost || 0)),
      lastTxId: txId,
      lastTxAtDisplay: timestamp,
      updatedAt: serverTimestamp(),
    });
    tx.set(delRef, stripUndefinedDeep({ ...finalRecord, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }), { merge: true });

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.warehouseRole,
        module: 'SalesOrders',
        action: 'Dispatch Finished Goods',
        entityType: 'FinishedGoodsDelivery',
        entityId: delId,
        entityNumber: liveDel.deliveryNumber,
        salesOrderId: liveDel.salesOrderId,
        manufacturingOrderId: liveDel.manufacturingOrderId,
        warehouseId: warehouse.id,
        details: `Dispatched ${incDispatch} ${item.baseUnit} for SO ${liveDel.salesOrderId}.`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });

  return finalRecord;
}

/**
 * 9. CONSUME OR RETURN WIP (Stage Movement / Consumption / Waste)
 */
export async function consumeOrReturnWip(params: {
  actor: EngineActor;
  wip: WipInventoryRecord;
  nextStage: WipStage;
  wasteQty?: number;
  notes?: string;
}): Promise<void> {
  const { actor, wip, nextStage, wasteQty, notes } = params;
  assertWarehousePermission(actor, 'manage_finished_goods', 'Update WIP Stage');

  const nowMs = Date.now();
  const timestamp = nowDisplay();

  await runTransaction(db, async (tx) => {
    const wipRef = doc(db, 'wipInventory', wip.id);
    const nextWaste = roundInventoryQty((wip.wasteQty || 0) + (wasteQty || 0));
    const nextQty = roundInventoryQty(Math.max(0, wip.quantity - (wasteQty || 0)));

    tx.set(
      wipRef,
      stripUndefinedDeep({
        ...wip,
        stage: nextStage,
        quantity: nextQty,
        wasteQty: nextWaste,
        operatorName: actor.name,
        notes: notes || wip.notes,
        updatedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    );

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.warehouseRole,
        module: 'Manufacturing',
        action: `WIP Stage -> ${nextStage}`,
        entityType: 'WipInventory',
        entityId: wip.id,
        entityNumber: wip.wipNumber,
        salesOrderId: wip.salesOrderId,
        manufacturingOrderId: wip.manufacturingOrderId,
        details: `Moved ${wip.itemName} (${nextQty} ${wip.unit}) to "${nextStage}"${wasteQty ? ` with waste ${wasteQty}` : ''}.`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });
}

/**
 * 10. AUTHORIZED PAPER REEL SPLIT (Conserves total weight)
 */
export async function splitPaperReel(params: {
  actor: EngineActor;
  parentReel: PaperReelRecord;
  childWeightKg: number;
  newReelNumber: string;
  notes?: string;
}): Promise<PaperReelRecord> {
  const { actor, parentReel, childWeightKg, newReelNumber, notes } = params;
  assertWarehousePermission(actor, 'approve_material_issue', 'Split Paper Reel');

  const weight = roundInventoryQty(childWeightKg);
  if (weight <= 0 || weight >= parentReel.remainingWeightKg) {
    throw new Error('Split weight must be > 0 and strictly less than parent reel remaining weight.');
  }
  const unreservedRem = roundInventoryQty(parentReel.remainingWeightKg - (parentReel.reservedWeightKg || 0));
  if (weight > unreservedRem) {
    throw new Error(`Parent reel only has ${unreservedRem} kg unreserved available to split.`);
  }

  const childId = sanitizeWmsId(newReelNumber, 'REEL');
  const nowMs = Date.now();
  const timestamp = nowDisplay();

  const childReel: PaperReelRecord = {
    id: childId,
    orgId: 'packtec',
    reelNumber: newReelNumber,
    barcode: newReelNumber,
    parentReelId: parentReel.id,
    itemId: parentReel.itemId,
    itemCode: parentReel.itemCode,
    itemName: parentReel.itemName,
    paperType: parentReel.paperType,
    gsm: parentReel.gsm,
    widthCm: parentReel.widthCm,
    color: parentReel.color,
    grade: parentReel.grade,
    supplier: parentReel.supplier,
    batchNumber: parentReel.batchNumber,
    originalWeightKg: weight,
    grossWeightKg: weight,
    remainingWeightKg: weight,
    consumedWeightKg: 0,
    reservedWeightKg: 0,
    warehouseId: parentReel.warehouseId,
    warehouseName: parentReel.warehouseName,
    locationId: parentReel.locationId,
    locationName: parentReel.locationName,
    mfgDate: parentReel.mfgDate,
    receivingDate: parentReel.receivingDate,
    status: 'Available',
    movementHistory: [
      {
        id: `RM-${nowMs}-C`,
        timestampDisplay: timestamp,
        txType: 'SPLIT',
        deltaKg: weight,
        remainingAfterKg: weight,
        refDocNumber: `SPLIT-${parentReel.reelNumber}`,
        warehouseId: parentReel.warehouseId,
        user: actor.name,
        notes: notes || `Split from parent ${parentReel.reelNumber}`,
      },
    ],
    createdAtMs: nowMs,
  };

  await runTransaction(db, async (tx) => {
    const parentRef = doc(db, 'paperReels', parentReel.id);
    const childRef = doc(db, 'paperReels', childId);
    const [pSnap, cSnap] = await Promise.all([tx.get(parentRef), tx.get(childRef)]);
    if (!pSnap.exists()) throw new Error('Parent reel not found.');
    if (cSnap.exists()) throw new Error(`New Reel Number "${newReelNumber}" already exists.`);

    const pData = pSnap.data() as PaperReelRecord;
    const nextParentRem = roundInventoryQty(pData.remainingWeightKg - weight);
    const pMov: PaperReelMovementEntry = {
      id: `RM-${nowMs}-P`,
      timestampDisplay: timestamp,
      txType: 'SPLIT',
      deltaKg: -weight,
      remainingAfterKg: nextParentRem,
      refDocNumber: `SPLIT->${newReelNumber}`,
      warehouseId: pData.warehouseId,
      user: actor.name,
      notes: notes || `Split ${weight} kg into ${newReelNumber}`,
    };

    tx.update(
      parentRef,
      stripUndefinedDeep({
        remainingWeightKg: nextParentRem,
        status: pData.consumedWeightKg > 0 ? 'Partially Consumed' : pData.status,
        movementHistory: [...(pData.movementHistory || []).slice(-49), pMov],
        updatedAt: serverTimestamp(),
      })
    );
    tx.set(childRef, stripUndefinedDeep({ ...childReel, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.warehouseRole,
        module: 'Warehouse',
        action: 'Split Paper Reel',
        entityType: 'PaperReel',
        entityId: parentReel.id,
        entityNumber: parentReel.reelNumber,
        warehouseId: parentReel.warehouseId,
        details: `Split ${weight} kg from ${parentReel.reelNumber} -> new reel ${newReelNumber}.`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });

  return childReel;
}

/**
 * 11. REVERSE TRANSACTION (Offsets immutable Stock Ledger entry cleanly)
 */
export async function reverseTransaction(params: {
  actor: EngineActor;
  transaction: InventoryTransactionRecord;
  reason: string;
}): Promise<void> {
  const { actor, transaction, reason } = params;
  assertWarehousePermission(actor, 'reverse_ledger_transaction', 'Reverse Ledger Transaction');
  if (transaction.isReversed || transaction.txType === 'REVERSAL') {
    throw new Error('This transaction has already been reversed.');
  }

  const nowMs = Date.now();
  const timestamp = nowDisplay();

  await runTransaction(db, async (tx) => {
    const origRef = doc(db, 'inventoryTransactions', transaction.id);
    const balRef = doc(db, 'inventoryBalances', makeBalanceDocId(transaction.warehouseId, transaction.itemId));
    const reelRef = transaction.reelId ? doc(db, 'paperReels', transaction.reelId) : null;

    const [origSnap, balSnap, reelSnap] = await Promise.all([
      tx.get(origRef),
      tx.get(balRef),
      reelRef ? tx.get(reelRef) : Promise.resolve(null),
    ]);
    if (!origSnap.exists()) throw new Error('Original transaction not found.');
    if (origSnap.data()?.isReversed) throw new Error('Transaction already reversed.');
    if (!balSnap.exists()) throw new Error('Associated inventory balance not found.');

    const b = balSnap.data();
    const prevOnHand = Number(b.onHandQty) || 0;
    const prevReserved = Number(b.reservedQty) || 0;
    const prevHold = Number(b.qualityHoldQty) || 0;

    // Offset net effect: if original added qtyIn, reversal subtracts; if original removed qtyOut, reversal adds back
    const offsetDelta = roundInventoryQty((transaction.qtyOut || 0) - (transaction.qtyIn || 0));
    const nextOnHand = roundInventoryQty(prevOnHand + offsetDelta);
    if (nextOnHand < 0 || nextOnHand < prevReserved + prevHold) {
      throw new Error(
        `Cannot reverse ${transaction.txNumber}: resulting balance (${nextOnHand}) would violate reserved (${prevReserved}) or go negative.`
      );
    }

    if (reelRef && reelSnap?.exists()) {
      const r = reelSnap.data() as PaperReelRecord;
      const nextRem = roundInventoryQty(r.remainingWeightKg + offsetDelta);
      if (nextRem < 0) throw new Error(`Cannot reverse reel ${r.reelNumber}: negative remaining weight.`);
      const nextConsumed = roundInventoryQty(Math.max(0, (r.consumedWeightKg || 0) - offsetDelta));
      const mov: PaperReelMovementEntry = {
        id: `RM-${nowMs}-REV`,
        timestampDisplay: timestamp,
        txType: 'REVERSAL',
        deltaKg: offsetDelta,
        remainingAfterKg: nextRem,
        refDocNumber: `REV-${transaction.txNumber}`,
        warehouseId: transaction.warehouseId,
        user: actor.name,
        notes: reason,
      };
      tx.update(
        reelRef,
        stripUndefinedDeep({
          remainingWeightKg: nextRem,
          consumedWeightKg: nextConsumed,
          status: nextRem <= 0.001 ? 'Consumed' : nextConsumed > 0 ? 'Partially Consumed' : 'Available',
          movementHistory: [...(r.movementHistory || []).slice(-49), mov],
          updatedAt: serverTimestamp(),
        })
      );
    }

    const revId = buildTxId(undefined, 'REV');
    const revTx: InventoryTransactionRecord = {
      id: revId,
      orgId: 'packtec',
      txNumber: makeDocNumber('REV-TX'),
      txType: 'REVERSAL',
      itemId: transaction.itemId,
      itemCode: transaction.itemCode,
      itemName: transaction.itemName,
      category: transaction.category,
      warehouseId: transaction.warehouseId,
      warehouseName: transaction.warehouseName,
      locationId: transaction.locationId,
      qtyIn: offsetDelta > 0 ? offsetDelta : 0,
      qtyOut: offsetDelta < 0 ? Math.abs(offsetDelta) : 0,
      balanceAfter: nextOnHand,
      unit: transaction.unit,
      unitCost: transaction.unitCost,
      totalValue: roundInventoryQty(Math.abs(offsetDelta) * (transaction.unitCost || 0)),
      reelId: transaction.reelId,
      reelNumber: transaction.reelNumber,
      refDocType: 'Reversal',
      refDocId: transaction.id,
      refDocNumber: `REV-${transaction.txNumber}`,
      salesOrderId: transaction.salesOrderId,
      manufacturingOrderId: transaction.manufacturingOrderId,
      sourceModule: 'Warehouse',
      reversalReason: reason,
      notes: `Reversal of ${transaction.txNumber}: ${reason}`,
      createdBy: actor.name,
      approvedBy: actor.name,
      timestampDisplay: timestamp,
      createdAtMs: nowMs,
    };

    tx.set(doc(db, 'inventoryTransactions', revId), stripUndefinedDeep({ ...revTx, createdAt: serverTimestamp() }));
    tx.update(origRef, { isReversed: true, reversedTxId: revId, reversalReason: reason });
    tx.update(balRef, {
      onHandQty: nextOnHand,
      availableQty: roundInventoryQty(Math.max(0, nextOnHand - prevReserved - prevHold)),
      totalValue: roundInventoryQty(nextOnHand * (Number(b.unitCost) || 0)),
      lastTxId: revId,
      lastTxAtDisplay: timestamp,
      updatedAt: serverTimestamp(),
    });

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.warehouseRole,
        module: 'Warehouse',
        action: 'Reverse Ledger Transaction',
        entityType: 'InventoryTransaction',
        entityId: transaction.id,
        entityNumber: transaction.txNumber,
        warehouseId: transaction.warehouseId,
        details: `Reversed ${transaction.txNumber} -> ${revTx.txNumber}. Reason: ${reason}`,
        status: 'Reversed',
        createdAt: serverTimestamp(),
      })
    );
  });
}

/**
 * 12. QMS AUTHORITATIVE QUALITY HOLD (Locks stock balance, quarantines Paper Reel / FG Receipt atomically)
 */
export async function applyQualityHold(params: {
  actor: EngineActor;
  hold: QualityHoldRecord;
  item: WarehouseItemRecord;
  warehouse: WarehouseRecord;
  reel?: PaperReelRecord;
  productionReceipt?: ProductionReceiptRecord;
}): Promise<QualityHoldRecord> {
  const { actor, hold, item, warehouse, reel, productionReceipt } = params;
  if (!hasQualityPermission(actor.permissions, 'place_quality_hold') && !hasWarehousePermission(actor.permissions, 'approve_goods_receipt')) {
    throw new Error('Permission denied: placing a Quality Hold requires "place_quality_hold".');
  }

  const holdQty = roundInventoryQty(hold.heldQty);
  if (holdQty <= 0) throw new Error('Quality Hold quantity must be > 0.');

  const holdId = sanitizeWmsId(hold.id || hold.holdNumber, 'QH');
  const nowMs = Date.now();
  const timestamp = nowDisplay();
  const txId = buildTxId(undefined, 'QHOLD');

  const finalHold: QualityHoldRecord = {
    ...hold,
    id: holdId,
    orgId: 'packtec',
    warehouseName: warehouse.name,
    itemCode: item.itemCode,
    itemName: item.name,
    heldQty: holdQty,
    releasedQty: 0,
    scrappedQty: 0,
    unit: hold.unit || item.baseUnit,
    status: 'Active',
    inventoryTxId: txId,
    placedBy: actor.name,
    placedAtDisplay: hold.placedAtDisplay || timestamp,
    createdAtMs: hold.createdAtMs || nowMs,
  };

  await runTransaction(db, async (tx) => {
    const balRef = doc(db, 'inventoryBalances', makeBalanceDocId(warehouse.id, item.id));
    const reelRef = reel ? doc(db, 'paperReels', reel.id) : null;
    const precRef = productionReceipt ? doc(db, 'productionReceipts', productionReceipt.id) : null;

    const [balSnap, reelSnap, precSnap] = await Promise.all([
      tx.get(balRef),
      reelRef ? tx.get(reelRef) : Promise.resolve(null),
      precRef ? tx.get(precRef) : Promise.resolve(null),
    ]);

    if (balSnap.exists()) {
      const b = balSnap.data();
      const onHand = Number(b.onHandQty) || 0;
      const reserved = Number(b.reservedQty) || 0;
      const prevHold = Number(b.qualityHoldQty) || 0;
      const nextHold = roundInventoryQty(Math.min(onHand, prevHold + holdQty));
      const nextAvail = roundInventoryQty(Math.max(0, onHand - reserved - nextHold));
      tx.update(balRef, {
        qualityHoldQty: nextHold,
        availableQty: nextAvail,
        lastTxId: txId,
        lastTxAtDisplay: timestamp,
        updatedAt: serverTimestamp(),
      });
    }

    if (reelRef && reelSnap?.exists()) {
      const r = reelSnap.data() as PaperReelRecord;
      const mov: PaperReelMovementEntry = {
        id: `RM-${nowMs}-QH`,
        timestampDisplay: timestamp,
        txType: 'QUALITY_HOLD',
        deltaKg: 0,
        remainingAfterKg: r.remainingWeightKg,
        refDocNumber: finalHold.holdNumber,
        jobOrderNumber: finalHold.jobOrderNumber,
        warehouseId: warehouse.id,
        user: actor.name,
        notes: `Quarantined by QMS: ${finalHold.reason}`,
      };
      tx.update(
        reelRef,
        stripUndefinedDeep({
          status: 'Quarantined',
          movementHistory: [...(r.movementHistory || []).slice(-49), mov],
          updatedAt: serverTimestamp(),
        })
      );
    }

    if (precRef && precSnap?.exists()) {
      tx.update(precRef, {
        qcStatus: 'Quality Hold',
        updatedAt: serverTimestamp(),
      });
    }

    tx.set(doc(db, 'qualityHolds', holdId), stripUndefinedDeep({ ...finalHold, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));

    const currentOnHand = balSnap.exists() ? Number(balSnap.data().onHandQty) || 0 : 0;
    const ledgerEntry: InventoryTransactionRecord = {
      id: txId,
      orgId: 'packtec',
      txNumber: makeDocNumber('QH-TX'),
      txType: 'QUALITY_HOLD',
      itemId: item.id,
      itemCode: item.itemCode,
      itemName: item.name,
      category: item.category,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      qtyIn: 0,
      qtyOut: 0,
      balanceAfter: currentOnHand,
      unit: item.baseUnit,
      reelId: reel?.id,
      reelNumber: reel?.reelNumber,
      refDocType: 'QualityHold',
      refDocId: holdId,
      refDocNumber: finalHold.holdNumber,
      jobOrderNumber: finalHold.jobOrderNumber,
      sourceModule: 'Warehouse',
      notes: `Quality Hold (${holdQty} ${finalHold.unit}): ${finalHold.reason}`,
      createdBy: actor.name,
      approvedBy: actor.name,
      timestampDisplay: timestamp,
      createdAtMs: nowMs,
    };
    tx.set(doc(db, 'inventoryTransactions', txId), stripUndefinedDeep({ ...ledgerEntry, createdAt: serverTimestamp() }));

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.qualityRole || actor.permissions.warehouseRole,
        module: 'Warehouse',
        action: 'Place Quality Hold',
        entityType: 'QualityHold',
        entityId: holdId,
        entityNumber: finalHold.holdNumber,
        jobOrderNumber: finalHold.jobOrderNumber,
        warehouseId: warehouse.id,
        details: `Placed Quality Hold ${finalHold.holdNumber} on ${holdQty} ${finalHold.unit} of ${item.name}. Reason: ${finalHold.reason}`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });

  return finalHold;
}

/**
 * 13. QMS RELEASE QUALITY HOLD (Restores available balance & unquarantines Reel / FG Receipt atomically)
 */
export async function releaseQualityHold(params: {
  actor: EngineActor;
  hold: QualityHoldRecord;
  releaseQty: number;
  reason: string;
  item: WarehouseItemRecord;
  warehouse: WarehouseRecord;
  reel?: PaperReelRecord;
  productionReceipt?: ProductionReceiptRecord;
}): Promise<QualityHoldRecord> {
  const { actor, hold, releaseQty, reason, item, warehouse, reel, productionReceipt } = params;
  if (!hasQualityPermission(actor.permissions, 'release_quality_hold') && !hasWarehousePermission(actor.permissions, 'approve_goods_receipt')) {
    throw new Error('Permission denied: releasing a Quality Hold requires "release_quality_hold".');
  }

  const qty = roundInventoryQty(releaseQty);
  if (qty <= 0) throw new Error('Release quantity must be > 0.');

  const holdId = sanitizeWmsId(hold.id || hold.holdNumber, 'QH');
  const nowMs = Date.now();
  const timestamp = nowDisplay();
  const txId = buildTxId(undefined, 'QREL');

  let updatedHold: QualityHoldRecord = hold;

  await runTransaction(db, async (tx) => {
    const holdRef = doc(db, 'qualityHolds', holdId);
    const balRef = doc(db, 'inventoryBalances', makeBalanceDocId(warehouse.id, item.id));
    const reelRef = reel ? doc(db, 'paperReels', reel.id) : null;
    const precRef = productionReceipt ? doc(db, 'productionReceipts', productionReceipt.id) : null;

    const [holdSnap, balSnap, reelSnap, precSnap] = await Promise.all([
      tx.get(holdRef),
      tx.get(balRef),
      reelRef ? tx.get(reelRef) : Promise.resolve(null),
      precRef ? tx.get(precRef) : Promise.resolve(null),
    ]);

    const liveHold = holdSnap.exists() ? ({ ...(holdSnap.data() as QualityHoldRecord), id: holdId }) : hold;
    const remaining = roundInventoryQty(Math.max(0, liveHold.heldQty - liveHold.releasedQty - liveHold.scrappedQty));
    if (qty > remaining + 0.001) {
      throw new Error(`Release quantity (${qty}) exceeds remaining held quantity (${remaining}).`);
    }

    const nextReleased = roundInventoryQty(liveHold.releasedQty + qty);
    const nextRemaining = roundInventoryQty(Math.max(0, liveHold.heldQty - nextReleased - liveHold.scrappedQty));
    const nextStatus = nextRemaining <= 0.001 ? 'Released' : 'Partially Released';

    updatedHold = {
      ...liveHold,
      releasedQty: nextReleased,
      status: nextStatus,
      releasedBy: actor.name,
      releasedAtDisplay: timestamp,
    };

    if (balSnap.exists()) {
      const b = balSnap.data();
      const onHand = Number(b.onHandQty) || 0;
      const reserved = Number(b.reservedQty) || 0;
      const prevHold = Number(b.qualityHoldQty) || 0;
      const nextHold = roundInventoryQty(Math.max(0, prevHold - qty));
      const nextAvail = roundInventoryQty(Math.max(0, onHand - reserved - nextHold));
      tx.update(balRef, {
        qualityHoldQty: nextHold,
        availableQty: nextAvail,
        lastTxId: txId,
        lastTxAtDisplay: timestamp,
        updatedAt: serverTimestamp(),
      });
    }

    if (reelRef && reelSnap?.exists() && nextStatus === 'Released') {
      const r = reelSnap.data() as PaperReelRecord;
      const restoredStatus = r.remainingWeightKg <= 0.001 ? 'Consumed' : (r.consumedWeightKg || 0) > 0 ? 'Partially Consumed' : 'Available';
      const mov: PaperReelMovementEntry = {
        id: `RM-${nowMs}-QREL`,
        timestampDisplay: timestamp,
        txType: 'QUALITY_RELEASE',
        deltaKg: 0,
        remainingAfterKg: r.remainingWeightKg,
        refDocNumber: liveHold.holdNumber,
        jobOrderNumber: liveHold.jobOrderNumber,
        warehouseId: warehouse.id,
        user: actor.name,
        notes: `Released from Quality Hold: ${reason}`,
      };
      tx.update(
        reelRef,
        stripUndefinedDeep({
          status: restoredStatus,
          movementHistory: [...(r.movementHistory || []).slice(-49), mov],
          updatedAt: serverTimestamp(),
        })
      );
    }

    if (precRef && precSnap?.exists() && nextStatus === 'Released') {
      tx.update(precRef, {
        qcStatus: 'Approved',
        approvedBy: actor.name,
        approvedAtDisplay: timestamp,
        updatedAt: serverTimestamp(),
      });
    }

    tx.set(holdRef, stripUndefinedDeep({ ...updatedHold, updatedAt: serverTimestamp() }), { merge: true });

    const currentOnHand = balSnap.exists() ? Number(balSnap.data().onHandQty) || 0 : 0;
    const ledgerEntry: InventoryTransactionRecord = {
      id: txId,
      orgId: 'packtec',
      txNumber: makeDocNumber('QRL-TX'),
      txType: 'QUALITY_RELEASE',
      itemId: item.id,
      itemCode: item.itemCode,
      itemName: item.name,
      category: item.category,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      qtyIn: 0,
      qtyOut: 0,
      balanceAfter: currentOnHand,
      unit: item.baseUnit,
      reelId: reel?.id,
      reelNumber: reel?.reelNumber,
      refDocType: 'QualityHold',
      refDocId: holdId,
      refDocNumber: liveHold.holdNumber,
      jobOrderNumber: liveHold.jobOrderNumber,
      sourceModule: 'Warehouse',
      notes: `Released ${qty} ${liveHold.unit} from Quality Hold: ${reason}`,
      createdBy: actor.name,
      approvedBy: actor.name,
      timestampDisplay: timestamp,
      createdAtMs: nowMs,
    };
    tx.set(doc(db, 'inventoryTransactions', txId), stripUndefinedDeep({ ...ledgerEntry, createdAt: serverTimestamp() }));

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.qualityRole || actor.permissions.warehouseRole,
        module: 'Warehouse',
        action: 'Release Quality Hold',
        entityType: 'QualityHold',
        entityId: holdId,
        entityNumber: liveHold.holdNumber,
        jobOrderNumber: liveHold.jobOrderNumber,
        warehouseId: warehouse.id,
        details: `Released ${qty} ${liveHold.unit} of ${item.name} from Quality Hold. Reason: ${reason}`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });

  return updatedHold;
}

/**
 * 14. QMS QUALITY SCRAP DISPOSITION (Deducts inventory balance & writes immutable QUALITY_SCRAP ledger entry)
 */
export async function postQualityScrap(params: {
  actor: EngineActor;
  item: WarehouseItemRecord;
  warehouse: WarehouseRecord;
  scrapQty: number;
  reason: string;
  hold?: QualityHoldRecord;
  ncrId?: string;
  ncrNumber?: string;
  jobOrderNumber?: string;
  reel?: PaperReelRecord;
}): Promise<void> {
  const { actor, item, warehouse, scrapQty, reason, hold, ncrId, ncrNumber, jobOrderNumber, reel } = params;
  if (!hasQualityPermission(actor.permissions, 'release_quality_hold') && !hasQualityPermission(actor.permissions, 'manage_ncr')) {
    throw new Error('Permission denied: scrapping quarantined material requires "release_quality_hold" or "manage_ncr".');
  }

  const qty = roundInventoryQty(scrapQty);
  if (qty <= 0) throw new Error('Scrap quantity must be > 0.');

  const nowMs = Date.now();
  const timestamp = nowDisplay();
  const txId = buildTxId(undefined, 'QSCR');

  await runTransaction(db, async (tx) => {
    const balRef = doc(db, 'inventoryBalances', makeBalanceDocId(warehouse.id, item.id));
    const holdRef = hold ? doc(db, 'qualityHolds', hold.id) : null;
    const reelRef = reel ? doc(db, 'paperReels', reel.id) : null;

    const [balSnap, holdSnap, reelSnap] = await Promise.all([
      tx.get(balRef),
      holdRef ? tx.get(holdRef) : Promise.resolve(null),
      reelRef ? tx.get(reelRef) : Promise.resolve(null),
    ]);

    if (!balSnap.exists()) throw new Error(`No inventory balance for ${item.name} in ${warehouse.name}.`);
    const b = balSnap.data();
    const prevOnHand = Number(b.onHandQty) || 0;
    const prevReserved = Number(b.reservedQty) || 0;
    const prevHold = Number(b.qualityHoldQty) || 0;

    if (qty > prevOnHand) {
      throw new Error(`Cannot scrap ${qty} ${item.baseUnit}: only ${prevOnHand} ${item.baseUnit} on hand.`);
    }

    const releaseFromHold = hold ? Math.min(qty, prevHold) : 0;
    const nextOnHand = roundInventoryQty(prevOnHand - qty);
    const nextHold = roundInventoryQty(Math.max(0, prevHold - releaseFromHold));
    const nextAvail = roundInventoryQty(Math.max(0, nextOnHand - prevReserved - nextHold));

    tx.update(balRef, {
      onHandQty: nextOnHand,
      qualityHoldQty: nextHold,
      availableQty: nextAvail,
      totalValue: roundInventoryQty(nextOnHand * (item.unitCost || 0)),
      lastTxId: txId,
      lastTxAtDisplay: timestamp,
      updatedAt: serverTimestamp(),
    });

    if (holdRef && holdSnap?.exists()) {
      const liveHold = holdSnap.data() as QualityHoldRecord;
      const nextScrapped = roundInventoryQty((liveHold.scrappedQty || 0) + qty);
      const nextRemaining = roundInventoryQty(Math.max(0, liveHold.heldQty - liveHold.releasedQty - nextScrapped));
      tx.update(
        holdRef,
        stripUndefinedDeep({
          scrappedQty: nextScrapped,
          status: nextRemaining <= 0.001 ? 'Scrapped' : 'Partially Released',
          releasedBy: actor.name,
          releasedAtDisplay: timestamp,
          updatedAt: serverTimestamp(),
        })
      );
    }

    if (reelRef && reelSnap?.exists()) {
      const r = reelSnap.data() as PaperReelRecord;
      const nextRem = roundInventoryQty(Math.max(0, r.remainingWeightKg - qty));
      const mov: PaperReelMovementEntry = {
        id: `RM-${nowMs}-QSCR`,
        timestampDisplay: timestamp,
        txType: 'QUALITY_SCRAP',
        deltaKg: -qty,
        remainingAfterKg: nextRem,
        refDocNumber: ncrNumber || hold?.holdNumber || 'QSCRAP',
        jobOrderNumber,
        warehouseId: warehouse.id,
        user: actor.name,
        notes: `Quality Scrap: ${reason}`,
      };
      tx.update(
        reelRef,
        stripUndefinedDeep({
          remainingWeightKg: nextRem,
          status: nextRem <= 0.001 ? 'Damaged' : 'Quarantined',
          movementHistory: [...(r.movementHistory || []).slice(-49), mov],
          updatedAt: serverTimestamp(),
        })
      );
    }

    const ledgerEntry: InventoryTransactionRecord = {
      id: txId,
      orgId: 'packtec',
      txNumber: makeDocNumber('QSC-TX'),
      txType: 'QUALITY_SCRAP',
      itemId: item.id,
      itemCode: item.itemCode,
      itemName: item.name,
      category: item.category,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      qtyIn: 0,
      qtyOut: qty,
      balanceAfter: nextOnHand,
      unit: item.baseUnit,
      unitCost: item.unitCost,
      totalValue: roundInventoryQty(qty * (item.unitCost || 0)),
      reelId: reel?.id,
      reelNumber: reel?.reelNumber,
      refDocType: ncrId ? 'QualityNCR' : 'QualityHold',
      refDocId: ncrId || hold?.id || txId,
      refDocNumber: ncrNumber || hold?.holdNumber || 'QSCRAP',
      jobOrderNumber,
      sourceModule: 'Warehouse',
      notes: `Quality Scrap: ${reason}`,
      createdBy: actor.name,
      approvedBy: actor.name,
      timestampDisplay: timestamp,
      createdAtMs: nowMs,
    };
    tx.set(doc(db, 'inventoryTransactions', txId), stripUndefinedDeep({ ...ledgerEntry, createdAt: serverTimestamp() }));

    const auditRef = doc(db, 'inventoryAuditLogs', `AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
    tx.set(
      auditRef,
      stripUndefinedDeep({
        id: auditRef.id,
        orgId: 'packtec',
        timestampDisplay: timestamp,
        createdAtMs: nowMs,
        actorName: actor.name,
        actorEmail: actor.email,
        actorRole: actor.permissions.qualityRole || actor.permissions.warehouseRole,
        module: 'Warehouse',
        action: 'Quality Scrap Disposition',
        entityType: 'InventoryTransaction',
        entityId: txId,
        entityNumber: ledgerEntry.txNumber,
        jobOrderNumber,
        warehouseId: warehouse.id,
        details: `Scrapped ${qty} ${item.baseUnit} of ${item.name}. Reason: ${reason}`,
        status: 'Success',
        createdAt: serverTimestamp(),
      })
    );
  });
}
