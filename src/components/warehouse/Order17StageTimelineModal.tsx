import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Layers,
  Package,
  X,
  XCircle,
} from 'lucide-react';
import { useErpData } from '../../contexts/ErpDataContext';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  buildOrder20StageTimeline,
  computeManufacturingMaterialTracking,
  computeOrderReadiness,
} from '../../services/erpIntegrationService';
import { resolveOrderJobNumber } from '../../services/jobOrderService';

interface Order17StageTimelineModalProps {
  salesOrderId: string | null;
  onClose: () => void;
  onNavigateModule?: (
    system: 'cs_system' | 'mrp_materials' | 'warehouse_system' | 'planning_system' | 'bag_studio_3d' | 'quality_system',
    warehouseTab?: string
  ) => void;
}

export const Order17StageTimelineModal: React.FC<Order17StageTimelineModalProps> = ({
  salesOrderId,
  onClose,
  onNavigateModule,
}) => {
  const { language, isRtl } = useLanguage();
  const {
    csOrders,
    planningJobs,
    inventoryBalances,
    warehouseItems,
    materialReservations,
    materialPurchaseRequests,
    materialIssues,
    materialReturns,
    productionReceipts,
    finishedGoodsDeliveries,
    mrpMaterials,
    qualityInspections,
    qualityReleases,
    qualityHolds,
  } = useErpData();

  const data = useMemo(() => {
    if (!salesOrderId) return null;
    const csOrder = csOrders.find(
      (c) =>
        c.id === salesOrderId ||
        (c.jobOrderNumber || '').toUpperCase() === salesOrderId.toUpperCase()
    );
    const planningJob = planningJobs.find(
      (j) =>
        j.id === salesOrderId ||
        j.csOrderId === csOrder?.id ||
        j.salesOrderId === csOrder?.id ||
        (j.jobOrderNumber || '').toUpperCase() === salesOrderId.toUpperCase()
    );
    const jobNumber = resolveOrderJobNumber(csOrder, planningJob) || salesOrderId;
    const readiness = computeOrderReadiness({
      csOrder,
      planningJob,
      inventoryBalances,
      warehouseItems,
      materialReservations,
      productionReceipts,
      fgDeliveries: finishedGoodsDeliveries,
      mrpMaterials,
    });
    const stages = buildOrder20StageTimeline({
      csOrder,
      planningJob,
      readiness,
      reservations: materialReservations,
      purchaseRequests: materialPurchaseRequests,
      materialIssues,
      productionReceipts,
      fgDeliveries: finishedGoodsDeliveries,
      qualityInspections,
      qualityReleases,
      qualityHolds,
    });
    const moTracking = planningJob
      ? computeManufacturingMaterialTracking({
          job: planningJob,
          csOrder,
          warehouseItems,
          reservations: materialReservations,
          materialIssues,
          materialReturns,
          productionReceipts,
        })
      : null;
    return { csOrder, planningJob, jobNumber, readiness, stages, moTracking };
  }, [
    salesOrderId,
    csOrders,
    planningJobs,
    inventoryBalances,
    warehouseItems,
    materialReservations,
    materialPurchaseRequests,
    materialIssues,
    materialReturns,
    productionReceipts,
    finishedGoodsDeliveries,
    mrpMaterials,
    qualityInspections,
    qualityReleases,
    qualityHolds,
  ]);

  if (!salesOrderId || !data) return null;

  const { csOrder, planningJob, jobNumber, readiness, stages, moTracking } = data;
  const completedCount = stages.filter((s) => s.status === 'completed').length;
  const delayedCount = stages.filter((s) => s.isDelayed).length;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
    >
      <div className="bg-white w-full max-w-5xl rounded-2xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm sm:text-base font-bold">
                {language === 'ar'
                  ? `أمر شغل #${jobNumber} — دورة الحياة الكاملة (20 مرحلة)`
                  : `Job Order #${jobNumber} — 20-Stage Live ERP Lifecycle & Readiness`}
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-bold border border-emerald-500/30">
                {completedCount} / {stages.length} {language === 'ar' ? 'مكتمل' : 'Stages Complete'}
              </span>
              {delayedCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[11px] font-bold border border-rose-500/30">
                  {delayedCount} {language === 'ar' ? 'متأخر' : 'Delayed'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              {csOrder?.client || planningJob?.customer || 'Client'} · {csOrder?.bagDescription || planningJob?.bagDescription}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Live Inventory & Output Readiness */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
              <div className="text-[11px] text-slate-500 font-semibold">
                {language === 'ar' ? 'المطلوب مقابل التام المتاح' : 'Ordered vs FG Available'}
              </div>
              <div className="text-sm font-black font-mono text-slate-900 mt-1">
                {readiness.plannedQty.toLocaleString()} / {readiness.fgAvailable.toLocaleString()} pcs
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {language === 'ar' ? 'المطلوب تصنيعه:' : 'Req Prod:'} {readiness.requiredProductionQty.toLocaleString()} pcs
              </div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
              <div className="text-[11px] text-slate-500 font-semibold">
                {language === 'ar' ? 'الإنتاج (مقبول / مرفوض)' : 'Production (Accepted / Rej)'}
              </div>
              <div className="text-sm font-black font-mono text-emerald-700 mt-1">
                {readiness.acceptedQty.toLocaleString()} / {readiness.rejectedQty.toLocaleString()}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {language === 'ar' ? 'متبقي للإنتاج:' : 'Remaining Prod:'} {readiness.remainingProductionQty.toLocaleString()} pcs
              </div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
              <div className="text-[11px] text-slate-500 font-semibold">
                {language === 'ar' ? 'حالة التسليم والشحن' : 'Delivery Progress'}
              </div>
              <div className="text-sm font-black font-mono text-blue-700 mt-1">
                {readiness.dispatchedQty.toLocaleString()} {language === 'ar' ? 'تم شحنه' : 'dispatched'}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {language === 'ar' ? 'تم التسليم:' : 'Delivered:'} {readiness.deliveredQty.toLocaleString()} · Rem: {readiness.remainingDeliveryQty.toLocaleString()}
              </div>
            </div>
            <div
              className={`p-3 rounded-xl border ${
                readiness.blockerReasons.length === 0
                  ? 'border-emerald-200 bg-emerald-50'
                  : 'border-amber-200 bg-amber-50'
              }`}
            >
              <div className="text-[11px] font-semibold text-slate-700">
                {language === 'ar' ? 'الجاهزية التشغيلية' : 'Operational Readiness'}
              </div>
              <div className="text-sm font-black mt-1">
                {readiness.blockerReasons.length === 0 ? (
                  <span className="text-emerald-700">{language === 'ar' ? 'جاهز للتشغيل' : 'Ready / Clear'}</span>
                ) : (
                  <span className="text-amber-800">
                    {readiness.blockerReasons.length} {language === 'ar' ? 'معوقات' : 'Blocker(s)'}
                  </span>
                )}
              </div>
              {readiness.blockerReasons.length > 0 && (
                <div className="text-[10px] text-amber-800 mt-0.5 line-clamp-2">
                  {readiness.blockerReasons.join(' · ')}
                </div>
              )}
            </div>
          </div>

          {/* Shortage Callout */}
          {readiness.materialShortageDetails.length > 0 && (
            <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 space-y-1.5">
              <div className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>
                  {language === 'ar'
                    ? 'عجز خامات مكتشف مقارنة برصيد المخزن الفعلي'
                    : 'Material Shortages Detected vs Live Warehouse Stock'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {readiness.materialShortageDetails.map((s) => (
                  <div key={s.itemCode + s.itemName} className="text-xs bg-white/80 rounded-lg px-2.5 py-1.5 border border-rose-200 flex items-center justify-between">
                    <span className="font-semibold text-slate-800">{s.itemName}</span>
                    <span className="font-mono font-bold text-rose-700">
                      Short {s.shortageQty} {s.unit} (Avail {s.availableQty}/{s.requiredQty})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 20-Stage Grid */}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
              {language === 'ar'
                ? 'التتبع الشامل عبر 20 مرحلة من المبيعات حتى التسليم'
                : 'End-to-End 20-Stage Traceability'}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {stages.map((s) => {
                const badgeCls =
                  s.status === 'completed'
                    ? 'bg-emerald-50 border-emerald-200'
                    : s.status === 'in_progress'
                    ? 'bg-blue-50 border-blue-200'
                    : s.status === 'blocked'
                    ? 'bg-rose-50 border-rose-200'
                    : s.status === 'skipped'
                    ? 'bg-slate-50/60 border-slate-200 opacity-75'
                    : 'bg-slate-50 border-slate-200';
                return (
                  <div key={s.key} className={`p-3 rounded-xl border ${badgeCls} flex flex-col justify-between gap-1.5`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          {s.index}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {language === 'ar' && s.labelAr ? s.labelAr : s.label}
                          </div>
                          {s.responsibleDepartment && (
                            <div className="text-[10px] text-slate-500 truncate">
                              {s.responsibleDepartment}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {s.isDelayed && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-bold">
                            {language === 'ar' ? 'متأخر' : 'DELAY'}
                          </span>
                        )}
                        {s.status === 'completed' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : s.status === 'blocked' ? (
                          <XCircle className="w-4 h-4 text-rose-600" />
                        ) : (
                          <Clock className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-600 space-y-0.5 pl-7">
                      {s.quantityDisplay && <div className="font-mono font-semibold text-slate-800">{s.quantityDisplay}</div>}
                      {s.referenceNumber && <div className="font-mono text-[10px] text-slate-500">Ref: {s.referenceNumber}</div>}
                      {s.timestamp && <div className="text-[10px] text-slate-500">{s.timestamp}</div>}
                      {s.responsibleUser && <div className="text-[10px] text-slate-500">By: {s.responsibleUser}</div>}
                      {s.notes && <div className="text-[10px] text-slate-600 line-clamp-2">{s.notes}</div>}
                    </div>
                    {onNavigateModule && s.targetSystem && (
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateModule(s.targetSystem!, s.targetTab);
                          onClose();
                        }}
                        className="mt-1 ml-7 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                      >
                        <span>{language === 'ar' ? 'فتح القسم' : 'Open Module'}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* MO Material Consumption Summary */}
          {moTracking && moTracking.lines.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2 text-xs font-bold text-slate-900">
                <Package className="w-4 h-4 text-indigo-600" />
                <span>Manufacturing Material Tracking (Planned vs Issued vs Consumed vs Returned)</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2">Material</th>
                      <th className="px-3 py-2 text-right">Planned</th>
                      <th className="px-3 py-2 text-right">Reserved</th>
                      <th className="px-3 py-2 text-right">Issued</th>
                      <th className="px-3 py-2 text-right">Consumed</th>
                      <th className="px-3 py-2 text-right">Returned</th>
                      <th className="px-3 py-2 text-right">Variance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {moTracking.lines.map((l) => (
                      <tr key={l.itemId}>
                        <td className="px-3 py-2 font-semibold text-slate-800">{l.itemName}</td>
                        <td className="px-3 py-2 text-right font-mono">{l.plannedQty} {l.unit}</td>
                        <td className="px-3 py-2 text-right font-mono">{l.reservedQty}</td>
                        <td className="px-3 py-2 text-right font-mono">{l.issuedQty}</td>
                        <td className="px-3 py-2 text-right font-mono">{l.actualConsumedQty}</td>
                        <td className="px-3 py-2 text-right font-mono">{l.returnedQty}</td>
                        <td className={`px-3 py-2 text-right font-mono font-bold ${l.varianceQty > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                          {l.varianceQty > 0 ? `+${l.varianceQty}` : l.varianceQty}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
