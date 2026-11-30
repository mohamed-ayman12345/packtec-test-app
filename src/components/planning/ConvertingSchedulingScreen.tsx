import React, { useState } from 'react';
import {
  Scissors,
  CheckCircle2,
  MoveRight,
  Search,
  Plus,
} from 'lucide-react';
import { PlanningJob } from '../../types';
import { useErpData } from '../../contexts/ErpDataContext';
import { AddMachineModal } from '../modals/AddMachineModal';

interface ConvertingSchedulingScreenProps {
  jobs: PlanningJob[];
  onUpdateJobs: (jobs: PlanningJob[]) => void;
  onOpenJobDetails: (jobId: string) => void;
}

export const ConvertingSchedulingScreen: React.FC<ConvertingSchedulingScreenProps> = ({
  jobs,
  onUpdateJobs,
  onOpenJobDetails,
}) => {
  const { allMachineDefinitions } = useErpData();
  const [selectedMachine, setSelectedMachine] = useState<string>('All Converting Lines');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([]);
  const [targetTransferMachine, setTargetTransferMachine] = useState<string>('Twist1');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isAddMachineOpen, setIsAddMachineOpen] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  // Filter converting jobs
  const convertingJobs = jobs.filter((j) => {
    const isConverting = j.status === 'Converting' || (j.convertingMachine && j.convertingMachine !== 'Unassigned');
    if (!isConverting) return false;

    if (selectedMachine !== 'All Converting Lines' && j.convertingMachine !== selectedMachine) {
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

  // Multi-selection (Requirement 2)
  const toggleSelectAll = () => {
    if (selectedJobIds.length === convertingJobs.length) {
      setSelectedJobIds([]);
    } else {
      setSelectedJobIds(convertingJobs.map((j) => j.id));
    }
  };

  const toggleSelectJob = (id: string) => {
    if (selectedJobIds.includes(id)) {
      setSelectedJobIds(selectedJobIds.filter((item) => item !== id));
    } else {
      setSelectedJobIds([...selectedJobIds, id]);
    }
  };

  // Move selected orders between converting machines (Requirement 2 & 5)
  const handleTransferSelected = () => {
    if (selectedJobIds.length === 0) return;

    const updated = jobs.map((j) => {
      if (selectedJobIds.includes(j.id)) {
        return {
          ...j,
          convertingMachine: targetTransferMachine,
          status: 'Converting' as const,
        };
      }
      return j;
    });

    onUpdateJobs(updated);
    showToast(
      `Successfully transferred ${selectedJobIds.length} orders to line [${targetTransferMachine}]!`
    );
    setSelectedJobIds([]);
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-xl flex items-center gap-2 animate-in slide-in-from-top-4">
          <CheckCircle2 className="w-4 h-4" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Screen Title & Quick Stats */}
      <div className="p-4 bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-950 text-white rounded-2xl border border-emerald-500/30 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400">
            <Scissors className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black tracking-tight text-white">
                Converting Orders Scheduling Screen
              </h2>
              <span className="bg-emerald-500 text-slate-950 font-black text-[10px] px-2 py-0.5 rounded-full">
                Requirement 2
              </span>
            </div>
            <p className="text-xs text-emerald-300">
              Dedicated scheduling screen for bag making &amp; folding machines (Twist, Flat, SOS, Flour)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 bg-emerald-900/40 border border-emerald-500/30 rounded-xl text-right">
            <span className="text-[10px] text-emerald-300 block font-bold">Active Converting Queue</span>
            <span className="font-black text-sm text-white">{convertingJobs.length} Job Orders</span>
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="p-3.5 bg-white rounded-xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-bold text-slate-700 text-xs">Converting Line:</span>
          <select
            value={selectedMachine}
            onChange={(e) => setSelectedMachine(e.target.value)}
            className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800"
          >
            <option value="All Converting Lines">All Converting Lines ({allMachineDefinitions.length})</option>
            {allMachineDefinitions.map((m) => (
              <option key={m.id} value={m.name}>
                {m.name} ({m.type} · {(m.speedPcsHour || 6000).toLocaleString()} pcs/hr)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setIsAddMachineOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Add Machine</span>
          </button>

          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search converting orders..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 w-48 sm:w-60"
            />
          </div>
        </div>

        {/* Multi-Selection Bulk Actions Bar (Requirement 2 & 5) */}
        {selectedJobIds.length > 0 && (
          <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-300 px-3 py-1 rounded-xl animate-in fade-in duration-150">
            <span className="font-bold text-emerald-900 text-xs">
              {selectedJobIds.length} Selected
            </span>
            <span className="text-slate-400">|</span>
            <span className="text-xs font-medium text-emerald-800">Move to:</span>
            <select
              value={targetTransferMachine}
              onChange={(e) => setTargetTransferMachine(e.target.value)}
              className="bg-white border border-emerald-400 rounded-md px-2 py-0.5 text-xs font-bold text-emerald-950"
            >
              {allMachineDefinitions.map((m) => (
                <option key={m.id} value={m.name}>
                  {m.name} ({m.type})
                </option>
              ))}
            </select>
            <button
              onClick={handleTransferSelected}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-lg text-xs cursor-pointer shadow-xs flex items-center gap-1"
            >
              <MoveRight className="w-3.5 h-3.5" />
              <span>Transfer Orders</span>
            </button>
          </div>
        )}
      </div>

      {/* Converting Queue Table */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <table className="w-full text-left text-xs text-slate-700">
          <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase font-black border-b border-slate-200">
            <tr>
              <th className="px-3 py-2.5 w-8">
                <input
                  type="checkbox"
                  checked={
                    convertingJobs.length > 0 &&
                    selectedJobIds.length === convertingJobs.length
                  }
                  onChange={toggleSelectAll}
                  className="rounded border-slate-300 accent-emerald-600 cursor-pointer"
                />
              </th>
              <th className="px-3 py-2.5">Job Order</th>
              <th className="px-3 py-2.5">Customer &amp; Brand</th>
              <th className="px-3 py-2.5">Bag Description</th>
              <th className="px-3 py-2.5">Assigned Line</th>
              <th className="px-3 py-2.5 text-right">Order Qty</th>
              <th className="px-3 py-2.5 text-right">Produced</th>
              <th className="px-3 py-2.5">Progress</th>
              <th className="px-3 py-2.5">Delivery Date</th>
              <th className="px-3 py-2.5 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {convertingJobs.length === 0 ? (
              <tr>
                <td colSpan={10} className="p-8 text-center text-slate-400">
                  No orders scheduled on the selected converting line.
                </td>
              </tr>
            ) : (
              convertingJobs.map((job) => {
                const isSelected = selectedJobIds.includes(job.id);
                return (
                  <tr
                    key={job.id}
                    className={`hover:bg-slate-50/70 transition-colors ${
                      isSelected ? 'bg-emerald-50/40' : ''
                    }`}
                  >
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectJob(job.id)}
                        className="rounded border-slate-300 accent-emerald-600 cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        onClick={() => onOpenJobDetails(job.id)}
                        className="font-mono font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                        title="Click to view full Job Order details"
                      >
                        #{job.id}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 font-bold text-slate-900 max-w-[160px] truncate">
                      {job.customer}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-700">
                      {job.bagDescription}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md text-[11px]">
                        {job.convertingMachine || 'Twist1'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                      {job.qtyBags.toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-600">
                      {(job.producedQty || 0).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="w-24">
                        <div className="flex items-center justify-between text-[10px] text-slate-500 mb-0.5 font-bold">
                          <span>{job.progressPercent || 0}%</span>
                        </div>
                        <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${
                              (job.progressPercent || 0) >= 110
                                ? 'bg-purple-600'
                                : (job.progressPercent || 0) >= 100
                                ? 'bg-emerald-500'
                                : 'bg-blue-500'
                            }`}
                            style={{
                              width: `${Math.min(100, job.progressPercent || 0)}%`,
                            }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      <div className="flex items-center gap-1">
                        <span>{job.deliveryDate}</span>
                        {job.isHighRisk && (
                          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" title="High Risk Order" />
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${
                          job.productionStatus === 'Over Production'
                            ? 'bg-purple-100 text-purple-900 border border-purple-300'
                            : job.productionStatus === 'Completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {job.productionStatus || 'Converting'}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <AddMachineModal
        isOpen={isAddMachineOpen}
        onClose={() => setIsAddMachineOpen(false)}
        onMachineAdded={(machineName) => {
          setTargetTransferMachine(machineName);
          showToast(`Machine [${machineName}] added to factory fleet!`);
        }}
      />
    </div>
  );
};
