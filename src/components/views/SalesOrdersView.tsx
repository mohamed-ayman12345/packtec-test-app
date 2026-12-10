import React, { useState } from 'react';
import {
  FileText,
  Printer,
  FileBox,
  ArrowRight,
  Download,
} from 'lucide-react';
import { Order } from '../../types';
import { exportToCsv } from '../../utils/exportCsv';
import { useErpData } from '../../contexts/ErpDataContext';
import { useLanguage } from '../../i18n/LanguageContext';

interface SalesOrdersViewProps {
  onSelectOrder: (order: Order) => void;
  onNavigateToBacklog: () => void;
  searchQuery: string;
}

function pctOf(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

export const SalesOrdersView: React.FC<SalesOrdersViewProps> = ({
  onSelectOrder,
  onNavigateToBacklog,
  searchQuery,
}) => {
  const { orders, overviewKpis, salesKpis, salesRepOrders, customerSalesSummary } = useErpData();
  const { t, isRTL, formatNumber, formatDate, translateStatus } = useLanguage();
  const [selectedSalesRep, setSelectedSalesRep] = useState<string | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<string | null>(null);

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
    if (selectedSalesRep && order.salesRep !== selectedSalesRep) return false;
    if (selectedCustomer && order.customer !== selectedCustomer) return false;
    return true;
  });

  const handleExport = () => {
    const exportRows = filteredOrders.map((o) => ({
      'Job Order': o.id,
      'Customer': o.customer,
      'PO & PI': o.poPi,
      'Product Description': o.productDescription,
      'Bag Type': o.bagType,
      'Handle Type': o.handleType,
      'Order Qty': o.orderQty,
      'Total Tons': o.totalWeightTon,
      'CBM': o.cbm,
      'Order Date': o.orderDate,
      'Status': o.status,
      'Current Phase': o.phase,
      'Machine': o.machine || '—',
      'Sales Rep': o.salesRep,
    }));
    exportToCsv('packtec_sales_orders', exportRows);
  };

  const printedTotal =
    salesKpis.printedJobs.breakdown.flat.orders +
    salesKpis.printedJobs.breakdown.twist.orders +
    salesKpis.printedJobs.breakdown.thermal.orders +
    salesKpis.printedJobs.breakdown.sos.orders;

  const plainTotal =
    salesKpis.plainJobs.breakdown.flat.orders +
    salesKpis.plainJobs.breakdown.twist.orders +
    salesKpis.plainJobs.breakdown.thermal.orders +
    salesKpis.plainJobs.breakdown.sos.orders;

  const maxRepTons = Math.max(1, ...salesRepOrders.map((r) => r.rawTons));

  return (
    <div className="space-y-6">
      {/* Top Banner & KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500">{t('sales.activeOrders', 'Active Orders')}</span>
              <div className="text-3xl font-extrabold text-slate-900 font-mono tracking-tight mt-0.5">
                {formatNumber(salesKpis.activeOrders, 0)}
              </div>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">{t('sales.totalQty', 'Total Qty')}:</span>
            <span className="font-mono font-bold text-slate-800">
              {overviewKpis.totalPcs} Pcs · {overviewKpis.totalWeightTon} Ton
            </span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-5 rounded-2xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-100">Hierarchy &amp; Groupings</span>
              <span className="text-[10px] font-bold uppercase bg-white/20 px-2 py-0.5 rounded-full">
                Interactive
              </span>
            </div>
            <div className="mt-2 text-2xl font-black font-mono">{t('nav.backlog', 'Backlog Summary')}</div>
            <p className="text-xs text-emerald-100 mt-1">
              Explore dynamic grouping hierarchy, multi-field breakdowns &amp; Excel sheets.
            </p>
          </div>

          <button
            onClick={onNavigateToBacklog}
            className="mt-4 inline-flex items-center justify-center gap-2 py-2 px-3 bg-white text-emerald-800 hover:bg-emerald-50 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            <span>{t('sales.openBacklog', 'Open Backlog Summary')}</span>
            <ArrowRight className={`w-3.5 h-3.5 ${isRTL ? 'rotate-180' : ''}`} />
          </button>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                  <Printer className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-slate-700">{t('sales.printedJobs', 'Printed Jobs')}</span>
              </div>
              <span className="text-2xl font-extrabold text-slate-900 font-mono">
                {formatNumber(salesKpis.printedJobs.count, 0)}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Total Weight: <b className="text-slate-700">{salesKpis.printedJobs.weightTon} Ton</b> ·{' '}
              <span className="text-purple-600 font-semibold">{salesKpis.printedJobs.percent}%</span> of total
            </div>

            <div className="w-full h-2 rounded-full overflow-hidden flex mt-3 bg-slate-100">
              <div style={{ width: `${pctOf(salesKpis.printedJobs.breakdown.flat.orders, printedTotal)}%` }} className="bg-blue-600 h-full" title="Flat" />
              <div style={{ width: `${pctOf(salesKpis.printedJobs.breakdown.twist.orders, printedTotal)}%` }} className="bg-purple-600 h-full" title="Twist" />
              <div style={{ width: `${pctOf(salesKpis.printedJobs.breakdown.thermal.orders, printedTotal)}%` }} className="bg-amber-500 h-full" title="Thermal" />
              <div style={{ width: `${pctOf(salesKpis.printedJobs.breakdown.sos.orders, printedTotal)}%` }} className="bg-cyan-500 h-full" title="SOS" />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1 text-[10px] pt-3 border-t border-slate-100 text-center font-mono">
            <div>
              <div className="text-slate-400">FLAT</div>
              <div className="font-bold text-blue-600">{salesKpis.printedJobs.breakdown.flat.orders} ord</div>
              <div className="text-slate-500">{salesKpis.printedJobs.breakdown.flat.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">TWIST</div>
              <div className="font-bold text-purple-600">{salesKpis.printedJobs.breakdown.twist.orders} ord</div>
              <div className="text-slate-500">{salesKpis.printedJobs.breakdown.twist.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">THERMAL</div>
              <div className="font-bold text-amber-600">{salesKpis.printedJobs.breakdown.thermal.orders} ord</div>
              <div className="text-slate-500">{salesKpis.printedJobs.breakdown.thermal.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">SOS</div>
              <div className="font-bold text-cyan-600">{salesKpis.printedJobs.breakdown.sos.orders} ord</div>
              <div className="text-slate-500">{salesKpis.printedJobs.breakdown.sos.ton}t</div>
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                  <FileBox className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold text-slate-700">{t('sales.plainJobs', 'Plain Jobs')}</span>
              </div>
              <span className="text-2xl font-extrabold text-slate-900 font-mono">
                {formatNumber(salesKpis.plainJobs.count, 0)}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Total Weight: <b className="text-slate-700">{salesKpis.plainJobs.weightTon} Ton</b> ·{' '}
              <span className="text-slate-600 font-semibold">{salesKpis.plainJobs.percent}%</span> of total
            </div>

            <div className="w-full h-2 rounded-full overflow-hidden flex mt-3 bg-slate-100">
              <div style={{ width: `${pctOf(salesKpis.plainJobs.breakdown.flat.orders, plainTotal)}%` }} className="bg-blue-600 h-full" title="Flat" />
              <div style={{ width: `${pctOf(salesKpis.plainJobs.breakdown.twist.orders, plainTotal)}%` }} className="bg-purple-600 h-full" title="Twist" />
              <div style={{ width: `${pctOf(salesKpis.plainJobs.breakdown.thermal.orders, plainTotal)}%` }} className="bg-amber-500 h-full" title="Thermal" />
              <div style={{ width: `${pctOf(salesKpis.plainJobs.breakdown.sos.orders, plainTotal)}%` }} className="bg-cyan-500 h-full" title="SOS" />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1 text-[10px] pt-3 border-t border-slate-100 text-center font-mono">
            <div>
              <div className="text-slate-400">FLAT</div>
              <div className="font-bold text-blue-600">{salesKpis.plainJobs.breakdown.flat.orders} ord</div>
              <div className="text-slate-500">{salesKpis.plainJobs.breakdown.flat.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">TWIST</div>
              <div className="font-bold text-purple-600">{salesKpis.plainJobs.breakdown.twist.orders} ord</div>
              <div className="text-slate-500">{salesKpis.plainJobs.breakdown.twist.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">THERMAL</div>
              <div className="font-bold text-amber-600">{salesKpis.plainJobs.breakdown.thermal.orders} ord</div>
              <div className="text-slate-500">{salesKpis.plainJobs.breakdown.thermal.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">SOS</div>
              <div className="font-bold text-cyan-600">{salesKpis.plainJobs.breakdown.sos.orders} ord</div>
              <div className="text-slate-500">{salesKpis.plainJobs.breakdown.sos.ton}t</div>
            </div>
          </div>
        </div>
      </div>

      {/* Orders by Sales Rep Chart */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Orders by Sales Rep
            </h2>
            <p className="text-xs text-slate-400">Total assigned orders and backlog weights</p>
          </div>
          {selectedSalesRep && (
            <button
              onClick={() => setSelectedSalesRep(null)}
              className="text-xs text-blue-600 hover:text-blue-700 font-semibold bg-blue-50 px-2.5 py-1 rounded-full cursor-pointer"
            >
              Clear Filter: {selectedSalesRep} ✕
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {salesRepOrders.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No sales representative assignments recorded yet.
            </div>
          ) : (
            salesRepOrders.map((rep) => {
              const pct = Math.min(100, Math.round((rep.rawTons / maxRepTons) * 100));
              const isSelected = selectedSalesRep === rep.name;

              return (
                <div
                  key={rep.name}
                  onClick={() => setSelectedSalesRep(isSelected ? null : rep.name)}
                  className="group cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">
                      {rep.name}
                    </span>
                    <span className="text-slate-500 font-mono text-[11px]">
                      {rep.orders} Orders | {rep.ton}t
                    </span>
                  </div>
                  <div className="w-full h-4 bg-slate-100 rounded-md overflow-hidden relative">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full transition-all duration-300 ${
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

      {/* Customer Status Breakdown Table */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            Customer Readiness Matrix
          </h2>
          {selectedCustomer && (
            <button
              onClick={() => setSelectedCustomer(null)}
              className="text-xs text-blue-600 hover:text-blue-700 font-semibold bg-blue-50 px-2.5 py-1 rounded-full cursor-pointer"
            >
              Clear Filter: {selectedCustomer} ✕
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="pb-3 font-semibold">CUSTOMER</th>
                <th className="pb-3 text-center font-semibold text-blue-600">TOTAL ORDERS</th>
                <th className="pb-3 text-center font-semibold text-emerald-600">READY TO RUN</th>
                <th className="pb-3 text-center font-semibold text-amber-600">WAITING MATERIALS</th>
                <th className="pb-3 text-center font-semibold text-purple-600">WAITING CARTONS</th>
                <th className="pb-3 text-center font-semibold text-rose-600">MRP NOT APPROVED</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {customerSalesSummary.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No customer orders yet.
                  </td>
                </tr>
              ) : (
                customerSalesSummary.map((row) => {
                  const isSelected = selectedCustomer === row.customer;

                  return (
                    <tr
                      key={row.customer}
                      onClick={() => setSelectedCustomer(isSelected ? null : row.customer)}
                      className={`hover:bg-slate-50 transition-colors cursor-pointer ${
                        isSelected ? 'bg-blue-50/70 font-semibold' : ''
                      }`}
                    >
                      <td className="py-3 font-semibold text-slate-900">{row.customer}</td>
                      <td className="py-3 text-center font-mono font-bold text-blue-600">{row.totalOrders}</td>
                      <td className="py-3 text-center font-mono font-bold text-emerald-600">{row.readyToRun}</td>
                      <td className="py-3 text-center font-mono font-bold text-amber-600">{row.waitingMaterials}</td>
                      <td className="py-3 text-center font-mono font-bold text-purple-600">{row.waitingCartons}</td>
                      <td className="py-3 text-center font-mono font-bold text-rose-600">{row.mrpNotApproved}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Orders Analysis Table */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900">Orders Analysis</h2>
              <span className="text-xs text-slate-500 font-mono">
                {filteredOrders.length} records · {overviewKpis.totalPcs} pcs
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Live backlog records matching current filters
            </p>
          </div>

          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-700 border border-emerald-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t('common.exportExcel', 'Export Excel')}</span>
          </button>
        </div>

        <div className="overflow-x-auto mt-4">
          <table className={`w-full text-xs ${isRTL ? 'text-right' : 'text-left'}`}>
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                <th className="pb-3">{t('common.customer', 'CUSTOMER')}</th>
                <th className="pb-3">{t('common.jobOrder', 'JOB ORDER')}</th>
                <th className="pb-3">PO &amp; PI</th>
                <th className="pb-3">PRODUCT DESCRIPTION</th>
                <th className="pb-3 text-right">ORDER QTY</th>
                <th className="pb-3 text-right">CBM</th>
                <th className="pb-3">ORDER DATE</th>
                <th className="pb-3 text-center">{t('common.status', 'CURRENT STATUS')}</th>
                <th className="pb-3 text-center">CURRENT PHASE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    {t('common.noRecords', 'No active sales orders in the system yet.')}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => (
                  <tr
                    key={order.id}
                    onClick={() => onSelectOrder(order)}
                    className="hover:bg-blue-50/60 transition-colors cursor-pointer group"
                  >
                    <td className="py-3 font-semibold text-slate-900 max-w-[180px] truncate">
                      {order.customer}
                    </td>
                    <td className="py-3 font-mono font-bold text-blue-600 group-hover:text-blue-700">
                      {order.id}
                    </td>
                    <td className="py-3 text-slate-500 font-mono">{order.poPi}</td>
                    <td className="py-3 text-slate-700 max-w-[240px] truncate">
                      {order.productDescription}
                    </td>
                    <td className="py-3 text-right font-mono font-bold text-slate-800">
                      {formatNumber(order.orderQty, 0)}
                    </td>
                    <td className="py-3 text-right font-mono text-slate-500">{order.cbm || '—'}</td>
                    <td className="py-3 font-mono text-slate-600">{formatDate(order.orderDate)}</td>
                    <td className="py-3 text-center">
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full font-semibold border ${
                          order.status === 'In Plan'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : order.status === 'Waiting Materials'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {translateStatus(order.status)}
                      </span>
                    </td>
                    <td className="py-3 text-center text-slate-500 font-medium">
                      {translateStatus(order.phase) || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
