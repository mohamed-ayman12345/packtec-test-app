import React, { useState } from 'react';
import {
  Layers,
  Sparkles,
  Search,
  MoveRight,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Check,
  Plus,
  Play,
  Clock,
} from 'lucide-react';
import { PlanningJob, WarehouseStockItem } from '../../types';
import { SLITTING_MACHINES_LIST } from '../../constants/factoryConfig';

interface SlittingSchedulingScreenProps {
  jobs: PlanningJob[];
  stockItems: WarehouseStockItem[];
  onUpdateJobs: (jobs: PlanningJob[]) => void;
  onOpenJobDetails: (jobId: string) => void;
}

export const SlittingSchedulingScreen: React.FC<SlittingSchedulingScreenProps> = ({
  jobs,
  stockItems,
  onUpdateJobs,
  onOpenJobDetails,
}) => {
  const [selectedMachine, setSelectedMachine] = useState<string>('All Slitters');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([]);
  const [targetSlitter, setTargetSlitter] = useState<string>('Slitter 1');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  // Filter slitting jobs
  const slittingJobs = jobs.filter((j) => {
    if (selectedMachine !== 'All Slitters' && j.slittingMachine !== selectedMachine) {
      return false;
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match =
        j.id.toLowerCase().includes(q) ||
        j.customer.toLowerCase().includes(q) ||
        j.bagDescription.toLowerCase().includes(q);
      if (!match) return false;
    }

    return true;
  });

  const toggleSelectAll = () => {
    if (selectedJobIds.length === slittingJobs.length) {
      setSelectedJobIds([]);
    } else {
      setSelectedJobIds(slittingJobs.map((j) => j.id));
    }
  };

  const toggleSelectJob = (id: string) => {
    if (selectedJobIds.includes(id)) {
      setSelectedJobIds(selectedJobIds.filter((item) => item !== id));
    } else {
      setSelectedJobIds([...selectedJobIds, id]);
    }
  };

  const handleTransferSelected = () => {
    if (selectedJobIds.length === 0) return;

    const updated = jobs.map((j) => {
      if (selectedJobIds.includes(j.id)) {
        return {
          ...j,
          slittingMachine: targetSlitter,
        };
      }
      return j;
    });

    onUpdateJobs(updated);
    showToast(
      `Assigned ${selectedJobIds.length} mother reels to [${targetSlitter}]!`
    );
    setSelectedJobIds([]);
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-indigo-600 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Screen Title & Header Banner */}
      <div className="p-4 bg-gradient-to-r from-blue-950 via-slate-900 to-indigo-950 text-white rounded-2xl border border-blue-500/30 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-400">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black tracking-tight text-white">
                Rewinding &amp; Slitting Machines Management
              </h2>
              <span className="bg-blue-400 text-slate-950 font-black text-[10px] px-2 py-0.5 rounded-full">
                Requirement 2
              </span>
            </div>
            <p className="text-xs text-blue-200">
              Dedicated scheduling for paper mother reel slitting, web trim management, and rewinding lines
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {SLITTING_MACHINES_LIST.map((m) => (
            <div
              key={m.id}
              className="px-3 py-1.5 bg-blue-900/40 border border-blue-500/30 rounded-xl text-center"
            >
              <span className="text-[10px] text-blue-300 block font-bold">{m.name}</span>
              <span className="text-xs font-black text-white">{m.status}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Slitting Machines Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {SLITTING_MACHINES_LIST.map((m) => {
          const loadCount = jobs.filter((j) => j.slittingMachine === m.id).length;
          return (
            <div
              key={m.id}
              className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-900 text-xs">{m.name}</span>
                <span
                  className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${
                    m.status === 'Ready'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-blue-100 text-blue-800'
                  }`}
                >
                  {m.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold">Max Web Width</span>
                  <span className="font-bold text-slate-900">{m.maxWebWidth} cm</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold">Max Line Speed</span>
                  <span className="font-bold text-slate-900">{m.maxSpeedMpm} m/min</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold">Operator</span>
                  <span className="font-bold text-slate-900">{m.operator}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold">Scheduled Rolls</span>
                  <span className="font-bold text-blue-700">{loadCount} Orders</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Toolbar & Multi-Select */}
      <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-bold text-slate-700 text-xs">Slitter Machine:</span>
          <select
            value={selectedMachine}
            onChange={(e) => setSelectedMachine(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800"
          >
            <option value="All Slitters">All Slitters &amp; Rewinders</option>
            {SLITTING_MACHINES_LIST.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search slitting queue..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 w-48 sm:w-60"
            />
          </div>
        </div>

        {/* Multi-Selection Bar */}
        {selectedJobIds.length > 0 && (
          <div className="flex items-center gap-2 bg-blue-50 border border-blue-300 px-3 py-1 rounded-xl">
            <span className="font-bold text-blue-900 text-xs">
              {selectedJobIds.length} Selected
            </span>
            <span className="text-slate-400">|</span>
            <span className="text-xs font-medium text-blue-800">Assign to:</span>
            <select
              value={targetSlitter}
              onChange={(e) => setTargetSlitter(e.target.value)}
              className="bg-white border border-blue-400 rounded-md px-2 py-0.5 text-xs font-bold text-blue-950"
            >
              {SLITTING_MACHINES_LIST.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <button
              onClick={handleTransferSelected}
              className="px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white font-black rounded-lg text-xs cursor-pointer shadow-xs flex items-center gap-1"
            >
              <MoveRight className="w-3.5 h-3.5" />
              <span>Transfer to Slitter</span>
            </button>
          </div>
        )}
      </div>

      {/* Slitting Queue Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <table className="w-full text-left text-xs text-slate-700">
          <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase font-black border-b border-slate-200">
            <tr>
              <th className="px-3 py-2.5 w-8">
                <input
                  type="checkbox"
                  checked={
                    slittingJobs.length > 0 &&
                    selectedJobIds.length === slittingJobs.length
                  }
                  onChange={toggleSelectAll}
                  className="rounded border-slate-300 accent-blue-600 cursor-pointer"
                />
              </th>
              <th className="px-3 py-2.5">Job Order</th>
              <th className="px-3 py-2.5">Customer</th>
              <th className="px-3 py-2.5">Assigned Slitter</th>
              <th className="px-3 py-2.5">Target Slit Width</th>
              <th className="px-3 py-2.5">Paper Type &amp; GSM</th>
              <th className="px-3 py-2.5 text-right">Order Qty</th>
              <th className="px-3 py-2.5">Reels Required</th>
              <th className="px-3 py-2.5 text-center">Material Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {slittingJobs.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-slate-400">
                  No jobs currently queued for slitting or rewinding.
                </td>
              </tr>
            ) : (
              slittingJobs.map((job) => {
                const isSelected = selectedJobIds.includes(job.id);
                return (
                  <tr
                    key={job.id}
                    className={`hover:bg-slate-50/70 transition-colors ${
                      isSelected ? 'bg-blue-50/40' : ''
                    }`}
                  >
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectJob(job.id)}
                        className="rounded border-slate-300 accent-blue-600 cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        onClick={() => onOpenJobDetails(job.id)}
                        className="font-mono font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                      >
                        #{job.id}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 font-bold text-slate-900 max-w-[160px] truncate">
                      {job.customer}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md text-[11px]">
                        {job.slittingMachine || 'Slitter 1'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono font-bold text-slate-800">
                      {job.cartonWidth ? `${job.cartonWidth + 14} cm` : '-'}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-600 max-w-[200px] truncate">
                      {job.bagDescription || 'Kraft Roll'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                      {job.qtyBags.toLocaleString()} pcs
                    </td>
                    <td className="px-3 py-2.5 font-mono text-slate-600">
                      ~{Math.max(1, Math.ceil(job.qtyBags / 25000))} mother reels
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                          job.materialReservationStatus === 'Reserved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {job.materialReservationStatus}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
