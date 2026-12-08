import React, { useMemo, useState } from 'react';
import { Eye, Layers, Printer, Scissors, Search } from 'lucide-react';
import { useErpData } from '../../contexts/ErpDataContext';
import { splitPaperReel } from '../../services/inventoryEngine';
import { PaperReelRecord, PaperReelStatus } from '../../types/warehouse';
import { hasWarehousePermission } from '../../utils/rbac';
import { PrintableWmsDoc } from './OperationsTabs';

interface PaperReelsTabProps {
  onPrintDocument: (doc: PrintableWmsDoc) => void;
}

export const PaperReelsTab: React.FC<PaperReelsTabProps> = ({ onPrintDocument }) => {
  const { paperReels, warehouses, engineActor } = useErpData();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [whFilter, setWhFilter] = useState<string>('ALL');
  const [selectedReel, setSelectedReel] = useState<PaperReelRecord | null>(null);
  const [splitTarget, setSplitTarget] = useState<PaperReelRecord | null>(null);
  const [splitKg, setSplitKg] = useState<number>(0);
  const [splitNewNumber, setSplitNewNumber] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return paperReels
      .filter((r) => {
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        if (whFilter !== 'ALL' && r.warehouseId !== whFilter) return false;
        if (q) {
          const hay = `${r.reelNumber} ${r.barcode} ${r.itemCode} ${r.itemName} ${r.paperType} ${r.gsm} ${r.widthCm} ${r.supplier} ${r.batchNumber}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  }, [paperReels, statusFilter, whFilter, search]);

  const totalOrig = filtered.reduce((a, r) => a + (r.originalWeightKg || 0), 0);
  const totalRem = filtered.reduce((a, r) => a + (r.remainingWeightKg || 0), 0);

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

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-600" />
            Paper Reel Registry & Traceability ({filtered.length} Reels)
          </h2>
          <p className="text-xs text-slate-500">
            Partial consumption deducts weight under the SAME Reel ID. Remaining: {totalRem.toLocaleString()} kg / Original: {totalOrig.toLocaleString()} kg.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Reel ID, barcode, GSM, width..."
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <select
            value={whFilter}
            onChange={(e) => setWhFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Warehouses</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.code} — {w.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Statuses</option>
            {(['Available', 'Reserved', 'Partially Consumed', 'Consumed', 'Damaged', 'Quarantined'] as PaperReelStatus[]).map(
              (s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              )
            )}
          </select>
        </div>
      </div>

      {/* Authorized Reel Split Modal */}
      {splitTarget && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-wrap items-end gap-3">
          <div>
            <div className="text-xs font-bold text-amber-900">Authorized Reel Split — Parent: {splitTarget.reelNumber}</div>
            <div className="text-[11px] text-amber-800">Available Unreserved Weight: {splitTarget.remainingWeightKg - (splitTarget.reservedWeightKg || 0)} kg</div>
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-slate-600">Child Reel Weight (kg)</label>
            <input
              type="number"
              min={1}
              value={splitKg}
              onChange={(e) => setSplitKg(Number(e.target.value))}
              className="w-32 px-2.5 py-1.5 text-xs border border-amber-300 rounded bg-white font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-slate-600">New Child Reel ID</label>
            <input
              value={splitNewNumber}
              onChange={(e) => setSplitNewNumber(e.target.value)}
              placeholder={`${splitTarget.reelNumber}-S1`}
              className="w-40 px-2.5 py-1.5 text-xs border border-amber-300 rounded bg-white font-mono"
            />
          </div>
          <button
            type="button"
            onClick={async () => {
              try {
                await splitPaperReel({
                  actor: engineActor,
                  parentReel: splitTarget,
                  childWeightKg: splitKg,
                  newReelNumber: splitNewNumber.trim() || `${splitTarget.reelNumber}-S1`,
                });
                setSplitTarget(null);
                setFeedback({ type: 'ok', msg: `Split reel created cleanly.` });
              } catch (err: any) {
                setFeedback({ type: 'err', msg: err?.message });
              }
            }}
            className="px-3.5 py-1.5 bg-amber-600 text-white text-xs font-semibold rounded-lg"
          >
            Confirm Split
          </button>
          <button type="button" onClick={() => setSplitTarget(null)} className="text-xs text-slate-600 underline pb-1.5">
            Cancel
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto max-h-[540px]">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Reel ID / Barcode</th>
                  <th className="text-left px-3 py-2 font-semibold">Paper Specs</th>
                  <th className="text-left px-3 py-2 font-semibold">Warehouse</th>
                  <th className="text-right px-3 py-2 font-semibold">Original Kg</th>
                  <th className="text-right px-3 py-2 font-semibold">Remaining Kg</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                  <th className="text-right px-3 py-2 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      No Paper Reels found. Receive Paper Reels via Goods Receiving.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => {
                    const pct = r.originalWeightKg > 0 ? Math.round((r.remainingWeightKg / r.originalWeightKg) * 100) : 0;
                    return (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2">
                          <div className="font-mono font-bold text-slate-900">{r.reelNumber}</div>
                          <div className="text-[10px] font-mono text-slate-400">Batch: {r.batchNumber}</div>
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-800">{r.itemName}</div>
                          <div className="text-[11px] text-slate-500">
                            {r.gsm} GSM · {r.widthCm} cm · {r.color} · {r.supplier}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-slate-700">{r.warehouseName || r.warehouseId}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{r.originalWeightKg}</td>
                        <td className="px-3 py-2 text-right">
                          <div className="font-mono tabular-nums font-bold text-slate-900">{r.remainingWeightKg} kg</div>
                          <div className="w-20 ml-auto bg-slate-200 h-1.5 rounded-full mt-1 overflow-hidden">
                            <div className="bg-emerald-500 h-full" style={{ width: `${Math.min(100, pct)}%` }} />
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-semibold ${
                              r.status === 'Available'
                                ? 'bg-emerald-100 text-emerald-800'
                                : r.status === 'Partially Consumed'
                                ? 'bg-amber-100 text-amber-800'
                                : r.status === 'Consumed'
                                ? 'bg-slate-200 text-slate-600'
                                : 'bg-indigo-100 text-indigo-800'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right space-x-2 whitespace-nowrap">
                          <button type="button" onClick={() => setSelectedReel(r)} className="text-slate-700 hover:text-slate-900">
                            <Eye className="w-3.5 h-3.5 inline" /> History
                          </button>
                          {r.remainingWeightKg > 1 &&
                            hasWarehousePermission(engineActor.permissions, 'approve_material_issue') && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSplitTarget(r);
                                  setSplitKg(Math.round(r.remainingWeightKg / 2));
                                  setSplitNewNumber(`${r.reelNumber}-S1`);
                                }}
                                className="text-amber-700 hover:underline inline-flex items-center gap-0.5"
                              >
                                <Scissors className="w-3 h-3" /> Split
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() =>
                              onPrintDocument({
                                title: 'PAPER REEL TRACEABILITY CARD',
                                docNumber: r.reelNumber,
                                date: r.receivingDate,
                                subtitle: `${r.itemName} (${r.gsm} GSM · ${r.widthCm} cm · ${r.color})`,
                                meta: [
                                  { label: 'Barcode', value: r.barcode },
                                  { label: 'Supplier', value: r.supplier },
                                  { label: 'Original Weight', value: `${r.originalWeightKg} kg` },
                                  { label: 'Remaining Weight', value: `${r.remainingWeightKg} kg` },
                                ],
                                columns: ['Timestamp', 'Tx Type', 'Delta Kg', 'Remaining Kg', 'Ref Doc', 'MO', 'User'],
                                rows: (r.movementHistory || []).map((m) => [
                                  m.timestampDisplay,
                                  m.txType,
                                  m.deltaKg,
                                  m.remainingAfterKg,
                                  m.refDocNumber,
                                  m.manufacturingOrderId || '-',
                                  m.user,
                                ]),
                              })
                            }
                            className="text-slate-500 hover:text-slate-900"
                          >
                            <Printer className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Reel Movement History Inspector */}
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h3 className="text-sm font-bold text-slate-900 mb-2">Reel Movement Traceability</h3>
          {!selectedReel ? (
            <p className="text-xs text-slate-500 py-10 text-center">Select a Paper Reel to inspect its complete weight & MO history.</p>
          ) : (
            <div className="space-y-3">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
                <div className="font-mono font-bold text-sm text-slate-900">{selectedReel.reelNumber}</div>
                <div className="text-slate-600">{selectedReel.itemName}</div>
                <div className="flex justify-between font-mono pt-1">
                  <span>Original: {selectedReel.originalWeightKg} kg</span>
                  <span className="font-bold text-emerald-700">Remaining: {selectedReel.remainingWeightKg} kg</span>
                </div>
              </div>
              <div className="space-y-2 max-h-[380px] overflow-y-auto">
                {(selectedReel.movementHistory || []).map((m) => (
                  <div key={m.id} className="border-l-2 border-emerald-500 pl-3 py-1 text-xs">
                    <div className="flex justify-between font-semibold text-slate-900">
                      <span>{m.txType}</span>
                      <span className={`font-mono ${m.deltaKg >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {m.deltaKg >= 0 ? `+${m.deltaKg}` : m.deltaKg} kg → {m.remainingAfterKg} kg
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {m.refDocNumber} {m.manufacturingOrderId ? `· MO ${m.manufacturingOrderId}` : ''} · {m.user}
                    </div>
                    <div className="text-[10px] text-slate-400">{m.timestampDisplay}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
