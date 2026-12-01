import React, { useMemo, useState } from 'react';
import {
  Palette,
  Ruler,
  Layers,
  Clock,
  Download,
  RefreshCw,
  Star,
  X,
  Wrench,
} from 'lucide-react';
import {
  CSOrder,
  DigestCause,
  PlanningConfig,
  PlanningJob,
  ScheduleShiftLog,
} from '../../types';
import { MachineDefinition } from '../../constants/factoryConfig';
import { exportToCsv } from '../../utils/exportCsv';

export interface EnrichedPlanningJob extends PlanningJob {
  _colors: number;
  _meters: number;
  _weightKg: number;
  _gsm: number;
  _widthCm: number;
  _gussetCm: number;
  _lengthCm: number;
  _paperWidthCm: number;
  _paperColor: string;
  _boundel: number;
  _bagsPerPack: number;
  _patchColor: string;
  _erpCode: string;
  _csComment: string;
  _printMachine: string;
  _convMachine: string;
}

export function enrichJobs(jobs: PlanningJob[], csOrders: CSOrder[]): EnrichedPlanningJob[] {
  const csMap = new Map(csOrders.map((c) => [c.id, c]));
  return jobs.map((job) => {
    const cs = csMap.get(job.id);
    const colorsRaw = Number(job.colorsCount ?? cs?.numberOfColors ?? (cs?.printedOrPlain === 'Plain' ? 0 : 2)) || 0;
    const widthCm = Number(job.widthCm ?? cs?.width) || 22;
    const gussetCm = Number(job.gussetCm ?? cs?.gast) || 10;
    const lengthCm = Number(job.lengthCm ?? cs?.length) || 28;
    const gsm = Number(job.gsm ?? cs?.gmm2) || 80;
    const cyl = Number(job.cylinder || cs?.cylinder) || Math.round(lengthCm + (Number(cs?.sealing) || 2));
    const meters =
      Number(job.meters) ||
      Math.round((Number(job.qtyBags || 0) * Math.max(15, cyl)) / 100);
    const paperWidthCm =
      Number(job.paperWidthCm ?? cs?.paperWidth) ||
      Math.round((widthCm + gussetCm) * 2 + 2);
    const weightKg =
      Number(job.weightKg) ||
      Math.round((meters * (paperWidthCm / 100) * gsm) / 1000);

    return {
      ...job,
      _colors: colorsRaw,
      _meters: meters,
      _weightKg: weightKg,
      _gsm: gsm,
      _widthCm: widthCm,
      _gussetCm: gussetCm,
      _lengthCm: lengthCm,
      _paperWidthCm: paperWidthCm,
      _paperColor: job.paperColor || cs?.paperColor || 'White',
      _boundel: job.boundel || 1,
      _bagsPerPack: Number(job.bagsPerPack ?? cs?.bagsPerPack) || 500,
      _patchColor: job.patchColor || cs?.patchColor || '—',
      _erpCode: job.materialErpCode || job.erpCode || cs?.erpCode || '—',
      _csComment: job.csComment || cs?.comment || '—',
      _printMachine: job.printMachine || (job.status === 'Printing' ? job.machine : '') || 'Ekova2',
      _convMachine: job.convertingMachine || job.machine || 'Twist1',
    };
  });
}

// ============================================================================
// 1. PRINTING PLAN ANALYSIS TAB
// ============================================================================
interface PrintingPlanAnalysisProps {
  isDarkMode: boolean;
  jobs: EnrichedPlanningJob[];
  onOpenJobDetails: (jobId: string) => void;
}

