import React, { useState, useMemo } from 'react';
import {
  X,
  Boxes,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Sliders,
  Layers,
  ArrowRight,
  Package,
  Info,
  Check,
  Scale,
} from 'lucide-react';
import { PlanningJob, WarehouseStockItem } from '../../types';

interface CartonOptimizerModalProps {
  jobs: PlanningJob[];
  stockItems: WarehouseStockItem[];
  selectedJobId?: string;
  onClose: () => void;
  onApplyCartonSpecs: (
    jobId: string,
    specs: {
      cartonWidth: number;
      cartonLength: number;
      cartonHeight: number;
      cartonTolerance: number;
      cartonsNeeded: number;
    }
  ) => void;
}

export const CartonOptimizerModal: React.FC<CartonOptimizerModalProps> = ({
  jobs,
  stockItems,
  selectedJobId,
  onClose,
  onApplyCartonSpecs,
}) => {
  const [activeJobId, setActiveJobId] = useState<string>(
    selectedJobId || jobs[0]?.id || ''
  );

  const activeJob = useMemo(
    () => jobs.find((j) => j.id === activeJobId) || jobs[0],
    [jobs, activeJobId]
  );

  // Extract bag dimensions from description or default
  // e.g. "Twist,Bag,TOKYO ASIAN FUSION,26*12*31" => W=26, G=12, L=31
  const parsedDims = useMemo(() => {
    if (!activeJob) return { w: 26, g: 12, l: 31 };
    const match = activeJob.bagDescription.match(/(\d+(?:\.\d+)?)\*(\d+(?:\.\d+)?)\*(\d+(?:\.\d+)?)/);
    if (match) {
      return {
        w: parseFloat(match[1]),
        g: parseFloat(match[2]),
        l: parseFloat(match[3]),
      };
    }
    return { w: 26, g: 12, l: 31 };
  }, [activeJob]);

  // Bag input parameters
  const [bagWidth, setBagWidth] = useState<number>(parsedDims.w);
  const [bagGusset, setBagGusset] = useState<number>(parsedDims.g);
  const [bagLength, setBagLength] = useState<number>(parsedDims.l);
  const [bagsPerBundle, setBagsPerBundle] = useState<number>(50);
  const [targetBagsPerCarton, setTargetBagsPerCarton] = useState<number>(500);
  const [paperGsm, setPaperGsm] = useState<number>(80);

  // Requirement 4: Carton Size Tolerance (coordinated with Eng. Asmaa)
  const [toleranceCm, setToleranceCm] = useState<number>(1.5); // ±1.5 cm tolerance

  // Requirement 4: Automatic Carton Dimension Calculation (Eng. Ahmed Mohsen formula)
  // Calculates ideal carton dimensions based on bundle size and orientation
  const calculation = useMemo(() => {
    const bundlesPerBox = Math.max(1, Math.round(targetBagsPerCarton / bagsPerBundle));
    // Bundle compressed thickness in cm: approx (gsm / 1000) * bags * 1.8 fold factor
    const bundleThicknessCm = Math.max(3.5, ((paperGsm / 1000) * bagsPerBundle * 1.7));

    // Stacking pattern: 2 bundles per layer, N layers
    const bundlesPerLayer = 2;
    const layers = Math.ceil(bundlesPerBox / bundlesPerLayer);

    // Calculated dimensions:
    // Length: Bag Length + 2.0 cm clearance
    // Width: (Bag Width + 1.5 cm)
    // Height: (layers * bundleThicknessCm) + 2.0 cm buffer
    const idealLength = Math.round((bagLength + 2.5) * 10) / 10;
    const idealWidth = Math.round((bagWidth * 1.5 + 2.0) * 10) / 10;
    const idealHeight = Math.round((layers * bundleThicknessCm + 2.5) * 10) / 10;

    // Weight estimate: bag weight in grams * bagsPerCarton
    const bagAreaM2 = ((bagWidth * 2 + bagGusset * 2 + 2) / 100) * ((bagLength + 2) / 100);
    const bagWeightGrams = bagAreaM2 * paperGsm;
    const grossWeightKg = Math.round(((bagWeightGrams * targetBagsPerCarton) / 1000 + 0.6) * 10) / 10;

    const totalCartonsNeeded = activeJob ? Math.ceil(activeJob.qtyBags / targetBagsPerCarton) : 100;

    return {
      bundlesPerBox,
      layers,
      idealLength,
      idealWidth,
      idealHeight,
      grossWeightKg,
      totalCartonsNeeded,
    };
  }, [bagWidth, bagGusset, bagLength, bagsPerBundle, targetBagsPerCarton, paperGsm, activeJob]);

  // Find matching warehouse cartons within acceptable tolerance (Requirement 4)
  const cartonStockList = useMemo(() => {
    return stockItems.filter((i) => i.category === 'Cartons');
  }, [stockItems]);

  const matchesWithStock = useMemo(() => {
    return cartonStockList.map((c) => {
      const cDims = c.dimensions || { length: 55, width: 40, height: 30 };
      const cL = cDims.length || 55;
      const cW = cDims.width || 40;
      const cH = cDims.height || 30;

      const diffL = Math.abs(cL - calculation.idealLength);
      const diffW = Math.abs(cW - calculation.idealWidth);
      const diffH = Math.abs(cH - calculation.idealHeight);

      // Fits within tolerance if all dimensions are within ±toleranceCm
      const fitsTolerance =
        diffL <= toleranceCm && diffW <= toleranceCm && diffH <= toleranceCm;

      const totalDiff = diffL + diffW + diffH;

      return {
        ...c,
        cL,
        cW,
        cH,
        diffL,
        diffW,
        diffH,
        fitsTolerance,
        totalDiff,
      };
    }).sort((a, b) => a.totalDiff - b.totalDiff);
  }, [cartonStockList, calculation, toleranceCm]);

  // Select recommended carton
  const [selectedStockCartonId, setSelectedStockCartonId] = useState<string>(
    matchesWithStock[0]?.id || ''
  );

  const chosenCarton = matchesWithStock.find((m) => m.id === selectedStockCartonId) || matchesWithStock[0];

  const handleApply = () => {
    if (!activeJob) return;

    onApplyCartonSpecs(activeJob.id, {
      cartonWidth: chosenCarton ? chosenCarton.cW : calculation.idealWidth,
      cartonLength: chosenCarton ? chosenCarton.cL : calculation.idealLength,
      cartonHeight: chosenCarton ? chosenCarton.cH : calculation.idealHeight,
      cartonTolerance: toleranceCm,
      cartonsNeeded: calculation.totalCartonsNeeded,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-300">
              <Boxes className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                  Carton Management &amp; Optimization Engine
                </h2>
                <span className="bg-amber-400 text-slate-950 font-black text-[10px] px-2 py-0.5 rounded-full">
                  Section 4
                </span>
              </div>
              <p className="text-xs text-amber-200">
                Automatic dimensions calculation, 3 separate fields (W/L/H), warehouse stock link &amp; tolerance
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
          {/* Target Job Order Selection */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Target Planning Job Order
              </span>
              <select
                value={activeJobId}
                onChange={(e) => {
                  setActiveJobId(e.target.value);
                  const selected = jobs.find((j) => j.id === e.target.value);
                  if (selected) {
                    const m = selected.bagDescription.match(/(\d+(?:\.\d+)?)\*(\d+(?:\.\d+)?)\*(\d+(?:\.\d+)?)/);
                    if (m) {
                      setBagWidth(parseFloat(m[1]));
                      setBagGusset(parseFloat(m[2]));
                      setBagLength(parseFloat(m[3]));
                    }
                  }
                }}
                className="bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-bold text-slate-900 text-xs"
              >
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    #{j.id} - {j.customer} ({j.bagDescription})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <div className="p-2 bg-white rounded-lg border border-slate-200 text-right">
                <span className="text-[10px] text-slate-400 block font-semibold">Order Quantity</span>
                <span className="font-black text-slate-900 text-sm">
                  {activeJob?.qtyBags.toLocaleString()} pcs
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left 6 cols: Parameters & Automatic Calculation Formulas */}
            <div className="lg:col-span-6 space-y-4">
              {/* Bag Dimensions */}
              <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-3">
                <span className="font-extrabold text-slate-900 block flex items-center justify-between">
                  <span>Bag Specifications</span>
                  <span className="text-[10px] text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full font-bold">
                    Input Parameters
                  </span>
                </span>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-500 font-bold block mb-1">Width (cm)</label>
                    <input
                      type="number"
                      value={bagWidth}
                      onChange={(e) => setBagWidth(Number(e.target.value))}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 font-bold block mb-1">Gusset (cm)</label>
                    <input
                      type="number"
                      value={bagGusset}
                      onChange={(e) => setBagGusset(Number(e.target.value))}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 font-bold block mb-1">Length (cm)</label>
                    <input
                      type="number"
                      value={bagLength}
                      onChange={(e) => setBagLength(Number(e.target.value))}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="text-[10px] text-slate-500 font-bold block mb-1">Bags Per Bundle</label>
                    <select
                      value={bagsPerBundle}
                      onChange={(e) => setBagsPerBundle(Number(e.target.value))}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium"
                    >
                      <option value="25">25 bags/bundle</option>
                      <option value="50">50 bags/bundle (Standard)</option>
                      <option value="100">100 bags/bundle</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 font-bold block mb-1">Target Bags / Carton</label>
                    <input
                      type="number"
                      step="50"
                      value={targetBagsPerCarton}
                      onChange={(e) => setTargetBagsPerCarton(Number(e.target.value))}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Requirement 4: Carton Size Tolerance Parameters (Eng. Asmaa Coordination) */}
              <div className="p-4 bg-amber-50/60 rounded-xl border border-amber-200/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-amber-950 flex items-center gap-1.5">
                    <Sliders className="w-4 h-4 text-amber-600" />
                    Carton Size Tolerance (Eng. Asmaa)
                  </span>
                  <span className="text-[10px] bg-amber-200/80 text-amber-900 font-bold px-2 py-0.5 rounded-full">
                    &plusmn;{toleranceCm} cm acceptable
                  </span>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  Tolerance parameter determines acceptable variation when mapping ideal carton sizes to existing warehouse inventory boxes.
                </p>
                <div className="flex items-center gap-3 pt-1">
                  <input
                    type="range"
                    min="0.5"
                    max="3.0"
                    step="0.5"
                    value={toleranceCm}
                    onChange={(e) => setToleranceCm(Number(e.target.value))}
                    className="flex-1 accent-amber-600 cursor-pointer"
                  />
                  <span className="font-black text-amber-900 font-mono w-16 text-right">
                    &plusmn;{toleranceCm} cm
                  </span>
                </div>
              </div>

              {/* Requirement 4: Automatic Carton Dimension Calculation (Eng. Ahmed Mohsen formula) */}
              <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-emerald-950 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    Calculated Dimensions Formula (Eng. Ahmed Mohsen)
                  </span>
                  <span className="text-[10px] bg-emerald-200/80 text-emerald-900 font-bold px-2 py-0.5 rounded-full">
                    3 Separate Fields
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center pt-1">
                  <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Length (L)</span>
                    <span className="text-base font-black text-emerald-900">
                      {calculation.idealLength} cm
                    </span>
                  </div>
                  <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Width (W)</span>
                    <span className="text-base font-black text-emerald-900">
                      {calculation.idealWidth} cm
                    </span>
                  </div>
                  <div className="p-2.5 bg-white rounded-lg border border-emerald-200">
                    <span className="text-[10px] text-slate-400 uppercase font-bold block">Height (H)</span>
                    <span className="text-base font-black text-emerald-900">
                      {calculation.idealHeight} cm
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-emerald-800 pt-1 font-medium">
                  <span>Gross Box Weight: ~{calculation.grossWeightKg} kg</span>
                  <span>Total Boxes Needed: {calculation.totalCartonsNeeded} boxes</span>
                </div>
              </div>
            </div>

            {/* Right 6 cols: Warehouse Stock Integration & Availability */}
            <div className="lg:col-span-6 space-y-4">
              <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-3">
                <span className="font-extrabold text-slate-900 block flex items-center justify-between">
                  <span>Warehouse Carton Stock Integration</span>
                  <span className="text-[10px] text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full font-bold">
                    Stock Balances Link
                  </span>
                </span>

                <p className="text-[11px] text-slate-500">
                  Select an existing standard warehouse carton or verify if stock is available for reservation:
                </p>

                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {matchesWithStock.map((ctn) => {
                    const isSelected = selectedStockCartonId === ctn.id;
                    const isAvailable = ctn.availableStock >= calculation.totalCartonsNeeded;

                    return (
                      <div
                        key={ctn.id}
                        onClick={() => setSelectedStockCartonId(ctn.id)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer space-y-2 ${
                          isSelected
                            ? 'bg-indigo-50/70 border-indigo-500 ring-2 ring-indigo-500/20 shadow-xs'
                            : 'bg-slate-50 hover:bg-slate-100 border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 text-xs">
                                {ctn.itemCode}
                              </span>
                              {ctn.fitsTolerance ? (
                                <span className="bg-emerald-100 text-emerald-800 text-[9px] font-black px-2 py-0.2 rounded-full flex items-center gap-1">
                                  <Check className="w-3 h-3" />
                                  Within Tolerance
                                </span>
                              ) : (
                                <span className="bg-amber-100 text-amber-800 text-[9px] font-bold px-2 py-0.2 rounded-full">
                                  Diff: &plusmn;{Math.round(ctn.totalDiff * 10) / 10} cm
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 font-medium">
                              Dimensions: {ctn.cL} &times; {ctn.cW} &times; {ctn.cH} cm
                            </span>
                          </div>

                          <div className="text-right">
                            <span
                              className={`text-xs font-black block ${
                                isAvailable ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {ctn.availableStock} Available
                            </span>
                            <span className="text-[10px] text-slate-400">
                              (Total: {ctn.totalStock} / Res: {ctn.reservedStock})
                            </span>
                          </div>
                        </div>

                        {/* Reservation readiness bar */}
                        <div className="flex items-center justify-between text-[10px] pt-1 border-t border-slate-200/60">
                          <span className="text-slate-500">
                            Required for order: <strong>{calculation.totalCartonsNeeded} boxes</strong>
                          </span>
                          {isAvailable ? (
                            <span className="text-emerald-700 font-bold flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Ready for Full Reservation
                            </span>
                          ) : (
                            <span className="text-rose-700 font-bold flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Stock Shortage ({calculation.totalCartonsNeeded - ctn.availableStock} boxes)
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3D / 2D Layer Stacking Visualizer */}
              <div className="p-4 bg-slate-900 text-white rounded-xl space-y-2">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                  Packing Orientation &amp; Bundle Layers
                </span>
                <div className="h-24 bg-slate-950 rounded-lg border border-slate-800 p-3 flex items-center justify-center gap-4">
                  <div className="w-20 h-16 border-2 border-emerald-500 bg-emerald-500/10 rounded flex flex-col justify-around p-1 text-center text-[9px] font-bold text-emerald-300">
                    <span>Layer 1: 2 Bundles</span>
                    <span>Layer 2: 2 Bundles</span>
                  </div>
                  <div className="text-[11px] text-slate-300 space-y-1">
                    <p>&bull; Stacking: <strong>{calculation.layers} layers</strong> of bundles</p>
                    <p>&bull; Bundles / Box: <strong>{calculation.bundlesPerBox} bundles</strong></p>
                    <p>&bull; Packing Volume: <strong>{Math.round(calculation.idealLength * calculation.idealWidth * calculation.idealHeight / 1000)} Liters</strong></p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-600">
            Selected Carton:{' '}
            <strong className="text-slate-900">
              {chosenCarton?.cW || calculation.idealWidth} &times;{' '}
              {chosenCarton?.cL || calculation.idealLength} &times;{' '}
              {chosenCarton?.cH || calculation.idealHeight} cm
            </strong>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleApply}
              className="px-5 py-2 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white font-black rounded-xl shadow-md cursor-pointer flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>Apply Specs &amp; Reserve Cartons</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
