import React, { useState } from 'react';
import {
  Workflow,
  Printer,
  Scissors,
  Download,
} from 'lucide-react';
import { Order } from '../../types';
import { exportToCsv } from '../../utils/exportCsv';
import { useErpData } from '../../contexts/ErpDataContext';
import { useLanguage } from '../../i18n/LanguageContext';

interface ProductionFollowUpViewProps {
  onSelectOrder: (order: Order) => void;
  searchQuery: string;
}

function formatCompact(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(Math.round(num));
}

export const ProductionFollowUpView: React.FC<ProductionFollowUpViewProps> = ({
  onSelectOrder,
  searchQuery,
}) => {
  const { orders } = useErpData();
  const { t, formatNumber, translateStatus } = useLanguage();
  const [statusFilter, setStatusFilter] = useState<'All' | 'In Plan' | 'Not In Plan' | 'Waiting Materials'>('All');
  const [phaseFilter, setPhaseFilter] = useState<'All' | 'Printing' | 'Converting' | 'Waiting'>('All');

  const openOrders = orders.filter((o) => o.status !== 'Completed');
  const printingOrders = openOrders.filter((o) => o.phase === 'Printing');
  const convertingOrders = openOrders.filter((o) => o.phase === 'Converting');
  const producingOrders = openOrders.filter(
    (o) => o.phase === 'Printing' || o.phase === 'Converting' || o.status === 'In Production'
  );

  const sumTons = (list: Order[]) =>
    `${list.reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)}t`;

  const filteredOrders = openOrders.filter((order) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match =
        order.id.toLowerCase().includes(q) ||
        order.customer.toLowerCase().includes(q) ||
        order.productDescription.toLowerCase().includes(q) ||
        (order.machine && order.machine.toLowerCase().includes(q));
      if (!match) return false;
    }
    if (statusFilter !== 'All' && order.status !== statusFilter) return false;
    if (phaseFilter !== 'All' && order.phase !== phaseFilter) return false;
    return true;
  });

  const filteredPcs = formatCompact(
    filteredOrders.reduce((s, o) => s + o.orderQty, 0)
  );

  const handleExport = () => {
    const data = filteredOrders.map((o) => ({
      'Job Order': o.id,
      'Customer': o.customer,
      'Product Description': o.productDescription,
      'Order Qty': o.orderQty,
      'Status': o.status,
      'Current Phase': o.phase,
      'Machine': o.machine || '—',
      'Total Produced': o.producedQty,
      'Remaining': o.remainingQty,
    }));
    exportToCsv('packtec_production_followup', data);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onClick={() => {
            setPhaseFilter('All');
            setStatusFilter('All');
          }}
          className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between cursor-pointer hover:border-blue-300 transition-all"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Workflow className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500">{t('nav.production', 'Total Producing')}</span>
              <div className="text-3xl font-extrabold text-slate-900 font-mono tracking-tight mt-0.5">
                {formatNumber(producingOrders.length, 0)}
              </div>
              <span className="text-xs text-blue-600 font-mono font-bold">{sumTons(producingOrders)}</span>
            </div>
          </div>
          <span className="text-xs text-slate-400 font-medium">{t('nav.manufacturing', 'Active Shopfloor')}</span>
        </div>

        <div
          onClick={() => setPhaseFilter(phaseFilter === 'Printing' ? 'All' : 'Printing')}
          className={`bg-white p-5 rounded-2xl border transition-all cursor-pointer shadow-xs ${
            phaseFilter === 'Printing' ? 'border-purple-500 ring-2 ring-purple-500/20' : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Printer className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500">{translateStatus('Printing')}</span>
                <div className="text-3xl font-extrabold text-slate-900 font-mono tracking-tight mt-0.5">
                  {formatNumber(printingOrders.length, 0)}
                </div>
                <span className="text-xs text-purple-600 font-mono font-bold">{sumTons(printingOrders)}</span>
              </div>
            </div>
            <span className="text-xs text-purple-600 font-semibold bg-purple-50 px-2 py-0.5 rounded-full">
              Phase 1
            </span>
          </div>
        </div>

        <div
          onClick={() => setPhaseFilter(phaseFilter === 'Converting' ? 'All' : 'Converting')}
          className={`bg-white p-5 rounded-2xl border transition-all cursor-pointer shadow-xs ${
            phaseFilter === 'Converting' ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Scissors className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500">{translateStatus('Converting')}</span>
                <div className="text-3xl font-extrabold text-slate-900 font-mono tracking-tight mt-0.5">
                  {formatNumber(convertingOrders.length, 0)}
                </div>
                <span className="text-xs text-emerald-600 font-mono font-bold">{sumTons(convertingOrders)}</span>
              </div>
            </div>
            <span className="text-xs text-emerald-600 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full">
              Phase 2
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900">Orders Analysis</h2>
              <span className="text-xs text-slate-500 font-mono">
                {filteredOrders.length} records · {filteredPcs} pcs
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Live machines, schedules, and job status tracking
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg text-xs font-medium">
              {(['All', 'In Plan', 'Not In Plan', 'Waiting Materials'] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    statusFilter === s
                      ? 'bg-white text-slate-900 font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            <button
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-700 border border-emerald-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto mt-4">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                <th className="pb-3">CUSTOMER</th>
                <th className="pb-3">JOB ORDER</th>
                <th className="pb-3">PRODUCT DESCRIPTION</th>
                <th className="pb-3 text-right">ORDER QTY</th>
                <th className="pb-3 text-center">CURRENT STATUS</th>
                <th className="pb-3 text-center">CURRENT PHASE</th>
                <th className="pb-3 text-center">MACHINE</th>
                <th className="pb-3 text-right">TOTAL PRODUCED</th>
                <th className="pb-3 text-right">REMAINING</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    No active production orders match the selected filters.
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
                    <td className="py-3 text-slate-700 max-w-[240px] truncate">
                      {order.productDescription}
                    </td>
                    <td className="py-3 text-right font-mono font-bold text-slate-800">
                      {order.orderQty >= 1000 ? `${(order.orderQty / 1000).toFixed(0)}K` : order.orderQty}
                    </td>
                    <td className="py-3 text-center">
                      <span
                        className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold border ${
                          order.status === 'In Plan'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : order.status === 'In Production'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="py-3 text-center text-slate-500 font-medium">
                      {order.phase !== 'Waiting' ? order.phase : '—'}
                    </td>
                    <td className="py-3 text-center">
                      {order.machine ? (
                        <span className="font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded text-[11px]">
                          {order.machine}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="py-3 text-right font-mono font-semibold text-emerald-600">
                      {order.producedQty}
                    </td>
                    <td className="py-3 text-right font-mono font-bold text-slate-900">
                      {order.remainingQty >= 1000
                        ? `${(order.remainingQty / 1000).toFixed(0)}K`
                        : order.remainingQty}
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
