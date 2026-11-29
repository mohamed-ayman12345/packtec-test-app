import React from 'react';
import { PackedPlanResult } from './types';
import { Printer, X, Download, QrCode, CheckCircle2, ShieldCheck, Box } from 'lucide-react';
import { PackTecLogo } from '../common/PackTecLogo';

interface PrintableManifestModalProps {
  plan: PackedPlanResult;
  onClose: () => void;
}

export const PrintableManifestModal: React.FC<PrintableManifestModalProps> = ({ plan, onClose }) => {
  const { container, totalPlaced, totalVolCbm, utilizationPct, totalWeightKg, totalWalls, placedBoxes, skuSummary, cog, financials } = plan;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white text-slate-900 rounded-3xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Top Control Bar (Non-printable) */}
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0 print:hidden">
          <div className="flex items-center gap-3">
            <Printer className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-bold">Printable Container Loading Manifest</h2>
              <p className="text-xs text-slate-400">Warehouse worker sequential load sheet & barcode tags</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save as PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div id="printable-manifest" className="p-8 sm:p-10 space-y-6 overflow-y-auto flex-1 font-sans">
          {/* Header Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b-2 border-slate-900">
            <div className="flex items-center gap-3">
              <PackTecLogo size="md" />
              <div className="border-l-2 border-slate-300 pl-3">
                <h1 className="text-xl font-black tracking-tight text-slate-900 uppercase">
                  Container Loading Manifest
                </h1>
                <p className="text-xs text-slate-500 font-mono">
                  Ref: PT-MANIFEST-{Math.floor(100000 + Math.random() * 900000)} · {new Date().toLocaleDateString()}
                </p>
              </div>
            </div>

            <div className="text-right">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Equipment Spec</span>
              <span className="text-base font-black text-slate-900">{container.name}</span>
              <div className="text-xs text-slate-500 font-mono">
                {container.L} × {container.W} × {container.H} cm ({container.cbm} CBM)
              </div>
            </div>
          </div>

          {/* Key Loading Metrics Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Cartons</span>
              <div className="text-xl font-black font-mono text-slate-900 mt-0.5">{totalPlaced.toLocaleString()}</div>
              <span className="text-[10px] text-slate-500 font-medium">{totalWalls} Loading Walls</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Volume Utilized</span>
              <div className="text-xl font-black font-mono text-emerald-700 mt-0.5">{totalVolCbm} CBM</div>
              <span className="text-[10px] font-bold text-emerald-600">{utilizationPct}% Full</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Gross Payload</span>
              <div className="text-xl font-black font-mono text-slate-900 mt-0.5">{totalWeightKg.toLocaleString()} kg</div>
              <span className="text-[10px] text-slate-500">Max: {container.maxKg.toLocaleString()} kg</span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Balance & CoG</span>
              <div className="text-sm font-black text-slate-900 mt-1 flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>{cog.lrStatus === 'balanced' ? 'L/R Balanced' : 'Weight Offset'}</span>
              </div>
              <span className="text-[10px] font-mono text-slate-500">
                Drive: {cog.kingpinKg}kg · Trailer: {cog.tandemAxleKg}kg
              </span>
            </div>
          </div>

          {/* Loaded SKUs Manifest Table */}
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 mb-2.5 flex items-center gap-1.5">
              <Box className="w-4 h-4 text-slate-700" />
              <span>SKU Manifest & Packaging Breakdown</span>
            </h3>
            <table className="w-full text-xs text-left border border-slate-200 rounded-xl overflow-hidden">
              <thead className="bg-slate-100 font-bold text-slate-600 uppercase text-[10px]">
                <tr>
                  <th className="p-2.5">SKU ID</th>
                  <th className="p-2.5">Product Name</th>
                  <th className="p-2.5 text-center">Loaded / Total</th>
                  <th className="p-2.5 text-center">Volume (CBM)</th>
                  <th className="p-2.5 text-right">Net Weight</th>
                  <th className="p-2.5 text-right">Freight Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {skuSummary.map((sku) => (
                  <tr key={sku.skuId} className="hover:bg-slate-50/50">
                    <td className="p-2.5 font-mono font-bold text-blue-700">{sku.skuId}</td>
                    <td className="p-2.5 font-semibold text-slate-800">{sku.name}</td>
                    <td className="p-2.5 text-center font-mono font-bold">
                      {sku.loaded} / {sku.total}
                    </td>
                    <td className="p-2.5 text-center font-mono">{sku.volCbm} CBM</td>
                    <td className="p-2.5 text-right font-mono font-semibold">{sku.weightKg} kg</td>
                    <td className="p-2.5 text-right font-mono text-emerald-700 font-bold">
                      ${sku.allocatedFreightCost}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Sequential Wall Loading Checklist with Barcodes */}
          <div>
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 mb-2.5">
              Sequential Wall Loading Checklist (Back $\to$ Door)
            </h3>
            <div className="space-y-2.5">
              {Array.from({ length: totalWalls }).map((_, wIdx) => {
                const wallCartons = placedBoxes.filter((b) => b.wall === wIdx);
                const wallDepth = wallCartons.length > 0 ? wallCartons[0].bw : 0;
                const barcodeStr = `PT-CONT-${container.id.toUpperCase()}-W${wIdx + 1}-${wallCartons.length}CTN`;

                return (
                  <div
                    key={wIdx}
                    className="p-3 bg-white rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-slate-900 text-white font-mono font-black flex items-center justify-center text-xs">
                        {wIdx + 1}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          Wall {wIdx + 1} · Depth: {wallDepth} cm · {wallCartons.length} Cartons
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {Array.from(new Set(wallCartons.map((b) => `${wallCartons.filter(x => x.name === b.name).length}× ${b.name}`))).join(' · ')}
                        </div>
                      </div>
                    </div>

                    {/* Barcode Tag */}
                    <div className="flex items-center gap-3 self-end sm:self-auto">
                      <div className="text-right">
                        <div className="font-mono text-[9px] text-slate-500 uppercase">{barcodeStr}</div>
                        {/* CSS Code-128 styled barcode visual */}
                        <div className="inline-flex h-6 items-center gap-0.5 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 mt-0.5">
                          {barcodeStr.split('').map((char, cIdx) => (
                            <span
                              key={cIdx}
                              className={`h-full inline-block ${
                                char.charCodeAt(0) % 2 === 0 ? 'w-1 bg-slate-950' : 'w-0.5 bg-slate-800'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      {/* Checkbox for warehouse team */}
                      <div className="w-6 h-6 border-2 border-slate-400 rounded-md flex items-center justify-center text-slate-300 font-bold">
                        [ ]
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Signatures & Quality Approvals Footer */}
          <div className="pt-6 border-t-2 border-slate-200 grid grid-cols-3 gap-6 text-xs text-slate-600">
            <div>
              <span className="font-bold text-slate-900 block mb-4">Warehouse Supervisor:</span>
              <div className="border-b border-slate-300 pb-1 font-mono text-[11px]">Signature: __________________</div>
            </div>
            <div>
              <span className="font-bold text-slate-900 block mb-4">Container Inspection QC:</span>
              <div className="border-b border-slate-300 pb-1 font-mono text-[11px]">Signature: __________________</div>
            </div>
            <div>
              <span className="font-bold text-slate-900 block mb-4">Export Driver / Carrier:</span>
              <div className="border-b border-slate-300 pb-1 font-mono text-[11px]">Seal No: ____________________</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
