import React, { useState } from 'react';
import {
  ShoppingCart,
  Clock,
  AlertTriangle,
  RotateCcw,
  Factory,
  Info,
  ArrowUpRight,
  CheckCircle2,
  PackageCheck,
  Boxes,
  FileSpreadsheet,
  Truck,
  Layers,
} from 'lucide-react';
import { Order } from '../../types';
import { useErpData } from '../../contexts/ErpDataContext';
import { useLanguage } from '../../i18n/LanguageContext';

interface OverviewViewProps {
  onSelectOrder: (order: Order) => void;
  onNavigateToTab: (tab: any) => void;
  onNavigateToSystem?: (
    sys: 'cs_system' | 'planning_system' | 'warehouse_system' | 'mrp_materials' | 'bag_studio_3d' | 'quality_system'
  ) => void;
  searchQuery: string;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  onSelectOrder,
  onNavigateToTab,
  onNavigateToSystem,
  searchQuery,
}) => {
  const { orders, overviewKpis, bagTypeAnalysis, customerVolume } = useErpData();
  const { t, isRTL } = useLanguage();

  const [selectedFilter, setSelectedFilter] = useState<{
    type: 'kpi' | 'bagType' | 'customer' | null;
    value: string | null;
    label: string | null;
  }>({ type: null, value: null, label: null });

  const in7Days = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];

  const openOrders = orders.filter((o) => o.status !== 'Completed');
  const filteredOrders = openOrders.filter((order) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match =
        order.id.toLowerCase().includes(q) ||
        order.customer.toLowerCase().includes(q) ||
        order.productDescription.toLowerCase().includes(q) ||
        order.salesRep.toLowerCase().includes(q);
      if (!match) return false;
    }

    if (!selectedFilter.type) return true;

    if (selectedFilter.type === 'kpi') {
      if (selectedFilter.value === 'late') return order.isLate;
      if (selectedFilter.value === 'risk') return order.isRisk;
      if (selectedFilter.value === 'due7') return order.deadline <= in7Days;
      if (selectedFilter.value === 'printing') return order.phase === 'Printing';
      if (selectedFilter.value === 'converting') return order.phase === 'Converting';
      if (selectedFilter.value === 'waiting') return order.phase === 'Waiting';
      return true;
    }

    if (selectedFilter.type === 'bagType') {
      return order.bagType.toLowerCase() === selectedFilter.value?.toLowerCase();
    }

    if (selectedFilter.type === 'customer') {
      return order.customer === selectedFilter.value;
    }

    return true;
  });

  // Live Delivery Risk Donut calculations
  const totalDeadlineOrders = openOrders.length;
  const lateCount = openOrders.filter((o) => o.isLate).length;
  const dueSoonCount = openOrders.filter((o) => !o.isLate && o.deadline <= in7Days).length;
  const onTrackCount = Math.max(0, totalDeadlineOrders - lateCount - dueSoonCount);

  const latePct = totalDeadlineOrders > 0 ? (lateCount / totalDeadlineOrders) * 100 : 0;
  const dueSoonPct = totalDeadlineOrders > 0 ? (dueSoonCount / totalDeadlineOrders) * 100 : 0;
  const deadlineConic =
    totalDeadlineOrders > 0
      ? `conic-gradient(#EF4444 0% ${latePct}%, #F59E0B ${latePct}% ${latePct + dueSoonPct}%, #10B981 ${latePct + dueSoonPct}% 100%)`
      : 'conic-gradient(#E2E8F0 0% 100%)';

  // Live Expected Late Donut calculations
  const riskCount = openOrders.filter((o) => o.isRisk).length;
  const onScheduleCount = Math.max(0, totalDeadlineOrders - riskCount);
  const riskPct = totalDeadlineOrders > 0 ? (riskCount / totalDeadlineOrders) * 100 : 0;
  const futureConic =
    totalDeadlineOrders > 0
      ? `conic-gradient(#EA580C 0% ${riskPct}%, #10B981 ${riskPct}% 100%)`
      : 'conic-gradient(#E2E8F0 0% 100%)';

  const maxCustomerWeight = Math.max(1, ...customerVolume.map((c) => c.rawWeight));

  return (
    <div className="space-y-6" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Live ERP Operations & WMS Summary Strip */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
              {t('kpi.erpOperationsTitle', 'Live ERP Operations & Warehouse Control')}
            </h2>
          </div>
          <span className="text-[11px] font-semibold text-slate-400">
            {t('kpi.singleSourceTruth', 'Single Source of Truth: Sales Orders → Manufacturing → Warehouse WMS')}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          <button
            type="button"
            onClick={() => onNavigateToSystem?.('cs_system')}
            className="text-left p-3 rounded-xl border border-amber-200/80 bg-amber-50/40 hover:bg-amber-50 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-amber-700">
              <span className="text-[11px] font-bold">{t('kpi.pendingApprovals', 'Pending Approvals')}</span>
              <Clock className="w-3.5 h-3.5" />
            </div>
            <div className="text-xl font-black font-mono text-slate-900 mt-1">
              {overviewKpis.pendingApprovalsCount}
            </div>
            <div className="text-[10px] text-amber-700/80 font-semibold mt-0.5">
              CS · Artwork · Plate · MRP
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateToSystem?.('planning_system')}
            className="text-left p-3 rounded-xl border border-blue-200/80 bg-blue-50/40 hover:bg-blue-50 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-blue-700">
              <span className="text-[11px] font-bold">{t('kpi.inManufacturing', 'In Manufacturing')}</span>
              <Factory className="w-3.5 h-3.5" />
            </div>
            <div className="text-xl font-black font-mono text-slate-900 mt-1">
              {overviewKpis.inManufacturingCount}
            </div>
            <div className="text-[10px] text-blue-700/80 font-semibold mt-0.5">
              WIP: {overviewKpis.activeWipQty.toLocaleString()} {t('common.pcs', 'pcs')}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateToSystem?.('warehouse_system')}
            className="text-left p-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 hover:bg-emerald-50 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-emerald-700">
              <span className="text-[11px] font-bold">{t('kpi.readyToDispatch', 'Ready to Dispatch')}</span>
              <Truck className="w-3.5 h-3.5" />
            </div>
            <div className="text-xl font-black font-mono text-slate-900 mt-1">
              {overviewKpis.readyToDispatchCount}
            </div>
            <div className="text-[10px] text-emerald-700/80 font-semibold mt-0.5">
              FG: {overviewKpis.fgOnHandQty.toLocaleString()} {t('common.pcs', 'pcs')}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateToTab('completed')}
            className="text-left p-3 rounded-xl border border-teal-200/80 bg-teal-50/40 hover:bg-teal-50 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-teal-700">
              <span className="text-[11px] font-bold">{t('kpi.completedOrders', 'Completed')}</span>
              <CheckCircle2 className="w-3.5 h-3.5" />
            </div>
            <div className="text-xl font-black font-mono text-slate-900 mt-1">
              {overviewKpis.completedOrdersCount}
            </div>
            <div className="text-[10px] text-teal-700/80 font-semibold mt-0.5">
              {t('kpi.delayedOrders', 'Delayed')}: {overviewKpis.delayedOrdersCount}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateToSystem?.('warehouse_system')}
            className="text-left p-3 rounded-xl border border-rose-200/80 bg-rose-50/40 hover:bg-rose-50 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-rose-700">
              <span className="text-[11px] font-bold">{t('kpi.lowStockAlerts', 'Low Stock Alerts')}</span>
              <Boxes className="w-3.5 h-3.5" />
            </div>
            <div className="text-xl font-black font-mono text-rose-700 mt-1">
              {overviewKpis.lowStockAlertsCount}
            </div>
            <div className="text-[10px] text-rose-700/80 font-semibold mt-0.5">
              {t('kpi.reservedMaterial', 'Reserved')}: {overviewKpis.reservedMaterialQty.toLocaleString()}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateToSystem?.('mrp_materials')}
            className="text-left p-3 rounded-xl border border-indigo-200/80 bg-indigo-50/40 hover:bg-indigo-50 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-indigo-700">
              <span className="text-[11px] font-bold">{t('kpi.openPrPo', 'Open PR / PO')}</span>
              <FileSpreadsheet className="w-3.5 h-3.5" />
            </div>
            <div className="text-xl font-black font-mono text-slate-900 mt-1">
              {overviewKpis.openPrsCount} / {overviewKpis.openPosCount}
            </div>
            <div className="text-[10px] text-indigo-700/80 font-semibold mt-0.5">
              <span className="inline-flex items-center gap-1">
                <Layers className="w-2.5 h-2.5" /> {t('kpi.procurementPipeline', 'Procurement Pipeline')}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* 5 Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div
          onClick={() =>
            setSelectedFilter({ type: 'kpi', value: 'all', label: 'All Open Orders' })
          }
          className={`bg-white p-5 rounded-2xl border transition-all cursor-pointer shadow-xs hover:shadow-md relative overflow-hidden group ${
            selectedFilter.type === 'kpi' && selectedFilter.value === 'all'
              ? 'border-blue-500 ring-2 ring-blue-500/20 bg-blue-50/20'
              : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="w-full h-1 bg-blue-500 absolute top-0 left-0" />
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-500">Open Orders</span>
          </div>
          <div className="mt-4">
            <div className="text-3xl font-black text-slate-900 font-mono tracking-tight group-hover:text-blue-600 transition-colors">
              {overviewKpis.openOrders}
            </div>
            <div className="text-xs text-blue-600 font-bold mt-1">
              {overviewKpis.salesOrdersCount} Sales Orders
            </div>
          </div>
        </div>

        <div
          onClick={() =>
            setSelectedFilter({ type: 'kpi', value: 'due7', label: 'Orders Due in 7 Days' })
          }
          className={`bg-white p-5 rounded-2xl border transition-all cursor-pointer shadow-xs hover:shadow-md relative overflow-hidden group ${
            selectedFilter.type === 'kpi' && selectedFilter.value === 'due7'
              ? 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-50/20'
              : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="w-full h-1 bg-amber-500 absolute top-0 left-0" />
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-500">Due in 7 Days</span>
          </div>
          <div className="mt-4">
            <div className="text-3xl font-black text-slate-900 font-mono tracking-tight group-hover:text-amber-600 transition-colors">
              {overviewKpis.dueIn7Days}
            </div>
            <div className="text-xs text-amber-600 font-bold mt-1">by Deadline</div>
          </div>
        </div>

        <div
          onClick={() =>
            setSelectedFilter({ type: 'kpi', value: 'late', label: 'Late Deliveries (Past Deadline)' })
          }
          className={`bg-white p-5 rounded-2xl border transition-all cursor-pointer shadow-xs hover:shadow-md relative overflow-hidden group ${
            selectedFilter.type === 'kpi' && selectedFilter.value === 'late'
              ? 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/20'
              : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="w-full h-1 bg-rose-500 absolute top-0 left-0" />
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-500">Late Deliveries</span>
          </div>
          <div className="mt-4">
            <div className="text-3xl font-black text-rose-600 font-mono tracking-tight">
              {overviewKpis.lateDeliveries}
            </div>
            <div className="text-xs text-rose-500 font-bold mt-1">Past Deadline</div>
          </div>
        </div>

        <div
          onClick={() =>
            setSelectedFilter({ type: 'kpi', value: 'risk', label: 'Risk of Delay' })
          }
          className={`bg-white p-5 rounded-2xl border transition-all cursor-pointer shadow-xs hover:shadow-md relative overflow-hidden group ${
            selectedFilter.type === 'kpi' && selectedFilter.value === 'risk'
              ? 'border-purple-500 ring-2 ring-purple-500/20 bg-purple-50/20'
              : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="w-full h-1 bg-purple-500 absolute top-0 left-0" />
          <div className="flex items-start justify-between">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <RotateCcw className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-slate-500">Risk of Delay</span>
          </div>
          <div className="mt-4">
            <div className="text-3xl font-black text-slate-900 font-mono tracking-tight group-hover:text-purple-600 transition-colors">
              {overviewKpis.riskOfDelay}
            </div>
            <div className="text-xs text-purple-600 font-bold mt-1">Exp. Delivery &gt; Deadline</div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs relative overflow-hidden">
          <div className="w-full h-1 bg-emerald-500 absolute top-0 left-0" />
          <div className="flex items-center justify-between mb-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Factory className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold text-slate-500">Phases</span>
          </div>
          <div className="space-y-1.5 text-xs mt-3">
            <div
              onClick={() =>
                setSelectedFilter({ type: 'kpi', value: 'printing', label: 'Phase: Printing' })
              }
              className="flex justify-between items-center py-0.5 hover:text-emerald-600 cursor-pointer font-medium transition-colors"
            >
              <span className="text-slate-600">Printing:</span>
              <span className="font-mono font-bold text-slate-900">{overviewKpis.productionPhases.printing}</span>
            </div>
            <div
              onClick={() =>
                setSelectedFilter({ type: 'kpi', value: 'converting', label: 'Phase: Converting' })
              }
              className="flex justify-between items-center py-0.5 hover:text-emerald-600 cursor-pointer font-medium transition-colors"
            >
              <span className="text-slate-600">Converting:</span>
              <span className="font-mono font-bold text-slate-900">{overviewKpis.productionPhases.converting}</span>
            </div>
            <div
              onClick={() =>
                setSelectedFilter({ type: 'kpi', value: 'waiting', label: 'Phase: Waiting' })
              }
              className="flex justify-between items-center py-0.5 hover:text-emerald-600 cursor-pointer font-medium transition-colors"
            >
              <span className="text-slate-600">Waiting:</span>
              <span className="font-mono font-bold text-slate-900">{overviewKpis.productionPhases.waiting}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Second Row: Bag Type Analysis + Order Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Bag Type Analysis <span className="text-xs text-slate-400 font-normal">(Active Orders)</span>
            </h2>
            <span className="text-xs text-slate-400">Total: {overviewKpis.totalPcs} Pcs</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <th className="pb-2.5">BAG TYPE</th>
                  <th className="pb-2.5 text-right">TOTAL PCS</th>
                  <th className="pb-2.5 text-right">TOTAL WEIGHT (TON)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 font-medium">
                {bagTypeAnalysis.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-slate-400">
                      No active orders recorded yet.
                    </td>
                  </tr>
                ) : (
                  bagTypeAnalysis.map((item) => {
                    const isSelected =
                      selectedFilter.type === 'bagType' &&
                      selectedFilter.value?.toLowerCase() === item.bagType.toLowerCase();

                    return (
                      <tr
                        key={item.bagType}
                        onClick={() =>
                          setSelectedFilter({
                            type: 'bagType',
                            value: item.bagType,
                            label: `Bag Type: ${item.bagType}`,
                          })
                        }
                        className={`hover:bg-slate-50 transition-colors cursor-pointer ${
                          isSelected ? 'bg-blue-50/80 text-blue-900 font-semibold' : 'text-slate-700'
                        }`}
                      >
                        <td className="py-2.5 font-semibold text-slate-900 flex items-center gap-2">
                          <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-blue-600' : 'bg-slate-300'}`} />
                          {item.bagType}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{item.totalPcs}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-500">
                          {item.totalWeight}
                        </td>
                      </tr>
                    );
                  })
                )}
                <tr className="bg-slate-50 font-bold border-t border-slate-200 text-slate-900">
                  <td className="py-2.5 pl-2">TOTAL</td>
                  <td className="py-2.5 text-right font-mono">{overviewKpis.totalPcs}</td>
                  <td className="py-2.5 text-right font-mono pr-1">{overviewKpis.totalWeightTon} t</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900">Order Details</h2>
                {selectedFilter.label && (
                  <span className="text-xs bg-blue-50 text-blue-700 font-semibold px-2 py-0.5 rounded-full border border-blue-200 flex items-center gap-1">
                    <span>{selectedFilter.label}</span>
                    <button
                      onClick={() => setSelectedFilter({ type: null, value: null, label: null })}
                      className="hover:text-blue-900 ml-1 cursor-pointer"
                    >
                      ✕
                    </button>
                  </span>
                )}
              </div>
              <span className="text-xs text-slate-400">
                {selectedFilter.type ? `${filteredOrders.length} matching records` : `${filteredOrders.length} active orders`}
              </span>
            </div>

            <div className="mt-4 min-h-[260px] max-h-[320px] overflow-y-auto">
              {filteredOrders.length > 0 ? (
                <div className="space-y-2">
                  {filteredOrders.slice(0, 8).map((order) => (
                    <div
                      key={order.id}
                      onClick={() => onSelectOrder(order)}
                      className="p-3 bg-slate-50/80 hover:bg-blue-50/60 rounded-xl border border-slate-100 hover:border-blue-200 transition-all flex items-center justify-between cursor-pointer group"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-xs text-blue-600 group-hover:text-blue-700">
                            {order.id}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {order.customer}
                          </span>
                          {order.isLate && (
                            <span className="text-[10px] bg-rose-50 text-rose-600 border border-rose-200 px-1.5 py-0.2 rounded font-medium">
                              Late
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">
                          {order.productDescription}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 text-right">
                        <div>
                          <div className="text-xs font-mono font-bold text-slate-800">
                            {order.orderQty.toLocaleString()} Pcs
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {order.totalWeightTon}t · {order.phase}
                          </div>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors" />
                      </div>
                    </div>
                  ))}
                  {filteredOrders.length > 8 && (
                    <button
                      onClick={() => onNavigateToTab('sales')}
                      className="w-full py-2 text-xs font-semibold text-blue-600 hover:text-blue-700 text-center cursor-pointer"
                    >
                      View all {filteredOrders.length} orders in Sales Orders →
                    </button>
                  )}
                </div>
              ) : (
                <div className="h-56 flex flex-col items-center justify-center text-center p-6 text-slate-400">
                  <div className="w-12 h-12 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center mb-2">
                    <Info className="w-6 h-6 text-slate-300" />
                  </div>
                  <p className="text-sm font-medium text-slate-600">
                    {openOrders.length === 0
                      ? 'No live sales or production orders added yet'
                      : 'No matching orders for the current filter'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm">
                    Create orders in CS Classic or Manufacturing Planning to see live factory analytics here.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Pack-tec Factory Operations</span>
            <button
              onClick={() => onNavigateToTab('sales')}
              className="text-blue-600 hover:text-blue-700 font-semibold cursor-pointer"
            >
              Open Full Sales Backlog →
            </button>
          </div>
        </div>
      </div>

      {/* Third Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Customer Orders Volume
            </h2>
            <span className="text-xs text-slate-400">Tonnage Breakdown</span>
          </div>

          <div className="space-y-3">
            {customerVolume.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Customer volume bars will populate automatically as orders are recorded.
              </div>
            ) : (
              customerVolume.slice(0, 8).map((c) => {
                const pct = Math.min(100, Math.round((c.rawWeight / maxCustomerWeight) * 100));
                const isSelected = selectedFilter.type === 'customer' && selectedFilter.value === c.name;

                return (
                  <div
                    key={c.name}
                    onClick={() =>
                      setSelectedFilter({
                        type: 'customer',
                        value: c.name,
                        label: `Customer: ${c.name}`,
                      })
                    }
                    className="group cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800 truncate max-w-[240px] group-hover:text-blue-600 transition-colors">
                        {c.name}
                      </span>
                      <span className="text-slate-500 font-mono text-[11px] shrink-0">
                        {c.pcs} | {c.weight}
                      </span>
                    </div>
                    <div className="w-full h-4 bg-slate-100 rounded-md overflow-hidden relative">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full transition-all duration-500 ${
                          isSelected ? 'bg-blue-700' : 'bg-blue-600 group-hover:bg-blue-500'
                        }`}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Delivery Risk (Deadline) Donut */}
        <div className="lg:col-span-3 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 mb-1">
              Delivery Risk (Deadline)
            </h2>
            <p className="text-xs text-slate-400">Schedule adherence status</p>

            <div className="relative my-6 flex items-center justify-center">
              <div className="w-40 h-40 rounded-full relative overflow-hidden flex items-center justify-center shadow-inner">
                <div className="absolute inset-0" style={{ background: deadlineConic }} />
                <div className="w-24 h-24 bg-white rounded-full flex flex-col items-center justify-center z-10 shadow-xs">
                  <span className="text-2xl font-extrabold text-slate-900 font-mono">{totalDeadlineOrders}</span>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">Orders</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-around text-xs pt-3 border-t border-slate-100 font-medium">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
              <span className="text-slate-600">Late: <b className="font-mono text-slate-900">{lateCount}</b></span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
              <span className="text-slate-600">Due: <b className="font-mono text-slate-900">{dueSoonCount}</b></span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="text-slate-600">On Track: <b className="font-mono text-slate-900">{onTrackCount}</b></span>
            </div>
          </div>
        </div>

        {/* Expected Late (Future) Donut */}
        <div className="lg:col-span-3 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 mb-1">
              Expected Late (Future)
            </h2>
            <p className="text-xs text-slate-400">Projected risk vs machine schedules</p>

            <div className="relative my-6 flex items-center justify-center">
              <div className="w-40 h-40 rounded-full relative overflow-hidden flex items-center justify-center shadow-inner">
                <div className="absolute inset-0" style={{ background: futureConic }} />
                <div className="w-24 h-24 bg-white rounded-full flex flex-col items-center justify-center z-10 shadow-xs">
                  <span className="text-2xl font-extrabold text-slate-900 font-mono">{totalDeadlineOrders}</span>
                  <span className="text-[10px] text-slate-400 uppercase font-semibold">Active</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-around text-xs pt-3 border-t border-slate-100 font-medium">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-600 shrink-0" />
              <span className="text-slate-600">At Risk: <b className="font-mono text-slate-900">{riskCount}</b></span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="text-slate-600">On Schedule: <b className="font-mono text-slate-900">{onScheduleCount}</b></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
