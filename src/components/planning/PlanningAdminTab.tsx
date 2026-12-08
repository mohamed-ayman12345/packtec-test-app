import React, { useEffect, useMemo, useState } from 'react';
import {
  Wrench,
  Clock,
  Gauge,
  Calendar,
  Activity,
  Sliders,
  Plus,
  X,
  Save,
  CheckCircle2,
  AlertTriangle,
  Cog,
  Users,
  Search,
  Trash2,
} from 'lucide-react';
import {
  CSOrder,
  Machine,
  PlannedMaintenanceItem,
  PlanningConfig,
  PlanningJob,
  PublicHolidayItem,
} from '../../types';
import {
  MachineDefinition,
  formatCapacityLabel,
} from '../../constants/factoryConfig';

interface PlanningAdminTabProps {
  isDarkMode: boolean;
  config: PlanningConfig;
  jobs: PlanningJob[];
  csOrders: CSOrder[];
  machines: MachineDefinition[];
  onSaveConfig: (config: PlanningConfig) => Promise<void>;
  onUpsertMachine: (machine: MachineDefinition) => Promise<void>;
  onCreateMachine: (machine: Omit<MachineDefinition, 'id' | 'capacityLabel'>) => Promise<void>;
  onDeleteCustomMachine: (machineId: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const PlanningAdminTab: React.FC<PlanningAdminTabProps> = ({
  isDarkMode,
  config,
  jobs,
  csOrders,
  machines,
  onSaveConfig,
  onUpsertMachine,
  onCreateMachine,
  onDeleteCustomMachine,
  onToast,
}) => {
  const [draft, setDraft] = useState<PlanningConfig>(config);
  const [isSaving, setIsSaving] = useState(false);

  // Sub-modals
  const [isManageMachinesOpen, setIsManageMachinesOpen] = useState(false);
  const [isManageCustomersOpen, setIsManageCustomersOpen] = useState(false);

  // Holiday form
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayDesc, setHolidayDesc] = useState('');
  const [holidayExceptions, setHolidayExceptions] = useState<string[]>([]);
  const [showExceptionDropdown, setShowExceptionDropdown] = useState(false);

  // Maintenance form
  const [maintMachine, setMaintMachine] = useState(machines[0]?.name || 'Banana1');
  const [maintStart, setMaintStart] = useState('');
  const [maintDuration, setMaintDuration] = useState<number>(8);
  const [maintNote, setMaintNote] = useState('');

  // Diagnostics results
  const [diagnostics, setDiagnostics] = useState<
    Array<{ severity: 'ok' | 'warn' | 'error'; title: string; detail: string }>
  >([]);

  // Manage Machines state
  const [machineFilterCategory, setMachineFilterCategory] = useState<'ALL' | 'Converting' | 'Printing'>('ALL');
  const [machineSearch, setMachineSearch] = useState('');
  const [editingMachine, setEditingMachine] = useState<MachineDefinition | null>(null);
  const [isAddingMachine, setIsAddingMachine] = useState(false);
  const [newMachineForm, setNewMachineForm] = useState<Omit<MachineDefinition, 'id' | 'capacityLabel'>>({
    name: '',
    type: 'Twist',
    category: 'Converting',
    dailyCapacityPcs: 800000,
    speedPcsHour: 8500,
    speedMpm: 200,
    minBagWidth: 14,
    maxBagWidth: 40,
    minGusset: 6,
    maxGusset: 20,
    minLength: 18,
    maxLength: 50,
    minGsm: 50,
    maxGsm: 130,
    maxColors: 6,
    onlinePrint: true,
    notes: '',
  });

  // Manage Customers state
  const [customerInput, setCustomerInput] = useState('');
  const [customerLeadDays, setCustomerLeadDays] = useState<number>(60);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const cardBg = isDarkMode
    ? 'bg-[#0D1322] border-slate-800/90 text-slate-200'
    : 'bg-white border-slate-200 text-slate-800';
  const subCardBg = isDarkMode
    ? 'bg-[#090E1A] border-slate-800/80'
    : 'bg-slate-50 border-slate-200';
  const inputCls = isDarkMode
    ? 'bg-[#070B14] border-slate-700/80 text-slate-100 placeholder:text-slate-500 focus:border-cyan-500'
    : 'bg-white border-slate-300 text-slate-800 placeholder:text-slate-400 focus:border-blue-500';
  const labelCls = 'text-[11px] font-bold uppercase tracking-wider text-slate-400';
  const helperCls = 'text-[11px] text-slate-500 leading-relaxed mt-1.5';

  const handleSave = async (nextCfg?: PlanningConfig) => {
    setIsSaving(true);
    try {
      await onSaveConfig(nextCfg || draft);
      onToast('Configuration saved to database.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save configuration');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTabFilterAutoSave = async (patch: Partial<PlanningConfig>) => {
    const updated = { ...draft, ...patch };
    setDraft(updated);
    try {
      await onSaveConfig(updated);
    } catch {
      // handled silently if offline
    }
  };

  const handleAddHoliday = async () => {
    if (!holidayDate || !holidayDesc.trim()) {
      onToast('Enter holiday date and description.');
      return;
    }
    const item: PublicHolidayItem = {
      id: `hol-${Date.now()}`,
      date: holidayDate,
      description: holidayDesc.trim(),
      exceptions: holidayExceptions,
    };
    const updated = {
      ...draft,
      publicHolidays: [...draft.publicHolidays, item].sort((a, b) => a.date.localeCompare(b.date)),
    };
    setDraft(updated);
    setHolidayDate('');
    setHolidayDesc('');
    setHolidayExceptions([]);
    await handleSave(updated);
  };

  const handleRemoveHoliday = async (id: string) => {
    const updated = {
      ...draft,
      publicHolidays: draft.publicHolidays.filter((h) => h.id !== id),
    };
    setDraft(updated);
    await handleSave(updated);
  };

  const handleAddMaintenance = async () => {
    if (!maintMachine || !maintStart) {
      onToast('Select machine and start date/time.');
      return;
    }
    const item: PlannedMaintenanceItem = {
      id: `mnt-${Date.now()}`,
      machine: maintMachine,
      startDateTime: maintStart,
      durationHours: Math.max(1, Number(maintDuration) || 8),
      note: maintNote.trim() || 'Scheduled PM',
    };
    const updated = {
      ...draft,
      plannedMaintenance: [...draft.plannedMaintenance, item],
    };
    setDraft(updated);
    setMaintStart('');
    setMaintNote('');
    await handleSave(updated);
  };

  const handleRemoveMaintenance = async (id: string) => {
    const updated = {
      ...draft,
      plannedMaintenance: draft.plannedMaintenance.filter((m) => m.id !== id),
    };
    setDraft(updated);
    await handleSave(updated);
  };

  const handleRunDiagnostics = () => {
    const findings: Array<{ severity: 'ok' | 'warn' | 'error'; title: string; detail: string }> = [];
    const csMap = new Map(csOrders.map((c) => [c.id, c]));
    const machineMap = new Map(machines.map((m) => [m.name.toLowerCase(), m]));

    const unscheduled = jobs.filter((j) => j.status === 'Unscheduled');
    const printing = jobs.filter((j) => j.status === 'Printing');
    const converting = jobs.filter((j) => j.status === 'Converting');

    // Check machine capability violations
    let capViolations = 0;
    for (const job of jobs.filter((j) => j.status !== 'Completed')) {
      const mName = job.status === 'Printing' ? job.printMachine || job.machine : job.convertingMachine || job.machine;
      const mDef = mName ? machineMap.get(mName.toLowerCase()) : undefined;
      const cs = csMap.get(job.id);
      const toCapNum = (raw: unknown): number | undefined => {
        const s = String(raw ?? '').trim();
        if (!s || s === '-') return undefined;
        const n = Number(s);
        return Number.isFinite(n) ? n : undefined;
      };
      const w = toCapNum(job.widthCm ?? cs?.width);
      const g = toCapNum(job.gussetCm ?? cs?.gast);
      const gsm = toCapNum(job.gsm ?? cs?.gmm2);
      if (mDef) {
        if (w && mDef.maxBagWidth && w > mDef.maxBagWidth + (draft.sizeToleranceCm || 0)) capViolations++;
        else if (w && mDef.minBagWidth && w < mDef.minBagWidth - (draft.sizeToleranceCm || 0)) capViolations++;
        else if (g && mDef.maxGusset && g > mDef.maxGusset + (draft.sizeToleranceCm || 0)) capViolations++;
        else if (gsm && mDef.maxGsm && gsm > mDef.maxGsm) capViolations++;
      }
    }

    if (capViolations > 0) {
      findings.push({
        severity: 'error',
        title: `${capViolations} Machine Capability Mismatch(es)`,
        detail: 'Orders assigned to machines where Width, Gusset, or GSM exceeds rated machine limits + size tolerance.',
      });
    } else {
      findings.push({
        severity: 'ok',
        title: 'Machine Capability Check Passed',
        detail: `All ${printing.length + converting.length} scheduled orders match assigned line width/gusset/GSM envelopes.`,
      });
    }

    // Check print-converting coupling
    const today = new Date().toISOString().split('T')[0];
    const overdue = jobs.filter((j) => j.status !== 'Completed' && j.deadline && j.deadline < today);
    if (overdue.length > 0) {
      findings.push({
        severity: 'warn',
        title: `${overdue.length} Overdue / Past-Deadline Orders`,
        detail: 'Use JIT Schedule or Smart Optimize in Printing/Converting POs to pull high-priority deadlines forward.',
      });
    }

    if (unscheduled.length > 0) {
      findings.push({
        severity: 'warn',
        title: `${unscheduled.length} Unscheduled Orders Waiting`,
        detail: 'Navigate to UNSCHEDULED and run SCHEDULE to route orders based on machine capabilities & deadlines.',
      });
    }

    // Check overloaded machines (> loadBalanceThresholdHours * 10 or > 14 days queue)
    const loadByMachine = new Map<string, number>();
    for (const j of jobs.filter((x) => x.status === 'Printing' || x.status === 'Converting')) {
      const m = (j.status === 'Printing' ? j.printMachine || j.machine : j.convertingMachine || j.machine) || 'Unassigned';
      const hrs = j.status === 'Printing' ? j.printHours || 4 : j.convHours || 8;
      loadByMachine.set(m, (loadByMachine.get(m) || 0) + hrs);
    }
    const overloaded = Array.from(loadByMachine.entries()).filter(([, h]) => h > draft.runHoursPerDay * 14);
    if (overloaded.length > 0) {
      findings.push({
        severity: 'warn',
        title: `${overloaded.length} Line(s) Exceed 14-Day Queue`,
        detail: overloaded.map(([m, h]) => `${m}: ${(h / draft.runHoursPerDay).toFixed(1)}d`).join(' · '),
      });
    }

    setDiagnostics(findings);
  };

  const knownCustomers = useMemo(() => {
    const set = new Set<string>();
    jobs.forEach((j) => j.customer && set.add(j.customer));
    csOrders.forEach((c) => c.client && set.add(c.client));
    draft.customerLeadTimes.forEach((cl) => set.add(cl.customer));
    return Array.from(set).sort();
  }, [jobs, csOrders, draft.customerLeadTimes]);

  const filteredMachines = useMemo(() => {
    return machines.filter((m) => {
      if (machineFilterCategory !== 'ALL' && m.category !== machineFilterCategory) return false;
      if (
        machineSearch &&
        !m.name.toLowerCase().includes(machineSearch.toLowerCase()) &&
        !m.type.toLowerCase().includes(machineSearch.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [machines, machineFilterCategory, machineSearch]);

  return (
    <div className="space-y-4">
      {/* Top Action Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          onClick={() => setIsManageMachinesOpen(true)}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
            isDarkMode
              ? 'bg-[#10192D] border-slate-700 text-slate-100 hover:border-cyan-500/60'
              : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Cog className="w-3.5 h-3.5 text-cyan-400" />
          <span>Manage Machines</span>
        </button>

        <button
          onClick={() => setIsManageCustomersOpen(true)}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
            isDarkMode
              ? 'bg-[#10192D] border-slate-700 text-slate-100 hover:border-cyan-500/60'
              : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
          }`}
        >
          <Clock className="w-3.5 h-3.5 text-amber-400" />
          <span>Manage Customers</span>
        </button>
      </div>

      {/* PRODUCTION EFFICIENCY */}
      <section className={`rounded-xl border p-4 ${cardBg}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
            <Gauge className="w-4 h-4 text-cyan-400" />
            <span>PRODUCTION EFFICIENCY</span>
          </div>
          <span className="text-[11px] text-slate-500">Capacity and throughput controls</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={labelCls}>PRODUCTION EFFICIENCY</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                %
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={50}
                max={100}
                value={draft.productionEfficiency}
                onChange={(e) => setDraft({ ...draft, productionEfficiency: Number(e.target.value) })}
                className="w-full accent-cyan-400 cursor-pointer"
              />
              <span className="text-xs font-black font-mono text-cyan-400 shrink-0 tabular-nums">
                {draft.productionEfficiency}%
              </span>
            </div>
            <p className={helperCls}>
              Effective machine speed as % of rated speed. {draft.productionEfficiency}% = schedule at {draft.productionEfficiency}% of nominal capacity.
            </p>
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={labelCls}>DOWNTIME OVERHEAD</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                x
              </span>
            </div>
            <input
              type="number"
              step="0.05"
              min={1}
              max={2}
              value={draft.downtimeOverhead}
              onChange={(e) => setDraft({ ...draft, downtimeOverhead: Number(e.target.value) || 1 })}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
            <p className={helperCls}>
              Runtime multiplier for unplanned stops on top of efficiency. 1.1 = 10% extra time.
            </p>
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <span className={`${labelCls} block mb-2`}>PRINTING OVERLAP (PARALLEL START)</span>
            <select
              value={String(draft.printingOverlap)}
              onChange={(e) => setDraft({ ...draft, printingOverlap: e.target.value === 'true' })}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-semibold ${inputCls}`}
            >
              <option value="false">false</option>
              <option value="true">true</option>
            </select>
            <p className={helperCls}>
              If printing is faster than converting, converting can anchor to printing START + buffer instead of END.
            </p>
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <span className={`${labelCls} block mb-2`}>QTY CASCADE FROM CS SYSTEM</span>
            <select
              value={String(draft.qtyCascadeFromCs)}
              onChange={(e) => setDraft({ ...draft, qtyCascadeFromCs: e.target.value === 'true' })}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-semibold ${inputCls}`}
            >
              <option value="false">false</option>
              <option value="true">true</option>
            </select>
            <p className={helperCls}>
              When enabled, BagsQTY changes in CS automatically update linked Printing meters and Converting qty.
            </p>
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <span className={`${labelCls} block mb-2`}>QTY CASCADE FROM CONVERTING PO</span>
            <select
              value={String(draft.qtyCascadeFromConverting)}
              onChange={(e) => setDraft({ ...draft, qtyCascadeFromConverting: e.target.value === 'true' })}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-semibold ${inputCls}`}
            >
              <option value="true">true</option>
              <option value="false">false</option>
            </select>
            <p className={helperCls}>
              When enabled, manually changing Converting PO qty updates linked Printing PO meters.
            </p>
          </div>
        </div>
      </section>

      {/* SCHEDULING PARAMETERS */}
      <section className={`rounded-xl border p-4 ${cardBg}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
            <Clock className="w-4 h-4 text-cyan-400" />
            <span>SCHEDULING PARAMETERS</span>
          </div>
          <span className="text-[11px] text-slate-500">Core planning knobs</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={labelCls}>TRANSFER BUFFER</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                h
              </span>
            </div>
            <input
              type="number"
              min={0}
              value={draft.transferBufferHours}
              onChange={(e) => setDraft({ ...draft, transferBufferHours: Number(e.target.value) || 0 })}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
            <p className={helperCls}>Minimum gap between Printing end and Converting start for the same job.</p>
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={labelCls}>CONVERTING BATCH</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                h
              </span>
            </div>
            <input
              type="number"
              min={1}
              value={draft.convertingBatchHours}
              onChange={(e) => setDraft({ ...draft, convertingBatchHours: Number(e.target.value) || 24 })}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
            <p className={helperCls}>Minimum batch duration in hours for converting orders.</p>
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={labelCls}>SAFETY BUFFER</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                h
              </span>
            </div>
            <input
              type="number"
              min={0}
              value={draft.safetyBufferHours}
              onChange={(e) => setDraft({ ...draft, safetyBufferHours: Number(e.target.value) || 0 })}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
            <p className={helperCls}>Extra padding added to each scheduled order end time.</p>
          </div>
        </div>
      </section>

      {/* FACTORY HOURS */}
      <section className={`rounded-xl border p-4 ${cardBg}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
            <Clock className="w-4 h-4 text-cyan-400" />
            <span>FACTORY HOURS</span>
          </div>
          <span className="text-[11px] text-slate-500">Working time configuration</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={labelCls}>RUN HOURS / DAY</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                h
              </span>
            </div>
            <input
              type="number"
              min={1}
              max={24}
              value={draft.runHoursPerDay}
              onChange={(e) => setDraft({ ...draft, runHoursPerDay: Number(e.target.value) || 24 })}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
            <p className={helperCls}>Daily operational hours used for duration and capacity estimation.</p>
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={labelCls}>WORK START HOUR</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                h
              </span>
            </div>
            <input
              type="number"
              min={0}
              max={23}
              value={draft.workStartHour}
              onChange={(e) => setDraft({ ...draft, workStartHour: Number(e.target.value) || 0 })}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
            <p className={helperCls}>Hour of day (0-23) when the factory shift starts.</p>
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <span className={`${labelCls} block mb-2`}>SHIFT START TIME</span>
            <input
              type="text"
              value={draft.shiftStartTime}
              onChange={(e) => setDraft({ ...draft, shiftStartTime: e.target.value })}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
            <p className={helperCls}>Shift start in HH:MM format (e.g. 08:00).</p>
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <span className={`${labelCls} block mb-2`}>OFF DAY</span>
            <select
              value={draft.offDay}
              onChange={(e) => setDraft({ ...draft, offDay: Number(e.target.value) })}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-semibold ${inputCls}`}
            >
              <option value={0}>0 (Sunday)</option>
              <option value={1}>1 (Monday)</option>
              <option value={2}>2 (Tuesday)</option>
              <option value={3}>3 (Wednesday)</option>
              <option value={4}>4 (Thursday)</option>
              <option value={5}>5 (Friday)</option>
              <option value={6}>6 (Saturday)</option>
            </select>
            <p className={helperCls}>Day of week index that is off (0=Sun, 5=Fri, 6=Sat).</p>
          </div>
        </div>
      </section>

      {/* DEADLINES & LEAD TIMES + WASTE FACTORS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className={`rounded-xl border p-4 ${cardBg}`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
              <Clock className="w-4 h-4 text-cyan-400" />
              <span>DEADLINES &amp; LEAD TIMES</span>
            </div>
            <span className="text-[11px] text-slate-500">Order deadline defaults</span>
          </div>
          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={labelCls}>DEFAULT LEAD DAYS</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                d
              </span>
            </div>
            <input
              type="number"
              min={1}
              value={draft.defaultLeadDays}
              onChange={(e) => setDraft({ ...draft, defaultLeadDays: Number(e.target.value) || 60 })}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
            <p className={helperCls}>
              Fallback leadtime (days from job order date) for customers not configured in Manage Customers.
            </p>
          </div>
        </section>

        <section className={`rounded-xl border p-4 ${cardBg}`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
              <Activity className="w-4 h-4 text-cyan-400" />
              <span>WASTE FACTORS</span>
            </div>
            <span className="text-[11px] text-slate-500">Material loss allowances</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={`rounded-lg border p-3 ${subCardBg}`}>
              <div className="flex items-center justify-between mb-2">
                <span className={labelCls}>THERMAL WASTE</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                  x
                </span>
              </div>
              <input
                type="number"
                step="0.01"
                min={1}
                value={draft.thermalWaste}
                onChange={(e) => setDraft({ ...draft, thermalWaste: Number(e.target.value) || 1.05 })}
                className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
              />
              <p className={helperCls}>Quantity multiplier applied to thermal bag orders.</p>
            </div>
            <div className={`rounded-lg border p-3 ${subCardBg}`}>
              <div className="flex items-center justify-between mb-2">
                <span className={labelCls}>PRINTING WASTE</span>
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                  x
                </span>
              </div>
              <input
                type="number"
                step="0.01"
                min={1}
                value={draft.printingWaste}
                onChange={(e) => setDraft({ ...draft, printingWaste: Number(e.target.value) || 1.1 })}
                className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
              />
              <p className={helperCls}>Quantity multiplier applied to printing orders for setup scrap.</p>
            </div>
          </div>
        </section>
      </div>

      {/* STRATEGY & TOLERANCES */}
      <section className={`rounded-xl border p-4 ${cardBg}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <span>STRATEGY &amp; TOLERANCES</span>
          </div>
          <span className="text-[11px] text-slate-500">Algorithm behaviour</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 mb-3">
          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <span className={`${labelCls} block mb-2`}>SCHEDULING MODE</span>
            <select
              value={draft.schedulingMode}
              onChange={(e) =>
                setDraft({ ...draft, schedulingMode: e.target.value as 'coupled' | 'decoupled' })
              }
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-semibold ${inputCls}`}
            >
              <option value="coupled">coupled</option>
              <option value="decoupled">decoupled</option>
            </select>
            <p className={helperCls}>
              coupled — converting then printing dates auto-calculated. decoupled — independent shopfloor priority.
            </p>
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <span className={`${labelCls} block mb-2`}>CONVERTING STRATEGY</span>
            <select
              value={draft.convertingStrategy}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  convertingStrategy: e.target.value as PlanningConfig['convertingStrategy'],
                })
              }
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-semibold ${inputCls}`}
            >
              <option value="FIXED_SIZE">FIXED_SIZE</option>
              <option value="SIZE_FIRST">SIZE_FIRST</option>
              <option value="DEADLINE_FIRST">DEADLINE_FIRST</option>
            </select>
            <p className={helperCls}>
              FIXED_SIZE keeps same bag dimensions together to eliminate machine changeovers.
            </p>
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <span className={`${labelCls} block mb-2`}>PRINTING STRATEGY</span>
            <select
              value={draft.printingStrategy}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  printingStrategy: e.target.value as PlanningConfig['printingStrategy'],
                })
              }
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-semibold ${inputCls}`}
            >
              <option value="CONVERTING_PRIORITY">CONVERTING_PRIORITY</option>
              <option value="WIDTH_FIRST">WIDTH_FIRST</option>
              <option value="COLOR_FIRST">COLOR_FIRST</option>
            </select>
            <p className={helperCls}>
              CONVERTING_PRIORITY sequences printing jobs to match converting schedule order.
            </p>
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={labelCls}>LOAD BALANCE THRESHOLD</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                h
              </span>
            </div>
            <input
              type="number"
              min={1}
              value={draft.loadBalanceThresholdHours}
              onChange={(e) =>
                setDraft({ ...draft, loadBalanceThresholdHours: Number(e.target.value) || 12 })
              }
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
            <p className={helperCls}>Average load/machine above which scheduler balances across lines.</p>
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={labelCls}>SIZE TOLERANCE</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                cm
              </span>
            </div>
            <input
              type="number"
              step="0.1"
              min={0}
              value={draft.sizeToleranceCm}
              onChange={(e) => setDraft({ ...draft, sizeToleranceCm: Number(e.target.value) || 0.5 })}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
            <p className={helperCls}>Maximum W/G difference (cm) treated as same size during affinity routing.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={labelCls}>CHANGEOVER WIDTH THRESHOLD</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                cm
              </span>
            </div>
            <input
              type="number"
              step="0.5"
              min={0}
              value={draft.changeoverWidthThresholdCm}
              onChange={(e) =>
                setDraft({ ...draft, changeoverWidthThresholdCm: Number(e.target.value) || 1 })
              }
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <div className="flex items-center justify-between mb-2">
              <span className={labelCls}>CHANGEOVER GAST THRESHOLD</span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono">
                cm
              </span>
            </div>
            <input
              type="number"
              step="0.5"
              min={0}
              value={draft.changeoverGastThresholdCm}
              onChange={(e) =>
                setDraft({ ...draft, changeoverGastThresholdCm: Number(e.target.value) || 1 })
              }
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
          </div>

          <div className={`rounded-lg border p-3 ${subCardBg}`}>
            <span className={`${labelCls} block mb-2`}>MAX SCHEDULER ITERATIONS</span>
            <input
              type="number"
              min={1}
              value={draft.maxSchedulerIterations}
              onChange={(e) =>
                setDraft({ ...draft, maxSchedulerIterations: Number(e.target.value) || 20 })
              }
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
          </div>
        </div>
      </section>

      {/* Save Config CTA */}
      <div>
        <button
          onClick={() => handleSave()}
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer shadow-sm disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isSaving ? 'Saving...' : 'Save Config'}</span>
        </button>
      </div>

      {/* TAB DISPLAY FILTER */}
      <section className={`rounded-xl border p-4 ${cardBg}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
            <Calendar className="w-4 h-4 text-cyan-400" />
            <span>TAB DISPLAY FILTER</span>
          </div>
          <span className="text-[11px] text-slate-500">Delivery date range shown in Printing / Converting tabs</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <span className={labelCls}>PRINTING TAB</span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400">From</span>
              <input
                type="date"
                value={draft.printingTabFrom}
                onChange={(e) => handleTabFilterAutoSave({ printingTabFrom: e.target.value })}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-mono ${inputCls}`}
              />
              <span className="text-xs text-slate-400">To</span>
              <input
                type="date"
                value={draft.printingTabTo}
                onChange={(e) => handleTabFilterAutoSave({ printingTabTo: e.target.value })}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-mono ${inputCls}`}
              />
              <button
                onClick={() => handleTabFilterAutoSave({ printingTabFrom: '', printingTabTo: '' })}
                className={`px-3 py-1.5 rounded-md border text-[11px] font-bold cursor-pointer ${
                  isDarkMode ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                CLEAR
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className={labelCls}>CONVERTING TAB</span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400">From</span>
              <input
                type="date"
                value={draft.convertingTabFrom}
                onChange={(e) => handleTabFilterAutoSave({ convertingTabFrom: e.target.value })}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-mono ${inputCls}`}
              />
              <span className="text-xs text-slate-400">To</span>
              <input
                type="date"
                value={draft.convertingTabTo}
                onChange={(e) => handleTabFilterAutoSave({ convertingTabTo: e.target.value })}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-mono ${inputCls}`}
              />
              <button
                onClick={() => handleTabFilterAutoSave({ convertingTabFrom: '', convertingTabTo: '' })}
                className={`px-3 py-1.5 rounded-md border text-[11px] font-bold cursor-pointer ${
                  isDarkMode ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                CLEAR
              </button>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 mt-3">
          Filters by each PO&apos;s own <strong className="text-slate-300">Planned Start</strong>. Use the 👁 checkbox on each row to manually include exceptions outside the range. Leave blank to show all.
        </p>
      </section>

      {/* SCHEDULING DIAGNOSTICS */}
      <section className={`rounded-xl border p-4 ${cardBg}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
            <Search className="w-4 h-4 text-cyan-400" />
            <span>SCHEDULING DIAGNOSTICS</span>
          </div>
        </div>

        <button
          onClick={handleRunDiagnostics}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-bold cursor-pointer ${
            isDarkMode
              ? 'bg-[#10192D] border-slate-700 text-slate-200 hover:border-cyan-500'
              : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
          }`}
        >
          <Activity className="w-3.5 h-3.5 text-cyan-400" />
          <span>Run Diagnostics</span>
        </button>

        {diagnostics.length > 0 && (
          <div className="mt-3 space-y-2">
            {diagnostics.map((d, idx) => (
              <div
                key={idx}
                className={`rounded-lg border px-3 py-2 text-xs flex items-start gap-2.5 ${
                  d.severity === 'error'
                    ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                    : d.severity === 'warn'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                }`}
              >
                {d.severity === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-bold">{d.title}</div>
                  <div className="text-[11px] opacity-85">{d.detail}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* PUBLIC HOLIDAYS */}
      <section className={`rounded-xl border p-4 ${cardBg}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
            <Calendar className="w-4 h-4 text-cyan-400" />
            <span>PUBLIC HOLIDAYS</span>
          </div>
          <span className="text-[11px] text-slate-500">Days excluded from scheduling</span>
        </div>

        <div className="flex flex-wrap items-end gap-3 mb-3">
          <div>
            <span className={`${labelCls} block mb-1`}>DATE</span>
            <input
              type="date"
              value={holidayDate}
              onChange={(e) => setHolidayDate(e.target.value)}
              className={`rounded-md border px-2.5 py-1.5 text-xs font-mono ${inputCls}`}
            />
          </div>

          <div className="flex-1 min-w-[180px] max-w-xs">
            <span className={`${labelCls} block mb-1`}>DESCRIPTION</span>
            <input
              type="text"
              placeholder="e.g. Eid Al-Fitr"
              value={holidayDesc}
              onChange={(e) => setHolidayDesc(e.target.value)}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs ${inputCls}`}
            />
          </div>

          <div className="relative">
            <span className={`${labelCls} block mb-1`}>EXCEPTIONS (MACHINES THAT STILL WORK)</span>
            <button
              type="button"
              onClick={() => setShowExceptionDropdown((v) => !v)}
              className={`rounded-md border px-3 py-1.5 text-xs text-left min-w-[210px] cursor-pointer ${inputCls}`}
            >
              {holidayExceptions.length === 0
                ? 'None — all machines off ▾'
                : `${holidayExceptions.length} machine(s) active ▾`}
            </button>
            {showExceptionDropdown && (
              <div
                className={`absolute right-0 mt-1 w-64 max-h-56 overflow-y-auto rounded-lg border p-2 z-30 shadow-xl ${
                  isDarkMode ? 'bg-[#0D1322] border-slate-700' : 'bg-white border-slate-200'
                }`}
              >
                {machines.map((m) => (
                  <label
                    key={m.id}
                    className="flex items-center gap-2 px-2 py-1 text-xs cursor-pointer hover:bg-slate-800/40 rounded"
                  >
                    <input
                      type="checkbox"
                      checked={holidayExceptions.includes(m.name)}
                      onChange={(e) => {
                        setHolidayExceptions((prev) =>
                          e.target.checked ? [...prev, m.name] : prev.filter((x) => x !== m.name)
                        );
                      }}
                    />
                    <span>{m.name}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={handleAddHoliday}
            className="px-4 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
          >
            Add
          </button>
        </div>

        <div className="divide-y divide-slate-800/60">
          {draft.publicHolidays.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">No public holidays configured.</p>
          ) : (
            draft.publicHolidays.map((h) => (
              <div key={h.id} className="flex items-center justify-between py-2 text-xs">
                <div className="flex items-center gap-4">
                  <span className="font-mono font-bold text-slate-200">{h.date}</span>
                  <span className="text-slate-400">{h.description}</span>
                  {h.exceptions.length > 0 && (
                    <span className="text-[10px] font-mono text-cyan-400">
                      Working: {h.exceptions.join(', ')}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => handleRemoveHoliday(h.id)}
                  className="text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
                  title="Remove Holiday"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* PLANNED MAINTENANCE */}
      <section className={`rounded-xl border p-4 ${cardBg}`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
            <Wrench className="w-4 h-4 text-cyan-400" />
            <span>PLANNED MAINTENANCE</span>
          </div>
          <span className="text-[11px] text-slate-500">Blocks machine time from scheduling</span>
        </div>

        <div className="flex flex-wrap items-end gap-3 mb-3">
          <div>
            <span className={`${labelCls} block mb-1`}>MACHINE</span>
            <select
              value={maintMachine}
              onChange={(e) => setMaintMachine(e.target.value)}
              className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold min-w-[140px] ${inputCls}`}
            >
              {machines.map((m) => (
                <option key={m.id} value={m.name}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className={`${labelCls} block mb-1`}>START DATE/TIME</span>
            <input
              type="datetime-local"
              value={maintStart}
              onChange={(e) => setMaintStart(e.target.value)}
              className={`rounded-md border px-2.5 py-1.5 text-xs font-mono ${inputCls}`}
            />
          </div>

          <div className="w-28">
            <span className={`${labelCls} block mb-1`}>DURATION (H)</span>
            <input
              type="number"
              min={1}
              value={maintDuration}
              onChange={(e) => setMaintDuration(Number(e.target.value) || 8)}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-mono font-bold ${inputCls}`}
            />
          </div>

          <div className="flex-1 min-w-[180px] max-w-sm">
            <span className={`${labelCls} block mb-1`}>NOTE</span>
            <input
              type="text"
              placeholder="Reason"
              value={maintNote}
              onChange={(e) => setMaintNote(e.target.value)}
              className={`w-full rounded-md border px-2.5 py-1.5 text-xs ${inputCls}`}
            />
          </div>

          <button
            onClick={handleAddMaintenance}
            className="px-4 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
          >
            Add
          </button>
        </div>

        <div className="divide-y divide-slate-800/60">
          {draft.plannedMaintenance.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">No planned maintenance</p>
          ) : (
            draft.plannedMaintenance.map((m) => (
              <div key={m.id} className="flex items-center justify-between py-2 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="font-bold text-amber-400">{m.machine}</span>
                  <span className="font-mono text-slate-300">{m.startDateTime.replace('T', ' ')}</span>
                  <span className="font-mono text-cyan-400">{m.durationHours}h</span>
                  <span className="text-slate-400">{m.note}</span>
                </div>
                <button
                  onClick={() => handleRemoveMaintenance(m.id)}
                  className="text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* MANAGE MACHINES MODAL */}
      {isManageMachinesOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`w-full max-w-5xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl ${
              isDarkMode ? 'bg-[#0D1322] border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                  <Cog className="w-4 h-4 text-cyan-400" />
                  <span>Manage Factory Machines &amp; Technical Capabilities ({machines.length})</span>
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Configure line speeds, daily capacities, bag size envelopes (Width/Gusset/Length), GSM ranges, and add new machines.
                </p>
              </div>
              <button
                onClick={() => {
                  setIsManageMachinesOpen(false);
                  setEditingMachine(null);
                  setIsAddingMachine(false);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div
                  role="tablist"
                  aria-label="Machine Category Filter"
                  className="inline-flex items-center gap-2"
                >
                  {(['ALL', 'Converting', 'Printing'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={machineFilterCategory === cat}
                      onClick={() => setMachineFilterCategory(cat)}
                      className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                        machineFilterCategory === cat
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="Search machine name or type..."
                  value={machineSearch}
                  onChange={(e) => setMachineSearch(e.target.value)}
                  className={`rounded-md border px-2.5 py-1 text-xs ${inputCls}`}
                />
              </div>

              <button
                onClick={() => {
                  setIsAddingMachine(true);
                  setEditingMachine(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Machine</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {isAddingMachine && (
                <div className={`rounded-xl border p-4 space-y-3 ${subCardBg}`}>
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase text-emerald-400">New Machine Definition</h4>
                    <button
                      onClick={() => setIsAddingMachine(false)}
                      className="text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className={labelCls}>Machine Name</label>
                      <input
                        type="text"
                        value={newMachineForm.name}
                        onChange={(e) => setNewMachineForm({ ...newMachineForm, name: e.target.value })}
                        placeholder="e.g. Twist12"
                        className={`w-full mt-1 rounded border px-2 py-1.5 ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Category</label>
                      <select
                        value={newMachineForm.category}
                        onChange={(e) => {
                          const cat = e.target.value as 'Converting' | 'Printing';
                          setNewMachineForm({
                            ...newMachineForm,
                            category: cat,
                            type: cat === 'Printing' ? 'Printing' : 'Twist',
                          });
                        }}
                        className={`w-full mt-1 rounded border px-2 py-1.5 ${inputCls}`}
                      >
                        <option value="Converting">Converting</option>
                        <option value="Printing">Printing</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Line Type</label>
                      <select
                        value={newMachineForm.type}
                        onChange={(e) =>
                          setNewMachineForm({ ...newMachineForm, type: e.target.value as Machine['type'] })
                        }
                        className={`w-full mt-1 rounded border px-2 py-1.5 ${inputCls}`}
                      >
                        <option value="Twist">Twist</option>
                        <option value="Flat">Flat</option>
                        <option value="Flour">Flour</option>
                        <option value="Vbottom">Vbottom</option>
                        <option value="Banana">Banana</option>
                        <option value="SOS">SOS</option>
                        <option value="Thermal">Thermal</option>
                        <option value="Printing">Printing</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Daily Capacity (Pcs or M)</label>
                      <input
                        type="number"
                        value={newMachineForm.dailyCapacityPcs}
                        onChange={(e) =>
                          setNewMachineForm({
                            ...newMachineForm,
                            dailyCapacityPcs: Number(e.target.value) || 500000,
                          })
                        }
                        className={`w-full mt-1 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Speed (Pcs/Hr)</label>
                      <input
                        type="number"
                        value={newMachineForm.speedPcsHour || 0}
                        onChange={(e) =>
                          setNewMachineForm({ ...newMachineForm, speedPcsHour: Number(e.target.value) })
                        }
                        className={`w-full mt-1 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Width Min–Max (cm)</label>
                      <div className="flex gap-1 mt-1">
                        <input
                          type="number"
                          value={newMachineForm.minBagWidth || 0}
                          onChange={(e) =>
                            setNewMachineForm({ ...newMachineForm, minBagWidth: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                        <input
                          type="number"
                          value={newMachineForm.maxBagWidth || 0}
                          onChange={(e) =>
                            setNewMachineForm({ ...newMachineForm, maxBagWidth: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Gusset Min–Max (cm)</label>
                      <div className="flex gap-1 mt-1">
                        <input
                          type="number"
                          value={newMachineForm.minGusset || 0}
                          onChange={(e) =>
                            setNewMachineForm({ ...newMachineForm, minGusset: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                        <input
                          type="number"
                          value={newMachineForm.maxGusset || 0}
                          onChange={(e) =>
                            setNewMachineForm({ ...newMachineForm, maxGusset: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>GSM Min–Max</label>
                      <div className="flex gap-1 mt-1">
                        <input
                          type="number"
                          value={newMachineForm.minGsm || 0}
                          onChange={(e) =>
                            setNewMachineForm({ ...newMachineForm, minGsm: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                        <input
                          type="number"
                          value={newMachineForm.maxGsm || 0}
                          onChange={(e) =>
                            setNewMachineForm({ ...newMachineForm, maxGsm: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      if (!newMachineForm.name.trim()) return;
                      await onCreateMachine(newMachineForm);
                      setIsAddingMachine(false);
                      onToast(`Machine ${newMachineForm.name} added.`);
                    }}
                    className="px-4 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
                  >
                    Create Machine
                  </button>
                </div>
              )}

              {editingMachine && (
                <div className={`rounded-xl border p-4 space-y-3 ${subCardBg}`}>
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase text-cyan-400">
                      Edit Capabilities: {editingMachine.name}
                    </h4>
                    <button
                      onClick={() => setEditingMachine(null)}
                      className="text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className={labelCls}>Daily Capacity</label>
                      <input
                        type="number"
                        value={editingMachine.dailyCapacityPcs}
                        onChange={(e) =>
                          setEditingMachine({
                            ...editingMachine,
                            dailyCapacityPcs: Number(e.target.value) || 0,
                          })
                        }
                        className={`w-full mt-1 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Speed (Pcs/Hr)</label>
                      <input
                        type="number"
                        value={editingMachine.speedPcsHour || 0}
                        onChange={(e) =>
                          setEditingMachine({
                            ...editingMachine,
                            speedPcsHour: Number(e.target.value) || 0,
                          })
                        }
                        className={`w-full mt-1 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Print Speed (m/min)</label>
                      <input
                        type="number"
                        value={editingMachine.speedMpm || 0}
                        onChange={(e) =>
                          setEditingMachine({
                            ...editingMachine,
                            speedMpm: Number(e.target.value) || 0,
                          })
                        }
                        className={`w-full mt-1 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Max Colors</label>
                      <input
                        type="number"
                        value={editingMachine.maxColors || 0}
                        onChange={(e) =>
                          setEditingMachine({
                            ...editingMachine,
                            maxColors: Number(e.target.value) || 0,
                          })
                        }
                        className={`w-full mt-1 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Width Min–Max (cm)</label>
                      <div className="flex gap-1 mt-1">
                        <input
                          type="number"
                          value={editingMachine.minBagWidth ?? 0}
                          onChange={(e) =>
                            setEditingMachine({ ...editingMachine, minBagWidth: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                        <input
                          type="number"
                          value={editingMachine.maxBagWidth ?? 0}
                          onChange={(e) =>
                            setEditingMachine({ ...editingMachine, maxBagWidth: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Gusset Min–Max (cm)</label>
                      <div className="flex gap-1 mt-1">
                        <input
                          type="number"
                          value={editingMachine.minGusset ?? 0}
                          onChange={(e) =>
                            setEditingMachine({ ...editingMachine, minGusset: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                        <input
                          type="number"
                          value={editingMachine.maxGusset ?? 0}
                          onChange={(e) =>
                            setEditingMachine({ ...editingMachine, maxGusset: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Length Min–Max (cm)</label>
                      <div className="flex gap-1 mt-1">
                        <input
                          type="number"
                          value={editingMachine.minLength ?? 0}
                          onChange={(e) =>
                            setEditingMachine({ ...editingMachine, minLength: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                        <input
                          type="number"
                          value={editingMachine.maxLength ?? 0}
                          onChange={(e) =>
                            setEditingMachine({ ...editingMachine, maxLength: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>GSM Min–Max</label>
                      <div className="flex gap-1 mt-1">
                        <input
                          type="number"
                          value={editingMachine.minGsm ?? 0}
                          onChange={(e) =>
                            setEditingMachine({ ...editingMachine, minGsm: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                        <input
                          type="number"
                          value={editingMachine.maxGsm ?? 0}
                          onChange={(e) =>
                            setEditingMachine({ ...editingMachine, maxGsm: Number(e.target.value) })
                          }
                          className={`w-1/2 rounded border px-2 py-1.5 font-mono ${inputCls}`}
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      await onUpsertMachine({
                        ...editingMachine,
                        capacityLabel: formatCapacityLabel(editingMachine.dailyCapacityPcs),
                      });
                      setEditingMachine(null);
                      onToast(`Updated capabilities for ${editingMachine.name}.`);
                    }}
                    className="px-4 py-1.5 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs cursor-pointer"
                  >
                    Save Machine Specs
                  </button>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Machine</th>
                      <th className="py-2 px-3">Category</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3 text-right">Speed</th>
                      <th className="py-2 px-3 text-right">Daily Cap</th>
                      <th className="py-2 px-3">Width (cm)</th>
                      <th className="py-2 px-3">Gusset (cm)</th>
                      <th className="py-2 px-3">GSM</th>
                      <th className="py-2 pl-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {filteredMachines.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-800/30">
                        <td className="py-2 pr-3 font-sans font-bold text-slate-100">{m.name}</td>
                        <td className="py-2 px-3 font-sans">{m.category}</td>
                        <td className="py-2 px-3 font-sans">{m.type}</td>
                        <td className="py-2 px-3 text-right tabular-nums">
                          {m.category === 'Printing'
                            ? `${m.speedMpm || 200} m/m`
                            : `${(m.speedPcsHour || 0).toLocaleString()}/h`}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums">{m.capacityLabel}</td>
                        <td className="py-2 px-3 tabular-nums">
                          {m.minBagWidth ?? '—'}–{m.maxBagWidth ?? '—'}
                        </td>
                        <td className="py-2 px-3 tabular-nums">
                          {m.minGusset ?? '—'}–{m.maxGusset ?? '—'}
                        </td>
                        <td className="py-2 px-3 tabular-nums">
                          {m.minGsm ?? '—'}–{m.maxGsm ?? '—'}
                        </td>
                        <td className="py-2 pl-3 text-right space-x-2">
                          <button
                            onClick={() => {
                              setEditingMachine(m);
                              setIsAddingMachine(false);
                            }}
                            className="text-cyan-400 hover:text-cyan-300 font-sans font-bold cursor-pointer"
                          >
                            Edit
                          </button>
                          {m.isCustom && (
                            <button
                              onClick={() => onDeleteCustomMachine(m.id)}
                              className="text-rose-400 hover:text-rose-300 cursor-pointer"
                              title="Remove custom machine"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MANAGE CUSTOMERS MODAL */}
      {isManageCustomersOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`w-full max-w-2xl rounded-2xl border shadow-2xl ${
              isDarkMode ? 'bg-[#0D1322] border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-400" />
                <span>Manage Customer Lead Times</span>
              </h3>
              <button
                onClick={() => setIsManageCustomersOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[200px]">
                  <label className={labelCls}>Customer Name</label>
                  <input
                    list="admin-customer-list"
                    value={customerInput}
                    onChange={(e) => setCustomerInput(e.target.value)}
                    placeholder="Select or type customer name..."
                    className={`w-full mt-1 rounded-md border px-2.5 py-1.5 text-xs ${inputCls}`}
                  />
                  <datalist id="admin-customer-list">
                    {knownCustomers.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div className="w-28">
                  <label className={labelCls}>Lead Days</label>
                  <input
                    type="number"
                    min={1}
                    value={customerLeadDays}
                    onChange={(e) => setCustomerLeadDays(Number(e.target.value) || 60)}
                    className={`w-full mt-1 rounded-md border px-2.5 py-1.5 text-xs font-mono ${inputCls}`}
                  />
                </div>
                <button
                  onClick={async () => {
                    if (!customerInput.trim()) return;
                    const existing = draft.customerLeadTimes.filter(
                      (c) => c.customer.toLowerCase() !== customerInput.trim().toLowerCase()
                    );
                    const updated = {
                      ...draft,
                      customerLeadTimes: [
                        ...existing,
                        { customer: customerInput.trim(), leadDays: customerLeadDays },
                      ],
                    };
                    setDraft(updated);
                    setCustomerInput('');
                    await handleSave(updated);
                  }}
                  className="px-4 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
                >
                  Save Customer
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/60">
                {draft.customerLeadTimes.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    No customer-specific overrides yet. Default lead time ({draft.defaultLeadDays} days) applies.
                  </p>
                ) : (
                  draft.customerLeadTimes.map((cl) => (
                    <div key={cl.customer} className="flex items-center justify-between py-2 text-xs">
                      <span className="font-semibold">{cl.customer}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-amber-400">{cl.leadDays} days</span>
                        <button
                          onClick={async () => {
                            const updated = {
                              ...draft,
                              customerLeadTimes: draft.customerLeadTimes.filter(
                                (x) => x.customer !== cl.customer
                              ),
                            };
                            setDraft(updated);
                            await handleSave(updated);
                          }}
                          className="text-rose-400 hover:text-rose-300 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
