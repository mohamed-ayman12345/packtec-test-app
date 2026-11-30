import React, { useMemo, useState } from 'react';
import { FlaskConical, X, Check } from 'lucide-react';
import { PlanningConfig, PlanningJob } from '../../types';
import { MachineDefinition } from '../../constants/factoryConfig';

interface WhatIfModalProps {
  isOpen: boolean;
  isDarkMode: boolean;
  config: PlanningConfig;
  jobs: PlanningJob[];
  machines: MachineDefinition[];
  onClose: () => void;
  onApplyConfig: (updated: PlanningConfig) => Promise<void>;
}

export const WhatIfModal: React.FC<WhatIfModalProps> = ({
  isOpen,
  isDarkMode,
  config,
  jobs,
  machines,
  onClose,
  onApplyConfig,
}) => {
  const [simEff, setSimEff] = useState(config.productionEfficiency);
  const [simRunHours, setSimRunHours] = useState(config.runHoursPerDay);
  const [simDowntime, setSimDowntime] = useState(config.downtimeOverhead);
  const [simPrintingWaste, setSimPrintingWaste] = useState(config.printingWaste);
  const [extraConvertingLines, setExtraConvertingLines] = useState(0);

  const simulation = useMemo(() => {
    const activeJobs = jobs.filter((j) => j.status !== 'Completed');
    const machineMap = new Map(machines.map((m) => [m.name.toLowerCase(), m]));

    let baseTotalHours = 0;
    let simTotalHours = 0;

    const baseFactor = (config.productionEfficiency / 100) / Math.max(1, config.downtimeOverhead);
    const simFactor = (simEff / 100) / Math.max(1, simDowntime);

    for (const j of activeJobs) {
      const remBags = Math.max(0, (j.qtyBags || 0) - (j.producedQty || 0));
      const mDef = machineMap.get((j.convertingMachine || j.machine || 'Twist1').toLowerCase());
      const speed = mDef?.speedPcsHour || 7500;
      const nominalHours = remBags / Math.max(1, speed);
      baseTotalHours += nominalHours / Math.max(0.2, baseFactor);
      simTotalHours += nominalHours / Math.max(0.2, simFactor);
    }

    const convMachineCount = Math.max(1, machines.filter((m) => m.category === 'Converting').length);
    const baseDays = baseTotalHours / Math.max(1, convMachineCount * config.runHoursPerDay);
    const simDays =
      simTotalHours / Math.max(1, (convMachineCount + extraConvertingLines) * simRunHours);

    const deltaDays = simDays - baseDays;

    return {
      activeCount: activeJobs.length,
      baseDays: baseDays.toFixed(1),
      simDays: simDays.toFixed(1),
      deltaDays: deltaDays.toFixed(1),
      throughputGainPct:
        baseDays > 0 ? Math.round(((baseDays - simDays) / baseDays) * 100) : 0,
    };
  }, [jobs, machines, config, simEff, simRunHours, simDowntime, extraConvertingLines]);

  if (!isOpen) return null;

  const surfaceCls = isDarkMode
    ? 'bg-[#0D1322] border-slate-700 text-slate-100'
    : 'bg-white border-slate-200 text-slate-800';
  const inputCls = isDarkMode
    ? 'bg-[#070B14] border-slate-700 text-slate-100'
    : 'bg-white border-slate-300 text-slate-800';

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className={`w-full max-w-xl rounded-2xl border shadow-2xl ${surfaceCls}`}>
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-cyan-400" />
            <span>What-If Capacity &amp; Schedule Simulator</span>
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold uppercase text-slate-400">
                Production Efficiency ({simEff}%)
              </label>
              <input
                type="range"
                min={50}
                max={100}
                value={simEff}
                onChange={(e) => setSimEff(Number(e.target.value))}
                className="w-full mt-2 accent-cyan-400 cursor-pointer"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase text-slate-400">
                Run Hours / Day
              </label>
              <input
                type="number"
                min={8}
                max={24}
                value={simRunHours}
                onChange={(e) => setSimRunHours(Number(e.target.value) || 24)}
                className={`w-full mt-1 rounded border px-2.5 py-1.5 font-mono ${inputCls}`}
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase text-slate-400">
                Downtime Overhead (x)
              </label>
              <input
                type="number"
                step="0.05"
                min={1}
                max={2}
                value={simDowntime}
                onChange={(e) => setSimDowntime(Number(e.target.value) || 1)}
                className={`w-full mt-1 rounded border px-2.5 py-1.5 font-mono ${inputCls}`}
              />
            </div>

            <div>
              <label className="text-[11px] font-bold uppercase text-slate-400">
                Printing Waste Factor (x)
              </label>
              <input
                type="number"
                step="0.01"
                min={1}
                max={1.5}
                value={simPrintingWaste}
                onChange={(e) => setSimPrintingWaste(Number(e.target.value) || 1.1)}
                className={`w-full mt-1 rounded border px-2.5 py-1.5 font-mono ${inputCls}`}
              />
            </div>

            <div className="col-span-2">
              <label className="text-[11px] font-bold uppercase text-slate-400">
                Simulated Additional Converting Lines (+{extraConvertingLines})
              </label>
              <input
                type="range"
                min={0}
                max={6}
                value={extraConvertingLines}
                onChange={(e) => setExtraConvertingLines(Number(e.target.value))}
                className="w-full mt-2 accent-amber-400 cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
              <div className="text-[10px] uppercase font-bold text-slate-400">Baseline Horizon</div>
              <div className="text-lg font-black font-mono tabular-nums mt-1">{simulation.baseDays}d</div>
            </div>
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3">
              <div className="text-[10px] uppercase font-bold text-cyan-300">Simulated Horizon</div>
              <div className="text-lg font-black font-mono tabular-nums text-cyan-400 mt-1">
                {simulation.simDays}d
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
              <div className="text-[10px] uppercase font-bold text-slate-400">Capacity Delta</div>
              <div
                className={`text-lg font-black font-mono tabular-nums mt-1 ${
                  Number(simulation.deltaDays) <= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {Number(simulation.deltaDays) > 0 ? `+${simulation.deltaDays}d` : `${simulation.deltaDays}d`}
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-slate-700 text-xs font-bold cursor-pointer hover:bg-slate-800"
          >
            Close
          </button>
          <button
            onClick={async () => {
              await onApplyConfig({
                ...config,
                productionEfficiency: simEff,
                runHoursPerDay: simRunHours,
                downtimeOverhead: simDowntime,
                printingWaste: simPrintingWaste,
              });
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Apply Parameters to Admin Config</span>
          </button>
        </div>
      </div>
    </div>
  );
};
