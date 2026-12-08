import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  FileText,
  Boxes,
  AlertTriangle,
  Edit2,
  Save,
  Layers,
  Warehouse,
} from 'lucide-react';
import { PlanningJob } from '../../types';
import { useErpData } from '../../contexts/ErpDataContext';
import { useAuth } from '../../contexts/AuthContext';
import { OrderAuditHistoryPanel } from '../common/OrderAuditHistoryPanel';
import {
  computeManufacturingMaterialTracking,
  computeOrderReadiness,
} from '../../services/erpIntegrationService';

interface JobOrderDetailsModalProps {
  job: PlanningJob | null;
  onClose: () => void;
  onUpdateJob?: (updatedJob: PlanningJob) => void;
  onOpenCartonOptimizer?: (jobId: string) => void;
  onOpenMaterialReservation?: (jobId: string) => void;
  onOpen17StageLifecycle?: (orderId: string) => void;
  onNavigateToWarehouse?: (tab?: string) => void;
}

export const JobOrderDetailsModal: React.FC<JobOrderDetailsModalProps> = ({
  job,
  onClose,
  onUpdateJob,
  onOpenCartonOptimizer,
  onOpen17StageLifecycle,
  onNavigateToWarehouse,
}) => {
  const {
    csOrders,
    warehouseItems,
    inventoryBalances,
    materialReservations,
    materialIssues,
    materialReturns,
    productionReceipts,
    finishedGoodsDeliveries,
    mrpMaterials,
  } = useErpData();
  const { permissions } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [editedJob, setEditedJob] = useState<PlanningJob | null>(job ? { ...job } : null);

  useEffect(() => {
    setEditedJob(job ? { ...job } : null);
    setIsEditing(false);
  }, [job]);

  const linkedCsOrder = useMemo(
    () => (job ? csOrders.find((c) => c.id === job.id) : undefined),
    [csOrders, job]
  );

  const readiness = useMemo(() => {
    if (!job) return null;
    return computeOrderReadiness({
      csOrder: linkedCsOrder,
      planningJob: job,
      inventoryBalances,
      warehouseItems,
      materialReservations,
      productionReceipts,
      fgDeliveries: finishedGoodsDeliveries,
      mrpMaterials,
    });
  }, [
    job,
    linkedCsOrder,
    inventoryBalances,
    warehouseItems,
    materialReservations,
    productionReceipts,
    finishedGoodsDeliveries,
    mrpMaterials,
  ]);

  const moTracking = useMemo(() => {
    if (!job) return null;
    return computeManufacturingMaterialTracking({
      job,
      csOrder: linkedCsOrder,
      warehouseItems,
      reservations: materialReservations,
      materialIssues,
      materialReturns,
      productionReceipts,
    });
  }, [
    job,
    linkedCsOrder,
    warehouseItems,
    materialReservations,
    materialIssues,
    materialReturns,
    productionReceipts,
  ]);

  if (!job || !editedJob) return null;

  const handleSave = () => {
    if (onUpdateJob) {
      onUpdateJob(editedJob);
    }
    setIsEditing(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-black text-indigo-400">
                  Job Order #{job.id}
                </span>
                {job.isExternalPrinting || job.printStatus === 'OUT' ? (
                  <span className="bg-amber-500 text-slate-950 font-black text-[10px] px-2 py-0.5 rounded-full">
                    Print Status: OUT
                  </span>
                ) : (
                  <span className="bg-emerald-500/20 text-emerald-300 font-bold text-[10px] px-2 py-0.5 rounded-full border border-emerald-500/30">
                    Print Status: IN HOUSE
                  </span>
                )}
                {job.productionStatus === 'Over Production' && (
                  <span className="bg-purple-600 text-white font-black text-[10px] px-2 py-0.5 rounded-full animate-pulse">
                    Over Production ({job.progressPercent}%)
                  </span>
                )}
              </div>
              <h2 className="text-base font-black tracking-tight text-white mt-0.5">
                {job.customer} &middot; {job.bagDescription}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpen17StageLifecycle && (
              <button
                type="button"
                onClick={() => onOpen17StageLifecycle(job.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-bold rounded-xl text-xs cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>17-Stage Lifecycle</span>
              </button>
            )}
            {onNavigateToWarehouse && permissions.canAccessWarehouseSystem && (
              <button
                type="button"
                onClick={() => {
                  onNavigateToWarehouse('issues');
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold rounded-xl text-xs cursor-pointer"
              >
                <Warehouse className="w-3.5 h-3.5" />
                <span>WMS Issue</span>
              </button>
            )}
            {onUpdateJob && permissions.canEditPlanningJobs && (
              isEditing ? (
                <button
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl text-xs cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              ) : (
                <button
                  onClick={() => setIsEditing(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl text-xs cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
              )
            )}

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* High Risk Alert Banner */}
        {job.isHighRisk && (
          <div className="bg-rose-50 border-b border-rose-200 px-6 py-2.5 flex items-center gap-2.5 text-xs text-rose-800 font-bold">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              HIGH RISK ORDER: Approaching delivery deadline in {job.daysRemaining || 1} day(s).
              {job.riskReason && ` Alert: ${job.riskReason}.`}
            </span>
          </div>
        )}

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-xs text-slate-700 flex-1">
          {/* Quick Status Row / Inline Edit Mode */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">
                Required Order Qty
              </span>
              {isEditing ? (
                <input
                  type="number"
                  value={editedJob.qtyBags}
                  onChange={(e) => setEditedJob({ ...editedJob, qtyBags: Number(e.target.value) || 0 })}
                  className="mt-1 w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs font-bold text-slate-900"
                />
              ) : (
                <span className="text-sm font-black text-slate-900">
                  {job.qtyBags.toLocaleString()} bags
                </span>
              )}
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">
                Produced Qty (&quot;Done&quot;)
              </span>
              {isEditing ? (
                <input
                  type="number"
                  value={editedJob.producedQty || 0}
                  onChange={(e) => {
                    const prod = Number(e.target.value) || 0;
                    const pct = editedJob.qtyBags > 0 ? Math.round((prod / editedJob.qtyBags) * 100) : 0;
                    setEditedJob({ ...editedJob, producedQty: prod, progressPercent: pct });
                  }}
                  className="mt-1 w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs font-bold text-emerald-700"
                />
              ) : (
                <span className="text-sm font-black text-emerald-600">
                  {(job.producedQty || 0).toLocaleString()} bags ({job.progressPercent || 0}%)
                </span>
              )}
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">
                Delivery Deadline
              </span>
              {isEditing ? (
                <input
                  type="date"
                  value={editedJob.deadline || editedJob.deliveryDate}
                  onChange={(e) => setEditedJob({ ...editedJob, deadline: e.target.value, deliveryDate: e.target.value })}
                  className="mt-1 w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs font-bold text-slate-900"
                />
              ) : (
                <span className="text-sm font-bold text-slate-900">
                  {job.deadline || job.deliveryDate}
                </span>
              )}
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">
                Production Status
              </span>
              {isEditing ? (
                <select
                  value={editedJob.productionStatus}
                  onChange={(e) =>
                    setEditedJob({
                      ...editedJob,
                      productionStatus: e.target.value as PlanningJob['productionStatus'],
                    })
                  }
                  className="mt-1 w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs font-bold text-slate-900"
                >
                  <option value="Not Started">Not Started</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                  <option value="Over Production">Over Production</option>
                </select>
              ) : (
                <span
                  className={`inline-block text-[11px] font-black px-2 py-0.5 rounded-full mt-0.5 ${
                    job.productionStatus === 'Over Production'
                      ? 'bg-purple-100 text-purple-900'
                      : job.productionStatus === 'Completed'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-blue-100 text-blue-800'
                  }`}
                >
                  {job.productionStatus || 'Scheduled'}
                </span>
              )}
            </div>
          </div>

          {/* Carton Dimensions */}
          <div className="p-4 bg-amber-50/50 rounded-xl border border-amber-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Boxes className="w-4 h-4 text-amber-600" />
                <span className="font-extrabold text-slate-900 text-xs">
                  Carton Dimensions &amp; Packaging
                </span>
              </div>
              {onOpenCartonOptimizer && (
                <button
                  onClick={() => onOpenCartonOptimizer(job.id)}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-lg text-[10px] cursor-pointer"
                >
                  Open Carton Optimizer
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 text-center">
              <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Carton Width</span>
                <span className="text-sm font-black text-slate-900">{job.cartonWidth || 40} cm</span>
              </div>
              <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Carton Length</span>
                <span className="text-sm font-black text-slate-900">{job.cartonLength || 55} cm</span>
              </div>
              <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Carton Height</span>
                <span className="text-sm font-black text-slate-900">{job.cartonHeight || 30} cm</span>
              </div>
              <div className="p-2.5 bg-white rounded-lg border border-slate-200 col-span-3 sm:col-span-1">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Tolerance</span>
                <span className="text-sm font-black text-amber-700">&plusmn;{job.cartonTolerance || 1.5} cm</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1">
              <span>Cartons Needed: <strong>{job.cartonsNeeded} boxes</strong></span>
              <span>Cartons Reserved in Stock: <strong>{job.cartonsReserved} boxes</strong></span>
            </div>
          </div>

          {/* Machine Routing and Allocation */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <span className="font-extrabold text-slate-900 block text-xs">
              Machine Scheduling &amp; Transfer
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Printing Line</span>
                {isEditing ? (
                  <input
                    type="text"
                    value={editedJob.printMachine || editedJob.machine || ''}
                    onChange={(e) => setEditedJob({ ...editedJob, printMachine: e.target.value, machine: e.target.value })}
                    className="mt-1 w-full px-2 py-1 border border-slate-300 rounded text-xs font-bold"
                  />
                ) : (
                  <span className="font-black text-slate-900 text-xs">
                    {job.printMachine || job.machine || 'Unassigned'}
                  </span>
                )}
                <span className="text-[10px] text-slate-500 block">
                  Print Status: <strong>{job.printStatus}</strong>
                </span>
              </div>

              <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Converting Line</span>
                {isEditing ? (
                  <input
                    type="text"
                    value={editedJob.convertingMachine || ''}
                    onChange={(e) => setEditedJob({ ...editedJob, convertingMachine: e.target.value })}
                    className="mt-1 w-full px-2 py-1 border border-slate-300 rounded text-xs font-bold"
                  />
                ) : (
                  <span className="font-black text-emerald-800 text-xs">
                    {job.convertingMachine || 'Unassigned'}
                  </span>
                )}
                <span className="text-[10px] text-slate-500 block">Bag making line</span>
              </div>

              <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                <span className="text-[10px] text-slate-400 uppercase font-bold block">Comment / Notes</span>
                {isEditing ? (
                  <input
                    type="text"
                    value={editedJob.comment || ''}
                    onChange={(e) => setEditedJob({ ...editedJob, comment: e.target.value })}
                    className="mt-1 w-full px-2 py-1 border border-slate-300 rounded text-xs font-bold"
                  />
                ) : (
                  <span className="font-bold text-slate-800 text-xs">
                    {job.comment || '—'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Shift Productivity Logs */}
          <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-2.5">
            <span className="font-extrabold text-slate-900 block text-xs">
              Recorded Shift Productivity Logs
            </span>

            {job.shiftLogs && job.shiftLogs.length > 0 ? (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase font-bold border-b border-slate-200">
                    <tr>
                      <th className="px-2.5 py-1.5">Date</th>
                      <th className="px-2.5 py-1.5">Shift</th>
                      <th className="px-2.5 py-1.5">Operator</th>
                      <th className="px-2.5 py-1.5 text-right">Produced Qty</th>
                      <th className="px-2.5 py-1.5 text-right">Scrap</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {job.shiftLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-2.5 py-1.5">{log.date}</td>
                        <td className="px-2.5 py-1.5 font-bold text-slate-900">{log.shift}</td>
                        <td className="px-2.5 py-1.5">{log.operator}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono font-bold text-emerald-600">
                          {log.quantity.toLocaleString()} pcs
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono text-slate-500">
                          {log.scrap} pcs
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 italic">
                No shift production records entered yet for this order.
              </p>
            )}
          </div>

          {/* Live WMS Material Tracking & Readiness */}
          {readiness && moTracking && (
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-slate-900 text-xs">
                  WMS Material &amp; Output Tracking (Stock deducted only on posted Material Issue)
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    readiness.isMaterialReady
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {readiness.isMaterialReady
                    ? 'Materials Available in WMS'
                    : `${readiness.materialShortagesCount} Material Shortage(s)`}
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                <div className="p-2 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block">Planned Mat</span>
                  <span className="font-mono font-bold text-slate-900">{moTracking.totalPlannedQty.toLocaleString()}</span>
                </div>
                <div className="p-2 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block">Reserved</span>
                  <span className="font-mono font-bold text-amber-700">{moTracking.totalReservedQty.toLocaleString()}</span>
                </div>
                <div className="p-2 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block">Issued</span>
                  <span className="font-mono font-bold text-blue-700">{moTracking.totalIssuedQty.toLocaleString()}</span>
                </div>
                <div className="p-2 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block">Consumed</span>
                  <span className="font-mono font-bold text-slate-900">{moTracking.totalConsumedQty.toLocaleString()}</span>
                </div>
                <div className="p-2 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block">Returned</span>
                  <span className="font-mono font-bold text-emerald-700">{moTracking.totalReturnedQty.toLocaleString()}</span>
                </div>
                <div className="p-2 bg-white rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block">Accepted FG</span>
                  <span className="font-mono font-bold text-emerald-700">{moTracking.acceptedFinishedQty.toLocaleString()}</span>
                </div>
              </div>

              {moTracking.lines.length > 0 && (
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                  <table className="w-full text-[11px] text-left">
                    <thead className="bg-slate-100 text-slate-500">
                      <tr>
                        <th className="px-2.5 py-1.5">Material</th>
                        <th className="px-2.5 py-1.5 text-right">Planned</th>
                        <th className="px-2.5 py-1.5 text-right">Issued</th>
                        <th className="px-2.5 py-1.5 text-right">Consumed</th>
                        <th className="px-2.5 py-1.5 text-right">Returned</th>
                        <th className="px-2.5 py-1.5 text-right">Variance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {moTracking.lines.map((l) => (
                        <tr key={l.itemId}>
                          <td className="px-2.5 py-1.5 font-semibold text-slate-800">{l.itemName}</td>
                          <td className="px-2.5 py-1.5 text-right font-mono">{l.plannedQty} {l.unit}</td>
                          <td className="px-2.5 py-1.5 text-right font-mono">{l.issuedQty}</td>
                          <td className="px-2.5 py-1.5 text-right font-mono">{l.actualConsumedQty}</td>
                          <td className="px-2.5 py-1.5 text-right font-mono">{l.returnedQty}</td>
                          <td className={`px-2.5 py-1.5 text-right font-mono font-bold ${l.varianceQty > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {l.varianceQty > 0 ? `+${l.varianceQty}` : l.varianceQty}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Full Order Audit History */}
          <OrderAuditHistoryPanel
            csTrail={linkedCsOrder?.auditTrail}
            jobTrail={job.auditTrail}
            compact={false}
          />
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="text-[11px] text-slate-500">
            PackTec Planning System &middot; Full Field Audit Trail Active
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
