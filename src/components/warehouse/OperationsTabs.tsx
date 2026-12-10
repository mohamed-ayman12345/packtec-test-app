import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  History,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  Undo2,
  XCircle,
} from 'lucide-react';
import { useErpData } from '../../contexts/ErpDataContext';
import {
  adjustStock,
  dispatchFinishedGoods,
  issueStock,
  makeDocNumber,
  receiveStock,
  releaseReservation,
  returnStock,
  reverseTransaction,
  transferStock,
} from '../../services/inventoryEngine';
import {
  GoodsReceiptLine,
  GoodsReceiptRecord,
  GoodsReceiptReelInput,
  InventoryTransactionRecord,
  InventoryTxType,
  MaterialIssueLine,
  MaterialIssueRecord,
  MaterialReturnLine,
  MaterialReturnRecord,
  StockAdjustmentLine,
  StockAdjustmentRecord,
  StockTransferLine,
  StockTransferRecord,
  UOM_CODES,
  UomCode,
} from '../../types/warehouse';
import { hasWarehousePermission } from '../../utils/rbac';
import { formatQty } from '../../utils/uom';

export interface PrintableWmsDoc {
  title: string;
  docNumber: string;
  date: string;
  subtitle: string;
  meta: Array<{ label: string; value: string }>;
  columns: string[];
  rows: Array<Array<string | number>>;
  notes?: string;
}

interface OperationsTabsProps {
  mode: 'receiving' | 'issues' | 'returns' | 'transfers' | 'adjustments' | 'ledger';
  onPrintDocument: (doc: PrintableWmsDoc) => void;
}

