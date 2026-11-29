import React, { useState } from 'react';
import {
  X,
  Boxes,
  Database,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Lock,
  Unlock,
  Check,
  Sparkles,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { PlanningJob, WarehouseStockItem } from '../../types';

interface MaterialReservationModalProps {
  jobs: PlanningJob[];
  stockItems: WarehouseStockItem[];
  onClose: () => void;
  onUpdateReservation: (
    jobId: string,
    reservation: {
      status: 'Reserved' | 'Partial' | 'Not Reserved';
      cartonsReserved: number;
      paperStockReserved: number;
    }
  ) => void;
  onToggleAutoSqlSync?: () => void;
  isSqlSyncEnabled?: boolean;
}

export const MaterialReservationModal: React.FC<MaterialReservationModalProps> = ({
  jobs,
  stockItems,
  onClose,
  onUpdateReservation,
  onToggleAutoSqlSync,
  isSqlSyncEnabled = true,
}) => {
  const [selectedJobId, setSelectedJobId] = useState<string>(jobs[0]?.id || '');
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const selectedJob = jobs.find((j) => j.id === selectedJobId) || jobs[0];

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  const handleReserve = (status: 'Reserved' | 'Partial' | 'Not Reserved') => {
    if (!selectedJob) return;

    const cartonsToReserve =
      status === 'Reserved'
        ? selectedJob.cartonsNeeded
        : status === 'Partial'
        ? Math.floor(selectedJob.cartonsNeeded * 0.5)
        : 0;

    const paperToReserve =
      status === 'Reserved' ? 2.5 : status === 'Partial' ? 1.2 : 0;

    onUpdateReservation(selectedJob.id, {
      status,
      cartonsReserved: cartonsToReserve,
      paperStockReserved: paperToReserve,
    });

    showToast(
      status === 'Reserved'
        ? `Successfully reserved all materials for Job #${selectedJob.id}!`
        : status === 'Partial'
        ? `Partially reserved materials for Job #${selectedJob.id}.`
        : `Released all material reservations for Job #${selectedJob.id}.`
    );
  };

  const filteredStock = stockItems.filter(
    (i) => filterCategory === 'All' || i.category === filterCategory
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Toast */}
        {toastMessage && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-xl flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                  Warehouse Stock Integration &amp; Material Reservation
                </h2>
                <span className="bg-emerald-400 text-slate-950 font-black text-[10px] px-2 py-0.5 rounded-full">
                  Section 1
                </span>
              </div>
              <p className="text-xs text-emerald-200">
                Live warehouse balances, SQL auto-updates &amp; order-specific material locking
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-700 flex-1">
          {/* Top Banner: Automatic Stock Updates through SQL Integration */}
          <div className="p-4 bg-slate-900 text-white rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-emerald-400" />
                <span className="font-extrabold text-sm text-white">
                  Automatic Stock Updates via SQL ERP Integration
                </span>
                <span className="bg-emerald-500/20 text-emerald-300 text-[10px] font-black px-2 py-0.5 rounded-full border border-emerald-500/30">
                  {isSqlSyncEnabled ? 'Live Sync Active' : 'Manual Mode'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Connects ERP warehouse balances directly to production scheduling. Materials deduct automatically when production shifts are logged.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onToggleAutoSqlSync && (
                <button
                  onClick={onToggleAutoSqlSync}
                  className={`px-3 py-1.5 rounded-lg font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSqlSyncEnabled
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isSqlSyncEnabled ? 'SQL Auto-Sync On' : 'Enable SQL Sync'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Job Selection & Reservation Actions Card */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
              <span className="font-black text-slate-900 text-xs">
                Reserve Materials for Specific Job Order
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-500 font-bold">Select Order:</span>
                <select
                  value={selectedJobId}
                  onChange={(e) => setSelectedJobId(e.target.value)}
                  className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 font-bold text-slate-900 text-xs"
                >
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      #{j.id} - {j.customer} ({j.bagDescription})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedJob && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">
                    Order Quantity
                  </span>
                  <span className="text-sm font-black text-slate-900">
                    {selectedJob.qtyBags.toLocaleString()} bags
                  </span>
                </div>

                <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">
                    Cartons Required
                  </span>
                  <span className="text-sm font-black text-slate-900">
                    {selectedJob.cartonsNeeded} boxes
                  </span>
                  <span className="text-[10px] text-slate-500 block">
                    ({selectedJob.cartonWidth}&times;{selectedJob.cartonLength}&times;{selectedJob.cartonHeight} cm)
                  </span>
                </div>

                <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">
                    Reservation Status
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-black px-2 py-0.5 rounded-full ${
                      selectedJob.materialReservationStatus === 'Reserved'
                        ? 'bg-emerald-100 text-emerald-800'
                        : selectedJob.materialReservationStatus === 'Partial'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    <Lock className="w-3 h-3" />
                    <span>{selectedJob.materialReservationStatus}</span>
                  </span>
                  <span className="text-[10px] text-slate-500 block">
                    Cartons locked: {selectedJob.cartonsReserved}
                  </span>
                </div>

                <div className="p-3 bg-white rounded-lg border border-slate-200 flex flex-col justify-between">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">
                    Quick Reservation
                  </span>
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      onClick={() => handleReserve('Reserved')}
                      className="flex-1 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded text-[10px] cursor-pointer"
                    >
                      Reserve 100%
                    </button>
                    <button
                      onClick={() => handleReserve('Not Reserved')}
                      className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded text-[10px] cursor-pointer"
                      title="Release Reservation"
                    >
                      Release
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Warehouse Stock Balances Table */}
          <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-extrabold text-slate-900 text-xs">
                Live Warehouse Stock Balances (Total vs Reserved vs Available)
              </span>

              {/* Category Filter */}
              <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[11px]">
                {['All', 'Paper Reels', 'Cartons', 'Handles'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setFilterCategory(cat)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                      filterCategory === cat
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase font-black border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5">Item Code</th>
                    <th className="px-3 py-2.5">Category</th>
                    <th className="px-3 py-2.5">Description / Specs</th>
                    <th className="px-3 py-2.5 text-right">Total Stock</th>
                    <th className="px-3 py-2.5 text-right">Reserved</th>
                    <th className="px-3 py-2.5 text-right">Available</th>
                    <th className="px-3 py-2.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStock.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-3 py-2.5 font-mono font-bold text-slate-900">
                        {item.itemCode}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="text-[10px] bg-slate-100 text-slate-700 font-bold px-2 py-0.5 rounded-full">
                          {item.category}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-800">
                        {item.description}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-700">
                        {item.totalStock.toLocaleString()} {item.unit}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-amber-600">
                        {item.reservedStock.toLocaleString()} {item.unit}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-black text-emerald-600">
                        {item.availableStock.toLocaleString()} {item.unit}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`text-[9px] font-black px-2 py-0.5 rounded-full uppercase ${
                            item.status === 'In Stock'
                              ? 'bg-emerald-100 text-emerald-800'
                              : item.status === 'Low Stock'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
