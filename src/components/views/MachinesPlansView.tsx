import React, { useState } from 'react';
import {
  AlertCircle,
  Clock,
  Layers,
  Calendar,
  Download,
  Info,
  SlidersHorizontal,
} from 'lucide-react';
import { MACHINES_DATA, EXPECTED_DELIVERIES_LIST } from '../../data/mockData';
import { Machine } from '../../types';
import { exportToCsv } from '../../utils/exportCsv';

interface MachinesPlansViewProps {
  searchQuery: string;
}

export const MachinesPlansView: React.FC<MachinesPlansViewProps> = ({ searchQuery }) => {
  const [machineCategory, setMachineCategory] = useState<'All' | 'Twist' | 'Flat' | 'Thermal' | 'SOS'>('All');
  const [deliveryPeriod, setDeliveryPeriod] = useState<'thisMonth' | 'nextMonth' | 'later'>('thisMonth');
  const [deliveryTab, setDeliveryTab] = useState<'deliveries' | 'sizes'>('deliveries');

  const filteredMachines = MACHINES_DATA.filter((m) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      if (!m.name.toLowerCase().includes(q) && !m.type.toLowerCase().includes(q)) {
        return false;
      }
    }
    if (machineCategory === 'All') return true;
    return m.type === machineCategory;
  });

  const handleExport = () => {
    const data = filteredMachines.map((m) => ({
      'Machine': m.name,
      'Type': m.type,
      'Orders Count': m.ordersCount,
      'Volume (Pcs)': m.pcs,
      'Weight': m.weight,
      'ST Days': m.stDays,
      'Act Days': m.actDays,
      'Unique Sizes': m.uniqueSizes,
      'Capacity Utilization': `${m.capacityUtilization}%`,
    }));
    exportToCsv('packtec_machine_plans', data);
  };

  return (
    <div className="space-y-6">
      {/* 4 Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* High Priority */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500">High Priority</span>
              <div className="text-3xl font-extrabold text-slate-900 font-mono tracking-tight mt-0.5">
                111
              </div>
            </div>
          </div>
          <span className="text-[10px] text-rose-600 font-bold bg-rose-50 px-2 py-0.5 rounded-full">
            Urgent
          </span>
        </div>

        {/* Avg Lead Time (Twist) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500">Avg Lead Time (Twist)</span>
              <div className="text-3xl font-extrabold text-slate-900 font-mono tracking-tight mt-0.5">
                17
              </div>
              <span className="text-xs text-blue-600 font-semibold">Avg ST Days</span>
            </div>
          </div>
        </div>

        {/* Avg Lead Time (Flat) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500">Avg Lead Time (Flat)</span>
              <div className="text-3xl font-extrabold text-slate-900 font-mono tracking-tight mt-0.5">
                17
              </div>
              <span className="text-xs text-amber-600 font-semibold">Avg ST Days</span>
            </div>
          </div>
        </div>

        {/* Avg Lead Time (SOS) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500">Avg Lead Time (SOS)</span>
              <div className="text-3xl font-extrabold text-slate-900 font-mono tracking-tight mt-0.5">
                17
              </div>
              <span className="text-xs text-emerald-600 font-semibold">Avg ST Days</span>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Grid: Machine Load on Left + Expected Deliveries on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Machine Load */}
        <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">Machine Load</h2>
                <div className="text-xs text-blue-600 font-mono font-semibold mt-0.5">
                  32 Machines · 53.3m Pcs · 1532.2kt
                </div>
              </div>

              {/* Machine categories */}
              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg text-xs font-medium">
                {(['All', 'Twist', 'Flat', 'Thermal', 'SOS'] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setMachineCategory(cat)}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      machineCategory === cat
                        ? 'bg-blue-600 text-white font-bold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* List of machines with horizontal progress */}
            <div className="space-y-3 min-h-[380px] max-h-[460px] overflow-y-auto pr-2">
              {filteredMachines.map((m) => {
                const maxOrders = 25;
                const pct = Math.min(100, Math.round((m.ordersCount / maxOrders) * 100));

                return (
                  <div key={m.id} className="p-2.5 bg-slate-50/70 rounded-xl border border-slate-100">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-mono font-bold text-slate-900 w-16">{m.name}</span>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {m.stDays} ST Days | {m.actDays} Act Days | {m.uniqueSizes} Sz
                      </span>
                    </div>

                    <div className="w-full h-6 bg-slate-200/70 rounded-md overflow-hidden relative flex items-center px-2">
                      <div
                        style={{ width: `${pct}%` }}
                        className="absolute left-0 top-0 bottom-0 bg-blue-600 transition-all duration-300 rounded-md"
                      />
                      <span className="relative z-10 text-[11px] font-bold text-white font-mono drop-shadow-xs">
                        {m.ordersCount} Ord / {m.pcs} | {m.weight}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Legend */}
          <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-0.5">
            <p>
              <b>Legend:</b> Orders Count / Pcs | Weight | ST Days | Act Days | Unique Sizes
            </p>
            <p className="text-slate-400">
              ST Days = Remaining Pcs ÷ Daily Speed (100% productivity baseline) · Act Days = Working
              days from today to last PlannedEnd
            </p>
          </div>
        </div>

        {/* Expected Deliveries */}
        <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                Expected Deliveries
              </h2>

              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg text-xs font-semibold">
                <button
                  onClick={() => setDeliveryTab('deliveries')}
                  className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                    deliveryTab === 'deliveries'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Deliveries
                </button>
                <button
                  onClick={() => setDeliveryTab('sizes')}
                  className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                    deliveryTab === 'sizes'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Size Analysis
                </button>
              </div>
            </div>

            {/* Sub Filter: This Month, Next Month, Later */}
            <div className="flex items-center justify-between mb-3">
              <div className="inline-flex items-center gap-1.5">
                <button
                  onClick={() => setDeliveryPeriod('thisMonth')}
                  className={`px-2.5 py-1 text-xs rounded-lg font-semibold transition-colors cursor-pointer ${
                    deliveryPeriod === 'thisMonth'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  This Month
                </button>
                <button
                  onClick={() => setDeliveryPeriod('nextMonth')}
                  className={`px-2.5 py-1 text-xs rounded-lg font-semibold transition-colors cursor-pointer ${
                    deliveryPeriod === 'nextMonth'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Next Month
                </button>
                <button
                  onClick={() => setDeliveryPeriod('later')}
                  className={`px-2.5 py-1 text-xs rounded-lg font-semibold transition-colors cursor-pointer ${
                    deliveryPeriod === 'later'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Later
                </button>
              </div>
              <span className="text-xs text-slate-400 font-mono">42 Orders | 118.7t</span>
            </div>

            {/* Table */}
            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    <th className="pb-2">CUSTOMER</th>
                    <th className="pb-2">ORDER</th>
                    <th className="pb-2">PRODUCT</th>
                    <th className="pb-2 text-right">QTY</th>
                    <th className="pb-2 text-right">DATE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {EXPECTED_DELIVERIES_LIST.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 font-bold text-slate-900 max-w-[130px] truncate">
                        {item.customer}
                      </td>
                      <td className="py-2.5 font-mono font-bold text-blue-600 whitespace-nowrap">
                        {item.order}
                      </td>
                      <td className="py-2.5 text-slate-600 max-w-[140px] truncate">
                        {item.product}
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold text-slate-800">
                        {item.qty}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-500 whitespace-nowrap">
                        {item.date}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-right">
            <span className="text-xs text-slate-400">All shipments routed through Alexandria Yard</span>
          </div>
        </div>
      </div>

      {/* Bottom: Analysis Data Table */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Analysis Data Table</h3>
          <p className="text-xs text-slate-400">Showing 272 records scheduled across all machine lines</p>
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
  );
};