export const OperationsTabs: React.FC<OperationsTabsProps> = ({ mode, onPrintDocument }) => {
  const {
    warehouses,
    warehouseLocations,
    warehouseItems,
    unitsOfMeasure,
    inventoryBalances,
    inventoryTransactions,
    materialReservations,
    goodsReceipts,
    materialIssues,
    materialReturns,
    stockTransfers,
    stockAdjustments,
    paperReels,
    planningJobs,
    csOrders,
    mrpPurchaseOrders,
    qualityHolds,
    engineActor,
  } = useErpData();

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // ---------------- GOODS RECEIVING STATE ----------------
  const [showGrnForm, setShowGrnForm] = useState(false);
  const [grnType, setGrnType] = useState<'Purchase Receipt' | 'Partial Receipt' | 'Supplier Return'>('Purchase Receipt');
  const [grnWarehouseId, setGrnWarehouseId] = useState('');
  const [grnSupplier, setGrnSupplier] = useState('');
  const [grnPoNumber, setGrnPoNumber] = useState('');
  const [grnSoId, setGrnSoId] = useState('');
  const [grnNotes, setGrnNotes] = useState('');
  const [grnLines, setGrnLines] = useState<GoodsReceiptLine[]>([]);

  // ---------------- MATERIAL ISSUE STATE ----------------
  const [showIssueForm, setShowIssueForm] = useState(false);
  const [issMoId, setIssMoId] = useState('');
  const [issMachine, setIssMachine] = useState('');
  const [issNotes, setIssNotes] = useState('');
  const [issLines, setIssLines] = useState<MaterialIssueLine[]>([]);

  // ---------------- MATERIAL RETURN STATE ----------------
  const [showRetForm, setShowRetForm] = useState(false);
  const [retIssueId, setRetIssueId] = useState('');
  const [retDestWhId, setRetDestWhId] = useState('');
  const [retNotes, setRetNotes] = useState('');
  const [retLines, setRetLines] = useState<MaterialReturnLine[]>([]);

  // ---------------- STOCK TRANSFER STATE ----------------
  const [showTrfForm, setShowTrfForm] = useState(false);
  const [trfFromWhId, setTrfFromWhId] = useState('');
  const [trfToWhId, setTrfToWhId] = useState('');
  const [trfNotes, setTrfNotes] = useState('');
  const [trfLines, setTrfLines] = useState<StockTransferLine[]>([]);

  // ---------------- STOCK ADJUSTMENT STATE ----------------
  const [showAdjForm, setShowAdjForm] = useState(false);
  const [adjWhId, setAdjWhId] = useState('');
  const [adjType, setAdjType] = useState<StockAdjustmentRecord['adjustmentType']>('Physical Count');
  const [adjNotes, setAdjNotes] = useState('');
  const [adjLines, setAdjLines] = useState<StockAdjustmentLine[]>([]);

  // ---------------- STOCK LEDGER FILTERS & REVERSAL ----------------
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerTxType, setLedgerTxType] = useState<string>('ALL');
  const [ledgerWhFilter, setLedgerWhFilter] = useState<string>('ALL');
  const [ledgerModuleFilter, setLedgerModuleFilter] = useState<string>('ALL');
  const [ledgerFromDate, setLedgerFromDate] = useState('');
  const [ledgerToDate, setLedgerToDate] = useState('');
  const [reversingTx, setReversingTx] = useState<InventoryTransactionRecord | null>(null);
  const [reversalReason, setReversalReason] = useState('');

  const itemMap = useMemo(() => new Map(warehouseItems.map((i) => [i.id, i])), [warehouseItems]);

  const addGrnLine = () => {
    const firstItem = warehouseItems[0];
    if (!firstItem) {
      setFeedback({ type: 'err', msg: 'Please create at least one item in Item Master first.' });
      return;
    }
    setGrnLines((prev) => [
      ...prev,
      {
        lineId: `L-${Date.now()}-${prev.length}`,
        itemId: firstItem.id,
        itemCode: firstItem.itemCode,
        itemName: firstItem.name,
        category: firstItem.category,
        expectedQty: 0,
        receivedQty: 0,
        acceptedQty: 0,
        rejectedQty: 0,
        holdQty: 0,
        unit: firstItem.baseUnit,
        unitCost: firstItem.unitCost || 0,
        qcLineStatus: 'Passed',
        reels: [],
      },
    ]);
  };

  const handleSubmitGrn = async (approveNow: boolean) => {
    setFeedback(null);
    setBusy(true);
    try {
      const whId = grnWarehouseId || warehouses[0]?.id;
      if (!whId) throw new Error('Select a warehouse.');
      if (grnLines.length === 0) throw new Error('Add at least one receiving line.');

      const rec: GoodsReceiptRecord = {
        id: `GRN-${Date.now()}`,
        orgId: 'packtec',
        receiptNumber: makeDocNumber(grnType === 'Supplier Return' ? 'SRT' : 'GRN'),
        receiptType: grnType,
        purchaseOrderNumber: grnPoNumber.trim() || undefined,
        supplierName: grnSupplier.trim() || 'Direct Supplier',
        warehouseId: whId,
        salesOrderId: grnSoId.trim() || undefined,
        qcStatus: approveNow ? 'Approved' : 'Pending QC',
        status: approveNow ? 'Approved' : 'Pending QC',
        lines: grnLines,
        receivedDate: new Date().toISOString().split('T')[0],
        createdBy: engineActor.name,
        createdAtMs: Date.now(),
        notes: grnNotes.trim() || undefined,
      };
      await receiveStock({
        actor: engineActor,
        receipt: rec,
        itemsCatalog: warehouseItems,
        warehouses,
        uoms: unitsOfMeasure,
        approveNow,
        idempotencyKey: rec.id,
      });
      setShowGrnForm(false);
      setGrnLines([]);
      setFeedback({
        type: 'ok',
        msg: approveNow
          ? `Goods Receipt ${rec.receiptNumber} approved & posted to inventory balances.`
          : `Goods Receipt ${rec.receiptNumber} saved as Pending QC.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Failed to save Goods Receipt.' });
    } finally {
      setBusy(false);
    }
  };

  // Issue helpers
  const addIssueLine = () => {
    const firstItem = warehouseItems[0];
    const firstWh = warehouses[0];
    if (!firstItem || !firstWh) {
      setFeedback({ type: 'err', msg: 'Ensure warehouses and items exist first.' });
      return;
    }
    setIssLines((prev) => [
      ...prev,
      {
        lineId: `IL-${Date.now()}-${prev.length}`,
        itemId: firstItem.id,
        itemCode: firstItem.itemCode,
        itemName: firstItem.name,
        category: firstItem.category,
        warehouseId: firstWh.id,
        warehouseName: firstWh.name,
        requestedQty: 0,
        issuedQty: 0,
        unit: firstItem.baseUnit,
        selectionMode: firstItem.trackByReel ? 'FIFO' : 'Standard',
      },
    ]);
  };

  const applyFifoReel = (lineIdx: number) => {
    setIssLines((prev) =>
      prev.map((l, idx) => {
        if (idx !== lineIdx) return l;
        const candidates = paperReels
          .filter(
            (r) =>
              r.itemId === l.itemId &&
              r.warehouseId === l.warehouseId &&
              r.remainingWeightKg > 0 &&
              (r.status === 'Available' || r.status === 'Partially Consumed')
          )
          .sort((a, b) => a.createdAtMs - b.createdAtMs);
        const fifo = candidates[0];
        if (!fifo) return l;
        return {
          ...l,
          reelId: fifo.id,
          reelNumber: fifo.reelNumber,
          batchNumber: fifo.batchNumber,
          selectionMode: 'FIFO',
        };
      })
    );
  };

  const handleSubmitIssue = async (approveNow: boolean) => {
    setFeedback(null);
    setBusy(true);
    try {
      if (!issMoId.trim()) throw new Error('Select a Manufacturing Order / Sales Order.');
      if (issLines.length === 0) throw new Error('Add at least one issue line.');

      const issueDoc: MaterialIssueRecord = {
        id: `ISS-${Date.now()}`,
        orgId: 'packtec',
        issueNumber: makeDocNumber('ISS'),
        manufacturingOrderId: issMoId.trim(),
        salesOrderId: issMoId.trim(),
        machineName: issMachine.trim() || undefined,
        targetWipStage: 'Raw Material Issued',
        status: approveNow ? 'Issued' : 'Pending Approval',
        lines: issLines,
        issueDate: new Date().toISOString().split('T')[0],
        createdBy: engineActor.name,
        createdAtMs: Date.now(),
        notes: issNotes.trim() || undefined,
      };
      await issueStock({
        actor: engineActor,
        issue: issueDoc,
        itemsCatalog: warehouseItems,
        warehouses,
        approveNow,
        createWipEntry: true,
        idempotencyKey: issueDoc.id,
        qualityHolds,
      });
      setShowIssueForm(false);
      setIssLines([]);
      setFeedback({
        type: 'ok',
        msg: approveNow
          ? `Material Issue ${issueDoc.issueNumber} issued & deducted from stock.`
          : `Material Issue ${issueDoc.issueNumber} submitted for approval.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Failed to process Material Issue.' });
    } finally {
      setBusy(false);
    }
  };

  // Return helpers
  const loadReturnFromIssue = (issueId: string) => {
    setRetIssueId(issueId);
    const iss = materialIssues.find((i) => i.id === issueId);
    if (!iss) return;
    setRetDestWhId(iss.lines[0]?.warehouseId || warehouses[0]?.id || '');
    setRetLines(
      iss.lines.map((l, idx) => ({
        lineId: `RL-${Date.now()}-${idx}`,
        itemId: l.itemId,
        itemCode: l.itemCode,
        itemName: l.itemName,
        category: l.category,
        reelId: l.reelId,
        reelNumber: l.reelNumber,
        batchNumber: l.batchNumber,
        returnedQty: 0,
        unit: l.unit,
        condition: 'Good',
      }))
    );
  };

  const handleSubmitReturn = async (approveNow: boolean) => {
    setFeedback(null);
    setBusy(true);
    try {
      const origIssue = materialIssues.find((i) => i.id === retIssueId);
      if (!origIssue) throw new Error('Select the original Material Issue document.');
      const destWh = warehouses.find((w) => w.id === retDestWhId);
      if (!destWh) throw new Error('Select destination warehouse.');
      const validLines = retLines.filter((l) => l.returnedQty > 0);
      if (validLines.length === 0) throw new Error('Enter return quantity > 0 for at least one line.');

      const retDoc: MaterialReturnRecord = {
        id: `RET-${Date.now()}`,
        orgId: 'packtec',
        returnNumber: makeDocNumber('RET'),
        originalIssueId: origIssue.id,
        originalIssueNumber: origIssue.issueNumber,
        manufacturingOrderId: origIssue.manufacturingOrderId,
        salesOrderId: origIssue.salesOrderId,
        destinationWarehouseId: destWh.id,
        destinationWarehouseName: destWh.name,
        status: approveNow ? 'Approved' : 'Pending Approval',
        lines: validLines,
        returnDate: new Date().toISOString().split('T')[0],
        createdBy: engineActor.name,
        createdAtMs: Date.now(),
        notes: retNotes.trim() || undefined,
      };
      await returnStock({
        actor: engineActor,
        materialReturn: retDoc,
        itemsCatalog: warehouseItems,
        warehouse: destWh,
        approveNow,
      });
      setShowRetForm(false);
      setRetLines([]);
      setFeedback({ type: 'ok', msg: `Material Return ${retDoc.returnNumber} processed.` });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Failed to process Material Return.' });
    } finally {
      setBusy(false);
    }
  };

  // Transfer helpers
  const handleSubmitTransfer = async (action: 'save_draft' | 'submit') => {
    setFeedback(null);
    setBusy(true);
    try {
      if (!trfFromWhId || !trfToWhId) throw new Error('Select both Source and Destination warehouses.');
      if (trfLines.length === 0) throw new Error('Add at least one transfer line.');
      const trfDoc: StockTransferRecord = {
        id: `TRF-${Date.now()}`,
        orgId: 'packtec',
        transferNumber: makeDocNumber('TRF'),
        fromWarehouseId: trfFromWhId,
        toWarehouseId: trfToWhId,
        status: action === 'submit' ? 'Pending Approval' : 'Draft',
        lines: trfLines,
        transferDate: new Date().toISOString().split('T')[0],
        createdBy: engineActor.name,
        createdAtMs: Date.now(),
        notes: trfNotes.trim() || undefined,
      };
      await transferStock({
        actor: engineActor,
        transfer: trfDoc,
        action,
        itemsCatalog: warehouseItems,
        warehouses,
      });
      setShowTrfForm(false);
      setTrfLines([]);
      setFeedback({ type: 'ok', msg: `Transfer ${trfDoc.transferNumber} saved.` });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Failed to save transfer.' });
    } finally {
      setBusy(false);
    }
  };

  // Adjustment helpers
  const addAdjLine = () => {
    const whId = adjWhId || warehouses[0]?.id || '';
    const firstItem = warehouseItems[0];
    if (!whId || !firstItem) {
      setFeedback({ type: 'err', msg: 'Select a warehouse and ensure Item Master has items.' });
      return;
    }
    const bal = inventoryBalances.find((b) => b.warehouseId === whId && b.itemId === firstItem.id);
    const sysQty = bal?.onHandQty || 0;
    setAdjLines((prev) => [
      ...prev,
      {
        lineId: `AL-${Date.now()}-${prev.length}`,
        itemId: firstItem.id,
        itemCode: firstItem.itemCode,
        itemName: firstItem.name,
        category: firstItem.category,
        systemQty: sysQty,
        countedQty: sysQty,
        differenceQty: 0,
        unit: firstItem.baseUnit,
        reason: 'Physical Count Variance',
      },
    ]);
  };

  const handleSubmitAdjustment = async (approveNow: boolean) => {
    setFeedback(null);
    setBusy(true);
    try {
      const wh = warehouses.find((w) => w.id === (adjWhId || warehouses[0]?.id));
      if (!wh) throw new Error('Select a warehouse.');
      if (adjLines.length === 0) throw new Error('Add at least one adjustment line.');
      const adjDoc: StockAdjustmentRecord = {
        id: `ADJ-${Date.now()}`,
        orgId: 'packtec',
        adjustmentNumber: makeDocNumber('ADJ'),
        warehouseId: wh.id,
        warehouseName: wh.name,
        adjustmentType: adjType,
        status: approveNow ? 'Approved' : 'Pending Approval',
        lines: adjLines,
        countDate: new Date().toISOString().split('T')[0],
        createdBy: engineActor.name,
        createdAtMs: Date.now(),
        notes: adjNotes.trim() || undefined,
      };
      await adjustStock({
        actor: engineActor,
        adjustment: adjDoc,
        itemsCatalog: warehouseItems,
        warehouse: wh,
        approveNow,
      });
      setShowAdjForm(false);
      setAdjLines([]);
      setFeedback({
        type: 'ok',
        msg: approveNow
          ? `Adjustment ${adjDoc.adjustmentNumber} approved and posted to Stock Ledger.`
          : `Adjustment ${adjDoc.adjustmentNumber} submitted for approval.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Failed to save adjustment.' });
    } finally {
      setBusy(false);
    }
  };

  // Filtered Stock Ledger
  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    const fromMs = ledgerFromDate ? new Date(ledgerFromDate).getTime() : 0;
    const toMs = ledgerToDate ? new Date(ledgerToDate + 'T23:59:59').getTime() : Number.MAX_SAFE_INTEGER;
    return inventoryTransactions
      .filter((t) => {
        if (ledgerTxType !== 'ALL' && t.txType !== ledgerTxType) return false;
        if (ledgerWhFilter !== 'ALL' && t.warehouseId !== ledgerWhFilter) return false;
        if (ledgerModuleFilter !== 'ALL' && t.sourceModule !== ledgerModuleFilter) return false;
        if (t.createdAtMs < fromMs || t.createdAtMs > toMs) return false;
        if (q) {
          const hay = `${t.txNumber} ${t.itemCode} ${t.itemName} ${t.refDocNumber} ${t.salesOrderId || ''} ${t.manufacturingOrderId || ''} ${t.reelNumber || ''} ${t.createdBy}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [inventoryTransactions, ledgerSearch, ledgerTxType, ledgerWhFilter, ledgerModuleFilter, ledgerFromDate, ledgerToDate]);

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.msg}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline ml-3">
            Dismiss
          </button>
        </div>
      )}

      {/* ===================== 1. GOODS RECEIVING ===================== */}
      {mode === 'receiving' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                Goods Receiving, QC Inspection & Supplier Returns
              </h2>
              <p className="text-xs text-slate-500">
                Only accepted and approved quantities become Available Stock. Supports multi-item & multi-reel entries.
              </p>
            </div>
            {hasWarehousePermission(engineActor.permissions, 'create_goods_receipt') && (
              <button
                type="button"
                onClick={() => {
                  setGrnWarehouseId(warehouses[0]?.id || '');
                  setShowGrnForm(!showGrnForm);
                  if (grnLines.length === 0 && warehouseItems.length > 0) addGrnLine();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
              >
                <Plus className="w-4 h-4" />
                New Goods Receipt
              </button>
            )}
          </div>

          {showGrnForm && (
            <div className="bg-white border border-emerald-200 rounded-xl p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Document Type</label>
                  <select
                    value={grnType}
                    onChange={(e) => setGrnType(e.target.value as any)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Purchase Receipt">Purchase Receipt</option>
                    <option value="Partial Receipt">Partial Receipt</option>
                    <option value="Supplier Return">Supplier Return</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Receiving Warehouse *</label>
                  <select
                    value={grnWarehouseId}
                    onChange={(e) => setGrnWarehouseId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} — {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Supplier</label>
                  <input
                    value={grnSupplier}
                    onChange={(e) => setGrnSupplier(e.target.value)}
                    placeholder="Supplier name"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">PO Reference</label>
                  <input
                    list="mrp-po-list"
                    value={grnPoNumber}
                    onChange={(e) => setGrnPoNumber(e.target.value)}
                    placeholder="PO Number"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                  <datalist id="mrp-po-list">
                    {mrpPurchaseOrders.map((po) => (
                      <option key={po.id} value={po.poNumber}>
                        {po.description || po.sku}
                      </option>
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Sales Order (Opt)</label>
                  <input
                    list="so-list-ref"
                    value={grnSoId}
                    onChange={(e) => setGrnSoId(e.target.value)}
                    placeholder="SO #"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">Receipt Lines ({grnLines.length})</span>
                  <button
                    type="button"
                    onClick={addGrnLine}
                    className="px-2.5 py-1 bg-slate-800 text-white text-xs font-semibold rounded"
                  >
                    + Add Line
                  </button>
                </div>

                {grnLines.map((line, idx) => {
                  const selItem = itemMap.get(line.itemId);
                  return (
                    <div key={line.lineId} className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 space-y-2.5">
                      <div className="grid grid-cols-2 sm:grid-cols-8 gap-2 items-end">
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-semibold text-slate-500">Item</label>
                          <select
                            value={line.itemId}
                            onChange={(e) => {
                              const it = itemMap.get(e.target.value);
                              if (!it) return;
                              setGrnLines((prev) =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? {
                                        ...x,
                                        itemId: it.id,
                                        itemCode: it.itemCode,
                                        itemName: it.name,
                                        category: it.category,
                                        unit: it.baseUnit,
                                        unitCost: it.unitCost || 0,
                                      }
                                    : x
                                )
                              );
                            }}
                            className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                          >
                            {warehouseItems.map((it) => (
                              <option key={it.id} value={it.id}>
                                {it.itemCode} — {it.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500">Expected</label>
                          <input
                            type="number"
                            min={0}
                            value={line.expectedQty}
                            onChange={(e) =>
                              setGrnLines((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, expectedQty: Number(e.target.value) } : x))
                              )
                            }
                            className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500">Accepted (Avail)</label>
                          <input
                            type="number"
                            min={0}
                            value={line.acceptedQty}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setGrnLines((prev) =>
                                prev.map((x, i) =>
                                  i === idx ? { ...x, acceptedQty: val, receivedQty: val + (x.rejectedQty || 0) } : x
                                )
                              );
                            }}
                            className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500">QC Hold</label>
                          <input
                            type="number"
                            min={0}
                            value={line.holdQty || 0}
                            onChange={(e) =>
                              setGrnLines((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, holdQty: Number(e.target.value) } : x))
                              )
                            }
                            className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500">Rejected</label>
                          <input
                            type="number"
                            min={0}
                            value={line.rejectedQty}
                            onChange={(e) =>
                              setGrnLines((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, rejectedQty: Number(e.target.value) } : x))
                              )
                            }
                            className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500">Unit</label>
                          <select
                            value={line.unit}
                            onChange={(e) =>
                              setGrnLines((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, unit: e.target.value as UomCode } : x))
                              )
                            }
                            className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                          >
                            {UOM_CODES.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="flex items-center gap-1 justify-end">
                          <input
                            value={line.batchNumber || ''}
                            onChange={(e) =>
                              setGrnLines((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, batchNumber: e.target.value } : x))
                              )
                            }
                            placeholder="Batch #"
                            className="w-20 px-2 py-1 text-xs border border-slate-200 rounded bg-white font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => setGrnLines((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1 text-rose-500 hover:text-rose-700"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Multi-Reel Entry for Paper Items */}
                      {(selItem?.trackByReel || selItem?.category === 'Raw Materials') && (
                        <div className="pl-2 border-l-2 border-emerald-400 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-slate-700">
                              Paper Reels Received ({line.reels?.length || 0})
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const newReel: GoodsReceiptReelInput = {
                                  reelNumber: makeDocNumber('RL'),
                                  batchNumber: line.batchNumber || makeDocNumber('B'),
                                  grossWeightKg: 500,
                                  netWeightKg: 500,
                                  gsm: selItem?.gsm,
                                  widthCm: selItem?.widthCm,
                                  color: selItem?.color,
                                };
                                setGrnLines((prev) =>
                                  prev.map((x, i) =>
                                    i === idx ? { ...x, reels: [...(x.reels || []), newReel] } : x
                                  )
                                );
                              }}
                              className="text-[11px] font-semibold text-emerald-700 hover:underline"
                            >
                              + Add Paper Reel
                            </button>
                          </div>
                          {(line.reels || []).map((r, rIdx) => (
                            <div key={rIdx} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center">
                              <input
                                value={r.reelNumber}
                                onChange={(e) => {
                                  setGrnLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? {
                                            ...x,
                                            reels: (x.reels || []).map((rl, ri) =>
                                              ri === rIdx ? { ...rl, reelNumber: e.target.value } : rl
                                            ),
                                          }
                                        : x
                                    )
                                  );
                                }}
                                placeholder="Reel ID *"
                                className="px-2 py-1 text-[11px] border border-slate-200 rounded bg-white font-mono"
                              />
                              <input
                                type="number"
                                value={r.netWeightKg}
                                onChange={(e) => {
                                  const w = Number(e.target.value);
                                  setGrnLines((prev) =>
                                    prev.map((x, i) => {
                                      if (i !== idx) return x;
                                      const nextReels = (x.reels || []).map((rl, ri) =>
                                        ri === rIdx ? { ...rl, netWeightKg: w, grossWeightKg: w } : rl
                                      );
                                      const sumKg = nextReels.reduce((a, rl) => a + (rl.netWeightKg || 0), 0);
                                      return { ...x, reels: nextReels, acceptedQty: sumKg, receivedQty: sumKg };
                                    })
                                  );
                                }}
                                placeholder="Net Kg"
                                className="px-2 py-1 text-[11px] border border-slate-200 rounded bg-white font-mono"
                              />
                              <input
                                type="number"
                                value={r.gsm ?? ''}
                                onChange={(e) =>
                                  setGrnLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? {
                                            ...x,
                                            reels: (x.reels || []).map((rl, ri) =>
                                              ri === rIdx ? { ...rl, gsm: Number(e.target.value) } : rl
                                            ),
                                          }
                                        : x
                                    )
                                  )
                                }
                                placeholder="GSM"
                                className="px-2 py-1 text-[11px] border border-slate-200 rounded bg-white font-mono"
                              />
                              <input
                                type="number"
                                value={r.widthCm ?? ''}
                                onChange={(e) =>
                                  setGrnLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? {
                                            ...x,
                                            reels: (x.reels || []).map((rl, ri) =>
                                              ri === rIdx ? { ...rl, widthCm: Number(e.target.value) } : rl
                                            ),
                                          }
                                        : x
                                    )
                                  )
                                }
                                placeholder="Width cm"
                                className="px-2 py-1 text-[11px] border border-slate-200 rounded bg-white font-mono"
                              />
                              <input
                                value={r.batchNumber || ''}
                                onChange={(e) =>
                                  setGrnLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx
                                        ? {
                                            ...x,
                                            reels: (x.reels || []).map((rl, ri) =>
                                              ri === rIdx ? { ...rl, batchNumber: e.target.value } : rl
                                            ),
                                          }
                                        : x
                                    )
                                  )
                                }
                                placeholder="Batch"
                                className="px-2 py-1 text-[11px] border border-slate-200 rounded bg-white font-mono"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setGrnLines((prev) =>
                                    prev.map((x, i) =>
                                      i === idx ? { ...x, reels: (x.reels || []).filter((_, ri) => ri !== rIdx) } : x
                                    )
                                  )
                                }
                                className="text-[11px] text-rose-600 text-left"
                              >
                                Remove Reel
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <input
                  value={grnNotes}
                  onChange={(e) => setGrnNotes(e.target.value)}
                  placeholder="Receiving notes / QC remarks..."
                  className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSubmitGrn(false)}
                    className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg"
                  >
                    Save as Pending QC
                  </button>
                  {hasWarehousePermission(engineActor.permissions, 'approve_goods_receipt') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSubmitGrn(true)}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                    >
                      Approve QC & Post Stock
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Receipts List */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Receipt #</th>
                  <th className="text-left px-3 py-2 font-semibold">Type</th>
                  <th className="text-left px-3 py-2 font-semibold">Warehouse</th>
                  <th className="text-left px-3 py-2 font-semibold">Supplier / PO</th>
                  <th className="text-left px-3 py-2 font-semibold">Date</th>
                  <th className="text-right px-3 py-2 font-semibold">Lines</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                  <th className="text-right px-3 py-2 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {goodsReceipts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No Goods Receipts created yet.
                    </td>
                  </tr>
                ) : (
                  goodsReceipts
                    .slice()
                    .sort((a, b) => b.createdAtMs - a.createdAtMs)
                    .map((grn) => (
                      <tr key={grn.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono font-bold text-slate-900">{grn.receiptNumber}</td>
                        <td className="px-3 py-2 text-slate-700">{grn.receiptType}</td>
                        <td className="px-3 py-2 text-slate-700">{grn.warehouseName || grn.warehouseId}</td>
                        <td className="px-3 py-2 text-slate-600">
                          {grn.supplierName} {grn.purchaseOrderNumber ? `· ${grn.purchaseOrderNumber}` : ''}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-600">{grn.receivedDate}</td>
                        <td className="px-3 py-2 text-right font-mono">{grn.lines.length}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                              grn.status === 'Approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : grn.status === 'Pending QC'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {grn.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right space-x-2 whitespace-nowrap">
                          {grn.status === 'Pending QC' &&
                            hasWarehousePermission(engineActor.permissions, 'approve_goods_receipt') && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await receiveStock({
                                      actor: engineActor,
                                      receipt: grn,
                                      itemsCatalog: warehouseItems,
                                      warehouses,
                                      uoms: unitsOfMeasure,
                                      approveNow: true,
                                    });
                                    setFeedback({ type: 'ok', msg: `Approved and posted ${grn.receiptNumber}.` });
                                  } catch (err: any) {
                                    setFeedback({ type: 'err', msg: err?.message });
                                  }
                                }}
                                className="text-emerald-700 hover:underline font-semibold"
                              >
                                Approve & Post
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() =>
                              onPrintDocument({
                                title: 'GOODS RECEIVING VOUCHER',
                                docNumber: grn.receiptNumber,
                                date: grn.receivedDate,
                                subtitle: `${grn.receiptType} — ${grn.warehouseName || grn.warehouseId}`,
                                meta: [
                                  { label: 'Supplier', value: grn.supplierName },
                                  { label: 'PO Reference', value: grn.purchaseOrderNumber || 'N/A' },
                                  { label: 'Status', value: grn.status },
                                  { label: 'Approved By', value: grn.approvedBy || 'Pending' },
                                ],
                                columns: ['Item Code', 'Description', 'Expected', 'Accepted', 'Hold', 'Rejected', 'Unit', 'Batch'],
                                rows: grn.lines.map((l) => [
                                  l.itemCode,
                                  l.itemName,
                                  l.expectedQty,
                                  l.acceptedQty,
                                  l.holdQty || 0,
                                  l.rejectedQty,
                                  l.unit,
                                  l.batchNumber || '-',
                                ]),
                                notes: grn.notes,
                              })
                            }
                            className="text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Print
                          </button>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================== 2. MATERIAL ISSUES & RESERVATIONS ===================== */}
      {mode === 'issues' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ArrowUpRight className="w-4 h-4 text-amber-600" />
                Material Issue to Manufacturing & Active Reservations
              </h2>
              <p className="text-xs text-slate-500">
                Stock is only deducted upon posted Material Issue. Supports FIFO or Manual Paper Reel selection without splitting Reel ID.
              </p>
            </div>
            {hasWarehousePermission(engineActor.permissions, 'create_material_issue') && (
              <button
                type="button"
                onClick={() => {
                  setShowIssueForm(!showIssueForm);
                  if (issLines.length === 0 && warehouseItems.length > 0) addIssueLine();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg"
              >
                <Plus className="w-4 h-4" />
                New Material Issue
              </button>
            )}
          </div>

          {showIssueForm && (
            <div className="bg-white border border-amber-200 rounded-xl p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Manufacturing / Sales Order *</label>
                  <input
                    list="mo-list-ref"
                    value={issMoId}
                    onChange={(e) => setIssMoId(e.target.value)}
                    placeholder="Select or type MO / SO ID"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                  <datalist id="mo-list-ref">
                    {planningJobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.customer} — {j.bagDescription}
                      </option>
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Machine / Production Line</label>
                  <input
                    value={issMachine}
                    onChange={(e) => setIssMachine(e.target.value)}
                    placeholder="e.g. Twist1 / Printing Line 1"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Notes</label>
                  <input
                    value={issNotes}
                    onChange={(e) => setIssNotes(e.target.value)}
                    placeholder="Shift / Operator remarks"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">Issue Lines ({issLines.length})</span>
                  <button type="button" onClick={addIssueLine} className="px-2.5 py-1 bg-slate-800 text-white text-xs font-semibold rounded">
                    + Add Line
                  </button>
                </div>
                {issLines.map((line, idx) => {
                  const availReels = paperReels.filter(
                    (r) => r.itemId === line.itemId && r.warehouseId === line.warehouseId && r.remainingWeightKg > 0
                  );
                  const bal = inventoryBalances.find((b) => b.itemId === line.itemId && b.warehouseId === line.warehouseId);
                  return (
                    <div key={line.lineId} className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-end bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] font-semibold text-slate-500">Item</label>
                        <select
                          value={line.itemId}
                          onChange={(e) => {
                            const it = itemMap.get(e.target.value);
                            if (!it) return;
                            setIssLines((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, itemId: it.id, itemCode: it.itemCode, itemName: it.name, category: it.category, unit: it.baseUnit, reelId: undefined, reelNumber: undefined }
                                  : x
                              )
                            );
                          }}
                          className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                        >
                          {warehouseItems.map((it) => (
                            <option key={it.id} value={it.id}>
                              {it.itemCode} — {it.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500">
                          Warehouse (Avail: {bal ? bal.availableQty : 0})
                        </label>
                        <select
                          value={line.warehouseId}
                          onChange={(e) => {
                            const wh = warehouses.find((w) => w.id === e.target.value);
                            setIssLines((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, warehouseId: e.target.value, warehouseName: wh?.name, reelId: undefined, reelNumber: undefined }
                                  : x
                              )
                            );
                          }}
                          className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                        >
                          {warehouses.map((w) => (
                            <option key={w.id} value={w.id}>
                              {w.code} — {w.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 flex items-center justify-between">
                          <span>Reel ID</span>
                          <button type="button" onClick={() => applyFifoReel(idx)} className="text-emerald-700 underline">
                            Auto FIFO
                          </button>
                        </label>
                        <select
                          value={line.reelId || ''}
                          onChange={(e) => {
                            const r = paperReels.find((x) => x.id === e.target.value);
                            setIssLines((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? {
                                      ...x,
                                      reelId: r?.id,
                                      reelNumber: r?.reelNumber,
                                      batchNumber: r?.batchNumber,
                                      selectionMode: 'Manual',
                                    }
                                  : x
                              )
                            );
                          }}
                          className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white font-mono"
                        >
                          <option value="">-- Bulk / No Reel --</option>
                          {availReels.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.reelNumber} ({r.remainingWeightKg} kg)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500">Issue Qty ({line.unit})</label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={line.issuedQty}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setIssLines((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, issuedQty: v, requestedQty: v } : x))
                            );
                          }}
                          className="w-full px-2 py-1 text-xs border border-slate-200 rounded bg-white font-mono"
                        />
                      </div>
                      <div className="sm:col-span-2 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIssLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-rose-500 hover:text-rose-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSubmitIssue(false)}
                  className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold rounded-lg"
                >
                  Submit Pending Approval
                </button>
                {hasWarehousePermission(engineActor.permissions, 'approve_material_issue') && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSubmitIssue(true)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                  >
                    Approve & Issue Stock
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Material Issues Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 font-bold text-xs text-slate-800">
              Material Issue Documents ({materialIssues.length})
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Issue #</th>
                  <th className="text-left px-3 py-2 font-semibold">MO / SO</th>
                  <th className="text-left px-3 py-2 font-semibold">Machine</th>
                  <th className="text-left px-3 py-2 font-semibold">Date</th>
                  <th className="text-right px-3 py-2 font-semibold">Lines</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                  <th className="text-right px-3 py-2 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {materialIssues.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No Material Issue documents yet.
                    </td>
                  </tr>
                ) : (
                  materialIssues
                    .slice()
                    .sort((a, b) => b.createdAtMs - a.createdAtMs)
                    .map((iss) => (
                      <tr key={iss.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono font-bold text-slate-900">{iss.issueNumber}</td>
                        <td className="px-3 py-2 font-mono text-slate-800">{iss.manufacturingOrderId}</td>
                        <td className="px-3 py-2 text-slate-600">{iss.machineName || '—'}</td>
                        <td className="px-3 py-2 font-mono text-slate-600">{iss.issueDate}</td>
                        <td className="px-3 py-2 text-right font-mono">{iss.lines.length}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                              iss.status === 'Issued'
                                ? 'bg-emerald-100 text-emerald-800'
                                : iss.status === 'Pending Approval'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {iss.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right space-x-2">
                          {iss.status === 'Pending Approval' &&
                            hasWarehousePermission(engineActor.permissions, 'approve_material_issue') && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await issueStock({
                                      actor: engineActor,
                                      issue: iss,
                                      itemsCatalog: warehouseItems,
                                      warehouses,
                                      approveNow: true,
                                      qualityHolds,
                                    });
                                    setFeedback({ type: 'ok', msg: `Issued ${iss.issueNumber}.` });
                                  } catch (err: any) {
                                    setFeedback({ type: 'err', msg: err?.message });
                                  }
                                }}
                                className="text-emerald-700 font-semibold hover:underline"
                              >
                                Approve & Post
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() =>
                              onPrintDocument({
                                title: 'MATERIAL ISSUE SLIP',
                                docNumber: iss.issueNumber,
                                date: iss.issueDate,
                                subtitle: `MO: ${iss.manufacturingOrderId}`,
                                meta: [
                                  { label: 'Machine', value: iss.machineName || 'General' },
                                  { label: 'Status', value: iss.status },
                                  { label: 'Created By', value: iss.createdBy },
                                  { label: 'Approved By', value: iss.approvedBy || 'Pending' },
                                ],
                                columns: ['Item Code', 'Item Name', 'Warehouse', 'Reel #', 'Requested', 'Issued', 'Unit'],
                                rows: iss.lines.map((l) => [
                                  l.itemCode,
                                  l.itemName,
                                  l.warehouseName || l.warehouseId,
                                  l.reelNumber || '-',
                                  l.requestedQty,
                                  l.issuedQty,
                                  l.unit,
                                ]),
                                notes: iss.notes,
                              })
                            }
                            className="text-slate-600 hover:text-slate-900"
                          >
                            <Printer className="w-3.5 h-3.5 inline" /> Print
                          </button>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>

          {/* Active Material Reservations */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 font-bold text-xs text-slate-800">
              Active Material Reservations ({materialReservations.length})
            </div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Res #</th>
                  <th className="text-left px-3 py-2 font-semibold">SO / MO</th>
                  <th className="text-left px-3 py-2 font-semibold">Item</th>
                  <th className="text-left px-3 py-2 font-semibold">Warehouse</th>
                  <th className="text-right px-3 py-2 font-semibold">Reserved</th>
                  <th className="text-right px-3 py-2 font-semibold">Remaining</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                  <th className="text-right px-3 py-2 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {materialReservations.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                      No material reservations recorded. Reserve materials from MRP or Sales Orders.
                    </td>
                  </tr>
                ) : (
                  materialReservations.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-mono font-semibold">{r.reservationNumber}</td>
                      <td className="px-3 py-2 font-mono">{r.salesOrderId}</td>
                      <td className="px-3 py-2">{r.itemName}</td>
                      <td className="px-3 py-2">{r.warehouseName || r.warehouseId}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatQty(r.reservedQty, r.unit)}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-amber-700">
                        {formatQty(r.remainingReservedQty, r.unit)}
                      </td>
                      <td className="px-3 py-2">{r.status}</td>
                      <td className="px-3 py-2 text-right">
                        {(r.status === 'Active' || r.status === 'Partially Issued') && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await releaseReservation({ actor: engineActor, reservation: r, reason: 'Released in WMS' });
                                setFeedback({ type: 'ok', msg: `Released reservation ${r.reservationNumber}.` });
                              } catch (err: any) {
                                setFeedback({ type: 'err', msg: err?.message });
                              }
                            }}
                            className="text-rose-600 hover:underline font-semibold"
                          >
                            Release
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================== 3. MATERIAL RETURNS ===================== */}
      {mode === 'returns' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Undo2 className="w-4 h-4 text-emerald-600" />
                Material Return from Manufacturing
              </h2>
              <p className="text-xs text-slate-500">
                Returns unused materials/reels to warehouse under original Issue/MO and restores remaining reel weight.
              </p>
            </div>
            {hasWarehousePermission(engineActor.permissions, 'create_material_return') && (
              <button
                type="button"
                onClick={() => setShowRetForm(!showRetForm)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
              >
                <Plus className="w-4 h-4" />
                New Material Return
              </button>
            )}
          </div>

          {showRetForm && (
            <div className="bg-white border border-emerald-200 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Original Material Issue *</label>
                  <select
                    value={retIssueId}
                    onChange={(e) => loadReturnFromIssue(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">-- Select Posted Issue --</option>
                    {materialIssues
                      .filter((i) => i.status === 'Issued' || i.status === 'Partially Issued')
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.issueNumber} — MO {i.manufacturingOrderId}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Destination Warehouse *</label>
                  <select
                    value={retDestWhId}
                    onChange={(e) => setRetDestWhId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} — {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Return Notes</label>
                  <input
                    value={retNotes}
                    onChange={(e) => setRetNotes(e.target.value)}
                    placeholder="Reason for return"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {retLines.map((l, idx) => (
                <div key={l.lineId} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center bg-slate-50 p-2.5 rounded border border-slate-200 text-xs">
                  <div className="sm:col-span-2 font-medium">
                    {l.itemCode} — {l.itemName} {l.reelNumber ? `(Reel: ${l.reelNumber})` : ''}
                  </div>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={l.returnedQty}
                    onChange={(e) =>
                      setRetLines((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, returnedQty: Number(e.target.value) } : x))
                      )
                    }
                    placeholder={`Return Qty (${l.unit})`}
                    className="px-2 py-1 border border-slate-200 rounded bg-white font-mono"
                  />
                  <select
                    value={l.condition}
                    onChange={(e) =>
                      setRetLines((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, condition: e.target.value as any } : x))
                      )
                    }
                    className="px-2 py-1 border border-slate-200 rounded bg-white"
                  >
                    <option value="Good">Good (Restores Available)</option>
                    <option value="Damaged">Damaged (QC Hold)</option>
                    <option value="Quarantined">Quarantined (QC Hold)</option>
                  </select>
                  <span className="font-mono text-slate-500">{l.unit}</span>
                </div>
              ))}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSubmitReturn(true)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                >
                  Approve & Restore Inventory
                </button>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Return #</th>
                  <th className="text-left px-3 py-2 font-semibold">Orig Issue #</th>
                  <th className="text-left px-3 py-2 font-semibold">MO / SO</th>
                  <th className="text-left px-3 py-2 font-semibold">Warehouse</th>
                  <th className="text-left px-3 py-2 font-semibold">Date</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {materialReturns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No Material Returns recorded yet.
                    </td>
                  </tr>
                ) : (
                  materialReturns.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2 font-mono font-bold">{r.returnNumber}</td>
                      <td className="px-3 py-2 font-mono">{r.originalIssueNumber}</td>
                      <td className="px-3 py-2 font-mono">{r.manufacturingOrderId}</td>
                      <td className="px-3 py-2">{r.destinationWarehouseName}</td>
                      <td className="px-3 py-2 font-mono">{r.returnDate}</td>
                      <td className="px-3 py-2">{r.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================== 4. STOCK TRANSFERS ===================== */}
      {mode === 'transfers' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-indigo-600" />
                Inter-Warehouse Stock Transfers
              </h2>
              <p className="text-xs text-slate-500">
                Lifecycle: Draft → Pending Approval → Approved → In Transit (Source Deducted) → Partially/Completed (Destination Added).
              </p>
            </div>
            {hasWarehousePermission(engineActor.permissions, 'create_stock_transfer') && (
              <button
                type="button"
                onClick={() => {
                  setShowTrfForm(!showTrfForm);
                  setTrfFromWhId(warehouses[0]?.id || '');
                  setTrfToWhId(warehouses[1]?.id || warehouses[0]?.id || '');
                  if (trfLines.length === 0 && warehouseItems[0]) {
                    setTrfLines([
                      {
                        lineId: `TL-${Date.now()}`,
                        itemId: warehouseItems[0].id,
                        itemCode: warehouseItems[0].itemCode,
                        itemName: warehouseItems[0].name,
                        category: warehouseItems[0].category,
                        requestedQty: 0,
                        dispatchedQty: 0,
                        receivedQty: 0,
                        unit: warehouseItems[0].baseUnit,
                      },
                    ]);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg"
              >
                <Plus className="w-4 h-4" />
                New Transfer
              </button>
            )}
          </div>

          {showTrfForm && (
            <div className="bg-white border border-indigo-200 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">From Warehouse *</label>
                  <select
                    value={trfFromWhId}
                    onChange={(e) => setTrfFromWhId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} — {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">To Warehouse *</label>
                  <select
                    value={trfToWhId}
                    onChange={(e) => setTrfToWhId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} — {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Notes</label>
                  <input
                    value={trfNotes}
                    onChange={(e) => setTrfNotes(e.target.value)}
                    placeholder="Transfer remarks"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {trfLines.map((line, idx) => (
                <div key={line.lineId} className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 p-2.5 rounded border border-slate-200 text-xs">
                  <select
                    value={line.itemId}
                    onChange={(e) => {
                      const it = itemMap.get(e.target.value);
                      if (!it) return;
                      setTrfLines((prev) =>
                        prev.map((x, i) =>
                          i === idx
                            ? { ...x, itemId: it.id, itemCode: it.itemCode, itemName: it.name, category: it.category, unit: it.baseUnit }
                            : x
                        )
                      );
                    }}
                    className="sm:col-span-2 px-2 py-1 border border-slate-200 rounded bg-white"
                  >
                    {warehouseItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.itemCode} — {it.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={line.requestedQty}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setTrfLines((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, requestedQty: v, dispatchedQty: v } : x))
                      );
                    }}
                    placeholder={`Qty (${line.unit})`}
                    className="px-2 py-1 border border-slate-200 rounded bg-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setTrfLines((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-rose-600 text-right"
                  >
                    Remove
                  </button>
                </div>
              ))}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSubmitTransfer('save_draft')}
                  className="px-3 py-1.5 border border-slate-300 text-xs font-semibold rounded-lg"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSubmitTransfer('submit')}
                  className="px-4 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg"
                >
                  Submit for Approval
                </button>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Transfer #</th>
                  <th className="text-left px-3 py-2 font-semibold">From</th>
                  <th className="text-left px-3 py-2 font-semibold">To</th>
                  <th className="text-left px-3 py-2 font-semibold">Date</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                  <th className="text-right px-3 py-2 font-semibold">Workflow Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stockTransfers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No Stock Transfers created yet.
                    </td>
                  </tr>
                ) : (
                  stockTransfers
                    .slice()
                    .sort((a, b) => b.createdAtMs - a.createdAtMs)
                    .map((t) => (
                      <tr key={t.id}>
                        <td className="px-3 py-2 font-mono font-bold">{t.transferNumber}</td>
                        <td className="px-3 py-2">{t.fromWarehouseName || t.fromWarehouseId}</td>
                        <td className="px-3 py-2">{t.toWarehouseName || t.toWarehouseId}</td>
                        <td className="px-3 py-2 font-mono">{t.transferDate}</td>
                        <td className="px-3 py-2">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold text-[10px]">
                            {t.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right space-x-2 whitespace-nowrap">
                          {t.status === 'Pending Approval' && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await transferStock({ actor: engineActor, transfer: t, action: 'approve', itemsCatalog: warehouseItems, warehouses });
                                    setFeedback({ type: 'ok', msg: `Approved ${t.transferNumber}.` });
                                  } catch (err: any) {
                                    setFeedback({ type: 'err', msg: err?.message });
                                  }
                                }}
                                className="text-emerald-700 font-semibold hover:underline"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  transferStock({ actor: engineActor, transfer: t, action: 'reject', itemsCatalog: warehouseItems, warehouses })
                                }
                                className="text-rose-600 hover:underline"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {t.status === 'Approved' && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await transferStock({ actor: engineActor, transfer: t, action: 'dispatch', itemsCatalog: warehouseItems, warehouses });
                                  setFeedback({ type: 'ok', msg: `Dispatched ${t.transferNumber} (In Transit).` });
                                } catch (err: any) {
                                  setFeedback({ type: 'err', msg: err?.message });
                                }
                              }}
                              className="text-indigo-700 font-semibold hover:underline"
                            >
                              Dispatch (Out)
                            </button>
                          )}
                          {(t.status === 'In Transit' || t.status === 'Partially Received') && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await transferStock({ actor: engineActor, transfer: t, action: 'receive', itemsCatalog: warehouseItems, warehouses });
                                  setFeedback({ type: 'ok', msg: `Received & Completed ${t.transferNumber}.` });
                                } catch (err: any) {
                                  setFeedback({ type: 'err', msg: err?.message });
                                }
                              }}
                              className="text-emerald-700 font-semibold hover:underline"
                            >
                              Receive at Destination
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================== 5. STOCK ADJUSTMENT / PHYSICAL COUNT ===================== */}
      {mode === 'adjustments' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-emerald-600" />
                Stock Adjustments & Physical Counts
              </h2>
              <p className="text-xs text-slate-500">
                Posted balances are never directly overwritten. Approved counts create documented Stock Ledger adjustments.
              </p>
            </div>
            {hasWarehousePermission(engineActor.permissions, 'create_stock_adjustment') && (
              <button
                type="button"
                onClick={() => {
                  setAdjWhId(warehouses[0]?.id || '');
                  setShowAdjForm(!showAdjForm);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg"
              >
                <Plus className="w-4 h-4" />
                New Physical Count / Adjustment
              </button>
            )}
          </div>

          {showAdjForm && (
            <div className="bg-white border border-slate-300 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={adjWhId}
                  onChange={(e) => setAdjWhId(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </select>
                <select
                  value={adjType}
                  onChange={(e) => setAdjType(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Physical Count">Physical Count</option>
                  <option value="Cycle Count">Cycle Count</option>
                  <option value="Opening Balance">Opening Balance</option>
                  <option value="Damage Write-Off">Damage Write-Off</option>
                  <option value="Correction">Correction</option>
                </select>
                <button
                  type="button"
                  onClick={addAdjLine}
                  className="px-3 py-1.5 bg-slate-800 text-white text-xs font-semibold rounded-lg"
                >
                  + Add Count Line
                </button>
              </div>

              {adjLines.map((line, idx) => (
                <div key={line.lineId} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-center bg-slate-50 p-2.5 rounded border border-slate-200 text-xs">
                  <select
                    value={line.itemId}
                    onChange={(e) => {
                      const it = itemMap.get(e.target.value);
                      if (!it) return;
                      const bal = inventoryBalances.find((b) => b.warehouseId === adjWhId && b.itemId === it.id);
                      const sys = bal?.onHandQty || 0;
                      setAdjLines((prev) =>
                        prev.map((x, i) =>
                          i === idx
                            ? {
                                ...x,
                                itemId: it.id,
                                itemCode: it.itemCode,
                                itemName: it.name,
                                category: it.category,
                                unit: it.baseUnit,
                                systemQty: sys,
                                differenceQty: x.countedQty - sys,
                              }
                            : x
                        )
                      );
                    }}
                    className="sm:col-span-2 px-2 py-1 border border-slate-200 rounded bg-white"
                  >
                    {warehouseItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.itemCode} — {it.name}
                      </option>
                    ))}
                  </select>
                  <div className="font-mono text-slate-600">Sys: {line.systemQty}</div>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={line.countedQty}
                    onChange={(e) => {
                      const c = Number(e.target.value);
                      setAdjLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, countedQty: c, differenceQty: c - x.systemQty } : x
                        )
                      );
                    }}
                    placeholder="Counted Qty"
                    className="px-2 py-1 border border-slate-200 rounded bg-white font-mono"
                  />
                  <div className={`font-mono font-bold ${line.differenceQty >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                    Diff: {line.differenceQty >= 0 ? `+${line.differenceQty}` : line.differenceQty}
                  </div>
                  <input
                    value={line.reason}
                    onChange={(e) =>
                      setAdjLines((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, reason: e.target.value } : x))
                      )
                    }
                    placeholder="Reason"
                    className="px-2 py-1 border border-slate-200 rounded bg-white"
                  />
                </div>
              ))}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSubmitAdjustment(false)}
                  className="px-3.5 py-2 border border-slate-300 text-xs font-semibold rounded-lg"
                >
                  Save Pending Approval
                </button>
                {hasWarehousePermission(engineActor.permissions, 'approve_stock_adjustment') && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleSubmitAdjustment(true)}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                  >
                    Approve & Post Adjustment
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Adj #</th>
                  <th className="text-left px-3 py-2 font-semibold">Type</th>
                  <th className="text-left px-3 py-2 font-semibold">Warehouse</th>
                  <th className="text-left px-3 py-2 font-semibold">Count Date</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                  <th className="text-right px-3 py-2 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stockAdjustments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No Stock Adjustments recorded yet.
                    </td>
                  </tr>
                ) : (
                  stockAdjustments.map((adj) => (
                    <tr key={adj.id}>
                      <td className="px-3 py-2 font-mono font-bold">{adj.adjustmentNumber}</td>
                      <td className="px-3 py-2">{adj.adjustmentType}</td>
                      <td className="px-3 py-2">{adj.warehouseName || adj.warehouseId}</td>
                      <td className="px-3 py-2 font-mono">{adj.countDate}</td>
                      <td className="px-3 py-2">{adj.status}</td>
                      <td className="px-3 py-2 text-right">
                        {adj.status === 'Pending Approval' &&
                          hasWarehousePermission(engineActor.permissions, 'approve_stock_adjustment') && (
                            <button
                              type="button"
                              onClick={async () => {
                                const wh = warehouses.find((w) => w.id === adj.warehouseId);
                                if (!wh) return;
                                await adjustStock({
                                  actor: engineActor,
                                  adjustment: adj,
                                  itemsCatalog: warehouseItems,
                                  warehouse: wh,
                                  approveNow: true,
                                });
                                setFeedback({ type: 'ok', msg: `Approved ${adj.adjustmentNumber}.` });
                              }}
                              className="text-emerald-700 font-semibold hover:underline"
                            >
                              Approve & Post
                            </button>
                          )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================== 6. IMMUTABLE STOCK LEDGER ===================== */}
      {mode === 'ledger' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-700" />
                  Immutable Stock Ledger ({filteredLedger.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Every physical stock change is recorded here with User, Ref Doc, SO/MO trace, Balance After, and Reversal support.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const ws = XLSX.utils.json_to_sheet(
                    filteredLedger.map((t) => ({
                      TxNumber: t.txNumber,
                      Type: t.txType,
                      ItemCode: t.itemCode,
                      ItemName: t.itemName,
                      Warehouse: t.warehouseName || t.warehouseId,
                      QtyIn: t.qtyIn,
                      QtyOut: t.qtyOut,
                      BalanceAfter: t.balanceAfter,
                      Unit: t.unit,
                      Reel: t.reelNumber || '',
                      RefDoc: t.refDocNumber,
                      SalesOrder: t.salesOrderId || '',
                      MO: t.manufacturingOrderId || '',
                      Module: t.sourceModule,
                      CreatedBy: t.createdBy,
                      ApprovedBy: t.approvedBy || '',
                      Timestamp: t.timestampDisplay,
                    }))
                  );
                  const wb = XLSX.utils.book_new();
                  XLSX.utils.book_append_sheet(wb, ws, 'StockLedger');
                  XLSX.writeFile(wb, `PackTec_Stock_Ledger_${new Date().toISOString().split('T')[0]}.xlsx`);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 text-xs font-semibold rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                Export Ledger Excel
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              <input
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Search Tx #, Item, SO, MO, Reel..."
                className="sm:col-span-2 px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
              <select
                value={ledgerTxType}
                onChange={(e) => setLedgerTxType(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">All Tx Types</option>
                {(
                  [
                    'GOODS_RECEIPT',
                    'SUPPLIER_RETURN',
                    'MATERIAL_ISSUE',
                    'MATERIAL_RETURN',
                    'TRANSFER_OUT',
                    'TRANSFER_IN',
                    'ADJUSTMENT_IN',
                    'ADJUSTMENT_OUT',
                    'PRODUCTION_RECEIPT',
                    'FG_DISPATCH',
                    'REVERSAL',
                  ] as InventoryTxType[]
                ).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={ledgerWhFilter}
                onChange={(e) => setLedgerWhFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">All Warehouses</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={ledgerFromDate}
                onChange={(e) => setLedgerFromDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
              <input
                type="date"
                value={ledgerToDate}
                onChange={(e) => setLedgerToDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          {reversingTx && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-rose-900">
                <strong>Reverse Transaction {reversingTx.txNumber}</strong> ({reversingTx.itemName},{' '}
                {reversingTx.qtyIn > 0 ? `+${reversingTx.qtyIn}` : `-${reversingTx.qtyOut}`} {reversingTx.unit})
              </div>
              <div className="flex items-center gap-2 flex-1 max-w-lg">
                <input
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  placeholder="Mandatory reversal reason..."
                  className="flex-1 px-3 py-1.5 text-xs border border-rose-300 rounded bg-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      if (!reversalReason.trim()) throw new Error('Reversal reason is required.');
                      await reverseTransaction({ actor: engineActor, transaction: reversingTx, reason: reversalReason.trim() });
                      setReversingTx(null);
                      setReversalReason('');
                      setFeedback({ type: 'ok', msg: `Transaction ${reversingTx.txNumber} reversed cleanly.` });
                    } catch (err: any) {
                      setFeedback({ type: 'err', msg: err?.message });
                    }
                  }}
                  className="px-3 py-1.5 bg-rose-600 text-white text-xs font-semibold rounded"
                >
                  Confirm Reversal
                </button>
                <button type="button" onClick={() => setReversingTx(null)} className="text-xs text-slate-600 underline">
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto max-h-[540px]">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Tx #</th>
                    <th className="text-left px-3 py-2 font-semibold">Type</th>
                    <th className="text-left px-3 py-2 font-semibold">Item</th>
                    <th className="text-left px-3 py-2 font-semibold">Warehouse</th>
                    <th className="text-right px-3 py-2 font-semibold">In</th>
                    <th className="text-right px-3 py-2 font-semibold">Out</th>
                    <th className="text-right px-3 py-2 font-semibold">Bal After</th>
                    <th className="text-left px-3 py-2 font-semibold">Reel / Batch</th>
                    <th className="text-left px-3 py-2 font-semibold">Ref / SO / MO</th>
                    <th className="text-left px-3 py-2 font-semibold">By & Time</th>
                    <th className="text-right px-3 py-2 font-semibold">Reverse</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLedger.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="px-4 py-10 text-center text-slate-500">
                        No Stock Ledger movements matching filters.
                      </td>
                    </tr>
                  ) : (
                    filteredLedger.map((tx) => (
                      <tr key={tx.id} className={tx.isReversed ? 'bg-slate-50/50 opacity-65' : 'hover:bg-slate-50'}>
                        <td className="px-3 py-2 font-mono font-semibold text-slate-900">{tx.txNumber}</td>
                        <td className="px-3 py-2 text-[11px] font-mono text-slate-700">{tx.txType}</td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900">{tx.itemName}</div>
                          <div className="text-[10px] font-mono text-slate-500">{tx.itemCode}</div>
                        </td>
                        <td className="px-3 py-2 text-slate-700">{tx.warehouseName || tx.warehouseId}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                          {tx.qtyIn > 0 ? `+${tx.qtyIn}` : '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-rose-700 font-semibold">
                          {tx.qtyOut > 0 ? `-${tx.qtyOut}` : '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-slate-900">
                          {tx.balanceAfter} {tx.unit}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-600">
                          {tx.reelNumber || tx.batchNumber || '—'}
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-700">
                          <div className="font-mono">{tx.refDocNumber}</div>
                          <div className="text-slate-500">
                            {[tx.salesOrderId ? `SO:${tx.salesOrderId}` : '', tx.manufacturingOrderId ? `MO:${tx.manufacturingOrderId}` : '']
                              .filter(Boolean)
                              .join(' · ') || tx.sourceModule}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-600">
                          <div>{tx.approvedBy || tx.createdBy}</div>
                          <div className="text-[10px] text-slate-400">{tx.timestampDisplay}</div>
                        </td>
                        <td className="px-3 py-2 text-right">
                          {!tx.isReversed &&
                            tx.txType !== 'REVERSAL' &&
                            hasWarehousePermission(engineActor.permissions, 'reverse_ledger_transaction') && (
                              <button
                                type="button"
                                onClick={() => setReversingTx(tx)}
                                className="text-rose-600 hover:underline inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" /> Reverse
                              </button>
                            )}
                          {tx.isReversed && <span className="text-[10px] text-slate-500">Reversed</span>}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