export const PrintingPlanAnalysisTab: React.FC<PrintingPlanAnalysisProps> = ({
  isDarkMode,
  jobs,
  onOpenJobDetails,
}) => {
  const [selectedGroup, setSelectedGroup] = useState<{
    dimension: 'colors' | 'run' | 'gsm';
    label: string;
  } | null>(null);

  const printingJobs = useMemo(
    () => jobs.filter((j) => j.status === 'Printing' || (j.printStatus !== 'Pending' && j._colors > 0 && j.status !== 'Completed')),
    [jobs]
  );

  const totalOrders = printingJobs.length;
  const totalMeters = printingJobs.reduce((s, j) => s + j._meters, 0);
  const totalWeightTons = printingJobs.reduce((s, j) => s + j._weightKg, 0) / 1000;

  const buildRows = (
    groups: Array<{ label: string; pred: (j: EnrichedPlanningJob) => boolean }>
  ) =>
    groups.map((g) => {
      const matched = printingJobs.filter(g.pred);
      const meters = matched.reduce((s, j) => s + j._meters, 0);
      const tons = matched.reduce((s, j) => s + j._weightKg, 0) / 1000;
      const pctM = totalMeters > 0 ? Math.round((meters / totalMeters) * 100) : 0;
      const pctOrd = totalOrders > 0 ? Math.round((matched.length / totalOrders) * 100) : 0;
      return { label: g.label, orders: matched, count: matched.length, meters, tons, pctM, pctOrd };
    });

  const colorGroups = useMemo(
    () =>
      buildRows([
        { label: '1 Color', pred: (j) => j._colors <= 1 },
        { label: '2 Colors', pred: (j) => j._colors === 2 },
        { label: '3–4 Colors', pred: (j) => j._colors >= 3 && j._colors <= 4 },
        { label: '5+ Colors', pred: (j) => j._colors >= 5 },
      ]),
    [printingJobs, totalMeters, totalOrders]
  );

  const runGroups = useMemo(
    () =>
      buildRows([
        { label: 'Short', pred: (j) => j._meters < 10000 },
        { label: 'Medium', pred: (j) => j._meters >= 10000 && j._meters <= 19000 },
        { label: 'Long', pred: (j) => j._meters > 19000 },
      ]),
    [printingJobs, totalMeters, totalOrders]
  );

  const gsmGroups = useMemo(
    () =>
      buildRows([
        { label: '40–60', pred: (j) => j._gsm >= 40 && j._gsm < 60 },
        { label: '60–70', pred: (j) => j._gsm >= 60 && j._gsm < 70 },
        { label: '70–80', pred: (j) => j._gsm >= 70 && j._gsm < 80 },
        { label: '80–100', pred: (j) => j._gsm >= 80 && j._gsm <= 100 },
        { label: '>100', pred: (j) => j._gsm > 100 },
      ]),
    [printingJobs, totalMeters, totalOrders]
  );

  const drilldownOrders = useMemo(() => {
    if (!selectedGroup) return [];
    const list =
      selectedGroup.dimension === 'colors'
        ? colorGroups
        : selectedGroup.dimension === 'run'
        ? runGroups
        : gsmGroups;
    return list.find((x) => x.label === selectedGroup.label)?.orders || [];
  }, [selectedGroup, colorGroups, runGroups, gsmGroups]);

  const cardSurface = isDarkMode ? 'border-slate-800/90' : 'border-slate-200 bg-white';

  return (
    <div className="space-y-4">
      {/* Top 3 KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          className={`rounded-xl border p-4 ${
            isDarkMode ? 'bg-[#17192D] border-indigo-500/20' : 'bg-indigo-50 border-indigo-200'
          }`}
        >
          <div className="text-2xl font-black font-mono tabular-nums text-indigo-400">
            {totalOrders.toLocaleString()}
          </div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mt-1">
            TOTAL ORDERS
          </div>
        </div>

        <div
          className={`rounded-xl border p-4 ${
            isDarkMode ? 'bg-[#211C14] border-amber-500/25' : 'bg-amber-50 border-amber-200'
          }`}
        >
          <div className="text-2xl font-black font-mono tabular-nums text-amber-400">
            {totalMeters.toLocaleString()}
          </div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mt-1">
            TOTAL METERS
          </div>
        </div>

        <div
          className={`rounded-xl border p-4 ${
            isDarkMode ? 'bg-[#0F2024] border-emerald-500/25' : 'bg-emerald-50 border-emerald-200'
          }`}
        >
          <div className="text-2xl font-black font-mono tabular-nums text-emerald-400">
            {Math.round(totalWeightTons).toLocaleString()}
          </div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mt-1">
            TOTAL WEIGHT (TONS)
          </div>
        </div>
      </div>

      {/* 3 Breakdown Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* BY COLORS */}
        <div
          className={`rounded-xl border p-4 ${
            isDarkMode ? 'bg-[#16192C] border-indigo-500/25' : cardSurface
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-indigo-300 mb-3">
            <Palette className="w-3.5 h-3.5 text-indigo-400" />
            <span>BY COLORS</span>
          </div>
          <table className="w-full text-xs">
            <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-700/60">
              <tr>
                <th className="py-1.5 text-left">GROUP</th>
                <th className="py-1.5 text-right">ORD.</th>
                <th className="py-1.5 text-right">METERS</th>
                <th className="py-1.5 text-right">TONS</th>
                <th className="py-1.5 text-right">%/M</th>
                <th className="py-1.5 text-right">%/ORD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
              {colorGroups.map((r) => (
                <tr
                  key={r.label}
                  onClick={() => setSelectedGroup({ dimension: 'colors', label: r.label })}
                  className={`cursor-pointer transition-colors ${
                    selectedGroup?.dimension === 'colors' && selectedGroup.label === r.label
                      ? 'bg-indigo-500/20'
                      : 'hover:bg-slate-800/40'
                  }`}
                >
                  <td className="py-2 font-sans font-bold text-indigo-300">{r.label}</td>
                  <td className="py-2 text-right">{r.count}</td>
                  <td className="py-2 text-right">{r.meters.toLocaleString()}</td>
                  <td className="py-2 text-right">{Math.round(r.tons)}</td>
                  <td className="py-2 text-right text-indigo-400 font-bold">{r.pctM}%</td>
                  <td className="py-2 text-right text-indigo-300">{r.pctOrd}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-[11px] text-slate-500 italic text-right mt-2">
            Click row to view orders ↓
          </div>
        </div>

        {/* RUN LENGTH */}
        <div
          className={`rounded-xl border p-4 ${
            isDarkMode ? 'bg-[#1D1812] border-amber-500/25' : cardSurface
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-400 mb-3">
            <Ruler className="w-3.5 h-3.5 text-amber-400" />
            <span>RUN LENGTH</span>
          </div>
          <table className="w-full text-xs">
            <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-700/60">
              <tr>
                <th className="py-1.5 text-left">GROUP</th>
                <th className="py-1.5 text-right">ORD.</th>
                <th className="py-1.5 text-right">METERS</th>
                <th className="py-1.5 text-right">TONS</th>
                <th className="py-1.5 text-right">%/M</th>
                <th className="py-1.5 text-right">%/ORD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
              {runGroups.map((r) => (
                <tr
                  key={r.label}
                  onClick={() => setSelectedGroup({ dimension: 'run', label: r.label })}
                  className={`cursor-pointer transition-colors ${
                    selectedGroup?.dimension === 'run' && selectedGroup.label === r.label
                      ? 'bg-amber-500/20'
                      : 'hover:bg-slate-800/40'
                  }`}
                >
                  <td className="py-2 font-sans font-bold text-amber-400">{r.label}</td>
                  <td className="py-2 text-right">{r.count}</td>
                  <td className="py-2 text-right">{r.meters.toLocaleString()}</td>
                  <td className="py-2 text-right">{Math.round(r.tons)}</td>
                  <td className="py-2 text-right text-amber-400 font-bold">{r.pctM}%</td>
                  <td className="py-2 text-right text-amber-300">{r.pctOrd}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-[11px] text-slate-500 mt-3">
            <span className="text-indigo-400 font-semibold">Short</span> &lt;10,000m ·{' '}
            <span className="text-indigo-400 font-semibold">Medium</span> 10,000–19,000m ·{' '}
            <span className="text-indigo-400 font-semibold">Long</span> &gt;19,000m
          </div>
        </div>

        {/* GM/M² */}
        <div
          className={`rounded-xl border p-4 ${
            isDarkMode ? 'bg-[#0F1F21] border-emerald-500/25' : cardSurface
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-400 mb-3">
            <Layers className="w-3.5 h-3.5 text-emerald-400" />
            <span>GM/M²</span>
          </div>
          <table className="w-full text-xs">
            <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-700/60">
              <tr>
                <th className="py-1.5 text-left">GROUP</th>
                <th className="py-1.5 text-right">ORD.</th>
                <th className="py-1.5 text-right">METERS</th>
                <th className="py-1.5 text-right">TONS</th>
                <th className="py-1.5 text-right">%/M</th>
                <th className="py-1.5 text-right">%/ORD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
              {gsmGroups.map((r) => (
                <tr
                  key={r.label}
                  onClick={() => setSelectedGroup({ dimension: 'gsm', label: r.label })}
                  className={`cursor-pointer transition-colors ${
                    selectedGroup?.dimension === 'gsm' && selectedGroup.label === r.label
                      ? 'bg-emerald-500/20'
                      : 'hover:bg-slate-800/40'
                  }`}
                >
                  <td className="py-2 font-sans font-bold text-emerald-400">{r.label}</td>
                  <td className="py-2 text-right">{r.count}</td>
                  <td className="py-2 text-right">{r.meters.toLocaleString()}</td>
                  <td className="py-2 text-right">{Math.round(r.tons)}</td>
                  <td className="py-2 text-right text-emerald-400 font-bold">{r.pctM}%</td>
                  <td className="py-2 text-right text-emerald-300">{r.pctOrd}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Drilldown Table */}
      {selectedGroup && (
        <div
          className={`rounded-xl border p-4 ${
            isDarkMode ? 'bg-[#0D1322] border-slate-800' : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-xs font-black uppercase tracking-wider">
              {selectedGroup.label} — {drilldownOrders.length} Printing Order(s)
            </h4>
            <button
              onClick={() => setSelectedGroup(null)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
          {drilldownOrders.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No printing orders in this group.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2 pr-3">Order No.</th>
                    <th className="py-2 px-3">Machine</th>
                    <th className="py-2 px-3">Customer</th>
                    <th className="py-2 px-3">Bag Description</th>
                    <th className="py-2 px-3 text-right">Colors</th>
                    <th className="py-2 px-3 text-right">Meters</th>
                    <th className="py-2 px-3 text-right">GM/M²</th>
                    <th className="py-2 pl-3 text-right">Weight (kg)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {drilldownOrders.map((j) => (
                    <tr
                      key={j.id}
                      onClick={() => onOpenJobDetails(j.id)}
                      className="hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="py-2 pr-3 font-mono font-bold text-cyan-400">{j.id}</td>
                      <td className="py-2 px-3">{j._printMachine}</td>
                      <td className="py-2 px-3">{j.customer}</td>
                      <td className="py-2 px-3">{j.bagDescription}</td>
                      <td className="py-2 px-3 text-right font-mono">{j._colors}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {j._meters.toLocaleString()}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">{j._gsm}</td>
                      <td className="py-2 pl-3 text-right font-mono tabular-nums">
                        {j._weightKg.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 2. PRODUCTION SUMMARY TAB
// ============================================================================
interface ProductionSummaryProps {
  isDarkMode: boolean;
  jobs: EnrichedPlanningJob[];
  machines: MachineDefinition[];
  config: PlanningConfig;
}

export const ProductionSummaryTab: React.FC<ProductionSummaryProps> = ({
  isDarkMode,
  jobs,
  machines,
  config,
}) => {
  const [stageMode, setStageMode] = useState<'Printing' | 'Converting'>('Printing');
  const [fromDate, setFromDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [toDate, setToDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 6);
    return d.toISOString().split('T')[0];
  });
  const [appliedRange, setAppliedRange] = useState({ from: fromDate, to: toDate });
  const [machineFilter, setMachineFilter] = useState('All Machines');
  const [unitMode, setUnitMode] = useState<'Bags' | 'Tons'>('Bags');
  const [showDowntimeModal, setShowDowntimeModal] = useState(false);

  const stageMachines = useMemo(
    () => machines.filter((m) => m.category === stageMode),
    [machines, stageMode]
  );

  // Build 7 dates from appliedRange.from
  const matrixDates = useMemo(() => {
    const start = new Date(appliedRange.from || new Date().toISOString().split('T')[0]);
    const list: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      list.push(d.toISOString().split('T')[0]);
    }
    return list;
  }, [appliedRange]);

  const logsInRange = useMemo(() => {
    const rows: Array<{
      date: string;
      machine: string;
      job: EnrichedPlanningJob;
      qty: number;
      meters: number;
      tons: number;
    }> = [];

    for (const job of jobs) {
      const logs = job.shiftLogs || [];
      if (logs.length > 0) {
        for (const l of logs) {
          if (l.date >= appliedRange.from && l.date <= appliedRange.to) {
            const mDef = stageMachines.find((m) => m.name.toLowerCase() === (l.machine || '').toLowerCase());
            if (stageMode === 'Printing' && !mDef && !(job.printMachine || '').toLowerCase()) continue;
            if (machineFilter !== 'All Machines' && l.machine !== machineFilter) continue;
            const cyl = Number(job.cylinder) || Math.max(20, job._lengthCm + 2);
            const meters = Math.round((l.quantity * cyl) / 100);
            const tons = (meters * (job._paperWidthCm / 100) * job._gsm) / 1_000_000;
            rows.push({
              date: l.date,
              machine: l.machine || (stageMode === 'Printing' ? job._printMachine : job._convMachine),
              job,
              qty: l.quantity,
              meters,
              tons,
            });
          }
        }
      } else if (job.producedQty > 0) {
        const refDate =
          (stageMode === 'Printing' ? job.printActualStart || job.printPlannedStart : job.convActualStart || job.convPlannedStart) ||
          job.jobOrderDate;
        const cleanDate = refDate?.slice(0, 10) || '';
        if (cleanDate >= appliedRange.from && cleanDate <= appliedRange.to) {
          const mName = stageMode === 'Printing' ? job._printMachine : job._convMachine;
          if (machineFilter === 'All Machines' || mName === machineFilter) {
            const meters = job.printProducedMeters || Math.round((job.producedQty * (Number(job.cylinder) || 30)) / 100);
            const tons = (meters * (job._paperWidthCm / 100) * job._gsm) / 1_000_000;
            rows.push({ date: cleanDate, machine: mName, job, qty: job.producedQty, meters, tons });
          }
        }
      }
    }
    return rows;
  }, [jobs, appliedRange, machineFilter, stageMode, stageMachines]);

  const totalMetric = logsInRange.reduce(
    (s, r) => s + (unitMode === 'Tons' ? r.tons : stageMode === 'Printing' ? r.meters : r.qty),
    0
  );
  const totalTons = logsInRange.reduce((s, r) => s + r.tons, 0);
  const uniqueOrdersCount = new Set(logsInRange.map((r) => r.job.id)).size;

  const daysSpan = Math.max(
    1,
    Math.round(
      (new Date(appliedRange.to).getTime() - new Date(appliedRange.from).getTime()) / 86400000
    ) + 1
  );

  const visibleMachines = useMemo(
    () =>
      machineFilter === 'All Machines'
        ? stageMachines
        : stageMachines.filter((m) => m.name === machineFilter),
    [stageMachines, machineFilter]
  );

  const machineRows = useMemo(() => {
    return visibleMachines.map((m) => {
      const mLogs = logsInRange.filter((r) => r.machine.toLowerCase() === m.name.toLowerCase());
      const produced = mLogs.reduce((s, r) => s + (stageMode === 'Printing' ? r.meters : r.qty), 0);
      const tons = mLogs.reduce((s, r) => s + r.tons, 0);
      const pct = totalMetric > 0 ? Math.round(((unitMode === 'Tons' ? tons : produced) / totalMetric) * 100) : 0;
      const theoreticalCap =
        stageMode === 'Printing'
          ? (m.speedMpm || 200) * 60 * (config.runHoursPerDay || 24) * daysSpan
          : (m.speedPcsHour || 7500) * (config.runHoursPerDay || 24) * daysSpan;
      const eff = produced > 0 && theoreticalCap > 0 ? Math.round((produced / theoreticalCap) * 100) : null;
      return { machine: m.name, produced, tons, pct, eff, mLogs };
    });
  }, [visibleMachines, logsInRange, stageMode, unitMode, totalMetric, config.runHoursPerDay, daysSpan]);

  const totalTheoreticalCap = visibleMachines.reduce(
    (s, m) =>
      s +
      (stageMode === 'Printing'
        ? (m.speedMpm || 200) * 60 * (config.runHoursPerDay || 24) * daysSpan
        : (m.speedPcsHour || 7500) * (config.runHoursPerDay || 24) * daysSpan),
    0
  );
  const rawTotalProduced = logsInRange.reduce(
    (s, r) => s + (stageMode === 'Printing' ? r.meters : r.qty),
    0
  );
  const totalEff =
    rawTotalProduced > 0 && totalTheoreticalCap > 0
      ? Math.round((rawTotalProduced / totalTheoreticalCap) * 100)
      : null;

  const surfaceCls = isDarkMode ? 'bg-[#0D1322] border-slate-800/90 text-slate-200' : 'bg-white border-slate-200 text-slate-800';
  const ctrlCls = isDarkMode ? 'bg-[#090E1A] border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800';

  return (
    <div className="space-y-4">
      {/* Top Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <div
          role="tablist"
          aria-label="Production Stage"
          className={`inline-flex rounded-lg border overflow-hidden ${isDarkMode ? 'border-slate-700' : 'border-slate-300'}`}
        >
          {(['Printing', 'Converting'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={stageMode === m}
              onClick={() => {
                setStageMode(m);
                setMachineFilter('All Machines');
              }}
              className={`px-3.5 py-1.5 font-bold cursor-pointer ${
                stageMode === m
                  ? 'bg-sky-400 text-slate-950'
                  : isDarkMode
                  ? 'bg-[#0D1322] text-slate-300 hover:bg-slate-800'
                  : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs ${ctrlCls}`}
        />
        <span className="text-slate-500">→</span>
        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs ${ctrlCls}`}
        />

        <select
          value={machineFilter}
          onChange={(e) => setMachineFilter(e.target.value)}
          className={`rounded-lg border px-3 py-1.5 font-semibold text-xs ${ctrlCls}`}
        >
          <option value="All Machines">All Machines ▾</option>
          {stageMachines.map((m) => (
            <option key={m.id} value={m.name}>
              {m.name}
            </option>
          ))}
        </select>

        <button
          onClick={() => setAppliedRange({ from: fromDate, to: toDate })}
          className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black cursor-pointer"
        >
          Apply
        </button>

        <div
          role="tablist"
          aria-label="Summary Unit"
          className={`inline-flex rounded-lg border overflow-hidden ${isDarkMode ? 'border-slate-700' : 'border-slate-300'}`}
        >
          {(['Bags', 'Tons'] as const).map((u) => (
            <button
              key={u}
              type="button"
              role="tab"
              aria-selected={unitMode === u}
              onClick={() => setUnitMode(u)}
              className={`px-3 py-1.5 font-bold cursor-pointer ${
                unitMode === u
                  ? 'bg-sky-400 text-slate-950'
                  : isDarkMode
                  ? 'bg-[#0D1322] text-slate-300 hover:bg-slate-800'
                  : 'bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {u}
            </button>
          ))}
        </div>

        <button
          onClick={() => setShowDowntimeModal(true)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${ctrlCls}`}
        >
          <Clock className="w-3.5 h-3.5 text-slate-400" />
          <span>Downtime Log</span>
        </button>

        {logsInRange.length === 0 && (
          <span className="text-slate-500 text-xs">No output in range</span>
        )}
      </div>

      {/* BY MACHINE + Right 4 KPI Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className={`lg:col-span-9 rounded-xl border p-4 ${surfaceCls}`}>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3">
            BY MACHINE
          </div>
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 text-left">MACHINE</th>
                  <th className="py-2 text-right">{stageMode === 'Printing' ? 'M' : 'BAGS'}</th>
                  <th className="py-2 text-right">TONS</th>
                  <th className="py-2 text-right">%</th>
                  <th className="py-2 text-right">EFF.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                {machineRows.map((row) => (
                  <tr key={row.machine}>
                    <td className="py-2.5 font-sans font-bold text-sky-400">{row.machine}</td>
                    <td className="py-2.5 text-right">{row.produced > 0 ? row.produced.toLocaleString() : '—'}</td>
                    <td className="py-2.5 text-right text-amber-400">{row.tons > 0 ? row.tons.toFixed(1) : '—'}</td>
                    <td className="py-2.5 text-right text-indigo-400">{row.produced > 0 ? `${row.pct}%` : '—'}</td>
                    <td className="py-2.5 text-right text-emerald-400">{row.eff !== null ? `${row.eff}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-col gap-3">
          <div
            className={`rounded-xl border p-4 ${
              isDarkMode ? 'bg-[#17192D] border-indigo-500/20' : 'bg-indigo-50 border-indigo-200'
            }`}
          >
            <div className="text-2xl font-black font-mono tabular-nums text-indigo-400">
              {Math.round(rawTotalProduced).toLocaleString()}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">
              TOTAL {stageMode === 'Printing' ? 'M' : 'BAGS'} PRODUCED
            </div>
          </div>

          <div
            className={`rounded-xl border p-4 ${
              isDarkMode ? 'bg-[#211C14] border-amber-500/25' : 'bg-amber-50 border-amber-200'
            }`}
          >
            <div className="text-2xl font-black font-mono tabular-nums text-amber-400">
              {totalTons > 0 ? totalTons.toFixed(1) : '—'}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">
              TOTAL TONS
            </div>
          </div>

          <div
            className={`rounded-xl border p-4 ${
              isDarkMode ? 'bg-[#0F2024] border-emerald-500/25' : 'bg-emerald-50 border-emerald-200'
            }`}
          >
            <div className="text-2xl font-black font-mono tabular-nums text-emerald-400">
              {uniqueOrdersCount > 0 ? uniqueOrdersCount : '—'}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">
              TOTAL ORDERS
            </div>
          </div>

          <div className={`rounded-xl border p-4 ${surfaceCls}`}>
            <div className="text-2xl font-black font-mono tabular-nums text-cyan-400">
              {totalEff !== null ? `${totalEff}%` : '—'}
            </div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">
              TOTAL EFFICIENCY
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">Actual / (Speed × Run hrs × Days)</div>
          </div>
        </div>
      </div>

      {/* 3 Breakdown Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {[
          {
            title: 'BY COLORS',
            accent: 'text-indigo-400',
            rows: [
              { label: '1 Color', pred: (j: EnrichedPlanningJob) => j._colors <= 1 },
              { label: '2 Colors', pred: (j: EnrichedPlanningJob) => j._colors === 2 },
              { label: '3–4 Colors', pred: (j: EnrichedPlanningJob) => j._colors >= 3 && j._colors <= 4 },
              { label: '5+ Colors', pred: (j: EnrichedPlanningJob) => j._colors >= 5 },
            ],
          },
          {
            title: 'BY RUN LENGTH',
            accent: 'text-amber-400',
            rows: [
              { label: 'Short', pred: (j: EnrichedPlanningJob) => j._meters < 10000 },
              { label: 'Medium', pred: (j: EnrichedPlanningJob) => j._meters >= 10000 && j._meters <= 19000 },
              { label: 'Long', pred: (j: EnrichedPlanningJob) => j._meters > 19000 },
            ],
          },
          {
            title: 'BY GSM (G/M²)',
            accent: 'text-emerald-400',
            rows: [
              { label: '40–60', pred: (j: EnrichedPlanningJob) => j._gsm >= 40 && j._gsm < 60 },
              { label: '60–70', pred: (j: EnrichedPlanningJob) => j._gsm >= 60 && j._gsm < 70 },
              { label: '70–80', pred: (j: EnrichedPlanningJob) => j._gsm >= 70 && j._gsm < 80 },
              { label: '80–100', pred: (j: EnrichedPlanningJob) => j._gsm >= 80 && j._gsm <= 100 },
              { label: '>100', pred: (j: EnrichedPlanningJob) => j._gsm > 100 },
            ],
          },
        ].map((card) => (
          <div key={card.title} className={`rounded-xl border p-4 ${surfaceCls}`}>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-3">
              {card.title}
            </div>
            <table className="w-full text-xs">
              <thead className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-1.5 text-left">GROUP</th>
                  <th className="py-1.5 text-right">ORD.</th>
                  <th className="py-1.5 text-right">{stageMode === 'Printing' ? 'METERS' : 'BAGS'}</th>
                  <th className="py-1.5 text-right">TONS</th>
                  <th className="py-1.5 text-right">%/M</th>
                  <th className="py-1.5 text-right">%/ORD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                {card.rows.map((r) => {
                  const matched = logsInRange.filter((x) => r.pred(x.job));
                  const val = matched.reduce((s, x) => s + (stageMode === 'Printing' ? x.meters : x.qty), 0);
                  const tons = matched.reduce((s, x) => s + x.tons, 0);
                  const ordSet = new Set(matched.map((x) => x.job.id)).size;
                  return (
                    <tr key={r.label}>
                      <td className={`py-2 font-sans font-bold ${card.accent}`}>{r.label}</td>
                      <td className="py-2 text-right">{ordSet || '—'}</td>
                      <td className="py-2 text-right">{val ? val.toLocaleString() : '—'}</td>
                      <td className="py-2 text-right">{tons ? tons.toFixed(1) : '—'}</td>
                      <td className={`py-2 text-right ${card.accent}`}>
                        {val && rawTotalProduced ? `${Math.round((val / rawTotalProduced) * 100)}%` : '—'}
                      </td>
                      <td className={`py-2 text-right ${card.accent}`}>
                        {ordSet && uniqueOrdersCount ? `${Math.round((ordSet / uniqueOrdersCount) * 100)}%` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>

      {/* 7-Day Machine Daily Matrix */}
      <div className={`rounded-xl border overflow-x-auto ${surfaceCls}`}>
        <table className="w-full text-xs font-mono tabular-nums">
          <thead className="text-[11px] border-b border-slate-800 text-slate-400">
            <tr>
              <th className="px-4 py-2.5 text-left font-sans">Machine</th>
              {matrixDates.map((d, idx) => {
                const [, m, day] = d.split('-');
                return (
                  <th key={d} className={`px-3 py-2.5 text-right ${idx === 0 ? 'text-sky-400' : ''}`}>
                    {day}/{m}
                  </th>
                );
              })}
              <th className="px-4 py-2.5 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {visibleMachines.map((m) => {
              let rowTotal = 0;
              return (
                <tr key={m.id}>
                  <td className="px-4 py-2.5 font-sans font-semibold">{m.name}</td>
                  {matrixDates.map((d) => {
                    const dayVal = logsInRange
                      .filter((r) => r.machine.toLowerCase() === m.name.toLowerCase() && r.date === d)
                      .reduce(
                        (s, r) => s + (unitMode === 'Tons' ? r.tons : stageMode === 'Printing' ? r.meters : r.qty),
                        0
                      );
                    rowTotal += dayVal;
                    return (
                      <td key={d} className="px-3 py-2.5 text-right text-slate-400">
                        {dayVal > 0 ? Math.round(dayVal).toLocaleString() : '—'}
                      </td>
                    );
                  })}
                  <td className="px-4 py-2.5 text-right font-bold text-sky-400">
                    {rowTotal > 0 ? Math.round(rowTotal).toLocaleString() : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t border-slate-700 font-bold">
            <tr>
              <td className="px-4 py-2.5 font-sans">
                Total ({unitMode === 'Tons' ? 't' : stageMode === 'Printing' ? 'm' : 'pcs'})
              </td>
              {matrixDates.map((d) => {
                const colVal = logsInRange
                  .filter((r) => r.date === d)
                  .reduce(
                    (s, r) => s + (unitMode === 'Tons' ? r.tons : stageMode === 'Printing' ? r.meters : r.qty),
                    0
                  );
                return (
                  <td key={d} className="px-3 py-2.5 text-right text-sky-400">
                    {colVal > 0 ? Math.round(colVal).toLocaleString() : '—'}
                  </td>
                );
              })}
              <td className="px-4 py-2.5 text-right text-sky-400">
                {totalMetric > 0 ? Math.round(totalMetric).toLocaleString() : '—'}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Downtime Log Modal */}
      {showDowntimeModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`w-full max-w-2xl rounded-2xl border shadow-2xl ${
              isDarkMode ? 'bg-[#0D1322] border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                <Wrench className="w-4 h-4 text-amber-400" />
                <span>Downtime &amp; Planned Maintenance Log</span>
              </h3>
              <button onClick={() => setShowDowntimeModal(false)} className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3 flex items-center justify-between">
                <span className="text-slate-400">Configured Unplanned Downtime Overhead Multiplier</span>
                <span className="font-mono font-bold text-amber-400">{config.downtimeOverhead}x</span>
              </div>
              {config.plannedMaintenance.length === 0 ? (
                <p className="text-slate-500 text-center py-6">
                  No planned maintenance downtime events recorded in Admin.
                </p>
              ) : (
                config.plannedMaintenance.map((m) => (
                  <div key={m.id} className="rounded-lg border border-slate-800 p-3 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-amber-400">{m.machine}</div>
                      <div className="text-slate-400 text-[11px]">{m.note}</div>
                    </div>
                    <div className="text-right font-mono">
                      <div>{m.startDateTime.replace('T', ' ')}</div>
                      <div className="text-cyan-400">{m.durationHours} hours</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. SALES DIGEST TAB
// ============================================================================
const DIGEST_CAUSES: DigestCause[] = [
  'Displaced by higher priority',
  'Upstream qty increased',
  'Machine reassignment',
  'Locked anchor pushed',
  'Priority change',
  'Manual drag',
  'Manual reschedule',
  'Gap fill',
  'Split redistribution',
  'Recalc cascade',
];

interface SalesDigestProps {
  isDarkMode: boolean;
  logs: ScheduleShiftLog[];
  machines: MachineDefinition[];
  onToggleWatchlist: (logId: string, isWatchlist: boolean) => Promise<void>;
  onOpenJobDetails: (jobId: string) => void;
}

export const SalesDigestTab: React.FC<SalesDigestProps> = ({
  isDarkMode,
  logs,
  machines,
  onToggleWatchlist,
  onOpenJobDetails,
}) => {
  const [range, setRange] = useState<'7' | '14' | '30' | 'all'>('14');
  const [searchText, setSearchText] = useState('');
  const [machineFilter, setMachineFilter] = useState('All machines');
  const [causeFilter, setCauseFilter] = useState('All causes');
  const [watchlistOnly, setWatchlistOnly] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const filteredLogs = useMemo(() => {
    void refreshTick;
    const now = Date.now();
    const daysMs = range === 'all' ? Infinity : Number(range) * 86400000;
    return logs
      .filter((l) => {
        if (daysMs !== Infinity && l.timestamp) {
          const t = new Date(l.timestamp).getTime();
          if (!Number.isNaN(t) && now - t > daysMs) return false;
        }
        if (searchText) {
          const q = searchText.toLowerCase();
          if (!l.jobId.toLowerCase().includes(q) && !l.customer.toLowerCase().includes(q)) return false;
        }
        if (machineFilter !== 'All machines' && l.machine !== machineFilter) return false;
        if (causeFilter !== 'All causes' && l.cause !== causeFilter) return false;
        if (watchlistOnly && !l.isWatchlist) return false;
        return true;
      })
      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
  }, [logs, range, searchText, machineFilter, causeFilter, watchlistOnly, refreshTick]);

  const kpis = useMemo(() => {
    const uniqueJobs = new Set(filteredLogs.map((l) => l.jobId)).size;
    let totalDelay = 0;
    let totalPullIn = 0;
    const causeCounts = new Map<string, number>();

    for (const l of filteredLogs) {
      if (l.deltaDays > 0) totalDelay += l.deltaDays;
      else if (l.deltaDays < 0) totalPullIn += Math.abs(l.deltaDays);
      causeCounts.set(l.cause, (causeCounts.get(l.cause) || 0) + 1);
    }

    let topCause = '—';
    let topCount = 0;
    causeCounts.forEach((c, name) => {
      if (c > topCount) {
        topCount = c;
        topCause = name;
      }
    });
    const topPct = filteredLogs.length > 0 ? Math.round((topCount / filteredLogs.length) * 100) : 0;

    return { uniqueJobs, totalDelay, totalPullIn, topCause, topPct };
  }, [filteredLogs]);

  // Group multiple shifts per jobId for summary table while allowing watchlist toggle on latest log
  const groupedDigestRows = useMemo(() => {
    const map = new Map<string, { latest: ScheduleShiftLog; shifts: number; netDelta: number }>();
    for (const l of filteredLogs) {
      const existing = map.get(l.jobId);
      if (!existing) {
        map.set(l.jobId, { latest: l, shifts: 1, netDelta: l.deltaDays });
      } else {
        existing.shifts += 1;
        existing.netDelta += l.deltaDays;
      }
    }
    return Array.from(map.values());
  }, [filteredLogs]);

  const surfaceCls = isDarkMode ? 'bg-[#0D1322] border-slate-800/90 text-slate-200' : 'bg-white border-slate-200 text-slate-800';
  const ctrlCls = isDarkMode ? 'bg-[#090E1A] border-slate-700 text-slate-200' : 'bg-white border-slate-300 text-slate-800';

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">RANGE</span>
        <select
          value={range}
          onChange={(e) => setRange(e.target.value as '7' | '14' | '30' | 'all')}
          className={`rounded-lg border px-3 py-1.5 font-semibold ${ctrlCls}`}
        >
          <option value="7">Last 7 days</option>
          <option value="14">Last 14 days</option>
          <option value="30">Last 30 days</option>
          <option value="all">All time</option>
        </select>

        <input
          type="text"
          placeholder="Customer / Job#..."
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          className={`rounded-lg border px-3 py-1.5 w-48 ${ctrlCls}`}
        />

        <select
          value={machineFilter}
          onChange={(e) => setMachineFilter(e.target.value)}
          className={`rounded-lg border px-3 py-1.5 font-semibold ${ctrlCls}`}
        >
          <option value="All machines">All machines</option>
          {machines.map((m) => (
            <option key={m.id} value={m.name}>
              {m.name}
            </option>
          ))}
        </select>

        <select
          value={causeFilter}
          onChange={(e) => setCauseFilter(e.target.value)}
          className={`rounded-lg border px-3 py-1.5 font-semibold ${ctrlCls}`}
        >
          <option value="All causes">All causes</option>
          {DIGEST_CAUSES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none px-2">
          <input
            type="checkbox"
            checked={watchlistOnly}
            onChange={(e) => setWatchlistOnly(e.target.checked)}
            className="accent-amber-400"
          />
          <span className="text-slate-300">Watchlist only</span>
        </label>

        <button
          onClick={() =>
            exportToCsv(
              'packtec_sales_digest',
              groupedDigestRows.map((r) => ({
                'Job #': r.latest.jobId,
                Customer: r.latest.customer,
                Machine: r.latest.machine,
                'Original EDD': r.latest.originalEdd,
                'Current EDD': r.latest.currentEdd,
                'Delta Days': r.netDelta.toFixed(1),
                Shifts: r.shifts,
                'Top Cause': r.latest.cause,
                'Last Comment': r.latest.comment || '',
              }))
            )
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-slate-300 hover:text-white cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export CSV</span>
        </button>

        <button
          onClick={() => setRefreshTick((t) => t + 1)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-slate-300 hover:text-white cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={`rounded-xl border p-4 ${surfaceCls}`}>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            ORDERS SHIFTED
          </div>
          <div className="text-2xl font-black font-mono tabular-nums text-sky-400 mt-1">
            {kpis.uniqueJobs}
          </div>
        </div>

        <div className={`rounded-xl border p-4 ${surfaceCls}`}>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            TOTAL DELAY
          </div>
          <div className="text-2xl font-black font-mono tabular-nums text-rose-400 mt-1">
            +{kpis.totalDelay.toFixed(1)}d
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">days added</div>
        </div>

        <div className={`rounded-xl border p-4 ${surfaceCls}`}>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            TOTAL PULL-IN
          </div>
          <div className="text-2xl font-black font-mono tabular-nums text-emerald-400 mt-1">
            -{kpis.totalPullIn.toFixed(1)}d
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">days saved</div>
        </div>

        <div className={`rounded-xl border p-4 ${surfaceCls}`}>
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            TOP CAUSE
          </div>
          <div className="text-lg font-black text-amber-400 mt-1 truncate">{kpis.topCause}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {kpis.topPct > 0 ? `${kpis.topPct}% of shifts` : 'No shifts logged yet'}
          </div>
        </div>
      </div>

      {/* Digest Table */}
      <div className={`rounded-xl border overflow-x-auto ${surfaceCls}`}>
        <table className="w-full text-xs text-left">
          <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
            <tr>
              <th className="px-3 py-2.5 w-8">★</th>
              <th className="px-3 py-2.5">JOB #</th>
              <th className="px-3 py-2.5">CUSTOMER</th>
              <th className="px-3 py-2.5">MACHINE</th>
              <th className="px-3 py-2.5">ORIGINAL EDD</th>
              <th className="px-3 py-2.5">CURRENT EDD</th>
              <th className="px-3 py-2.5 text-right">Δ DAYS</th>
              <th className="px-3 py-2.5 text-right">SHIFTS</th>
              <th className="px-3 py-2.5">TOP CAUSE</th>
              <th className="px-3 py-2.5">LAST COMMENT</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {groupedDigestRows.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-8 text-center text-slate-500">
                  No schedule shift events recorded in this range. Rescheduling, optimizing, or priority edits automatically log changes here.
                </td>
              </tr>
            ) : (
              groupedDigestRows.map(({ latest, shifts, netDelta }) => (
                <tr key={latest.id} className="hover:bg-slate-800/30">
                  <td className="px-3 py-2.5">
                    <button
                      onClick={() => onToggleWatchlist(latest.id, !latest.isWatchlist)}
                      className="cursor-pointer"
                      title="Toggle Watchlist"
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          latest.isWatchlist ? 'fill-amber-400 text-amber-400' : 'text-slate-500'
                        }`}
                      />
                    </button>
                  </td>
                  <td
                    onClick={() => onOpenJobDetails(latest.jobId)}
                    className="px-3 py-2.5 font-mono font-bold text-cyan-400 cursor-pointer hover:underline"
                  >
                    {latest.jobId}
                  </td>
                  <td className="px-3 py-2.5">{latest.customer}</td>
                  <td className="px-3 py-2.5 font-semibold">{latest.machine}</td>
                  <td className="px-3 py-2.5 font-mono text-slate-400">{latest.originalEdd || '—'}</td>
                  <td className="px-3 py-2.5 font-mono text-slate-200">{latest.currentEdd || '—'}</td>
                  <td
                    className={`px-3 py-2.5 text-right font-mono font-bold tabular-nums ${
                      netDelta > 0 ? 'text-rose-400' : netDelta < 0 ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {netDelta > 0 ? `+${netDelta.toFixed(1)}d` : `${netDelta.toFixed(1)}d`}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{shifts}</td>
                  <td className="px-3 py-2.5 text-amber-300">{latest.cause}</td>
                  <td className="px-3 py-2.5 text-slate-400 max-w-xs truncate">{latest.comment || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
