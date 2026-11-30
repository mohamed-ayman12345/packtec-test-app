import React, { useState } from 'react';
import {
  Boxes,
  CheckCircle,
  XCircle,
  Hourglass,
  Package,
  Download,
} from 'lucide-react';
import { useErpData } from '../../contexts/ErpDataContext';
import { Order } from '../../types';
import { exportToCsv } from '../../utils/exportCsv';

interface RequiredMaterialsViewProps {
  onSelectOrder: (order: Order) => void;
  searchQuery: string;
}

function getSegments(breakdown: {
  flat: { ord: number };
  twist: { ord: number };
  thermal: { ord: number };
  sos: { ord: number };
}) {
  const total =
    breakdown.flat.ord + breakdown.twist.ord + breakdown.thermal.ord + breakdown.sos.ord;
  if (total === 0) return { flat: 0, twist: 0, thermal: 0, sos: 0 };
  return {
    flat: (breakdown.flat.ord / total) * 100,
    twist: (breakdown.twist.ord / total) * 100,
    thermal: (breakdown.thermal.ord / total) * 100,
    sos: (breakdown.sos.ord / total) * 100,
  };
}

export const RequiredMaterialsView: React.FC<RequiredMaterialsViewProps> = ({
  onSelectOrder,
  searchQuery,
}) => {
  const { orders, requiredMaterialsSummary } = useErpData();
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string | null>(null);

  const openOrders = orders.filter((o) => o.status !== 'Completed');

  const filteredOrders = openOrders.filter((order) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match =
        order.id.toLowerCase().includes(q) ||
        order.customer.toLowerCase().includes(q) ||
        order.productDescription.toLowerCase().includes(q) ||
        order.paperColor.toLowerCase().includes(q);
      if (!match) return false;
    }
    if (selectedStatusFilter) {
      if (
        selectedStatusFilter === 'ready' &&
        order.status !== 'Ready to Run' &&
        order.status !== 'In Plan' &&
        order.status !== 'In Production'
      ) {
        return false;
      }
      if (selectedStatusFilter === 'notApproved' && order.status !== 'MRP Not Approved') {
        return false;
      }
      if (selectedStatusFilter === 'waitingMaterials' && order.status !== 'Waiting Materials') {
        return false;
      }
      if (selectedStatusFilter === 'waitingCartons' && order.status !== 'Waiting Cartons') {
        return false;
      }
    }
    return true;
  });

  const handleExport = () => {
    const data = filteredOrders.map((o) => ({
      'Customer': o.customer,
      'Job Order': o.id,
      'Product Description': o.productDescription,
      'Order Qty': o.orderQty,
      'Qty Produced': o.producedQty,
      'Remaining Qty': o.remainingQty,
      'Paper Width': o.paperWidth,
      'Boundel': o.boundel,
      'Adjusted Paper Width': o.adjustedPaperWidth,
      'Paper Color': o.paperColor,
      'Grammage (gsm)': o.gsm,
    }));
    exportToCsv('packtec_required_materials', data);
  };

  const mainSeg = getSegments(requiredMaterialsSummary.byBagType);
  const readySeg = getSegments(requiredMaterialsSummary.ready.breakdown);
  const notAppSeg = getSegments(requiredMaterialsSummary.notApproved.breakdown);
  const waitMatSeg = getSegments(requiredMaterialsSummary.waitingMaterials.breakdown);
  const waitCtnSeg = getSegments(requiredMaterialsSummary.waitingCarton.breakdown);

  const whitePct = requiredMaterialsSummary.paperColors[0]?.percentage || 0;
  const brownPct = requiredMaterialsSummary.paperColors[1]?.percentage || 0;
  const wtkPct = requiredMaterialsSummary.paperColors[2]?.percentage || 0;
  const totalPaperTons = requiredMaterialsSummary.paperColors.reduce((s, c) => s + c.tons, 0);

  const donutBg =
    totalPaperTons > 0
      ? `conic-gradient(#2563EB 0% ${whitePct}%, #F59E0B ${whitePct}% ${whitePct + brownPct}%, #10B981 ${whitePct + brownPct}% 100%)`
      : 'conic-gradient(#E2E8F0 0% 100%)';

  return (
    <div className="space-y-6">
      {/* Big Backlog Top Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Boxes className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500">Total Backlog</span>
              <div className="text-3xl font-extrabold text-slate-900 font-mono tracking-tight mt-0.5">
                {requiredMaterialsSummary.totalBacklog}
              </div>
            </div>
          </div>
          <div className="text-right">
            <span className="text-xs text-slate-400">Total Weight:</span>
            <span className="text-lg font-bold font-mono text-slate-800 ml-1.5">
              {requiredMaterialsSummary.totalWeightTon} Ton
            </span>
          </div>
        </div>

        {/* Process segment bar */}
        <div className="w-full h-3 rounded-full overflow-hidden flex mt-4 bg-slate-100">
          <div style={{ width: `${mainSeg.flat}%` }} className="bg-blue-600 h-full" />
          <div style={{ width: `${mainSeg.twist}%` }} className="bg-purple-600 h-full" />
          <div style={{ width: `${mainSeg.thermal}%` }} className="bg-amber-500 h-full" />
          <div style={{ width: `${mainSeg.sos}%` }} className="bg-cyan-500 h-full" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4 pt-4 border-t border-slate-100 text-xs font-mono">
          <div>
            <span className="text-slate-400 font-sans block text-[11px]">FLAT</span>
            <div className="font-bold text-slate-900 text-sm">
              {requiredMaterialsSummary.byBagType.flat.ord}{' '}
              <span className="text-[10px] text-slate-400">Order</span>
            </div>
            <div className="text-blue-600 font-semibold">
              {requiredMaterialsSummary.byBagType.flat.ton}{' '}
              <span className="text-[10px] text-slate-400">Ton</span>
            </div>
          </div>
          <div>
            <span className="text-slate-400 font-sans block text-[11px]">TWIST</span>
            <div className="font-bold text-slate-900 text-sm">
              {requiredMaterialsSummary.byBagType.twist.ord}{' '}
              <span className="text-[10px] text-slate-400">Order</span>
            </div>
            <div className="text-purple-600 font-semibold">
              {requiredMaterialsSummary.byBagType.twist.ton}{' '}
              <span className="text-[10px] text-slate-400">Ton</span>
            </div>
          </div>
          <div>
            <span className="text-slate-400 font-sans block text-[11px]">THERMAL</span>
            <div className="font-bold text-slate-900 text-sm">
              {requiredMaterialsSummary.byBagType.thermal.ord}{' '}
              <span className="text-[10px] text-slate-400">Order</span>
            </div>
            <div className="text-amber-600 font-semibold">
              {requiredMaterialsSummary.byBagType.thermal.ton}{' '}
              <span className="text-[10px] text-slate-400">Ton</span>
            </div>
          </div>
          <div>
            <span className="text-slate-400 font-sans block text-[11px]">SOS</span>
            <div className="font-bold text-slate-900 text-sm">
              {requiredMaterialsSummary.byBagType.sos.ord}{' '}
              <span className="text-[10px] text-slate-400">Order</span>
            </div>
            <div className="text-cyan-600 font-semibold">
              {requiredMaterialsSummary.byBagType.sos.ton}{' '}
              <span className="text-[10px] text-slate-400">Ton</span>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Ready */}
        <div
          onClick={() =>
            setSelectedStatusFilter(selectedStatusFilter === 'ready' ? null : 'ready')
          }
          className={`bg-white p-5 rounded-2xl border transition-all cursor-pointer shadow-xs ${
            selectedStatusFilter === 'ready'
              ? 'border-emerald-500 ring-2 ring-emerald-500/20'
              : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500">Ready</span>
              <div className="text-2xl font-black font-mono text-slate-900">
                {requiredMaterialsSummary.ready.count}
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-400 mt-2 font-mono">
            Total Weight: <b className="text-slate-700">{requiredMaterialsSummary.ready.weightTon} Ton</b>
          </div>

          <div className="w-full h-1.5 rounded-full overflow-hidden flex mt-2 bg-slate-100">
            <div style={{ width: `${readySeg.flat}%` }} className="bg-blue-600 h-full" />
            <div style={{ width: `${readySeg.twist}%` }} className="bg-purple-600 h-full" />
            <div style={{ width: `${readySeg.thermal}%` }} className="bg-amber-500 h-full" />
            <div style={{ width: `${readySeg.sos}%` }} className="bg-cyan-500 h-full" />
          </div>

          <div className="grid grid-cols-4 gap-1 text-[10px] font-mono mt-3 pt-2 border-t border-slate-100 text-center">
            <div>
              <div className="text-slate-400">FLAT</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.ready.breakdown.flat.ord}</div>
              <div className="text-blue-600">{requiredMaterialsSummary.ready.breakdown.flat.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">TWIST</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.ready.breakdown.twist.ord}</div>
              <div className="text-purple-600">{requiredMaterialsSummary.ready.breakdown.twist.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">THERM</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.ready.breakdown.thermal.ord}</div>
              <div className="text-amber-600">{requiredMaterialsSummary.ready.breakdown.thermal.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">SOS</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.ready.breakdown.sos.ord}</div>
              <div className="text-cyan-600">{requiredMaterialsSummary.ready.breakdown.sos.ton}t</div>
            </div>
          </div>
        </div>

        {/* Not Approved */}
        <div
          onClick={() =>
            setSelectedStatusFilter(selectedStatusFilter === 'notApproved' ? null : 'notApproved')
          }
          className={`bg-white p-5 rounded-2xl border transition-all cursor-pointer shadow-xs ${
            selectedStatusFilter === 'notApproved'
              ? 'border-rose-500 ring-2 ring-rose-500/20'
              : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <XCircle className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500">Not Approved</span>
              <div className="text-2xl font-black font-mono text-slate-900">
                {requiredMaterialsSummary.notApproved.count}
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-400 mt-2 font-mono">
            Total Weight: <b className="text-slate-700">{requiredMaterialsSummary.notApproved.weightTon} Ton</b>
          </div>

          <div className="w-full h-1.5 rounded-full overflow-hidden flex mt-2 bg-slate-100">
            <div style={{ width: `${notAppSeg.flat}%` }} className="bg-blue-600 h-full" />
            <div style={{ width: `${notAppSeg.twist}%` }} className="bg-purple-600 h-full" />
            <div style={{ width: `${notAppSeg.thermal}%` }} className="bg-amber-500 h-full" />
            <div style={{ width: `${notAppSeg.sos}%` }} className="bg-cyan-500 h-full" />
          </div>

          <div className="grid grid-cols-4 gap-1 text-[10px] font-mono mt-3 pt-2 border-t border-slate-100 text-center">
            <div>
              <div className="text-slate-400">FLAT</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.notApproved.breakdown.flat.ord}</div>
              <div className="text-blue-600">{requiredMaterialsSummary.notApproved.breakdown.flat.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">TWIST</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.notApproved.breakdown.twist.ord}</div>
              <div className="text-purple-600">{requiredMaterialsSummary.notApproved.breakdown.twist.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">THERM</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.notApproved.breakdown.thermal.ord}</div>
              <div className="text-amber-600">{requiredMaterialsSummary.notApproved.breakdown.thermal.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">SOS</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.notApproved.breakdown.sos.ord}</div>
              <div className="text-cyan-600">{requiredMaterialsSummary.notApproved.breakdown.sos.ton}t</div>
            </div>
          </div>
        </div>

        {/* Waiting Materials */}
        <div
          onClick={() =>
            setSelectedStatusFilter(
              selectedStatusFilter === 'waitingMaterials' ? null : 'waitingMaterials'
            )
          }
          className={`bg-white p-5 rounded-2xl border transition-all cursor-pointer shadow-xs ${
            selectedStatusFilter === 'waitingMaterials'
              ? 'border-amber-500 ring-2 ring-amber-500/20'
              : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Hourglass className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500">Waiting Materials</span>
              <div className="text-2xl font-black font-mono text-slate-900">
                {requiredMaterialsSummary.waitingMaterials.count}
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-400 mt-2 font-mono">
            Total Weight: <b className="text-slate-700">{requiredMaterialsSummary.waitingMaterials.weightTon} Ton</b>
          </div>

          <div className="w-full h-1.5 rounded-full overflow-hidden flex mt-2 bg-slate-100">
            <div style={{ width: `${waitMatSeg.flat}%` }} className="bg-blue-600 h-full" />
            <div style={{ width: `${waitMatSeg.twist}%` }} className="bg-purple-600 h-full" />
            <div style={{ width: `${waitMatSeg.thermal}%` }} className="bg-amber-500 h-full" />
            <div style={{ width: `${waitMatSeg.sos}%` }} className="bg-cyan-500 h-full" />
          </div>

          <div className="grid grid-cols-4 gap-1 text-[10px] font-mono mt-3 pt-2 border-t border-slate-100 text-center">
            <div>
              <div className="text-slate-400">FLAT</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.waitingMaterials.breakdown.flat.ord}</div>
              <div className="text-blue-600">{requiredMaterialsSummary.waitingMaterials.breakdown.flat.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">TWIST</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.waitingMaterials.breakdown.twist.ord}</div>
              <div className="text-purple-600">{requiredMaterialsSummary.waitingMaterials.breakdown.twist.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">THERM</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.waitingMaterials.breakdown.thermal.ord}</div>
              <div className="text-amber-600">{requiredMaterialsSummary.waitingMaterials.breakdown.thermal.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">SOS</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.waitingMaterials.breakdown.sos.ord}</div>
              <div className="text-cyan-600">{requiredMaterialsSummary.waitingMaterials.breakdown.sos.ton}t</div>
            </div>
          </div>
        </div>

        {/* Waiting Carton */}
        <div
          onClick={() =>
            setSelectedStatusFilter(
              selectedStatusFilter === 'waitingCartons' ? null : 'waitingCartons'
            )
          }
          className={`bg-white p-5 rounded-2xl border transition-all cursor-pointer shadow-xs ${
            selectedStatusFilter === 'waitingCartons'
              ? 'border-purple-500 ring-2 ring-purple-500/20'
              : 'border-slate-200/80 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-semibold text-slate-500">Waiting Carton</span>
              <div className="text-2xl font-black font-mono text-slate-900">
                {requiredMaterialsSummary.waitingCarton.count}
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-400 mt-2 font-mono">
            Total Weight: <b className="text-slate-700">{requiredMaterialsSummary.waitingCarton.weightTon} Ton</b>
          </div>

          <div className="w-full h-1.5 rounded-full overflow-hidden flex mt-2 bg-slate-100">
            <div style={{ width: `${waitCtnSeg.flat}%` }} className="bg-blue-600 h-full" />
            <div style={{ width: `${waitCtnSeg.twist}%` }} className="bg-purple-600 h-full" />
            <div style={{ width: `${waitCtnSeg.thermal}%` }} className="bg-amber-500 h-full" />
            <div style={{ width: `${waitCtnSeg.sos}%` }} className="bg-cyan-500 h-full" />
          </div>

          <div className="grid grid-cols-4 gap-1 text-[10px] font-mono mt-3 pt-2 border-t border-slate-100 text-center">
            <div>
              <div className="text-slate-400">FLAT</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.waitingCarton.breakdown.flat.ord}</div>
              <div className="text-blue-600">{requiredMaterialsSummary.waitingCarton.breakdown.flat.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">TWIST</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.waitingCarton.breakdown.twist.ord}</div>
              <div className="text-purple-600">{requiredMaterialsSummary.waitingCarton.breakdown.twist.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">THERM</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.waitingCarton.breakdown.thermal.ord}</div>
              <div className="text-amber-600">{requiredMaterialsSummary.waitingCarton.breakdown.thermal.ton}t</div>
            </div>
            <div>
              <div className="text-slate-400">SOS</div>
              <div className="font-bold text-slate-800">{requiredMaterialsSummary.waitingCarton.breakdown.sos.ord}</div>
              <div className="text-cyan-600">{requiredMaterialsSummary.waitingCarton.breakdown.sos.ton}t</div>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Row: Paper Color Distribution Donut + Paper Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Paper Color Donut */}
        <div className="lg:col-span-6 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 mb-1">
              Paper Color Distribution (Tons)
            </h2>
            <p className="text-xs text-slate-400">Raw reel requirement allocation</p>

            <div className="relative my-6 flex items-center justify-center">
              <div className="w-44 h-44 rounded-full relative overflow-hidden flex items-center justify-center shadow-inner">
                <div className="absolute inset-0" style={{ background: donutBg }} />
                <div className="w-28 h-28 bg-white rounded-full flex flex-col items-center justify-center z-10 shadow-xs">
                  <span className="text-xl font-extrabold text-slate-900 font-mono">
                    {totalPaperTons.toFixed(1)}
                  </span>
                  <span className="text-[10px] text-slate-400 font-semibold uppercase">Total Tons</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-around text-xs pt-3 border-t border-slate-100 font-medium">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
              <span className="text-slate-600">
                White:{' '}
                <b className="font-mono text-slate-900">
                  {requiredMaterialsSummary.paperColors[0]?.tons || 0}t ({whitePct}%)
                </b>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <span className="text-slate-600">
                Brown:{' '}
                <b className="font-mono text-slate-900">
                  {requiredMaterialsSummary.paperColors[1]?.tons || 0}t ({brownPct}%)
                </b>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span className="text-slate-600">
                Wtk:{' '}
                <b className="font-mono text-slate-900">
                  {requiredMaterialsSummary.paperColors[2]?.tons || 0}t ({wtkPct}%)
                </b>
              </span>
            </div>
          </div>
        </div>

        {/* Paper Details Table */}
        <div className="lg:col-span-6 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 mb-1">
              Paper Details
            </h2>
            <p className="text-xs text-slate-400 mb-3">Reel grammage (GM/M2) and required tons</p>

            {requiredMaterialsSummary.paperDetails.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No paper requirements recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                      <th className="pb-2">COLOR</th>
                      <th className="pb-2 text-center">GM/M2</th>
                      <th className="pb-2 text-right">WEIGHT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {requiredMaterialsSummary.paperDetails.map((p, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2.5 font-bold text-slate-900 flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              p.color === 'White'
                                ? 'bg-blue-600'
                                : p.color === 'Brown'
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                            }`}
                          />
                          {p.color}
                        </td>
                        <td className="py-2.5 text-center font-mono font-bold text-slate-700">
                          {p.gsm}
                        </td>
                        <td className="py-2.5 text-right font-mono font-bold text-slate-900">
                          {p.weight}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-400">
            Reel sizes calibrated to automatic flat &amp; twist bag feed
          </div>
        </div>
      </div>

      {/* Detailed Orders Table */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900">Detailed Orders</h2>
              <span className="text-xs text-slate-500 font-mono">
                Showing {filteredOrders.length} records
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Reel specifications, paper width and boundel calculations
            </p>
          </div>

          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-700 border border-emerald-300 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export Excel</span>
          </button>
        </div>

        <div className="overflow-x-auto mt-4">
          {filteredOrders.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No active orders matching your selected material filter.
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <th className="pb-3">CUSTOMER</th>
                  <th className="pb-3">JOB ORDER</th>
                  <th className="pb-3">PRODUCT DESCRIPTION</th>
                  <th className="pb-3 text-right">ORDER QTY</th>
                  <th className="pb-3 text-right">QTY PRODUCED</th>
                  <th className="pb-3 text-right">REMAINING QTY</th>
                  <th className="pb-3 text-center">PAPER WIDTH</th>
                  <th className="pb-3 text-center">BOUNDEL</th>
                  <th className="pb-3 text-center">ADJUSTED PAPER WIDTH</th>
                  <th className="pb-3 text-center">PAPER COLOR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredOrders.map((order) => (
                  <tr
                    key={order.id}
                    onClick={() => onSelectOrder(order)}
                    className="hover:bg-blue-50/60 transition-colors cursor-pointer group"
                  >
                    <td className="py-3 font-semibold text-slate-900 max-w-[160px] truncate">
                      {order.customer}
                    </td>
                    <td className="py-3 font-mono font-bold text-blue-600 group-hover:text-blue-700">
                      {order.id}
                    </td>
                    <td className="py-3 text-slate-700 max-w-[220px] truncate">
                      {order.productDescription}
                    </td>
                    <td className="py-3 text-right font-mono font-bold text-slate-800">
                      {order.orderQty >= 1000 ? `${(order.orderQty / 1000).toFixed(0)}K` : order.orderQty}
                    </td>
                    <td className="py-3 text-right font-mono text-emerald-600">
                      {order.producedQty}
                    </td>
                    <td className="py-3 text-right font-mono font-bold text-slate-900">
                      {order.remainingQty >= 1000 ? `${(order.remainingQty / 1000).toFixed(0)}K` : order.remainingQty}
                    </td>
                    <td className="py-3 text-center font-mono font-bold text-slate-700">
                      {order.paperWidth}
                    </td>
                    <td className="py-3 text-center font-mono text-slate-500">
                      {order.boundel}
                    </td>
                    <td className="py-3 text-center font-mono font-bold text-slate-700">
                      {order.adjustedPaperWidth}
                    </td>
                    <td className="py-3 text-center">
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full font-semibold border ${
                          order.paperColor === 'White'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {order.paperColor}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
