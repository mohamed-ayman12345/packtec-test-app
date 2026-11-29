import React, { useState } from 'react';
import {
  Calendar,
  BarChart3,
  TrendingUp,
  Cpu,
  Layers,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

interface CapacityAnalysisViewProps {
  searchQuery: string;
}

export const CapacityAnalysisView: React.FC<CapacityAnalysisViewProps> = ({ searchQuery }) => {
  const [startDate, setStartDate] = useState('2026-10-28');
  const [endDate, setEndDate] = useState('2026-11-04');
  const [machineFilter, setMachineFilter] = useState<'All' | 'Twist' | 'Flat' | 'Thermal' | 'SOS'>('All');

  const capacityItems = [
    { name: 'Twist11', type: 'Twist', loadedPct: 100, loadedLabel: '453.6K | 100%', availableLabel: '', totalCap: '453.6K' },
    { name: 'Twist2', type: 'Twist', loadedPct: 100, loadedLabel: '378K | 100%', availableLabel: '', totalCap: '378K' },
    { name: 'Flat4', type: 'Flat', loadedPct: 100, loadedLabel: '453.6K | 100%', availableLabel: '', totalCap: '453.6K' },
    { name: 'Flour1', type: 'SOS', loadedPct: 100, loadedLabel: '907.2K | 100%', availableLabel: '', totalCap: '907.2K' },
    { name: 'Vbottom2', type: 'SOS', loadedPct: 56, loadedLabel: '56%', availableLabel: '1.2M | 44%', totalCap: '1.2M' },
    { name: 'Thermal1', type: 'Thermal', loadedPct: 8, loadedLabel: '8%', availableLabel: '346.4K | 92%', totalCap: '346.4K' },
    { name: 'Banana1', type: 'Flat', loadedPct: 12, loadedLabel: '12%', availableLabel: '331.6K | 88%', totalCap: '331.6K' },
    { name: 'Flour5', type: 'SOS', loadedPct: 17, loadedLabel: '17%', availableLabel: '755.2K | 83%', totalCap: '755.2K' },
    { name: 'Twist7', type: 'Twist', loadedPct: 19, loadedLabel: '87.5K | 19%', availableLabel: '366.1K | 81%', totalCap: '366.1K' },
    { name: 'Vbottom1', type: 'SOS', loadedPct: 22, loadedLabel: '289K | 22%', availableLabel: '956.2K | 78%', totalCap: '956.2K' },
  ];

  const filteredItems = capacityItems.filter((item) => {
    if (searchQuery && !item.name.toLowerCase().includes(searchQuery.toLowerCase())) {
      return false;
    }
    if (machineFilter === 'All') return true;
    return item.type === machineFilter;
  });

  return (
    <div className="space-y-6">
      {/* Top Filter Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Date Inputs & Analyze button */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="relative">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="pl-3 pr-2 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <span className="text-slate-400 text-xs">→</span>
            <div className="relative">
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="pl-3 pr-2 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <button
            onClick={() => {}}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Analyze</span>
          </button>
        </div>

        {/* Machine Type Filter */}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
            FILTER:
          </span>
          <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg">
            {(['All', 'Twist', 'Flat', 'Thermal', 'SOS'] as const).map((filter) => (
              <button
                key={filter}
                onClick={() => setMachineFilter(filter)}
                className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  machineFilter === filter
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Machine Capacity Utilization Bars */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            Machine Capacity Utilization
          </h2>
          <span className="text-xs text-slate-400 font-mono">
            Analysis Window: 28/10/2026 - 04/11/2026
          </span>
        </div>

        {/* Utilization Bars */}
        <div className="space-y-3.5 min-h-[380px] max-h-[480px] overflow-y-auto pr-2">
          {filteredItems.map((item) => {
            const isFull = item.loadedPct >= 100;
            const isHigh = item.loadedPct >= 85 && item.loadedPct < 100;

            return (
              <div key={item.name} className="flex items-center gap-3 text-xs">
                {/* Machine Name */}
                <span className="w-20 font-mono font-bold text-slate-800 shrink-0">
                  {item.name}
                </span>

                {/* Full bar representation */}
                <div className="flex-1 h-7 bg-slate-100 rounded-lg overflow-hidden relative flex items-center shadow-2xs">
                  {/* Loaded Segment */}
                  <div
                    style={{ width: `${item.loadedPct}%` }}
                    className={`h-full flex items-center justify-center px-2 font-mono text-[11px] font-bold text-white transition-all duration-300 ${
                      isFull
                        ? 'bg-slate-300 text-slate-700'
                        : isHigh
                        ? 'bg-amber-500'
                        : 'bg-blue-600'
                    }`}
                  >
                    <span className="truncate">{item.loadedLabel}</span>
                  </div>

                  {/* Available Segment Text */}
                  {item.availableLabel && (
                    <div className="flex-1 text-right pr-3 font-mono text-[11px] text-slate-400">
                      {item.availableLabel}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center gap-6 text-xs font-medium">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-blue-600" />
            <span className="text-slate-600">Optimal (&lt;85%)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-amber-500" />
            <span className="text-slate-600">Near Capacity (85-100%)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-rose-500" />
            <span className="text-slate-600">Overloaded (&gt;100%)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-sm bg-slate-200 border border-slate-300" />
            <span className="text-slate-600">Available Space</span>
          </div>
        </div>
      </div>

      {/* 4 Bottom Metric Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Loaded */}
        <div className="bg-blue-600 text-white p-5 rounded-2xl shadow-md shadow-blue-600/20">
          <span className="text-xs font-semibold text-blue-100 block">Total Loaded</span>
          <div className="text-3xl font-black font-mono tracking-tight mt-1">8.2M</div>
          <span className="text-xs text-blue-200 font-mono">Pcs</span>
        </div>

        {/* Total Capacity */}
        <div className="bg-emerald-600 text-white p-5 rounded-2xl shadow-md shadow-emerald-600/20">
          <span className="text-xs font-semibold text-emerald-100 block">Total Capacity</span>
          <div className="text-3xl font-black font-mono tracking-tight mt-1">18.5M</div>
          <span className="text-xs text-emerald-200 font-mono">Pcs</span>
        </div>

        {/* Load Percentage */}
        <div className="bg-amber-500 text-white p-5 rounded-2xl shadow-md shadow-amber-500/20">
          <span className="text-xs font-semibold text-amber-100 block">Load Percentage</span>
          <div className="text-3xl font-black font-mono tracking-tight mt-1">44.5%</div>
          <span className="text-xs text-amber-100 font-medium">Utilization</span>
        </div>

        {/* Available Capacity */}
        <div className="bg-purple-600 text-white p-5 rounded-2xl shadow-md shadow-purple-600/20">
          <span className="text-xs font-semibold text-purple-100 block">Available Capacity</span>
          <div className="text-3xl font-black font-mono tracking-tight mt-1">10.3M</div>
          <span className="text-xs text-purple-200 font-mono">Pcs</span>
        </div>
      </div>
    </div>
  );
};
