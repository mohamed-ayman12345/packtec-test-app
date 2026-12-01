import React, { useMemo, useState } from 'react';
import { BarChart3, Plus } from 'lucide-react';
import { useErpData } from '../../contexts/ErpDataContext';
import { normalizeMachineCategory } from '../../constants/factoryConfig';
import { AddMachineModal } from '../modals/AddMachineModal';

interface CapacityAnalysisViewProps {
  searchQuery: string;
}

function formatCompact(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(Math.round(num));
}

function matchesMachineName(jobMachine: string | undefined, machineName: string): boolean {
  if (!jobMachine) return false;
  const norm = (val: string) =>
    val
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/(high-speed|super-line|line)$/i, '');
  return norm(jobMachine) === norm(machineName);
}

export const CapacityAnalysisView: React.FC<CapacityAnalysisViewProps> = ({ searchQuery }) => {
  const { orders, allMachineDefinitions } = useErpData();
  const todayStr = new Date().toISOString().split('T')[0];
  const nextWeekStr = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];

  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(nextWeekStr);
  const [machineFilter, setMachineFilter] = useState<'All' | 'Twist' | 'Flat' | 'Thermal' | 'SOS'>('All');
  const [isAddMachineOpen, setIsAddMachineOpen] = useState(false);

  const { items, totalLoadedPcs, totalCapacityPcs, loadPct, availablePcs } = useMemo(() => {
    const windowDays = Math.max(
      1,
      Math.round(
        (new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000
      ) || 7
    );

    const openOrders = orders.filter((o) => {
      if (o.status === 'Completed') return false;
      if (startDate && o.deadline && o.deadline < startDate) return false;
      if (endDate && o.deadline && o.deadline > endDate) return false;
      return true;
    });

    let loadedSum = 0;
    let capSum = 0;

    const computed = allMachineDefinitions
      .filter((def) => def.category !== 'Printing')
      .map((def) => {
      const normalizedType = normalizeMachineCategory(def.type);

      const machineOrders = openOrders.filter((o) =>
        matchesMachineName(o.machine, def.name)
      );

      const loaded = machineOrders.reduce((s, o) => s + o.remainingQty, 0);
      const windowCap = def.dailyCapacityPcs * windowDays;
      const pct = windowCap > 0 ? Math.min(150, Math.round((loaded / windowCap) * 100)) : 0;
      const avail = Math.max(0, windowCap - loaded);

      loadedSum += loaded;
      capSum += windowCap;

      return {
        name: def.name,
        type: normalizedType,
        loadedPct: pct,
        loadedLabel: loaded > 0 ? `${formatCompact(loaded)} | ${pct}%` : '0 | 0%',
        availableLabel: pct < 100 ? `${formatCompact(avail)} | ${Math.max(0, 100 - pct)}%` : '',
        totalCap: formatCompact(windowCap),
      };
    });

    const filtered = computed.filter((item) => {
      if (searchQuery && !item.name.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false;
      }
      if (machineFilter === 'All') return true;
      return item.type === machineFilter;
    });

    const overallPct = capSum > 0 ? ((loadedSum / capSum) * 100).toFixed(1) : '0.0';
    return {
      items: filtered,
      totalLoadedPcs: loadedSum,
      totalCapacityPcs: capSum,
      loadPct: overallPct,
      availablePcs: Math.max(0, capSum - loadedSum),
    };
  }, [orders, allMachineDefinitions, startDate, endDate, machineFilter, searchQuery]);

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

          <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl text-xs font-semibold">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Live Window Analysis</span>
          </div>
        </div>

        {/* Machine Type Filter */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
            FILTER:
          </span>
          <div
            role="tablist"
            aria-label="Machine Type Filter"
            className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg"
          >
            {(['All', 'Twist', 'Flat', 'Thermal', 'SOS'] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                role="tab"
                aria-selected={machineFilter === filter}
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
          <button
            type="button"
            onClick={() => setIsAddMachineOpen(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-xs cursor-pointer"
            title="إضافة ماكينة جديدة"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Add Machine</span>
          </button>
        </div>
      </div>

      {/* Main Machine Capacity Utilization Bars */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            Machine Capacity Utilization
          </h2>
          <span className="text-xs text-slate-400 font-mono">
            Analysis Window: {startDate} → {endDate}
          </span>
        </div>

        {/* Utilization Bars */}
        <div className="space-y-3.5 min-h-[380px] max-h-[480px] overflow-y-auto pr-2">
          {items.map((item) => {
            const isOver = item.loadedPct > 100;
            const isHigh = item.loadedPct >= 85 && item.loadedPct <= 100;

            return (
              <div key={item.name} className="flex items-center gap-3 text-xs">
                {/* Machine Name */}
                <span className="w-24 font-mono font-bold text-slate-800 shrink-0">
                  {item.name}
                </span>

                {/* Full bar representation */}
                <div className="flex-1 h-7 bg-slate-100 rounded-lg overflow-hidden relative flex items-center shadow-2xs">
                  {item.loadedPct > 0 ? (
                    <div
                      style={{ width: `${Math.min(100, item.loadedPct)}%` }}
                      className={`h-full flex items-center justify-center px-2 font-mono text-[11px] font-bold text-white transition-all duration-300 ${
                        isOver
                          ? 'bg-rose-500'
                          : isHigh
                          ? 'bg-amber-500'
                          : 'bg-blue-600'
                      }`}
                    >
                      <span className="truncate">{item.loadedLabel}</span>
                    </div>
                  ) : (
                    <span className="pl-3 font-mono text-[11px] text-slate-400">
                      0% loaded
                    </span>
                  )}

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
        <div className="bg-blue-600 text-white p-5 rounded-2xl shadow-md shadow-blue-600/20">
          <span className="text-xs font-semibold text-blue-100 block">Total Loaded</span>
          <div className="text-3xl font-black font-mono tracking-tight mt-1">
            {formatCompact(totalLoadedPcs)}
          </div>
          <span className="text-xs text-blue-200 font-mono">Pcs</span>
        </div>

        <div className="bg-emerald-600 text-white p-5 rounded-2xl shadow-md shadow-emerald-600/20">
          <span className="text-xs font-semibold text-emerald-100 block">Total Capacity</span>
          <div className="text-3xl font-black font-mono tracking-tight mt-1">
            {formatCompact(totalCapacityPcs)}
          </div>
          <span className="text-xs text-emerald-200 font-mono">Pcs (Window)</span>
        </div>

        <div className="bg-amber-500 text-white p-5 rounded-2xl shadow-md shadow-amber-500/20">
          <span className="text-xs font-semibold text-amber-100 block">Load Percentage</span>
          <div className="text-3xl font-black font-mono tracking-tight mt-1">{loadPct}%</div>
          <span className="text-xs text-amber-100 font-medium">Utilization</span>
        </div>

        <div className="bg-purple-600 text-white p-5 rounded-2xl shadow-md shadow-purple-600/20">
          <span className="text-xs font-semibold text-purple-100 block">Available Capacity</span>
          <div className="text-3xl font-black font-mono tracking-tight mt-1">
            {formatCompact(availablePcs)}
          </div>
          <span className="text-xs text-purple-200 font-mono">Pcs</span>
        </div>
      </div>

      <AddMachineModal
        isOpen={isAddMachineOpen}
        onClose={() => setIsAddMachineOpen(false)}
      />
    </div>
  );
};
