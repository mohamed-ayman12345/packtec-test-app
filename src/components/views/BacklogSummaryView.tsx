import React, { useState } from 'react';
import { ArrowLeft, FileSpreadsheet } from 'lucide-react';
import { Order } from '../../types';
import { exportToCsv } from '../../utils/exportCsv';
import { useErpData } from '../../contexts/ErpDataContext';
import { SimpleModeView } from './SimpleModeView';

interface BacklogSummaryViewProps {
  onBack: () => void;
  onSelectOrder: (order: Order) => void;
}

export const BacklogSummaryView: React.FC<BacklogSummaryViewProps> = ({
  onBack,
  onSelectOrder,
}) => {
  const { orders } = useErpData();
  const [viewMode, setViewMode] = useState<'simple' | 'full'>('simple');
  const [searchQuery, setSearchQuery] = useState('');

  const openOrders = orders.filter((o) => o.status !== 'Completed');

  const filteredFullOrders = openOrders.filter(
    (o) =>
      o.customer.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.productDescription.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleExportCsv = () => {
    const data = filteredFullOrders.map((o) => ({
      'Job Order': o.id,
      'PO & PI': o.poPi,
      'Customer': o.customer,
      'Description': o.productDescription,
      'Order Qty': o.orderQty,
      'Produced': o.producedQty,
      'Remaining': o.remainingQty,
      'Total Weight (Ton)': o.totalWeightTon,
      'Remaining Weight (Ton)': o.remainingWeightTon,
      'CBM': o.cbm,
      'Expected Delivery': o.expectedDelivery,
      'Print Status': o.isPrinted ? 'Printed' : 'Plain',
    }));
    exportToCsv('packtec_backlog_summary', data);
  };

  if (viewMode === 'simple') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Sales Orders</span>
          </button>
        </div>
        <SimpleModeView
          embedded
          switchLabel="Full Mode"
          onSwitchToFullMode={() => setViewMode('full')}
          onSelectOrder={onSelectOrder}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 antialiased text-slate-800">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setViewMode('simple')}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Simple Mode</span>
          </button>
          <h1 className="text-xl font-black text-slate-900 tracking-tight">
            Full Detailed Backlog Registry
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search orders, customers..."
            className="w-60 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            className="text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
          >
            Back to Sales Orders
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50/50">
                <th className="py-3 px-3">Job Order</th>
                <th className="py-3 px-3">PO &amp; PI</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3">Description</th>
                <th className="py-3 px-3 text-right">Order Qty</th>
                <th className="py-3 px-3 text-right">Produced</th>
                <th className="py-3 px-3 text-right">Remaining</th>
                <th className="py-3 px-3 text-right">Total Ton</th>
                <th className="py-3 px-3 text-right">Remaining Ton</th>
                <th className="py-3 px-3 text-right">CBM</th>
                <th className="py-3 px-3">Expected Delivery</th>
                <th className="py-3 px-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredFullOrders.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-slate-400">
                    No active job orders recorded yet.
                  </td>
                </tr>
              ) : (
                filteredFullOrders.map((order) => (
                  <tr
                    key={order.id}
                    onClick={() => onSelectOrder(order)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-blue-600">
                      {order.id}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">
                      {order.poPi}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-800">
                      {order.customer}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 font-medium truncate max-w-xs">
                      {order.productDescription}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold">
                      {order.orderQty.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-600 font-bold">
                      {order.producedQty.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-amber-600 font-bold">
                      {order.remainingQty.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold">
                      {order.totalWeightTon} t
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                      {order.remainingWeightTon} t
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-cyan-700">
                      {order.cbm}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">
                      {order.expectedDelivery}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        {order.status}
                      </span>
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
