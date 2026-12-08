import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  CheckCircle2,
  Download,
  FileText,
  History,
  Languages,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import {
  Bag3DBagType,
  Bag3DConfig,
  Bag3DHandleType,
  Bag3DPanelArtworkPlacement,
  Bag3DPanelKey,
  Bag3DPaperSubstrate,
} from '../../types';
import { useErpData } from '../../contexts/ErpDataContext';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { PackTecLogo } from '../common/PackTecLogo';
import { Bag3DViewport, Bag3DViewportHandle } from './Bag3DViewport';
import { Bag2DPanelEditor } from './Bag2DPanelEditor';
import {
  BAG_3D_HANDLE_TYPES,
  BAG_3D_TYPES,
  computeBagManufacturingSpecs,
  getDefaultHandleForBagType,
  isBagHandleCompatible,
  mapCsOrderBagTypeTo3D,
  mapCsOrderHandleTo3D,
} from './bagTypesAndMatrix';
import { uploadBag3dSnapshotToStorage } from '../../services/artworkStorageService';

interface PacktecBagStudioViewProps {
  initialJobOrderNumber?: string | null;
  onBackToDashboard: () => void;
  onNavigateToCS?: (orderId?: string) => void;
}

const SUBSTRATES: Array<{ id: Bag3DPaperSubstrate; label: string; colorHex: string }> = [
  { id: 'KraftBrown', label: 'Kraft Brown', colorHex: '#b98956' },
  { id: 'WhiteKraft', label: 'White Kraft', colorHex: '#f6f7f9' },
  { id: 'WhiteCoated', label: 'White Coated', colorHex: '#fbfcfd' },
  { id: 'WtkKraft', label: 'WTK Kraft', colorHex: '#eadcc6' },
];

