import React, { useState, useMemo, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  ContainerProfile,
  OrderItemSKU,
  PlacedBox,
  PalletConfig,
  PackedPlanResult,
  ContainerOptimizerProps,
} from './types';
import {
  DEFAULT_CONTAINER_PRESETS,
  SKU_COLORS,
  executePackingOptimization,
  calculateCenterOfGravity,
  calculateStackingPressures,
  calculateFinancialsAndRecommendation,
  aabb,
  aabbOverlap,
} from './optimizerEngine';
import { ThreeContainerCanvas } from './ThreeContainerCanvas';
import { WallCrossSection2D } from './WallCrossSection2D';
import { FinancialCostWidget } from './FinancialCostWidget';
import { PrintableManifestModal } from './PrintableManifestModal';
import { PackTecLogo } from '../common/PackTecLogo';
import {
  Play,
  RotateCcw,
  Download,
  Plus,
  Trash2,
  Lock,
  RotateCw,
  Sliders,
  DollarSign,
  Printer,
  FileSpreadsheet,
  Layers,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Crosshair,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Boxes,
  HelpCircle,
  Eye,
  FolderDown,
} from 'lucide-react';

export const ContainerOptimizer: React.FC<ContainerOptimizerProps> = ({
  containersData = DEFAULT_CONTAINER_PRESETS,
  orderItems = [],
  onSavePlan,
  onBack,
  initialContainerType = '40ft',
}) => {
  // Container & Dimension selection
  const [containers, setContainers] = useState<ContainerProfile[]>(containersData);
  const [selectedContainerId, setSelectedContainerId] = useState<string>(initialContainerType);

  const activeContainer = useMemo(() => {
    return containers.find((c) => c.id === selectedContainerId) || containers[0];
  }, [containers, selectedContainerId]);

  // Pallet Configuration
  const [palletConfig, setPalletConfig] = useState<PalletConfig>({
    enabled: false,
    L: 120,
    W: 80,
    H: 15,
    weightKg: 22,
  });

  // Toggles
  const [allowDepthMix, setAllowDepthMix] = useState<boolean>(false);
  const [showCoG, setShowCoG] = useState<boolean>(true);
  const [showStackWarnings, setShowStackWarnings] = useState<boolean>(true);

  // SKUs Inventory
  const [skus, setSkus] = useState<OrderItemSKU[]>(orderItems);

  // Active Wall navigation (-1 is ALL)
  const [currentWall, setCurrentWall] = useState<number>(-1);

  // Modals
  const [isPrintModalOpen, setIsPrintModalOpen] = useState<boolean>(false);
  const [rotModalSkuIdx, setRotModalSkuIdx] = useState<number | null>(null);
  const [lockModalSkuIdx, setLockModalSkuIdx] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // 3D Box Selection for manual adjustment
  const [selectedBox, setSelectedBox] = useState<PlacedBox | null>(null);

  // Optimization Result
  const [planResult, setPlanResult] = useState<PackedPlanResult>(() =>
    executePackingOptimization(activeContainer, containers, skus, palletConfig, allowDepthMix)
  );

  // Sync live orderItems from Firestore when loaded
  useEffect(() => {
    if (orderItems.length > 0 && skus.length === 0) {
      setSkus(orderItems);
      setPlanResult(
        executePackingOptimization(activeContainer, containers, orderItems, palletConfig, allowDepthMix)
      );
    }
  }, [orderItems]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((c) => (c === msg ? null : c));
    }, 3200);
  };

  // Run or re-calculate optimizer
  const handleRunOptimizer = (targetContainer?: ContainerProfile) => {
    const cont = targetContainer || activeContainer;
    const res = executePackingOptimization(cont, containers, skus, palletConfig, allowDepthMix);
    setPlanResult(res);
    setCurrentWall(-1);
    setSelectedBox(null);
    showToast(`Optimization complete! ${res.utilizationPct}% volume utilized (${res.totalPlaced} cartons)`);
  };

  // Switch Container Profile
  const handleSelectContainer = (containerId: string) => {
    setSelectedContainerId(containerId);
    const cont = containers.find((c) => c.id === containerId);
    if (cont) {
      handleRunOptimizer(cont);
    }
  };

  // Add SKU
  const handleAddSku = () => {
    const idx = skus.length;
    const newSku: OrderItemSKU = {
      id: `SKU-${String.fromCharCode(65 + (idx % 26))}${idx > 25 ? idx : ''}`,
      name: `Custom Carton ${idx + 1}`,
      l: 50,
      w: 40,
      h: 30,
      weight: 6.0,
      qty: 60,
      allowedRots: [true, true, true, true, true, true],
      lock: 'none',
      lockQty: 0,
      maxStackWeight: 50,
      fragile: false,
      color: SKU_COLORS[idx % SKU_COLORS.length],
    };
    const updated = [...skus, newSku];
    setSkus(updated);
    showToast(`Added ${newSku.name}`);
  };

  // Remove SKU
  const handleRemoveSku = (index: number) => {
    const updated = skus.filter((_, i) => i !== index);
    setSkus(updated);
  };

  // Update SKU field
  const handleUpdateSku = (index: number, field: keyof OrderItemSKU, value: any) => {
    const updated = [...skus];
    updated[index] = { ...updated[index], [field]: value };
    setSkus(updated);
  };

  // Excel Import for SKUs
  const handleImportExcel = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = new Uint8Array(ev.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json<any>(ws);

        if (json.length === 0) {
          showToast('No data found in uploaded Excel file');
          return;
        }

        const imported: OrderItemSKU[] = [];
        json.forEach((row, i) => {
          const nk = (k: string) => String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          const norm: Record<string, any> = {};
          Object.keys(row).forEach((k) => {
            norm[nk(k)] = row[k];
          });

          const pick = (...keys: string[]) => {
            for (const k of keys) {
              const v = norm[nk(k)];
              if (v !== undefined && v !== null && v !== '') return v;
            }
            return undefined;
          };

          const toNum = (v: any, fallback: number) => {
            if (v === undefined) return fallback;
            const n = parseFloat(String(v).replace(/,/g, '').trim());
            return isNaN(n) ? fallback : n;
          };

          const name = (pick('sku', 'name', 'item', 'product', 'description') || `SKU-${i + 1}`).toString().trim();
          const l = toNum(pick('length', 'len', 'l'), 50);
          const w = toNum(pick('width', 'w'), 40);
          const h = toNum(pick('height', 'h', 'ht'), 30);
          const weight = toNum(pick('weight', 'wt', 'kg'), 5);
          const qty = Math.max(1, Math.round(toNum(pick('qty', 'quantity', 'pcs', 'count'), 50)));

          imported.push({
            id: `SKU-${i + 1}`,
            name,
            l,
            w,
            h,
            weight,
            qty,
            allowedRots: [true, true, true, true, true, true],
            lock: 'none',
            lockQty: 0,
            maxStackWeight: weight * 6,
            color: SKU_COLORS[i % SKU_COLORS.length],
          });
        });

        if (imported.length > 0) {
          setSkus(imported);
          showToast(`Successfully imported ${imported.length} SKUs from Excel`);
          // Auto run with imported SKUs
          setTimeout(() => {
            const res = executePackingOptimization(activeContainer, containers, imported, palletConfig, allowDepthMix);
            setPlanResult(res);
          }, 100);
        }
      } catch (err) {
        showToast('Error parsing Excel spreadsheet');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  // Manual In-Scene Box Move / Nudge with real-time overlap collision validation
  const handleUpdateBoxPosition = (
    boxId: string,
    newCoords: { x: number; y: number; z: number; bw?: number; bh?: number; bd?: number }
  ): boolean => {
    const targetBox = planResult.placedBoxes.find((b) => b.id === boxId);
    if (!targetBox) return false;

    const updatedBox: PlacedBox = {
      ...targetBox,
      x: newCoords.x,
      y: newCoords.y,
      z: newCoords.z,
      bw: newCoords.bw ?? targetBox.bw,
      bh: newCoords.bh ?? targetBox.bh,
      bd: newCoords.bd ?? targetBox.bd,
      isCustomMoved: true,
    };

    // 1. Boundary check
    const minX = updatedBox.x - updatedBox.bw / 2;
    const maxX = updatedBox.x + updatedBox.bw / 2;
    const minY = updatedBox.y - updatedBox.bh / 2;
    const maxY = updatedBox.y + updatedBox.bh / 2;
    const minZ = updatedBox.z - updatedBox.bd / 2;
    const maxZ = updatedBox.z + updatedBox.bd / 2;

    if (minX < -0.1 || maxX > activeContainer.L + 0.1) return false;
    if (minY < -0.1 || maxY > activeContainer.H + 0.1) return false;
    if (minZ < -0.1 || maxZ > activeContainer.W + 0.1) return false;

    // 2. Overlap test against all other boxes
    const candidateAABB = aabb(updatedBox);
    for (const other of planResult.placedBoxes) {
      if (other.id === boxId) continue;
      if (aabbOverlap(candidateAABB, aabb(other))) {
        return false; // Collision detected
      }
    }

    // 3. Valid move: Update state and re-calculate CoG instantly!
    const updatedBoxes = planResult.placedBoxes.map((b) => (b.id === boxId ? updatedBox : b));
    const skusMap = new Map(skus.map((s) => [s.id, s]));
    const analyzed = calculateStackingPressures(updatedBoxes, skusMap);
    const newCoG = calculateCenterOfGravity(activeContainer, analyzed, palletConfig);

    setPlanResult((prev) => ({
      ...prev,
      placedBoxes: analyzed,
      cog: newCoG,
    }));
    setSelectedBox(updatedBox);
    return true;
  };

  // Wall navigation helpers
  const handlePrevWall = () => {
    if (currentWall === -1) {
      setCurrentWall(planResult.totalWalls - 1);
    } else if (currentWall === 0) {
      setCurrentWall(-1);
    } else {
      setCurrentWall(currentWall - 1);
    }
  };

  const handleNextWall = () => {
    if (currentWall === -1) {
      setCurrentWall(0);
    } else if (currentWall >= planResult.totalWalls - 1) {
      setCurrentWall(-1);
    } else {
      setCurrentWall(currentWall + 1);
    }
  };

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-200 flex flex-col antialiased">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900/95 text-white px-4 py-2.5 rounded-xl border border-emerald-500/40 shadow-2xl flex items-center gap-2 text-xs font-semibold animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Top Header */}
      <header className="bg-slate-900/80 border-b border-slate-800 px-4 sm:px-6 py-3 sticky top-0 z-40 backdrop-blur-md">
        <div className="max-w-7xl mx-auto w-full flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Logo & Module Title */}
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                onClick={onBack}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer mr-1"
                title="Return to Main ERP Dashboard"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <PackTecLogo size="sm" variant="dark" />
            <div className="border-l border-slate-800 pl-3">
              <h1 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <span>3D Container Loading Optimizer</span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full font-mono font-bold border border-emerald-500/30">
                  Client-Side Pro
                </span>
              </h1>
              <p className="text-[11px] text-slate-400">
                Center of Gravity (CoG) · Axle Weights · Stacking Pressure & Financial Matrix
              </p>
            </div>
          </div>

          {/* Top KPI Banner & Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Quick KPI stats */}
            <div className="flex items-center gap-3 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-xs">
              <div>
                <span className="text-[9px] text-slate-400 uppercase block font-semibold">Utilization</span>
                <span className="font-mono font-bold text-emerald-400 text-sm">
                  {planResult.utilizationPct}%
                </span>
              </div>
              <div className="border-l border-slate-800 pl-3">
                <span className="text-[9px] text-slate-400 uppercase block font-semibold">Cartons</span>
                <span className="font-mono font-bold text-sky-400 text-sm">
                  {planResult.totalPlaced}
                </span>
              </div>
              <div className="border-l border-slate-800 pl-3">
                <span className="text-[9px] text-slate-400 uppercase block font-semibold">Gross Payload</span>
                <span className="font-mono font-bold text-amber-400 text-sm">
                  {planResult.totalWeightKg.toLocaleString()} kg
                </span>
              </div>
            </div>

            {/* Print Loading Manifest */}
            <button
              onClick={() => setIsPrintModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-emerald-400" />
              <span>Print Manifest</span>
            </button>

            {/* Save Packed Plan to ERP */}
            {onSavePlan && (
              <button
                onClick={() => {
                  onSavePlan(planResult);
                  showToast('Packed container plan exported to Parent ERP!');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-900/40 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Save to ERP</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace Layout (Sidebar Controls + 3D Canvas + Financials) */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT COLUMN: Controls & Cartons Inventory (4 Columns) */}
        <div className="lg:col-span-4 space-y-4">
          {/* 1. Container Profile Selector */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Boxes className="w-3.5 h-3.5 text-emerald-400" />
                <span>Container Equipment</span>
              </span>
              <span className="text-[11px] font-mono text-emerald-400">
                {activeContainer.cbm} CBM
              </span>
            </div>

            {/* Preset Buttons */}
            <div className="grid grid-cols-3 gap-2">
              {containers.map((c) => (
                <button
                  key={c.id}
                  onClick={() => handleSelectContainer(c.id)}
                  className={`p-2 rounded-xl text-center border transition-all cursor-pointer ${
                    selectedContainerId === c.id
                      ? 'bg-emerald-950/60 border-emerald-500 text-emerald-300 font-bold shadow-xs ring-1 ring-emerald-500/30'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-bold">{c.name.split(' ')[0]}</div>
                  <div className="text-[10px] font-mono text-slate-500">{c.cbm} CBM</div>
                </button>
              ))}
            </div>

            {/* Container Dimensions Grid */}
            <div className="grid grid-cols-3 gap-2 p-2.5 bg-slate-950 rounded-xl border border-slate-800 text-xs font-mono">
              <div>
                <span className="text-[9px] text-slate-500 uppercase block">Length</span>
                <span className="font-bold text-white">{activeContainer.L} cm</span>
              </div>
              <div>
                <span className="text-[9px] text-slate-500 uppercase block">Width</span>
                <span className="font-bold text-white">{activeContainer.W} cm</span>
              </div>
              <div>
                <span className="text-[9px] text-slate-500 uppercase block">Height</span>
                <span className="font-bold text-white">{activeContainer.H} cm</span>
              </div>
            </div>

            {/* Pallets & Depth Mixing Toggles */}
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={palletConfig.enabled}
                  onChange={(e) => {
                    const updated = { ...palletConfig, enabled: e.target.checked };
                    setPalletConfig(updated);
                    const res = executePackingOptimization(activeContainer, containers, skus, updated, allowDepthMix);
                    setPlanResult(res);
                  }}
                  className="w-3.5 h-3.5 rounded text-emerald-500"
                />
                <span className="font-semibold text-slate-300">Palletized Mode</span>
              </label>

              <label className="flex items-center gap-2 p-2 bg-slate-950 rounded-xl border border-slate-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={allowDepthMix}
                  onChange={(e) => {
                    setAllowDepthMix(e.target.checked);
                    const res = executePackingOptimization(activeContainer, containers, skus, palletConfig, e.target.checked);
                    setPlanResult(res);
                  }}
                  className="w-3.5 h-3.5 rounded text-emerald-500"
                />
                <span className="font-semibold text-slate-300">Depth Mixing</span>
              </label>
            </div>
          </div>

          {/* 2. Order Cartons / SKUs Inventory */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-sky-400" />
                <span>Cargo Order SKUs</span>
              </span>

              <div className="flex items-center gap-1.5">
                {/* Excel Import button */}
                <label className="inline-flex items-center gap-1 px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-[10px] font-bold cursor-pointer">
                  <FileSpreadsheet className="w-3 h-3 text-emerald-400" />
                  <span>Excel</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={handleImportExcel}
                  />
                </label>

                <button
                  onClick={handleAddSku}
                  className="p-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg cursor-pointer"
                  title="Add Carton SKU"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* SKU Table list */}
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {skus.length === 0 ? (
                <div className="p-6 text-center bg-slate-950 rounded-xl border border-slate-800 text-slate-400 text-xs space-y-2">
                  <p className="font-semibold text-slate-300">No cargo SKUs loaded</p>
                  <p className="text-[11px] text-slate-500">
                    Add cartons manually, import an Excel sheet, or create Planning orders with carton dimensions.
                  </p>
                </div>
              ) : (
                skus.map((sku, idx) => (
                <div
                  key={sku.id}
                  className="p-2.5 bg-slate-950 rounded-xl border border-slate-800 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: `#${sku.color?.toString(16).padStart(6, '0')}` }}
                      />
                      <input
                        type="text"
                        value={sku.name}
                        onChange={(e) => handleUpdateSku(idx, 'name', e.target.value)}
                        className="bg-transparent font-bold text-white text-xs truncate focus:outline-none focus:border-b border-emerald-500"
                      />
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {/* Rotation permissions toggle */}
                      <button
                        onClick={() => setRotModalSkuIdx(idx)}
                        className="p-1 text-slate-400 hover:text-emerald-400 rounded cursor-pointer"
                        title="Configure Allowed Rotations"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>

                      {/* Lock Priority */}
                      <button
                        onClick={() => setLockModalSkuIdx(idx)}
                        className={`p-1 rounded cursor-pointer ${
                          sku.lock === 'full'
                            ? 'text-rose-400 bg-rose-950/60'
                            : sku.lock === 'partial'
                            ? 'text-amber-400 bg-amber-950/60'
                            : 'text-slate-500 hover:text-white'
                        }`}
                        title={`Lock: ${sku.lock}`}
                      >
                        <Lock className="w-3.5 h-3.5" />
                      </button>

                      {/* Delete */}
                      <button
                        onClick={() => handleRemoveSku(idx)}
                        className="p-1 text-slate-500 hover:text-rose-400 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Dimensions & Quantity inputs */}
                  <div className="grid grid-cols-5 gap-1.5 text-slate-400 font-mono text-[10px]">
                    <div>
                      <span className="block text-[8px] uppercase">L (cm)</span>
                      <input
                        type="number"
                        value={sku.l}
                        onChange={(e) => handleUpdateSku(idx, 'l', parseFloat(e.target.value) || 1)}
                        className="w-full bg-slate-900 border border-slate-800 rounded p-1 text-white font-mono text-center"
                      />
                    </div>
                    <div>
                      <span className="block text-[8px] uppercase">W (cm)</span>
                      <input
                        type="number"
                        value={sku.w}
                        onChange={(e) => handleUpdateSku(idx, 'w', parseFloat(e.target.value) || 1)}
                        className="w-full bg-slate-900 border border-slate-800 rounded p-1 text-white font-mono text-center"
                      />
                    </div>
                    <div>
                      <span className="block text-[8px] uppercase">H (cm)</span>
                      <input
                        type="number"
                        value={sku.h}
                        onChange={(e) => handleUpdateSku(idx, 'h', parseFloat(e.target.value) || 1)}
                        className="w-full bg-slate-900 border border-slate-800 rounded p-1 text-white font-mono text-center"
                      />
                    </div>
                    <div>
                      <span className="block text-[8px] uppercase">Weight</span>
                      <input
                        type="number"
                        step="0.5"
                        value={sku.weight}
                        onChange={(e) => handleUpdateSku(idx, 'weight', parseFloat(e.target.value) || 1)}
                        className="w-full bg-slate-900 border border-slate-800 rounded p-1 text-amber-400 font-mono text-center"
                      />
                    </div>
                    <div>
                      <span className="block text-[8px] uppercase">Qty</span>
                      <input
                        type="number"
                        value={sku.qty}
                        onChange={(e) => handleUpdateSku(idx, 'qty', parseInt(e.target.value) || 1)}
                        className="w-full bg-slate-900 border border-slate-800 rounded p-1 text-emerald-400 font-mono font-bold text-center"
                      />
                    </div>
                  </div>
                </div>
              ))
              )}
            </div>

            {/* Run Optimizer Trigger */}
            <button
              onClick={() => handleRunOptimizer()}
              className="w-full py-2.5 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white rounded-xl text-xs font-bold shadow-lg shadow-emerald-900/40 transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>OPTIMIZE CONTAINER LOADING</span>
            </button>
          </div>

          {/* 3. Wall Navigation & Wall Indicator */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-slate-400">Wall Navigation</span>
              <span className="font-mono text-emerald-400">
                {currentWall === -1 ? 'ALL WALLS' : `WALL ${currentWall + 1} OF ${planResult.totalWalls}`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handlePrevWall}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {/* Wall Bars Visual Timeline */}
              <div className="flex-1 flex items-center gap-1 overflow-x-auto py-1">
                {Array.from({ length: planResult.totalWalls }).map((_, wIdx) => {
                  const isSelected = currentWall === wIdx;
                  const wallCount = planResult.placedBoxes.filter((b) => b.wall === wIdx).length;
                  return (
                    <button
                      key={wIdx}
                      onClick={() => setCurrentWall(wIdx)}
                      className={`flex-1 py-1.5 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-500 text-slate-950 ring-2 ring-emerald-400/50 shadow-md'
                          : 'bg-slate-950 text-slate-400 hover:bg-slate-800 hover:text-white'
                      }`}
                      title={`Wall ${wIdx + 1}: ${wallCount} cartons`}
                    >
                      {wIdx + 1}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={handleNextWall}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {currentWall !== -1 && (
              <button
                onClick={() => setCurrentWall(-1)}
                className="w-full py-1 text-[11px] font-bold text-slate-400 hover:text-white bg-slate-950 rounded-lg border border-slate-800"
              >
                Reset to Show All Walls
              </button>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: 3D Canvas, 2D Cross Section & Financials (8 Columns) */}
        <div className="lg:col-span-8 space-y-4 flex flex-col">
          {/* 3D Canvas Area */}
          <div className="h-[520px] w-full rounded-2xl overflow-hidden shadow-2xl relative">
            <ThreeContainerCanvas
              container={activeContainer}
              placedBoxes={planResult.placedBoxes}
              palletConfig={palletConfig}
              cog={planResult.cog}
              currentWall={currentWall}
              totalWalls={planResult.totalWalls}
              showCoG={showCoG}
              showStackWarnings={showStackWarnings}
              onSelectBox={setSelectedBox}
              selectedBox={selectedBox}
              onUpdateBoxPosition={handleUpdateBoxPosition}
            />

            {/* Quick 3D Viewport Controls Bar (Floating bottom right) */}
            <div className="absolute bottom-3 right-3 flex items-center gap-1.5 z-10 bg-slate-900/85 backdrop-blur-md p-1.5 rounded-xl border border-slate-800 shadow-lg text-xs">
              <label className="flex items-center gap-1 px-2 py-1 text-slate-300 hover:text-white cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showCoG}
                  onChange={(e) => setShowCoG(e.target.checked)}
                  className="w-3.5 h-3.5 text-amber-500 rounded"
                />
                <span className="font-semibold text-[11px]">CoG Target</span>
              </label>

              <label className="flex items-center gap-1 px-2 py-1 text-slate-300 hover:text-white cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showStackWarnings}
                  onChange={(e) => setShowStackWarnings(e.target.checked)}
                  className="w-3.5 h-3.5 text-rose-500 rounded"
                />
                <span className="font-semibold text-[11px]">Stack Checks</span>
              </label>
            </div>
          </div>

          {/* Bottom Row: 2D Wall Cross-Section + Financials Widget Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 2D Wall Cross-Section Diagram */}
            <WallCrossSection2D
              container={activeContainer}
              placedBoxes={planResult.placedBoxes}
              wallIndex={currentWall === -1 ? 0 : currentWall}
              palletConfig={palletConfig}
            />

            {/* Financial Cost Analytics Widget */}
            <FinancialCostWidget
              plan={planResult}
              onApplyRecommendation={handleSelectContainer}
            />
          </div>
        </div>
      </main>

      {/* Printable Loading Manifest Modal */}
      {isPrintModalOpen && (
        <PrintableManifestModal
          plan={planResult}
          onClose={() => setIsPrintModalOpen(false)}
        />
      )}

      {/* Rotation Permissions Selection Modal */}
      {rotModalSkuIdx !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 text-slate-100 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-white text-sm">
                  Allowed Rotations for {skus[rotModalSkuIdx]?.name}
                </h3>
                <p className="text-xs text-slate-400">Toggle which 3D orientations are allowed</p>
              </div>
              <button
                onClick={() => setRotModalSkuIdx(null)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { idx: 0, label: 'L × W × H (Standard)' },
                { idx: 1, label: 'L × H × W (Side Lay)' },
                { idx: 2, label: 'W × L × H (Turn 90°)' },
                { idx: 3, label: 'W × H × L (Face Down)' },
                { idx: 4, label: 'H × L × W (Upright L)' },
                { idx: 5, label: 'H × W × L (Upright W)' },
              ].map((item) => {
                const isAllowed = skus[rotModalSkuIdx]?.allowedRots[item.idx] ?? true;
                return (
                  <button
                    key={item.idx}
                    onClick={() => {
                      const updatedRots = [...skus[rotModalSkuIdx].allowedRots] as [boolean, boolean, boolean, boolean, boolean, boolean];
                      updatedRots[item.idx] = !isAllowed;
                      // Ensure at least one rotation is allowed
                      if (updatedRots.every((r) => !r)) {
                        updatedRots[item.idx] = true;
                        return;
                      }
                      handleUpdateSku(rotModalSkuIdx, 'allowedRots', updatedRots);
                    }}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      isAllowed
                        ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300 font-bold'
                        : 'bg-slate-950 border-slate-800 text-slate-500 line-through'
                    }`}
                  >
                    <div>{item.label}</div>
                    <div className="text-[10px] mt-1 font-mono">
                      {isAllowed ? '✓ Enabled' : '✕ Forbidden'}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => {
                  setRotModalSkuIdx(null);
                  handleRunOptimizer();
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Apply & Re-optimize
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lock Priority Selection Modal */}
      {lockModalSkuIdx !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 text-slate-100 rounded-2xl p-6 max-w-sm w-full shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-white text-sm">
                  Lock Priority: {skus[lockModalSkuIdx]?.name}
                </h3>
                <p className="text-xs text-slate-400">Mandatory loading rules</p>
              </div>
              <button
                onClick={() => setLockModalSkuIdx(null)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label
                onClick={() => handleUpdateSku(lockModalSkuIdx, 'lock', 'none')}
                className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer ${
                  skus[lockModalSkuIdx]?.lock === 'none'
                    ? 'bg-slate-800 border-emerald-500 text-white font-bold'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                <div className="w-4 h-4 rounded-full border border-slate-500 flex items-center justify-center">
                  {skus[lockModalSkuIdx]?.lock === 'none' && <div className="w-2 h-2 rounded-full bg-emerald-400" />}
                </div>
                <div>
                  <div className="font-bold">No Lock (Best Fit)</div>
                  <div className="text-[10px] text-slate-500">Loads to maximize total container volume</div>
                </div>
              </label>

              <label
                onClick={() => handleUpdateSku(lockModalSkuIdx, 'lock', 'full')}
                className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer ${
                  skus[lockModalSkuIdx]?.lock === 'full'
                    ? 'bg-rose-950/40 border-rose-500 text-rose-300 font-bold'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                <div className="w-4 h-4 rounded-full border border-slate-500 flex items-center justify-center">
                  {skus[lockModalSkuIdx]?.lock === 'full' && <div className="w-2 h-2 rounded-full bg-rose-400" />}
                </div>
                <div>
                  <div className="font-bold">🔒 Full Lock (Mandatory All)</div>
                  <div className="text-[10px] text-slate-500">Must place 100% of this SKU before others</div>
                </div>
              </label>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => {
                  setLockModalSkuIdx(null);
                  handleRunOptimizer();
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Confirm Lock Rule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
