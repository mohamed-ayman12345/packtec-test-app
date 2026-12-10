import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Factory,
  PackageCheck,
  Plus,
  Printer,
  Truck,
} from 'lucide-react';
import { useErpData } from '../../contexts/ErpDataContext';
import {
  approveProductionQc,
  consumeOrReturnWip,
  dispatchFinishedGoods,
  makeDocNumber,
  receiveProduction,
} from '../../services/inventoryEngine';
import { resolveOrderJobNumber } from '../../services/jobOrderService';
import {
  FinishedGoodsDeliveryRecord,
  ProductionReceiptRecord,
  WIP_STAGES,
  WipStage,
} from '../../types/warehouse';
import { hasWarehousePermission } from '../../utils/rbac';
import { formatQty } from '../../utils/uom';
import { PrintableWmsDoc } from './OperationsTabs';

interface WipFinishedGoodsTabProps {
  onPrintDocument: (doc: PrintableWmsDoc) => void;
}

export const WipFinishedGoodsTab: React.FC<WipFinishedGoodsTabProps> = ({ onPrintDocument }) => {
  const {
    warehouses,
    warehouseItems,
    wipInventory,
    productionReceipts,
    finishedGoodsDeliveries,
    planningJobs,
    csOrders,
    qualityHolds,
    qualityReleases,
    qualitySettings,
    engineActor,
  } = useErpData();

  const canManageFg = hasWarehousePermission(engineActor.permissions, 'manage_finished_goods');

  const [subTab, setSubTab] = useState<'wip' | 'fg_receipts' | 'deliveries'>('wip');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Production Receipt Form State
  const [showProdForm, setShowProdForm] = useState(false);
  const [prodMoId, setProdMoId] = useState('');
  const [prodWhId, setProdWhId] = useState('');
  const [prodItemId, setProdItemId] = useState('');
  const [prodProducedQty, setProdProducedQty] = useState(0);
  const [prodAcceptedQty, setProdAcceptedQty] = useState(0);
  const [prodRejectedQty, setProdRejectedQty] = useState(0);
  const [prodBagsPerCarton, setProdBagsPerCarton] = useState(500);
  const [prodCartonsPerPallet, setProdCartonsPerPallet] = useState(24);
  const [prodQcStatus, setProdQcStatus] = useState<'Approved' | 'Quality Hold' | 'Pending QC'>('Approved');

  // Delivery / Dispatch Form State
  const [showDelForm, setShowDelForm] = useState(false);
  const [delSoId, setDelSoId] = useState('');
  const [delWhId, setDelWhId] = useState('');
  const [delItemId, setDelItemId] = useState('');
  const [delQty, setDelQty] = useState(0);
  const [delVehicle, setDelVehicle] = useState('');

  const fgItems = useMemo(
    () => warehouseItems.filter((i) => i.category === 'Finished Goods' || i.baseUnit === 'PCS' || i.baseUnit === 'CARTON'),
    [warehouseItems]
  );

  const handleCreateProdReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const wh = warehouses.find((w) => w.id === (prodWhId || warehouses[0]?.id));
      const item = warehouseItems.find((i) => i.id === prodItemId);
      if (!wh || !item) throw new Error('Select FG warehouse and Finished Goods item from Item Master.');
      const job = planningJobs.find((j) => j.id === prodMoId);
      const so = csOrders.find((c) => c.id === prodMoId || c.id === job?.csOrderId || c.id === job?.salesOrderId);
      const canonicalJobNo = resolveOrderJobNumber(job, so) || prodMoId;
      const cartons = prodBagsPerCarton > 0 ? Math.ceil(prodAcceptedQty / prodBagsPerCarton) : 0;
      const pallets = prodCartonsPerPallet > 0 ? Math.ceil(cartons / prodCartonsPerPallet) : 0;

      const rec: ProductionReceiptRecord = {
        id: `PREC-${Date.now()}`,
        orgId: 'packtec',
        receiptNumber: makeDocNumber('FG'),
        jobOrderNumber: canonicalJobNo,
        manufacturingOrderId: prodMoId,
        salesOrderId: so?.id || prodMoId,
        customer: job?.customer || so?.client || '-',
        itemId: item.id,
        itemCode: item.itemCode,
        itemName: item.name,
        warehouseId: wh.id,
        warehouseName: wh.name,
        producedQty: prodProducedQty,
        acceptedQty: prodAcceptedQty,
        rejectedQty: prodRejectedQty,
        unit: item.baseUnit,
        bagsPerCarton: prodBagsPerCarton,
        cartonsGenerated: cartons,
        palletNumber: makeDocNumber('PLT'),
        qtyPerPallet: prodCartonsPerPallet,
        palletsGenerated: pallets,
        qcStatus: prodQcStatus,
        isPartialReceipt: job ? prodAcceptedQty < job.qtyBags : false,
        machineName: job?.convertingMachine || job?.machine,
        receiptDate: new Date().toISOString().split('T')[0],
        createdBy: engineActor.name,
        createdAtMs: Date.now(),
      };
      await receiveProduction({ actor: engineActor, receipt: rec, item, warehouse: wh });
      setShowProdForm(false);
      setFeedback({ type: 'ok', msg: `Production Receipt ${rec.receiptNumber} recorded (${rec.qcStatus}).` });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message });
    }
  };

  const handleCreateDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const wh = warehouses.find((w) => w.id === (delWhId || warehouses[0]?.id));
      const item = warehouseItems.find((i) => i.id === delItemId);
      if (!wh || !item) throw new Error('Select FG warehouse and Finished Goods item.');
      const so = csOrders.find((c) => c.id === delSoId);
      const job = planningJobs.find((j) => j.id === delSoId || j.salesOrderId === delSoId || j.csOrderId === delSoId);
      const canonicalJobNo = resolveOrderJobNumber(so, job) || delSoId;

      const del: FinishedGoodsDeliveryRecord = {
        id: `DEL-${Date.now()}`,
        orgId: 'packtec',
        deliveryNumber: makeDocNumber('DN'),
        jobOrderNumber: canonicalJobNo,
        salesOrderId: delSoId,
        manufacturingOrderId: job?.id,
        customer: so?.client || job?.customer || 'Customer',
        itemId: item.id,
        itemCode: item.itemCode,
        itemName: item.name,
        warehouseId: wh.id,
        warehouseName: wh.name,
        reservedQty: delQty,
        dispatchedQty: 0,
        deliveredQty: 0,
        unit: item.baseUnit,
        vehicleOrContainer: delVehicle.trim() || undefined,
        status: 'Reserved',
        deliveryDate: new Date().toISOString().split('T')[0],
        createdBy: engineActor.name,
        createdAtMs: Date.now(),
      };
      await dispatchFinishedGoods({
        actor: engineActor,
        delivery: del,
        action: 'create_reservation',
        item,
        warehouse: wh,
        qualityHolds,
      });
      setShowDelForm(false);
      setFeedback({ type: 'ok', msg: `Delivery ${del.deliveryNumber} reserved against Finished Goods inventory.` });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message });
    }
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.msg}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline ml-3">
            Dismiss
          </button>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab('wip')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 ${
              subTab === 'wip' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <Factory className="w-3.5 h-3.5" />
            WIP Stage Tracking ({wipInventory.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('fg_receipts')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 ${
              subTab === 'fg_receipts' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <PackageCheck className="w-3.5 h-3.5" />
            FG Production Receipts ({productionReceipts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('deliveries')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 ${
              subTab === 'deliveries' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            FG Reservations & Deliveries ({finishedGoodsDeliveries.length})
          </button>
        </div>

        {canManageFg && subTab === 'fg_receipts' && (
          <button
            type="button"
            onClick={() => {
              setProdWhId(warehouses[0]?.id || '');
              setProdItemId(fgItems[0]?.id || warehouseItems[0]?.id || '');
              setShowProdForm(!showProdForm);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Receive Production Output
          </button>
        )}

        {canManageFg && subTab === 'deliveries' && (
          <button
            type="button"
            onClick={() => {
              setDelWhId(warehouses[0]?.id || '');
              setDelItemId(fgItems[0]?.id || warehouseItems[0]?.id || '');
              setShowDelForm(!showDelForm);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Reserve & Create Delivery
          </button>
        )}
      </div>

      {/* 1. WIP INVENTORY */}
      {subTab === 'wip' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">WIP #</th>
                  <th className="text-left px-3 py-2 font-semibold">MO / SO</th>
                  <th className="text-left px-3 py-2 font-semibold">Material / Reel</th>
                  <th className="text-left px-3 py-2 font-semibold">Current Stage</th>
                  <th className="text-right px-3 py-2 font-semibold">WIP Qty</th>
                  <th className="text-right px-3 py-2 font-semibold">Waste</th>
                  <th className="text-left px-3 py-2 font-semibold">Machine & Operator</th>
                  {canManageFg && <th className="text-right px-3 py-2 font-semibold">Move Stage</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {wipInventory.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                      No active WIP lots. Issuing materials to a Manufacturing Order automatically opens traceable WIP records.
                    </td>
                  </tr>
                ) : (
                  wipInventory
                    .slice()
                    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
                    .map((w) => (
                      <tr key={w.id}>
                        <td className="px-3 py-2 font-mono font-bold">{w.wipNumber}</td>
                        <td className="px-3 py-2 font-mono">{w.manufacturingOrderId}</td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900">{w.itemName}</div>
                          {w.reelNumber && <div className="text-[10px] font-mono text-slate-500">Reel: {w.reelNumber}</div>}
                        </td>
                        <td className="px-3 py-2">
                          <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-semibold">
                            {w.stage}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                          {formatQty(w.quantity, w.unit)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-rose-600">
                          {formatQty(w.wasteQty || 0, w.unit)}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {w.machineName || '-'} · {w.operatorName}
                        </td>
                        {canManageFg && (
                          <td className="px-3 py-2 text-right">
                            <select
                              value={w.stage}
                              onChange={async (e) => {
                                try {
                                  await consumeOrReturnWip({
                                    actor: engineActor,
                                    wip: w,
                                    nextStage: e.target.value as WipStage,
                                  });
                                  setFeedback({ type: 'ok', msg: `${w.wipNumber} moved to ${e.target.value}.` });
                                } catch (err: any) {
                                  setFeedback({ type: 'err', msg: err?.message });
                                }
                              }}
                              className="px-2 py-1 text-[11px] border border-slate-200 rounded bg-white"
                            >
                              {WIP_STAGES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                        )}
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. FINISHED GOODS PRODUCTION RECEIPTS */}
      {subTab === 'fg_receipts' && (
        <div className="space-y-4">
          {showProdForm && (
            <form onSubmit={handleCreateProdReceipt} className="bg-white border border-emerald-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Manufacturing Order *</label>
                <select
                  required
                  value={prodMoId}
                  onChange={(e) => setProdMoId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">-- Select MO --</option>
                  {planningJobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.id} — {j.customer}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">FG Warehouse *</label>
                <select
                  required
                  value={prodWhId}
                  onChange={(e) => setProdWhId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">FG Item *</label>
                <select
                  required
                  value={prodItemId}
                  onChange={(e) => setProdItemId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {warehouseItems.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.itemCode} — {it.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">QC Status</label>
                <select
                  value={prodQcStatus}
                  onChange={(e) => setProdQcStatus(e.target.value as any)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="Approved">Approved (Available Immediately)</option>
                  <option value="Quality Hold">Quality Hold (Requires QC Release)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Produced Qty</label>
                <input
                  type="number"
                  min={0}
                  value={prodProducedQty}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setProdProducedQty(v);
                    setProdAcceptedQty(Math.max(0, v - prodRejectedQty));
                  }}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Accepted Qty</label>
                <input
                  type="number"
                  min={0}
                  value={prodAcceptedQty}
                  onChange={(e) => setProdAcceptedQty(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Rejected Qty</label>
                <input
                  type="number"
                  min={0}
                  value={prodRejectedQty}
                  onChange={(e) => setProdRejectedQty(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="flex items-end gap-2">
                <button type="submit" className="w-full px-3 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-lg">
                  Post FG Receipt
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Receipt #</th>
                  <th className="text-left px-3 py-2 font-semibold">MO / SO</th>
                  <th className="text-left px-3 py-2 font-semibold">FG Item</th>
                  <th className="text-right px-3 py-2 font-semibold">Produced</th>
                  <th className="text-right px-3 py-2 font-semibold">Accepted</th>
                  <th className="text-right px-3 py-2 font-semibold">Rejected</th>
                  <th className="text-right px-3 py-2 font-semibold">Cartons / Pallets</th>
                  <th className="text-left px-3 py-2 font-semibold">QC Status</th>
                  <th className="text-right px-3 py-2 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {productionReceipts.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                      No Finished Goods Production Receipts posted yet.
                    </td>
                  </tr>
                ) : (
                  productionReceipts.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2 font-mono font-bold">{p.receiptNumber}</td>
                      <td className="px-3 py-2 font-mono">{p.manufacturingOrderId}</td>
                      <td className="px-3 py-2">{p.itemName}</td>
                      <td className="px-3 py-2 text-right font-mono">{p.producedQty.toLocaleString()}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">{p.acceptedQty.toLocaleString()}</td>
                      <td className="px-3 py-2 text-right font-mono text-rose-600">{p.rejectedQty.toLocaleString()}</td>
                      <td className="px-3 py-2 text-right font-mono">{p.cartonsGenerated || 0} ctn / {p.palletsGenerated || 0} plt</td>
                      <td className="px-3 py-2">{p.qcStatus}</td>
                      <td className="px-3 py-2 text-right">
                        {p.qcStatus !== 'Approved' && canManageFg && (
                          <button
                            type="button"
                            onClick={async () => {
                              const item = warehouseItems.find((i) => i.id === p.itemId);
                              if (!item) return;
                              await approveProductionQc({ actor: engineActor, receipt: p, item });
                              setFeedback({ type: 'ok', msg: `Released QC hold on ${p.receiptNumber}.` });
                            }}
                            className="text-emerald-700 font-semibold hover:underline"
                          >
                            Approve QC
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. DELIVERIES & DISPATCH */}
      {subTab === 'deliveries' && (
        <div className="space-y-4">
          {showDelForm && (
            <form onSubmit={handleCreateDelivery} className="bg-white border border-indigo-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Sales Order *</label>
                <select
                  required
                  value={delSoId}
                  onChange={(e) => setDelSoId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">-- Select SO --</option>
                  {csOrders.filter((c) => !c.isCancelled).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} — {c.client}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Warehouse *</label>
                <select
                  required
                  value={delWhId}
                  onChange={(e) => setDelWhId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">FG Item *</label>
                <select
                  required
                  value={delItemId}
                  onChange={(e) => setDelItemId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {warehouseItems.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.itemCode} — {it.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Reserve Qty</label>
                <input
                  type="number"
                  min={1}
                  value={delQty}
                  onChange={(e) => setDelQty(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="flex items-end gap-2">
                <input
                  value={delVehicle}
                  onChange={(e) => setDelVehicle(e.target.value)}
                  placeholder="Truck / Container"
                  className="w-1/2 px-2 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
                <button type="submit" className="w-1/2 px-3 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg">
                  Reserve FG
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Delivery #</th>
                  <th className="text-left px-3 py-2 font-semibold">Sales Order</th>
                  <th className="text-left px-3 py-2 font-semibold">Customer</th>
                  <th className="text-left px-3 py-2 font-semibold">FG Item</th>
                  <th className="text-right px-3 py-2 font-semibold">Reserved</th>
                  <th className="text-right px-3 py-2 font-semibold">Dispatched</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                  <th className="text-right px-3 py-2 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {finishedGoodsDeliveries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No Finished Goods Deliveries created yet.
                    </td>
                  </tr>
                ) : (
                  finishedGoodsDeliveries.map((d) => (
                    <tr key={d.id}>
                      <td className="px-3 py-2 font-mono font-bold">{d.deliveryNumber}</td>
                      <td className="px-3 py-2 font-mono">{d.salesOrderId}</td>
                      <td className="px-3 py-2">{d.customer}</td>
                      <td className="px-3 py-2">{d.itemName}</td>
                      <td className="px-3 py-2 text-right font-mono">{d.reservedQty.toLocaleString()}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">{d.dispatchedQty.toLocaleString()}</td>
                      <td className="px-3 py-2">{d.status}</td>
                      <td className="px-3 py-2 text-right space-x-2 whitespace-nowrap">
                        {(d.status === 'Reserved' || d.status === 'Partially Dispatched') && canManageFg && (
                          <button
                            type="button"
                            onClick={async () => {
                              setFeedback(null);
                              try {
                                const item = warehouseItems.find((i) => i.id === d.itemId);
                                const wh = warehouses.find((w) => w.id === d.warehouseId);
                                if (!item || !wh) return;
                                await dispatchFinishedGoods({
                                  actor: engineActor,
                                  delivery: d,
                                  action: 'dispatch',
                                  dispatchQtyNow: Math.max(0, d.reservedQty - d.dispatchedQty),
                                  item,
                                  warehouse: wh,
                                  qualityHolds,
                                  qualityReleases,
                                  requireQualityRelease: qualitySettings.requireQualityReleaseBeforeShipping,
                                  existingDeliveries: finishedGoodsDeliveries,
                                });
                                setFeedback({ type: 'ok', msg: `Dispatched ${d.deliveryNumber}.` });
                              } catch (err: any) {
                                setFeedback({ type: 'err', msg: err?.message || 'Dispatch blocked by quality or stock gate.' });
                              }
                            }}
                            className="text-indigo-700 font-semibold hover:underline"
                          >
                            Dispatch Goods
                          </button>
                        )}
                        {d.status === 'Dispatched' && canManageFg && (
                          <button
                            type="button"
                            onClick={async () => {
                              setFeedback(null);
                              try {
                                const item = warehouseItems.find((i) => i.id === d.itemId);
                                const wh = warehouses.find((w) => w.id === d.warehouseId);
                                if (!item || !wh) return;
                                await dispatchFinishedGoods({
                                  actor: engineActor,
                                  delivery: d,
                                  action: 'mark_delivered',
                                  item,
                                  warehouse: wh,
                                });
                                setFeedback({ type: 'ok', msg: `Marked ${d.deliveryNumber} Delivered.` });
                              } catch (err: any) {
                                setFeedback({ type: 'err', msg: err?.message || 'Failed to mark delivered.' });
                              }
                            }}
                            className="text-emerald-700 font-semibold hover:underline"
                          >
                            Mark Delivered
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onPrintDocument({
                              title: 'DELIVERY NOTE',
                              docNumber: d.deliveryNumber,
                              date: d.deliveryDate,
                              subtitle: `Customer: ${d.customer} · Sales Order: ${d.salesOrderId}`,
                              meta: [
                                { label: 'Warehouse', value: d.warehouseName || d.warehouseId },
                                { label: 'Vehicle/Container', value: d.vehicleOrContainer || '-' },
                                { label: 'Status', value: d.status },
                                { label: 'Dispatched By', value: d.dispatchedBy || '-' },
                              ],
                              columns: ['Item Code', 'Item Name', 'Reserved', 'Dispatched', 'Delivered', 'Unit'],
                              rows: [[d.itemCode, d.itemName, d.reservedQty, d.dispatchedQty, d.deliveredQty, d.unit]],
                            })
                          }
                          className="text-slate-600 hover:text-slate-900"
                        >
                          <Printer className="w-3.5 h-3.5 inline" /> Print
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