export const PacktecBagStudioView: React.FC<PacktecBagStudioViewProps> = ({
  initialJobOrderNumber,
  onBackToDashboard,
  onNavigateToCS,
}) => {
  const { csOrders, bag3dConfigs, saveBag3dVersion, allocateUniqueJobOrderNumber } = useErpData();
  const { user, permissions } = useAuth();
  const { lang, toggleLanguage, t, isRTL } = useLanguage();
  const viewportRef = useRef<Bag3DViewportHandle | null>(null);

  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [bagType, setBagType] = useState<Bag3DBagType>('Bag');
  const [handleType, setHandleType] = useState<Bag3DHandleType>('Twist');
  const [widthCm, setWidthCm] = useState<number>(26);
  const [gussetCm, setGussetCm] = useState<number>(12);
  const [lengthCm, setLengthCm] = useState<number>(32);
  const [gsm, setGsm] = useState<number>(90);
  const [substrate, setSubstrate] = useState<Bag3DPaperSubstrate>('KraftBrown');
  const [handleColor, setHandleColor] = useState<string>('#b98956');
  const [selectedPanel, setSelectedPanel] = useState<Bag3DPanelKey>('front');
  const [panelPlacements, setPanelPlacements] = useState<
    Partial<Record<Bag3DPanelKey, Bag3DPanelArtworkPlacement>>
  >({});
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3500);
  };

  // Match initial order on mount/change
  useEffect(() => {
    if (csOrders.length === 0) return;
    if (initialJobOrderNumber) {
      const target = csOrders.find(
        (o) =>
          o.id === initialJobOrderNumber ||
          (o.jobOrderNumber || '').toUpperCase() === initialJobOrderNumber.toUpperCase()
      );
      if (target) {
        setSelectedOrderId(target.id);
        return;
      }
    }
    if (!selectedOrderId) {
      setSelectedOrderId(csOrders[0].id);
    }
  }, [initialJobOrderNumber, csOrders, selectedOrderId]);

  const selectedOrder = useMemo(
    () => csOrders.find((o) => o.id === selectedOrderId) || null,
    [csOrders, selectedOrderId]
  );

  const activeJobOrderNumber = useMemo(
    () =>
      (selectedOrder?.jobOrderNumber || selectedOrder?.id || allocateUniqueJobOrderNumber()).trim(),
    [selectedOrder, allocateUniqueJobOrderNumber]
  );

  const orderBag3dVersions = useMemo(
    () =>
      bag3dConfigs
        .filter(
          (c) =>
            c.csOrderId === selectedOrder?.id ||
            (c.jobOrderNumber || '').toUpperCase() === activeJobOrderNumber.toUpperCase()
        )
        .sort((a, b) => (b.versionNumber || 0) - (a.versionNumber || 0)),
    [bag3dConfigs, selectedOrder, activeJobOrderNumber]
  );

  // Sync specs whenever selected CSOrder or saved latest 3D config loads
  useEffect(() => {
    if (!selectedOrder) return;
    const latest = orderBag3dVersions[0];
    if (latest) {
      setBagType(latest.bagType);
      setHandleType(
        isBagHandleCompatible(latest.bagType, latest.handleType)
          ? latest.handleType
          : getDefaultHandleForBagType(latest.bagType)
      );
      setWidthCm(latest.widthCm || 26);
      setGussetCm(latest.gussetCm || 12);
      setLengthCm(latest.lengthCm || 32);
      setGsm(latest.gsm || 90);
      setSubstrate(latest.paperSubstrate || 'KraftBrown');
      setHandleColor(latest.handleColor || '#b98956');
      setPanelPlacements(latest.panelPlacements || {});
      setNotes(latest.notes || '');
      return;
    }

    const mappedBag = mapCsOrderBagTypeTo3D(selectedOrder.bagType, selectedOrder.jobType);
    const mappedHandle = mapCsOrderHandleTo3D(selectedOrder.handType, mappedBag);
    setBagType(mappedBag);
    setHandleType(mappedHandle);
    setWidthCm(Number(selectedOrder.width) || 26);
    setGussetCm(Number(selectedOrder.gast) || 12);
    setLengthCm(Number(selectedOrder.length) || 32);
    setGsm(Number(selectedOrder.gmm2) || 90);
    const colLower = (selectedOrder.paperColor || '').toLowerCase();
    setSubstrate(
      colLower.includes('white')
        ? 'WhiteKraft'
        : colLower.includes('wtk')
        ? 'WtkKraft'
        : 'KraftBrown'
    );
    const hLower = (selectedOrder.handColor || '').toLowerCase();
    setHandleColor(
      hLower.includes('black')
        ? '#1e293b'
        : hLower.includes('white')
        ? '#f8fafc'
        : '#b98956'
    );

    // Seed front panel with mainDesignFile asset if available
    const mainAsset = (selectedOrder.artworkAssets || []).find((a) => a.slotType === 'main');
    if (mainAsset) {
      setPanelPlacements({
        front: {
          panel: 'front',
          imageUrl: mainAsset.downloadUrl,
          previewDataUrl: mainAsset.previewDataUrl || mainAsset.previewUrl,
          fileName: mainAsset.fileName,
          mimeType: mainAsset.mimeType,
          scale: 0.72,
          offsetX: 0,
          offsetY: 0,
          rotationDeg: 0,
        },
      });
    } else {
      setPanelPlacements({});
    }
  }, [selectedOrder?.id]);

  const handleBagTypeChange = (nextType: Bag3DBagType) => {
    setBagType(nextType);
    if (!isBagHandleCompatible(nextType, handleType)) {
      setHandleType(getDefaultHandleForBagType(nextType));
    }
  };

  const specs = useMemo(
    () =>
      computeBagManufacturingSpecs({
        bagType,
        widthCm,
        gussetCm,
        lengthCm,
        sealingCm: Number(selectedOrder?.sealing) || 2,
        gsm,
      }),
    [bagType, widthCm, gussetCm, lengthCm, selectedOrder?.sealing, gsm]
  );

  const handleSaveVersion = async (approveDesign: boolean) => {
    if (isSaving) return;
    if (!isBagHandleCompatible(bagType, handleType)) {
      notify('Selected handle type is incompatible with this bag type.');
      return;
    }

    setIsSaving(true);
    try {
      const nextVersion =
        (orderBag3dVersions[0]?.versionNumber || selectedOrder?.bag3dVersionNumber || 0) + 1;
      const snapshotDataUrl = viewportRef.current?.captureSnapshotDataUrl() || undefined;
      let snapshotStorageUrl: string | undefined;
      if (snapshotDataUrl) {
        try {
          snapshotStorageUrl = await uploadBag3dSnapshotToStorage(
            activeJobOrderNumber,
            nextVersion,
            snapshotDataUrl
          );
        } catch {
          // Storage snapshot upload failed; keep config metadata
        }
      }

      const actorName = user?.name || user?.email || 'Designer';
      const nowIso = new Date().toISOString();
      const config: Bag3DConfig = {
        id: `BAG3D-${activeJobOrderNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}-V${nextVersion}-${Date.now()}`,
        orgId: 'packtec',
        csOrderId: selectedOrder?.id || activeJobOrderNumber,
        salesOrderId: selectedOrder?.id || activeJobOrderNumber,
        jobOrderNumber: activeJobOrderNumber,
        versionNumber: nextVersion,
        bagType,
        handleType,
        widthCm,
        gussetCm,
        lengthCm,
        gsm,
        paperFinish: substrate,
        paperSubstrate: substrate,
        handleColor,
        panels: panelPlacements,
        panelPlacements,
        snapshotDataUrl: snapshotDataUrl?.slice(0, 1800),
        snapshotStorageUrl,
        approved: approveDesign,
        approvedBy: approveDesign ? actorName : undefined,
        approvedAt: approveDesign ? nowIso : undefined,
        notes: notes.trim() || undefined,
        createdBy: actorName,
        createdByEmail: user?.email,
        createdAt: nowIso,
      };

      await saveBag3dVersion(config, approveDesign);
      notify(
        approveDesign
          ? `3D Mockup v${nextVersion} saved & APPROVED for Job Order #${activeJobOrderNumber}!`
          : `3D Mockup version v${nextVersion} saved for #${activeJobOrderNumber}.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save 3D configuration');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadPng = () => {
    const dataUrl = viewportRef.current?.captureSnapshotDataUrl();
    if (!dataUrl) {
      notify('3D snapshot is not ready yet.');
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `PACKTEC_3D_${activeJobOrderNumber}.png`;
    link.click();
  };

  const handleExportApprovalPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(16);
    doc.text('PACKTEC 3D BAG STUDIO — APPROVAL SPEC SHEET', 14, 18);

    doc.setFontSize(10);
    doc.text(`Job Order Number: ${activeJobOrderNumber}`, 14, 28);
    doc.text(`Client: ${selectedOrder?.client || '-'}`, 14, 34);
    doc.text(`Bag Type: ${bagType}   |   Handle Type: ${handleType}`, 14, 40);
    doc.text(
      `Dimensions (W x G x L): ${widthCm} x ${gussetCm} x ${lengthCm} cm   |   Paper: ${gsm} GSM (${substrate})`,
      14,
      46
    );
    doc.text(
      `Web Width: ${specs.webWidthCm} cm   |   Cylinder: ${specs.cylinderCm} cm   |   Est. Bag Weight: ${specs.unitWeightGrams} g`,
      14,
      52
    );
    doc.text(
      `3D Approval Status: ${selectedOrder?.bag3dApproved ? `APPROVED by ${selectedOrder.bag3dApprovedBy || 'Designer'}` : 'Draft / Pending Sign-Off'}`,
      14,
      58
    );

    const snap = viewportRef.current?.captureSnapshotDataUrl();
    if (snap) {
      try {
        doc.addImage(snap, 'PNG', 14, 65, 182, 115);
      } catch {
        // Ignore image add issues
      }
    }

    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toLocaleString()}   |   PACKTEC ERP`, 14, 285);
    doc.save(`PACKTEC_3D_Approval_${activeJobOrderNumber}.pdf`);
  };

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      className="min-h-screen bg-slate-100 flex flex-col text-slate-800"
    >
      {/* Studio Top Bar */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <PackTecLogo size="sm" />
          <div className="border-l border-slate-200 pl-3">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Box className="w-4 h-4 text-purple-600" />
              <span>{t('studio.title', 'PACKTEC 3D BAG STUDIO')}</span>
            </h1>
            <p className="text-[11px] text-slate-500">
              {t('studio.subtitle', 'Structural Bag Configurator, 2D UV Artwork Mapping & Pre-Production Sign-Off')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedOrderId}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold max-w-[230px]"
          >
            {csOrders.length === 0 ? (
              <option value="">No Sales Orders</option>
            ) : (
              csOrders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.jobOrderNumber || o.id} — {o.client || 'Client'}
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            <span>PNG</span>
          </button>

          <button
            type="button"
            onClick={handleExportApprovalPdf}
            className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-rose-600" />
            <span>PDF Spec Sheet</span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSaveVersion(false)}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{t('studio.saveVersion', 'Save Version')}</span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSaveVersion(true)}
            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{t('studio.approve3d', 'Approve 3D Mockup')}</span>
          </button>

          <button
            type="button"
            onClick={toggleLanguage}
            className="px-2.5 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-emerald-600" />
            <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
          </button>

          {permissions.canAccessCS && onNavigateToCS && (
            <button
              type="button"
              onClick={() => onNavigateToCS(selectedOrder?.id)}
              className="px-3 py-1.5 bg-white hover:bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-xs font-bold cursor-pointer"
            >
              CS Order
            </button>
          )}

          <button
            type="button"
            onClick={onBackToDashboard}
            className="px-2.5 py-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>
        </div>
      </header>

      {toastMsg && (
        <div className="mx-6 mt-3 px-4 py-2 bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm">
          {toastMsg}
        </div>
      )}

      {/* Workspace Split: Left Engineering Panel + Center/Right 3D Viewport */}
      <div className="flex-1 p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 max-w-[1600px] w-full mx-auto">
        <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-4 overflow-y-auto max-h-[calc(100vh-120px)]">
          {/* Job Order Banner */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-bold uppercase text-slate-500">Job Order</div>
              <div className="text-sm font-mono font-black text-slate-900">{activeJobOrderNumber}</div>
            </div>
            {selectedOrder?.bag3dApproved ? (
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Approved</span>
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                Draft Mockup
              </span>
            )}
          </div>

          {/* 8 Bag Types Selector */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              {t('studio.bagType', 'Bag Structure (8 Types)')}
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {BAG_3D_TYPES.map((bt) => (
                <button
                  key={bt}
                  type="button"
                  onClick={() => handleBagTypeChange(bt)}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                    bagType === bt
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {bt}
                </button>
              ))}
            </div>
          </div>

          {/* 5 Handle Types Compatibility Matrix Selector */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              {t('studio.handleType', 'Handle Compatibility Matrix (5 Types)')}
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {BAG_3D_HANDLE_TYPES.map((ht) => {
                const compatible = isBagHandleCompatible(bagType, ht);
                const selected = handleType === ht;
                return (
                  <button
                    key={ht}
                    type="button"
                    disabled={!compatible}
                    onClick={() => setHandleType(ht)}
                    title={compatible ? `Select ${ht}` : `${ht} is not supported on ${bagType}`}
                    className={`px-1.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                      !compatible
                        ? 'bg-slate-100 text-slate-300 border-slate-200 cursor-not-allowed line-through'
                        : selected
                        ? 'bg-emerald-600 text-white border-emerald-600 cursor-pointer'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 cursor-pointer'
                    }`}
                  >
                    {ht}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dimensions & Paper Substrate */}
          <div className="grid grid-cols-4 gap-2">
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">Width (cm)</label>
              <input
                type="number"
                min={8}
                max={80}
                value={widthCm}
                onChange={(e) => setWidthCm(Math.max(8, Number(e.target.value) || 8))}
                className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">Gusset (cm)</label>
              <input
                type="number"
                min={0}
                max={45}
                value={gussetCm}
                onChange={(e) => setGussetCm(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">Length (cm)</label>
              <input
                type="number"
                min={10}
                max={100}
                value={lengthCm}
                onChange={(e) => setLengthCm(Math.max(10, Number(e.target.value) || 10))}
                className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-600 mb-1">GSM</label>
              <input
                type="number"
                min={35}
                max={220}
                value={gsm}
                onChange={(e) => setGsm(Math.max(35, Number(e.target.value) || 35))}
                className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-bold"
              />
            </div>
          </div>

          {/* Paper Substrate & Handle Color */}
          <div className="grid grid-cols-12 gap-2 items-end">
            <div className="col-span-9 space-y-1">
              <label className="block text-[10px] font-bold uppercase text-slate-500">
                Paper Substrate
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {SUBSTRATES.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSubstrate(sub.id)}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border flex items-center gap-1.5 cursor-pointer ${
                      substrate === sub.id
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                      style={{ backgroundColor: sub.colorHex }}
                    />
                    <span className="truncate">{sub.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="col-span-3">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Handle
              </label>
              <input
                type="color"
                value={handleColor}
                onChange={(e) => setHandleColor(e.target.value)}
                className="w-full h-9 rounded-lg border border-slate-200 cursor-pointer bg-white p-0.5"
              />
            </div>
          </div>

          {/* Computed Manufacturing Telemetry Strip */}
          <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center">
            <div>
              <div className="text-[10px] font-semibold text-slate-500">Web Width</div>
              <div className="text-xs font-mono font-extrabold text-slate-900">{specs.webWidthCm} cm</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold text-slate-500">Cylinder</div>
              <div className="text-xs font-mono font-extrabold text-slate-900">{specs.cylinderCm} cm</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold text-slate-500">Est. Weight</div>
              <div className="text-xs font-mono font-extrabold text-slate-900">{specs.unitWeightGrams} g</div>
            </div>
          </div>

          {/* 2D Panel Artwork Placement Editor */}
          <Bag2DPanelEditor
            selectedPanel={selectedPanel}
            onSelectPanel={setSelectedPanel}
            placements={panelPlacements}
            onChangePlacement={(panel, next) =>
              setPanelPlacements((prev) => {
                const copy = { ...prev };
                if (next) copy[panel] = next;
                else delete copy[panel];
                return copy;
              })
            }
            orderArtworkAssets={selectedOrder?.artworkAssets || []}
          />

          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              3D Design Revision Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional notes for plate & print teams..."
              className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
            />
          </div>

          {orderBag3dVersions.length > 0 && (
            <div className="pt-2 border-t border-slate-200 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-slate-500">
                <History className="w-3.5 h-3.5" />
                <span>Saved 3D Versions ({orderBag3dVersions.length})</span>
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {orderBag3dVersions.map((ver) => (
                  <button
                    key={ver.id}
                    type="button"
                    onClick={() => {
                      setBagType(ver.bagType);
                      setHandleType(ver.handleType);
                      setWidthCm(ver.widthCm);
                      setGussetCm(ver.gussetCm);
                      setLengthCm(ver.lengthCm);
                      setGsm(ver.gsm);
                      setSubstrate(ver.paperSubstrate || 'KraftBrown');
                      setHandleColor(ver.handleColor);
                      setPanelPlacements(ver.panelPlacements || {});
                      setNotes(ver.notes || '');
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-between text-[11px] cursor-pointer"
                  >
                    <span className="font-mono font-bold text-slate-800">
                      v{ver.versionNumber} · {ver.bagType}/{ver.handleType}
                    </span>
                    {ver.approved ? (
                      <span className="text-emerald-700 font-bold">Approved</span>
                    ) : (
                      <span className="text-slate-400">Draft</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Main 3D WebGL Viewport */}
        <section className="lg:col-span-8 flex flex-col">
          <Bag3DViewport
            ref={viewportRef}
            bagType={bagType}
            handleType={handleType}
            widthCm={widthCm}
            gussetCm={gussetCm}
            lengthCm={lengthCm}
            substrate={substrate}
            handleColor={handleColor}
            panelPlacements={panelPlacements}
          />
        </section>
      </div>
    </div>
  );
};
