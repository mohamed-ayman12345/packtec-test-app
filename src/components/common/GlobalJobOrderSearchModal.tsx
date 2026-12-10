import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  ArrowRight,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Boxes,
  Layers,
  Cog,
  Headphones,
  Warehouse,
  Box,
  ShieldCheck,
} from 'lucide-react';
import { useErpData } from '../../contexts/ErpDataContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { GlobalJobSearchHit, searchJobOrdersGlobally } from '../../services/jobOrderService';

interface GlobalJobOrderSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToOrder: (
    hit: GlobalJobSearchHit,
    target: 'cs_system' | 'planning_system' | 'warehouse_system' | 'bag_studio_3d' | 'quality_system'
  ) => void;
}

export const GlobalJobOrderSearchModal: React.FC<GlobalJobOrderSearchModalProps> = ({
  isOpen,
  onClose,
  onNavigateToOrder,
}) => {
  const { t, isRtl } = useLanguage();
  const {
    csOrders,
    planningJobs,
    artworkVersions,
    bag3dConfigs,
    materialReservations,
    materialIssues,
    wipInventory,
    productionReceipts,
    finishedGoodsDeliveries,
    materialPurchaseRequests,
    goodsReceipts,
    qualityInspections,
    qualityNonconformances,
    qualityHolds,
    qualityReleases,
  } = useErpData();

  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  const results = useMemo(() => {
    return searchJobOrdersGlobally(query, {
      csOrders,
      planningJobs,
      artworkVersions,
      bag3dConfigs,
      materialReservations,
      materialIssues,
      wipInventory,
      productionReceipts,
      finishedGoodsDeliveries,
      materialPurchaseRequests,
      goodsReceipts,
      qualityInspections,
      qualityNcrs: qualityNonconformances,
      qualityHolds,
      qualityReleases,
    }).slice(0, 30);
  }, [
    query,
    csOrders,
    planningJobs,
    artworkVersions,
    bag3dConfigs,
    materialReservations,
    materialIssues,
    wipInventory,
    productionReceipts,
    finishedGoodsDeliveries,
    materialPurchaseRequests,
    goodsReceipts,
    qualityInspections,
    qualityNonconformances,
    qualityHolds,
    qualityReleases,
  ]);

  if (!isOpen) return null;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-start justify-center pt-12 p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-slate-200 flex items-center gap-3 bg-slate-50">
          <Search className="w-5 h-5 text-emerald-600 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isRtl
                ? 'ابحث برقم أمر الشغل، اسم العميل، PO/PI، كود ERP أو مواصفة الكيس...'
                : 'Search by Job Order #, Customer, Brand, PO/PI, ERP Code, or Bag Spec...'
            }
            className="flex-1 bg-transparent text-sm font-semibold text-slate-900 placeholder-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto divide-y divide-slate-100">
          {results.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              {isRtl ? 'لا توجد أوامر شغل مطابقة للبحث.' : 'No matching Job Orders found across ERP modules.'}
            </div>
          ) : (
            results.map((hit) => {
              const approvalsReady = Boolean(
                hit.csOrder &&
                  hit.csOrder.csRevised &&
                  hit.csOrder.artwork &&
                  hit.csOrder.plateArrived &&
                  hit.csOrder.mrp
              );
              return (
                <div key={hit.jobOrderNumber} className="p-4 hover:bg-slate-50/90 transition-colors space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-mono text-xs font-bold">
                          {hit.jobOrderNumber}
                        </span>
                        <span className="font-bold text-slate-900 text-sm">{hit.customer}</span>
                        {hit.brand && <span className="text-xs text-slate-500">({hit.brand})</span>}
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{hit.bagDescription || '—'}</p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold flex items-center gap-1 ${
                          hit.overallStatus.includes('Delivered') || hit.overallStatus.includes('Completed')
                            ? 'bg-emerald-100 text-emerald-800'
                            : hit.overallStatus.includes('Cancelled')
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {approvalsReady ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        <span>{hit.overallStatus}</span>
                      </span>
                    </div>
                  </div>

                  {/* Linked Module Counters */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-mono">
                      CS: {hit.csOrder ? (hit.csOrder.transferredToManufacturing ? 'Transferred' : 'Active') : 'N/A'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-mono">
                      Mfg Job: {hit.planningJob ? hit.planningJob.status : 'Not Scheduled'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-mono">
                      Artwork v{hit.artworkVersionsCount} · 3D: {hit.bag3dApproved ? 'Approved' : hit.has3dConfig ? 'Draft' : 'None'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-mono">
                      WMS Res: {hit.reservationsCount} · Issues: {hit.issuesCount} · WIP: {hit.wipRecordsCount} · FG: {hit.fgReceiptsCount} · Del: {hit.deliveriesCount}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-mono">
                      QMS: {hit.qcInspectionsCount} QC · NCR: {hit.openNcrsCount} · Hold: {hit.activeHoldsCount} · Rel: {hit.qualityReleaseStatus}
                    </span>
                    {hit.csOrder && !approvalsReady && (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        <span>Approvals Pending</span>
                      </span>
                    )}
                  </div>

                  {/* Direct Module Jumps */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {hit.csOrder && (
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateToOrder(hit, 'cs_system');
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Headphones className="w-3 h-3" />
                        <span>{t('nav.csSystem', 'CS & Approvals')}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateToOrder(hit, 'bag_studio_3d');
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Box className="w-3 h-3" />
                      <span>{t('nav.bagStudio3d', '3D Bag Studio')}</span>
                    </button>
                    {hit.planningJob && (
                      <button
                        type="button"
                        onClick={() => {
                          onNavigateToOrder(hit, 'planning_system');
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Cog className="w-3 h-3" />
                        <span>{t('nav.planningSystem', 'Planning')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateToOrder(hit, 'warehouse_system');
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Warehouse className="w-3 h-3" />
                      <span>{t('nav.warehouseWms', 'Warehouse WMS')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateToOrder(hit, 'quality_system');
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span>{t('nav.qualitySystem', 'Quality QMS')}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>
            <Layers className="w-3.5 h-3.5 inline mr-1 text-emerald-600" />
            {results.length} {isRtl ? 'أمر شغل مرتبط' : 'linked job order(s) shown'}
          </span>
          <span className="font-mono">
            <Boxes className="w-3.5 h-3.5 inline mr-1 text-slate-400" />
            ESC to close
          </span>
        </div>
      </div>
    </div>
  );
};
