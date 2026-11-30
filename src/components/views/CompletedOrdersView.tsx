import React, { useState } from 'react';
import {
  Filter,
  RotateCcw,
  Download,
  CheckCircle2,
} from 'lucide-react';
import { useErpData } from '../../contexts/ErpDataContext';
import { exportToCsv } from '../../utils/exportCsv';

interface CompletedOrdersViewProps {
  searchQuery: string;
}

function formatCompact(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(Math.round(num));
}

export const CompletedOrdersView: React.FC<CompletedOrdersViewProps> = ({ searchQuery }) => {
  const { completedOrders, orders } = useErpData();
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isFiltered, setIsFiltered] = useState(false);

  const filteredOrders = completedOrders.filter((order) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match =
        order.orderNumber.toLowerCase().includes(q) ||
        order.customer.toLowerCase().includes(q) ||
        order.productDescription.toLowerCase().includes(q);
      if (!match) return false;
    }
    if (isFiltered) {
      if (startDate && order.deadline < startDate) return false;
      if (endDate && order.deadline > endDate) return false;
    }
    return true;
  });

  const matchingRawOrders = orders.filter(
    (o) =>
      o.status === 'Completed' &&
      filteredOrders.some((fo) => fo.orderNumber === o.id)
  );
  const totalWeightTons = filteredOrders.reduce((sum, o) => sum + (o.totalWeightTon || 0), 0);
  const totalProducedPcs = matchingRawOrders.reduce((sum, o) => sum + o.producedQty, 0);

  const handleApplyFilter = () => {
    setIsFiltered(true);
  };

  const handleClear = () => {
    setStartDate('');
    setEndDate('');
    setIsFiltered(false);
  };

  const handleExport = () => {
    const data = filteredOrders.map((o) => ({
      'Customer': o.customer,
      'Order Number': o.orderNumber,
      'PO & PI': o.poPi,
      'Product Description': o.productDescription,
      'Order Qty': o.orderQty,
      'Total Produced': o.totalProduced,
      'Remaining Qty': o.remainingQty,
    }));
    exportToCsv('packtec_completed_orders', data);
  };

  return (
    <div className="space-y-6">
      {/* Top Filter and Metrics Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Date Filter Inputs */}
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            ACTUAL END:
          </span>

          <div className="flex items-center gap-2">
            <div className="relative">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="pl-3 pr-2 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
            <span className="text-slate-400 text-xs">→</span>
            <div className="relative">
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="pl-3 pr-2 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          <button
            onClick={handleApplyFilter}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Filter</span>
          </button>

          <button
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>
        </div>

        {/* Large Metrics on right */}
        <div className="flex items-center gap-6 self-end lg:self-center">
          <div className="text-right">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              TOTAL WEIGHT
            </span>
            <span className="text-xl sm:text-2xl font-extrabold font-mono text-slate-900">
              {totalWeightTons.toFixed(1)}{' '}
              <span className="text-xs font-semibold text-slate-500 font-sans">Tons</span>
            </span>
          </div>

          <div className="text-right pl-6 border-l border-slate-200">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              ORDER COUNT
            </span>
            <span className="text-xl sm:text-2xl font-extrabold font-mono text-slate-900">
              {formatCompact(filteredOrders.length)}
            </span>
          </div>
        </div>
      </div>

      {/* Orders Analysis Table */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900">Orders Analysis</h2>
              <span className="text-xs text-slate-500 font-mono">
                {filteredOrders.length} records · {formatCompact(totalProducedPcs)} pcs
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Fulfilled packaging orders across domestic and export lines
            </p>
          </div>

          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-700 border border-emerald-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export Excel</span>
          </button>
        </div>

        <div className="overflow-x-auto mt-4">
          {filteredOrders.length === 0 ? (
            <div className="py-12 text-center text-slate-400">
              <CheckCircle2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <div className="text-sm font-semibold text-slate-600">No completed orders recorded yet</div>
              <div className="text-xs mt-1">
                Orders marked as Completed in Planning or CS will appear here automatically.
              </div>
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <th className="pb-3">CUSTOMER</th>
                  <th className="pb-3">ORDER NUMBER</th>
                  <th className="pb-3">PO &amp; PI</th>
                  <th className="pb-3">PRODUCT DESCRIPTION</th>
                  <th className="pb-3 text-right">ORDER QTY</th>
                  <th className="pb-3 text-right">TOTAL PRODUCED</th>
                  <th className="pb-3 text-right">REMAINING QTY</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredOrders.map((row) => (
                  <tr key={row.orderNumber} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 font-semibold text-slate-900 max-w-[220px]">
                      {row.customer}
                    </td>
                    <td className="py-3 font-mono font-bold text-blue-600 whitespace-nowrap">
                      {row.orderNumber}
                    </td>
                    <td className="py-3 text-blue-600 font-mono whitespace-nowrap">
                      {row.poPi && row.poPi !== '—' ? (
                        <span className="bg-blue-50 px-2 py-0.5 rounded border border-blue-200 text-[11px]">
                          {row.poPi}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="py-3 text-slate-700 max-w-[260px] truncate">
                      {row.productDescription}
                    </td>
                    <td className="py-3 text-right font-mono font-bold text-slate-800">
                      {row.orderQty}
                    </td>
                    <td className="py-3 text-right font-mono font-bold text-emerald-600">
                      {row.totalProduced}
                    </td>
                    <td className="py-3 text-right font-mono font-bold text-slate-600">
                      {row.remainingQty === '0' ? (
                        <span className="text-emerald-600">0 (Fulfilled)</span>
                      ) : (
                        <span className="text-amber-600">{row.remainingQty}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
