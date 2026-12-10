import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Lock,
  MessageSquareWarning,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useErpData } from '../../contexts/ErpDataContext';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  CustomerComplaintRecord,
  DefectSeverity,
  DispositionType,
  QualityCertificateRecord,
  QualityHoldRecord,
  QualityHoldScope,
  QualityReleaseRecord,
  QualityReworkOrderRecord,
} from '../../types';
import { makeDocNumber, nowDisplay } from '../../services/inventoryEngine';
import { hasQualityPermission } from '../../utils/rbac';
import {
  matchesDateRange,
  QualityGlobalFilters,
  QualityScreenId,
  statusBadgeClass,
} from './qualityUiHelpers';

interface HoldReleasePanelsProps {
  activeScreen: Extract<QualityScreenId, 'holds' | 'rework' | 'releases' | 'suppliers' | 'complaints'>;
  filters: QualityGlobalFilters;
  onFeedback: (msg: string, type?: 'success' | 'error') => void;
}

export const QualityHoldReleasePanels: React.FC<HoldReleasePanelsProps> = ({
  activeScreen,
  filters,
  onFeedback,
}) => {
  const { permissions, user } = useAuth();
  const { t, isRTL, formatNumber, translateStatus } = useLanguage();
  const {
    csOrders,
    warehouses,
    warehouseItems,
    paperReels,
    productionReceipts,
    qualityInspections,
    qualityNonconformances,
    qualityHolds,
    qualityReworkOrders,
    qualityCapas,
    qualityReleases,
    qualityCertificates,
    supplierQualityRatings,
    customerComplaints,
    placeQualityHoldAction,
    executeHoldDispositionAction,
    saveReworkOrderAction,
    createOrApproveQualityReleaseAction,
    revokeQualityReleaseAction,
    issueQualityCertificateAction,
    recalculateSupplierRatingsAction,
    saveCustomerComplaintAction,
  } = useErpData();

  const canPlaceHold = hasQualityPermission(permissions, 'place_quality_hold');
  const canReleaseHold = hasQualityPermission(permissions, 'release_quality_hold');
  const canManageRework = hasQualityPermission(permissions, 'manage_rework');
  const canApproveRelease = hasQualityPermission(permissions, 'approve_quality_release');
  const canIssueCoa = hasQualityPermission(permissions, 'issue_coa');
  const canManageSupplier = hasQualityPermission(permissions, 'manage_supplier_quality');
  const canManageComplaints = hasQualityPermission(permissions, 'manage_customer_complaints');

  // Screen 13: Place Hold state
  const [holdScope, setHoldScope] = useState<QualityHoldScope>('RawMaterial');
  const [holdJobOrder, setHoldJobOrder] = useState('');
  const [holdItemId, setHoldItemId] = useState('');
  const [holdWarehouseId, setHoldWarehouseId] = useState('');
  const [holdReelId, setHoldReelId] = useState('');
  const [holdProdReceiptId, setHoldProdReceiptId] = useState('');
  const [holdQty, setHoldQty] = useState('10');
  const [holdReason, setHoldReason] = useState('');
  const [dispTargetHoldId, setDispTargetHoldId] = useState<string | null>(null);
  const [dispType, setDispType] = useState<DispositionType>('Rework');
  const [dispQty, setDispQty] = useState('0');
  const [dispReason, setDispReason] = useState('');

  // Screen 14: Rework state
  const [rwJobOrder, setRwJobOrder] = useState('');
  const [rwOperation, setRwOperation] = useState('Manual Sorting & Re-Inspection');
  const [rwQty, setRwQty] = useState('0');
  const [rwUnit, setRwUnit] = useState('PCS');
  const [rwDept, setRwDept] = useState('Converting');
  const [rwReason, setRwReason] = useState('');

  // Screen 15: Release & CoA state
  const [relJobOrder, setRelJobOrder] = useState('');
  const [relFqcId, setRelFqcId] = useState('');
  const [relQty, setRelQty] = useState('0');
  const [relUnit, setRelUnit] = useState('PCS');
  const [relNotes, setRelNotes] = useState('');
  const [printingCoa, setPrintingCoa] = useState<QualityCertificateRecord | null>(null);

  // Screen 17: Complaint state
  const [cmpJobOrder, setCmpJobOrder] = useState('');
  const [cmpCustomer, setCmpCustomer] = useState('');
  const [cmpSeverity, setCmpSeverity] = useState<DefectSeverity>('Major');
  const [cmpQty, setCmpQty] = useState('0');
  const [cmpDesc, setCmpDesc] = useState('');

  // ============================================================================
  // SCREEN 13: Quarantine & Quality Holds
  // ============================================================================
  if (activeScreen === 'holds') {
    const filteredHolds = qualityHolds.filter((h) => {
      if (filters.jobOrderNumber && (h.jobOrderNumber || '') !== filters.jobOrderNumber) return false;
      if (!matchesDateRange(h.placedAtDisplay, filters.dateFrom, filters.dateTo)) return false;
      const q = filters.search.trim().toLowerCase();
      if (q && !`${h.holdNumber} ${h.jobOrderNumber || ''} ${h.itemName || ''} ${h.reason}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const handlePlaceHold = async (e: React.FormEvent) => {
      e.preventDefault();
      const item = warehouseItems.find((i) => i.id === holdItemId);
      const warehouse = warehouses.find((w) => w.id === holdWarehouseId);
      const reel = paperReels.find((r) => r.id === holdReelId);
      const receipt = productionReceipts.find((r) => r.id === holdProdReceiptId);
      if (!item || !warehouse) {
        onFeedback(isRTL ? 'يرجى اختيار الصنف والمخزن لتنفيذ الحجر المخزني.' : 'Warehouse Item and Warehouse are required for Quality Hold.', 'error');
        return;
      }
      const qtyNum = Number(holdQty) || 0;
      if (qtyNum <= 0 || !holdReason.trim()) {
        onFeedback(isRTL ? 'أدخل كمية صحيحة وسبب الحجر.' : 'Positive quantity and reason are required.', 'error');
        return;
      }
      const holdRecord: QualityHoldRecord = {
        id: makeDocNumber('QHLD'),
        holdNumber: makeDocNumber('QHLD'),
        holdScope,
        jobOrderNumber: holdJobOrder || receipt?.jobOrderNumber || undefined,
        itemId: item.id,
        itemCode: item.itemCode,
        itemName: item.name,
        warehouseId: warehouse.id,
        warehouseName: warehouse.name,
        reelId: reel?.id,
        reelNumber: reel?.reelNumber,
        heldQty: qtyNum,
        releasedQty: 0,
        scrappedQty: 0,
        unit: item.baseUnit,
        reason: holdReason.trim(),
        status: 'Active',
        placedBy: user?.name || user?.email || 'QC',
        placedAtDisplay: nowDisplay(),
        createdAtMs: Date.now(),
      };
      try {
        await placeQualityHoldAction({ hold: holdRecord, item, warehouse, reel, productionReceipt: receipt });
        onFeedback(`${isRTL ? 'تم تطبيق حجر الجودة وتجميد الرصيد المتاح:' : 'Quality Hold applied & stock locked:'} ${holdRecord.holdNumber}`, 'success');
        setHoldReason('');
      } catch (err) {
        onFeedback(err instanceof Error ? err.message : 'Quality Hold failed', 'error');
      }
    };

    const dispHold = qualityHolds.find((h) => h.id === dispTargetHoldId) || null;

    return (
      <div className="space-y-6">
        <form onSubmit={handlePlaceHold} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-600" />
            <span>{t('qms.action.placeHold', 'Place Quarantine / Quality Hold (Atomic WMS Lock)')}</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <select value={holdScope} onChange={(e) => setHoldScope(e.target.value as QualityHoldScope)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="RawMaterial">Raw Material</option>
              <option value="PaperReel">Paper Reel</option>
              <option value="WIP">Work-in-Progress (WIP)</option>
              <option value="FinishedGoods">Finished Goods</option>
              <option value="Shipping">Shipping Block</option>
            </select>
            <select value={holdWarehouseId} onChange={(e) => setHoldWarehouseId(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="">{isRTL ? '— اختر المخزن * —' : '— Select Warehouse * —'}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
            </select>
            <select value={holdItemId} onChange={(e) => setHoldItemId(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="">{isRTL ? '— اختر الصنف * —' : '— Select Item * —'}</option>
              {warehouseItems.map((it) => <option key={it.id} value={it.id}>{it.itemCode} — {it.name}</option>)}
            </select>
            <select value={holdJobOrder} onChange={(e) => setHoldJobOrder(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="">{isRTL ? '— أمر الشغل (اختياري) —' : '— Job Order (Optional) —'}</option>
              {csOrders.map((o) => {
                const jn = o.jobOrderNumber || o.id;
                return <option key={o.id} value={jn}>{jn} — {o.clientName || o.client}</option>;
              })}
            </select>
            <select value={holdReelId} onChange={(e) => setHoldReelId(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="">{isRTL ? '— رول الورق (اختياري) —' : '— Paper Reel (Optional) —'}</option>
              {paperReels.map((r) => <option key={r.id} value={r.id}>{r.reelNumber} ({r.remainingWeightKg} kg)</option>)}
            </select>
            <select value={holdProdReceiptId} onChange={(e) => setHoldProdReceiptId(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="">{isRTL ? '— استلام منتج تام (اختياري) —' : '— FG Receipt (Optional) —'}</option>
              {productionReceipts.map((r) => <option key={r.id} value={r.id}>{r.receiptNumber} — {r.jobOrderNumber}</option>)}
            </select>
            <input type="number" min={0.01} step="0.01" value={holdQty} onChange={(e) => setHoldQty(e.target.value)} placeholder="Hold Qty" className="px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums" />
            <input type="text" value={holdReason} onChange={(e) => setHoldReason(e.target.value)} placeholder={isRTL ? 'سبب الحجر والتعليق *' : 'Hold Reason *'} className="px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <button
            type="submit"
            disabled={!canPlaceHold}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {t('qms.action.placeHold', 'Place Quality Hold')}
          </button>
        </form>

        {/* Disposition Executor Panel */}
        {dispHold && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-slate-900">
                {isRTL ? 'تنفيذ قرار التصرف:' : 'Execute Hold Disposition:'} {dispHold.holdNumber} ({dispHold.itemName})
              </div>
              <button type="button" onClick={() => setDispTargetHoldId(null)} className="text-xs font-semibold text-slate-500 cursor-pointer">
                {t('common.close', 'Close')}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <select value={dispType} onChange={(e) => setDispType(e.target.value as DispositionType)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
                <option value="UseAsIs">{translateStatus('UseAsIs')} (Release)</option>
                <option value="Rework">{translateStatus('Rework')} (Create Rework Order)</option>
                <option value="Scrap">{translateStatus('Scrap')} (Deduct WMS On-Hand)</option>
                <option value="ReturnToSupplier">{translateStatus('ReturnToSupplier')}</option>
                <option value="SortAndSeparate">{translateStatus('SortAndSeparate')}</option>
              </select>
              <input type="number" min={0.01} step="0.01" value={dispQty} onChange={(e) => setDispQty(e.target.value)} placeholder="Qty" className="px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums" />
              <input type="text" value={dispReason} onChange={(e) => setDispReason(e.target.value)} placeholder={isRTL ? 'مبرر قرار التصرف *' : 'Disposition Authorization Reason *'} className="px-3 py-2 border border-slate-200 rounded-lg" />
            </div>
            <button
              type="button"
              disabled={!canReleaseHold}
              onClick={async () => {
                const item = warehouseItems.find((i) => i.id === dispHold.itemId);
                const warehouse = warehouses.find((w) => w.id === dispHold.warehouseId);
                if (!item || !warehouse) {
                  onFeedback('Linked Warehouse/Item record not found.', 'error');
                  return;
                }
                const reel = dispHold.reelId ? paperReels.find((r) => r.id === dispHold.reelId) : undefined;
                try {
                  await executeHoldDispositionAction({
                    hold: dispHold,
                    disposition: dispType,
                    qty: Number(dispQty) || 0,
                    reason: dispReason.trim() || `${dispType} executed`,
                    item,
                    warehouse,
                    reel,
                  });
                  onFeedback(`${dispHold.holdNumber} -> ${translateStatus(dispType)} executed.`, 'success');
                  setDispTargetHoldId(null);
                  setDispReason('');
                } catch (err) {
                  onFeedback(err instanceof Error ? err.message : 'Disposition failed', 'error');
                }
              }}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {isRTL ? 'اعتماد وتنفيذ التصرف' : 'Execute Disposition'}
            </button>
          </div>
        )}

        {/* Holds Ledger */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
            {isRTL ? 'سجل الحجر المخزني وتعليق الجودة' : 'Quality Holds & Quarantine Ledger'} ({filteredHolds.length})
          </div>
          {filteredHolds.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">{t('common.noRecords', 'No matching records found.')}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-2.5 px-4 font-bold">Hold #</th>
                    <th className="py-2.5 px-3 font-bold">Scope</th>
                    <th className="py-2.5 px-3 font-bold">Item / Reel</th>
                    <th className="py-2.5 px-3 font-bold">{t('common.jobOrder', 'Job #')}</th>
                    <th className="py-2.5 px-3 font-bold text-right">Held / Rel / Scrap</th>
                    <th className="py-2.5 px-3 font-bold">{t('common.status', 'Status')}</th>
                    <th className="py-2.5 px-4 font-bold">{t('common.actions', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHolds.map((h) => {
                    const remaining = Math.max(0, h.heldQty - h.releasedQty - h.scrappedQty);
                    return (
                      <tr key={h.id}>
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{h.holdNumber}</td>
                        <td className="py-2.5 px-3">{h.holdScope}</td>
                        <td className="py-2.5 px-3 font-semibold">{h.reelNumber || h.itemName || h.itemCode}</td>
                        <td className="py-2.5 px-3 font-mono">{h.jobOrderNumber || '—'}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatNumber(h.heldQty, 1)} / {formatNumber(h.releasedQty, 1)} / {formatNumber(h.scrappedQty, 1)} {h.unit}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(h.status)}`}>
                            {translateStatus(h.status)}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          {remaining > 0 && canReleaseHold && (
                            <button
                              type="button"
                              onClick={() => {
                                setDispTargetHoldId(h.id);
                                setDispQty(String(remaining));
                              }}
                              className="px-2.5 py-1 border border-slate-300 hover:bg-slate-100 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {isRTL ? 'قرار تصرف' : 'Disposition'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 14: Rework Orders
  // ============================================================================
  if (activeScreen === 'rework') {
    const handleCreateRework = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!rwJobOrder || (Number(rwQty) || 0) <= 0 || !rwReason.trim()) {
        onFeedback(isRTL ? 'أمر الشغل والكمية وسبب إعادة التشغيل مطلوبة.' : 'Job Order, Rework Qty, and Reason are required.', 'error');
        return;
      }
      const record: QualityReworkOrderRecord = {
        id: makeDocNumber('RWK'),
        reworkNumber: makeDocNumber('RWK'),
        jobOrderNumber: rwJobOrder,
        operationName: rwOperation.trim() || 'Rework',
        reworkQty: Number(rwQty),
        acceptedAfterQty: 0,
        rejectedAfterQty: 0,
        unit: rwUnit || 'PCS',
        responsibleDepartment: rwDept,
        reason: rwReason.trim(),
        status: 'Open',
        createdBy: user?.name || user?.email || 'QC',
        createdAtDisplay: nowDisplay(),
        createdAtMs: Date.now(),
      };
      try {
        await saveReworkOrderAction(record);
        onFeedback(`${isRTL ? 'تم إنشاء أمر إعادة التشغيل' : 'Rework Order created'}: ${record.reworkNumber}`, 'success');
        setRwReason('');
      } catch (err) {
        onFeedback(err instanceof Error ? err.message : 'Failed to create Rework Order', 'error');
      }
    };

    return (
      <div className="space-y-6">
        <form onSubmit={handleCreateRework} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-sky-600" />
            <span>{isRTL ? 'إنشاء أمر إعادة تشغيل (Rework Order)' : 'Create Rework Order'}</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <select value={rwJobOrder} onChange={(e) => setRwJobOrder(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="">{isRTL ? '— أمر الشغل * —' : '— Job Order * —'}</option>
              {csOrders.map((o) => {
                const jn = o.jobOrderNumber || o.id;
                return <option key={o.id} value={jn}>{jn} — {o.clientName || o.client}</option>;
              })}
            </select>
            <input type="text" value={rwOperation} onChange={(e) => setRwOperation(e.target.value)} placeholder="Operation" className="px-3 py-2 border border-slate-200 rounded-lg" />
            <input type="number" min={1} value={rwQty} onChange={(e) => setRwQty(e.target.value)} placeholder="Qty" className="px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums" />
            <input type="text" value={rwDept} onChange={(e) => setRwDept(e.target.value)} placeholder="Department" className="px-3 py-2 border border-slate-200 rounded-lg" />
            <input type="text" value={rwReason} onChange={(e) => setRwReason(e.target.value)} placeholder={isRTL ? 'سبب إعادة التشغيل *' : 'Rework Reason *'} className="px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <button type="submit" disabled={!canManageRework} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50">
            {isRTL ? 'إنشاء أمر إعادة تشغيل' : 'Create Rework Order'}
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
            {isRTL ? 'أوامر إعادة التشغيل وإعادة الفحص' : 'Rework Orders'} ({qualityReworkOrders.length})
          </div>
          {qualityReworkOrders.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">{t('common.noRecords', 'No matching records found.')}</div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-bold">Rework #</th>
                  <th className="py-2.5 px-3 font-bold">{t('common.jobOrder', 'Job #')}</th>
                  <th className="py-2.5 px-3 font-bold">Operation</th>
                  <th className="py-2.5 px-3 font-bold text-right">Qty / Acc / Rej</th>
                  <th className="py-2.5 px-3 font-bold">{t('common.status', 'Status')}</th>
                  <th className="py-2.5 px-4 font-bold">{t('common.actions', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {qualityReworkOrders.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{r.reworkNumber}</td>
                    <td className="py-2.5 px-3 font-mono">{r.jobOrderNumber}</td>
                    <td className="py-2.5 px-3">{r.operationName}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {formatNumber(r.reworkQty, 0)} / {formatNumber(r.acceptedAfterQty, 0)} / {formatNumber(r.rejectedAfterQty, 0)}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(r.status)}`}>
                        {translateStatus(r.status)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      {canManageRework && r.status !== 'Closed' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await saveReworkOrderAction({
                                ...r,
                                acceptedAfterQty: r.reworkQty,
                                status: 'Closed',
                              });
                              onFeedback(`${r.reworkNumber} completed & closed.`, 'success');
                            } catch (err) {
                              onFeedback(err instanceof Error ? err.message : 'Update failed', 'error');
                            }
                          }}
                          className="px-2.5 py-1 bg-emerald-600 text-white rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {isRTL ? 'اعتماد وإغلاق' : 'Complete Rework'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 15: Quality Releases & Certificate of Analysis (CoA)
  // ============================================================================
  if (activeScreen === 'releases') {
    const handleCreateRelease = async (e: React.FormEvent, approveNow: boolean) => {
      e.preventDefault();
      const cs = csOrders.find((o) => (o.jobOrderNumber || o.id) === relJobOrder);
      if (!relJobOrder || (Number(relQty) || 0) <= 0) {
        onFeedback(isRTL ? 'اختر أمر الشغل وأدخل الكمية المفرج عنها.' : 'Job Order and Released Qty are required.', 'error');
        return;
      }
      const fqc = qualityInspections.find((i) => i.id === relFqcId);
      const releaseRecord: QualityReleaseRecord = {
        id: makeDocNumber('QRL'),
        releaseNumber: makeDocNumber('QRL'),
        jobOrderNumber: relJobOrder,
        customer: cs?.clientName || cs?.client,
        bagDescription: cs?.bagDescription,
        fqcInspectionId: fqc?.id,
        fqcInspectionNumber: fqc?.inspectionNumber,
        releasedQty: Number(relQty),
        unit: relUnit || 'PCS',
        status: 'Pending',
        notes: relNotes.trim() || undefined,
        createdAtDisplay: nowDisplay(),
        createdAtMs: Date.now(),
      };
      try {
        await createOrApproveQualityReleaseAction({ release: releaseRecord, approveNow });
        onFeedback(`${isRTL ? 'تم حفظ إذن الإفراج' : 'Quality Release saved'}: ${releaseRecord.releaseNumber}`, 'success');
        setRelNotes('');
      } catch (err) {
        onFeedback(err instanceof Error ? err.message : 'Release blocked', 'error');
      }
    };

    return (
      <div className="space-y-6">
        <form onSubmit={(e) => handleCreateRelease(e, canApproveRelease)} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>{isRTL ? 'إذن الإفراج النهائي للشحن (Shipping Quality Gate)' : 'Final Quality Release & Shipping Gate'}</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <select value={relJobOrder} onChange={(e) => setRelJobOrder(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="">{isRTL ? '— أمر الشغل * —' : '— Job Order * —'}</option>
              {csOrders.map((o) => {
                const jn = o.jobOrderNumber || o.id;
                return <option key={o.id} value={jn}>{jn} — {o.clientName || o.client}</option>;
              })}
            </select>
            <select value={relFqcId} onChange={(e) => setRelFqcId(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="">{isRTL ? '— فحص FQC المرتبط (اختياري) —' : '— Link FQC Inspection (Optional) —'}</option>
              {qualityInspections.filter((i) => i.stage === 'FQC').map((f) => (
                <option key={f.id} value={f.id}>{f.inspectionNumber} ({f.outcome})</option>
              ))}
            </select>
            <input type="number" min={1} value={relQty} onChange={(e) => setRelQty(e.target.value)} placeholder="Released Qty" className="px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums" />
            <input type="text" value={relUnit} onChange={(e) => setRelUnit(e.target.value)} placeholder="Unit" className="px-3 py-2 border border-slate-200 rounded-lg" />
            <input type="text" value={relNotes} onChange={(e) => setRelNotes(e.target.value)} placeholder={isRTL ? 'ملاحظات الإفراج' : 'Release Notes'} className="px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div className="flex flex-wrap gap-2">
            {canApproveRelease && (
              <button type="submit" className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer">
                {isRTL ? 'إصدار واعتماد الإفراج النهائي' : 'Create & Approve Quality Release'}
              </button>
            )}
            <button
              type="button"
              onClick={(e) => handleCreateRelease(e, false)}
              className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold cursor-pointer"
            >
              {isRTL ? 'حفظ كمعلق للمراجعة' : 'Submit Pending Release'}
            </button>
          </div>
        </form>

        {/* Printable Certificate of Analysis View */}
        {printingCoa && (
          <div className="bg-white border-2 border-slate-900 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">PACKTEC PAPER BAG MANUFACTURING</div>
                <h4 className="text-lg font-bold text-slate-900">Certificate of Analysis (CoA) — {printingCoa.certificateNumber}</h4>
                <div className="text-xs text-slate-600 font-mono">
                  Job Order: {printingCoa.jobOrderNumber} · Release: {printingCoa.releaseNumber} · Issued: {printingCoa.issuedAtDisplay}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => window.print()} className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer">
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print CoA</span>
                </button>
                <button type="button" onClick={() => setPrintingCoa(null)} className="px-3 py-1.5 bg-slate-100 rounded-lg text-xs font-semibold cursor-pointer">
                  {t('common.close', 'Close')}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 text-xs">
              <div><span className="text-slate-500">Customer:</span> <strong>{printingCoa.customerName}</strong></div>
              <div><span className="text-slate-500">Product:</span> <strong>{printingCoa.bagDescription}</strong></div>
              <div><span className="text-slate-500">Released Qty:</span> <strong className="tabular-nums">{formatNumber(printingCoa.releasedQty, 0)} {printingCoa.unit}</strong></div>
            </div>
            <table className="w-full text-xs text-left border border-slate-200">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3 font-bold">Parameter</th>
                  <th className="py-2 px-3 font-bold">Measured</th>
                  <th className="py-2 px-3 font-bold">Specification</th>
                  <th className="py-2 px-3 font-bold">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {printingCoa.testSummary.map((row, idx) => (
                  <tr key={idx}>
                    <td className="py-2 px-3 font-semibold">{row.parameterName}</td>
                    <td className="py-2 px-3 font-mono">{row.measuredValue}</td>
                    <td className="py-2 px-3 text-slate-600">{row.specification}</td>
                    <td className="py-2 px-3 font-bold text-emerald-700">{row.result}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="text-xs text-slate-500">Authorized By: {printingCoa.issuedBy}</div>
          </div>
        )}

        {/* Releases Table */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
            {isRTL ? 'سجل الإفراجات وشهادات CoA' : 'Quality Releases'} ({qualityReleases.length}) · CoAs ({qualityCertificates.length})
          </div>
          {qualityReleases.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">{t('common.noRecords', 'No matching records found.')}</div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-bold">Release #</th>
                  <th className="py-2.5 px-3 font-bold">{t('common.jobOrder', 'Job #')}</th>
                  <th className="py-2.5 px-3 font-bold">{t('common.customer', 'Customer')}</th>
                  <th className="py-2.5 px-3 font-bold text-right">Released Qty</th>
                  <th className="py-2.5 px-3 font-bold">{t('common.status', 'Status')}</th>
                  <th className="py-2.5 px-4 font-bold">{t('common.actions', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {qualityReleases.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{r.releaseNumber}</td>
                    <td className="py-2.5 px-3 font-mono">{r.jobOrderNumber}</td>
                    <td className="py-2.5 px-3">{r.customer || '—'}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNumber(r.releasedQty, 0)} {r.unit}</td>
                    <td className="py-2.5 px-3">
                      <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(r.status)}`}>
                        {translateStatus(r.status)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {r.status === 'Pending' && canApproveRelease && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await createOrApproveQualityReleaseAction({ release: r, approveNow: true });
                                onFeedback(`${r.releaseNumber} approved.`, 'success');
                              } catch (err) {
                                onFeedback(err instanceof Error ? err.message : 'Approval blocked', 'error');
                              }
                            }}
                            className="px-2 py-1 bg-emerald-600 text-white rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {t('common.approve', 'Approve')}
                          </button>
                        )}
                        {r.status === 'Approved' && canIssueCoa && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const fqc = qualityInspections.find((i) => i.id === r.fqcInspectionId);
                                const cs = csOrders.find((o) => (o.jobOrderNumber || o.id) === r.jobOrderNumber);
                                const cert = await issueQualityCertificateAction({
                                  release: r,
                                  fqcInspection: fqc,
                                  csOrder: cs,
                                });
                                setPrintingCoa(cert);
                                onFeedback(`CoA issued: ${cert.certificateNumber}`, 'success');
                              } catch (err) {
                                onFeedback(err instanceof Error ? err.message : 'CoA generation failed', 'error');
                              }
                            }}
                            className="px-2 py-1 bg-slate-900 text-white rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {t('qms.action.issueCoa', 'Issue CoA')}
                          </button>
                        )}
                        {r.status === 'Approved' && canApproveRelease && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await revokeQualityReleaseAction({
                                  release: r,
                                  reason: 'Revoked by QA Release Approver',
                                });
                                onFeedback(`${r.releaseNumber} revoked.`, 'success');
                              } catch (err) {
                                onFeedback(err instanceof Error ? err.message : 'Revoke failed', 'error');
                              }
                            }}
                            className="px-2 py-1 border border-rose-300 text-rose-700 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {isRTL ? 'إلغاء الاعتماد' : 'Revoke'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 16: Supplier Quality Ratings
  // ============================================================================
  if (activeScreen === 'suppliers') {
    return (
      <div className="space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-600" />
              <span>{isRTL ? 'تقييم جودة الموردين المعتمد على البيانات الفعلية' : 'Supplier Quality Scorecard (Live IQC & NCR Engine)'}</span>
            </h3>
            <p className="text-xs text-slate-500">
              {isRTL ? 'يتم الحساب فقط من فحوصات الوارد وتقارير NCR الحقيقية بدون أرقام تقديرية' : 'Calculated strictly from recorded IQC inspections & NCRs — zero synthetic ratings'}
            </p>
          </div>
          <button
            type="button"
            disabled={!canManageSupplier}
            onClick={async () => {
              try {
                const res = await recalculateSupplierRatingsAction();
                onFeedback(
                  res.length > 0
                    ? `${res.length} supplier ratings updated.`
                    : isRTL
                    ? 'لا توجد فحوصات موارد IQC بموردين محددين لحساب التقييم.'
                    : 'No supplier IQC records found to rate yet.',
                  'success'
                );
              } catch (err) {
                onFeedback(err instanceof Error ? err.message : 'Recalculation failed', 'error');
              }
            }}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t('qms.action.recalcSuppliers', 'Recalculate From Live Records')}</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {supplierQualityRatings.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              {isRTL ? 'لا توجد تقييمات موردين محفوظة بعد. سجل فحوصات IQC ثم اضغط إعادة الاحتساب.' : 'No supplier ratings saved yet. Record IQC inspections and recalculate.'}
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-bold">Supplier</th>
                  <th className="py-2.5 px-3 font-bold text-right">Lots Inspected</th>
                  <th className="py-2.5 px-3 font-bold text-right">Accepted / Rejected</th>
                  <th className="py-2.5 px-3 font-bold text-right">NCRs</th>
                  <th className="py-2.5 px-3 font-bold text-right">Defect Rate %</th>
                  <th className="py-2.5 px-3 font-bold text-right">Score</th>
                  <th className="py-2.5 px-4 font-bold">Tier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {supplierQualityRatings.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-4 font-bold text-slate-900">{s.supplierName}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{s.totalLotsInspected}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{s.acceptedLots} / {s.rejectedLots}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{s.ncrCount}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatNumber(s.defectRatePct, 1)}%</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">{formatNumber(s.qualityScore, 1)}</td>
                    <td className="py-2.5 px-4">
                      <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(s.ratingTier)}`}>
                        {translateStatus(s.ratingTier)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // SCREEN 17: Customer Quality Complaints
  // ============================================================================
  const handleSaveComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmpCustomer.trim() || !cmpDesc.trim()) {
      onFeedback(isRTL ? 'اسم العميل ووصف الشكوى مطلوبان.' : 'Customer name and complaint description are required.', 'error');
      return;
    }
    const record: CustomerComplaintRecord = {
      id: makeDocNumber('CMP'),
      complaintNumber: makeDocNumber('CMP'),
      jobOrderNumber: cmpJobOrder || undefined,
      customerName: cmpCustomer.trim(),
      severity: cmpSeverity,
      affectedQty: Number(cmpQty) || 0,
      unit: 'PCS',
      description: cmpDesc.trim(),
      status: 'Registered',
      registeredBy: user?.name || user?.email || 'CS/QA',
      createdAtDisplay: nowDisplay(),
      createdAtMs: Date.now(),
    };
    try {
      await saveCustomerComplaintAction(record);
      onFeedback(`${isRTL ? 'تم تسجيل شكوى العميل' : 'Customer Complaint registered'}: ${record.complaintNumber}`, 'success');
      setCmpDesc('');
      setCmpQty('0');
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Failed to save complaint', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSaveComplaint} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <MessageSquareWarning className="w-4 h-4 text-amber-600" />
          <span>{isRTL ? 'تسجيل شكوى جودة عميل' : 'Register Customer Quality Complaint'}</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <select
            value={cmpJobOrder}
            onChange={(e) => {
              setCmpJobOrder(e.target.value);
              const cs = csOrders.find((o) => (o.jobOrderNumber || o.id) === e.target.value);
              if (cs) setCmpCustomer(cs.clientName || cs.client);
            }}
            className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
          >
            <option value="">{isRTL ? '— أمر الشغل —' : '— Job Order —'}</option>
            {csOrders.map((o) => {
              const jn = o.jobOrderNumber || o.id;
              return <option key={o.id} value={jn}>{jn} — {o.clientName || o.client}</option>;
            })}
          </select>
          <input type="text" value={cmpCustomer} onChange={(e) => setCmpCustomer(e.target.value)} placeholder={isRTL ? 'اسم العميل *' : 'Customer Name *'} className="px-3 py-2 border border-slate-200 rounded-lg" />
          <select value={cmpSeverity} onChange={(e) => setCmpSeverity(e.target.value as DefectSeverity)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
            <option value="Minor">Minor</option>
            <option value="Major">Major</option>
            <option value="Critical">Critical</option>
          </select>
          <input type="number" min={0} value={cmpQty} onChange={(e) => setCmpQty(e.target.value)} placeholder="Affected Qty" className="px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums" />
          <input type="text" value={cmpDesc} onChange={(e) => setCmpDesc(e.target.value)} placeholder={isRTL ? 'تفاصيل الشكوى *' : 'Complaint Description *'} className="px-3 py-2 border border-slate-200 rounded-lg" />
        </div>
        <button type="submit" disabled={!canManageComplaints} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50">
          {isRTL ? 'تسجيل الشكوى' : 'Register Complaint'}
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
          {isRTL ? 'سجل شكاوى العملاء' : 'Customer Quality Complaints'} ({customerComplaints.length})
        </div>
        {customerComplaints.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">{t('common.noRecords', 'No matching records found.')}</div>
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4 font-bold">Complaint #</th>
                <th className="py-2.5 px-3 font-bold">{t('common.customer', 'Customer')}</th>
                <th className="py-2.5 px-3 font-bold">{t('common.jobOrder', 'Job #')}</th>
                <th className="py-2.5 px-3 font-bold">Severity</th>
                <th className="py-2.5 px-3 font-bold">{t('common.status', 'Status')}</th>
                <th className="py-2.5 px-4 font-bold">{t('common.actions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customerComplaints.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 px-4 font-mono font-bold text-slate-900">{c.complaintNumber}</td>
                  <td className="py-2.5 px-3 font-semibold">{c.customerName}</td>
                  <td className="py-2.5 px-3 font-mono">{c.jobOrderNumber || '—'}</td>
                  <td className="py-2.5 px-3">
                    <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(c.severity)}`}>
                      {c.severity}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className={`inline-flex px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadgeClass(c.status)}`}>
                      {translateStatus(c.status)}
                    </span>
                  </td>
                  <td className="py-2.5 px-4">
                    {canManageComplaints && c.status !== 'Closed' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await saveCustomerComplaintAction({ ...c, status: 'Closed' });
                            onFeedback(`${c.complaintNumber} closed.`, 'success');
                          } catch (err) {
                            onFeedback(err instanceof Error ? err.message : 'Update failed', 'error');
                          }
                        }}
                        className="px-2.5 py-1 bg-emerald-600 text-white rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="w-3 h-3 inline mr-1" />
                        <span>{isRTL ? 'إغلاق الشكوى' : 'Close'}</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
