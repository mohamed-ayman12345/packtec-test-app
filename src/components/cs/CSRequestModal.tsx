import React, { useEffect, useState } from 'react';
import { Calculator, Package, X } from 'lucide-react';
import { CSRequest } from '../../types';
import { PaperReelStock } from '../../contexts/ErpDataContext';

interface CSRequestModalProps {
  isOpen: boolean;
  mode: 'new' | 'edit';
  initialRequest: CSRequest;
  actorName: string;
  actorUid?: string;
  warehouseReels: PaperReelStock[];
  onClose: () => void;
  onCreate: (req: CSRequest) => Promise<void>;
  onUpdate: (req: CSRequest) => Promise<void>;
  onToast: (msg: string) => void;
}

export function generateRandomRequestId(existingIds: string[] = []): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const existing = new Set(existingIds);
  for (let attempt = 0; attempt < 25; attempt++) {
    let suffix = '';
    for (let i = 0; i < 7; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const candidate = `MRM${suffix}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `MRM${Date.now().toString(36).toUpperCase().slice(-7)}`;
}

export function formatRequestTimestamp(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  const year = d.getFullYear();
  const hours = pad(d.getHours());
  const mins = pad(d.getMinutes());
  return `${day}-${month}-${year} ${hours}:${mins}`;
}

export const CSRequestModal: React.FC<CSRequestModalProps> = ({
  isOpen,
  mode,
  initialRequest,
  actorName,
  actorUid,
  warehouseReels,
  onClose,
  onCreate,
  onUpdate,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<'material_specs' | 'stuffing'>('material_specs');
  const [form, setForm] = useState<CSRequest>(initialRequest);
  const [widthInput, setWidthInput] = useState<string>('');
  const [gastInput, setGastInput] = useState<string>('');
  const [lengthInput, setLengthInput] = useState<string>('');
  const [qtyInput, setQtyInput] = useState<string>('');
  const [gsmInput, setGsmInput] = useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab('material_specs');
    setForm(initialRequest);
    setWidthInput(initialRequest.width > 0 ? String(initialRequest.width) : '');
    setGastInput(
      initialRequest.gast > 0 || mode === 'edit' ? String(initialRequest.gast ?? '') : ''
    );
    setLengthInput(initialRequest.length > 0 ? String(initialRequest.length) : '');
    setQtyInput(initialRequest.bagsQuantity > 0 ? String(initialRequest.bagsQuantity) : '');
    setGsmInput(initialRequest.gsm > 0 ? String(initialRequest.gsm) : '');
    setErrors({});
  }, [isOpen, initialRequest, mode]);

  if (!isOpen) return null;

  const widthNum = Number(widthInput) || 0;
  const gastNum = Number(gastInput) || 0;
  const lengthNum = Number(lengthInput) || 0;
  const qtyNum = Number(qtyInput) || 0;
  const gsmNum = Number(gsmInput) || 0;

  const hasDimensionInputs = widthNum > 0 || gastNum > 0 || lengthNum > 0;
  const autoSealing = hasDimensionInputs ? (form.bagType === 'Flat' ? 1.5 : 2) : 0;
  const autoCylinder = lengthNum > 0 ? Number((lengthNum + autoSealing).toFixed(1)) : 0;
  const autoPaperWidth =
    widthNum > 0 ? Number((2 * widthNum + 2 * gastNum + 2).toFixed(1)) : 0;

  const cleanNumberString = (val: string): string => {
    const cleaned = val.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    return parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned;
  };

  const validateRequiredSpecs = (): boolean => {
    const nextErrors: Record<string, string> = {};
    if (!form.bagType) nextErrors.bagType = 'Required';
    if (!widthInput || widthNum <= 0) nextErrors.width = 'Required';
    if (gastInput === '' || gastNum < 0) nextErrors.gast = 'Required';
    if (!lengthInput || lengthNum <= 0) nextErrors.length = 'Required';
    if (!form.paperQuality) nextErrors.paperQuality = 'Required';
    if (!qtyInput || qtyNum <= 0) nextErrors.bagsQuantity = 'Required';
    if (!gsmInput || gsmNum <= 0) nextErrors.gsm = 'Required';
    if (!form.paperColor) nextErrors.paperColor = 'Required';
    if (!form.handType) nextErrors.handType = 'Required';
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const buildPayload = (statusOverride?: CSRequest['status']): CSRequest => {
    const now = new Date();
    const nextStatus = statusOverride || form.status || 'Pending';
    const isTerminalAnswer = nextStatus === 'Answered' || nextStatus === 'Rejected';
    return {
      ...form,
      ownerUid: form.ownerUid || actorUid,
      orgId: 'packtec',
      submittedBy: form.submittedBy || actorName,
      submittedByUid: form.submittedByUid || actorUid,
      submittedAt: form.submittedAt || formatRequestTimestamp(now),
      createdAtMs: form.createdAtMs || now.getTime(),
      status: nextStatus,
      answeredAt: isTerminalAnswer ? form.answeredAt || formatRequestTimestamp(now) : form.answeredAt,
      answeredAtMs: isTerminalAnswer ? form.answeredAtMs || now.getTime() : form.answeredAtMs,
      answeredBy: isTerminalAnswer ? form.answeredBy || actorName : form.answeredBy,
      width: widthNum,
      gast: gastNum,
      length: lengthNum,
      sealing: autoSealing,
      cylinder: autoCylinder,
      paperWidth: autoPaperWidth,
      bagsQuantity: qtyNum,
      gsm: gsmNum,
    };
  };

  const handleComputeAdvisory = () => {
    if (widthNum <= 0 || lengthNum <= 0 || qtyNum <= 0 || gsmNum <= 0) {
      validateRequiredSpecs();
      onToast('Enter Width, Length, Bags Quantity, and GM/M² first to compute advisory.');
      return;
    }

    const paperKg = Math.ceil(
      ((qtyNum * (autoCylinder / 100) * (autoPaperWidth / 100) * gsmNum) / 1000) * 1.05
    );

    const matchingReelsKg = warehouseReels
      .filter((r) => {
        const gsmMatch = Math.abs((Number(r.gsm) || 0) - gsmNum) <= 5;
        const widthMatch = Math.abs((Number(r.widthCm) || 0) - autoPaperWidth) <= 4;
        const colorMatch =
          !form.paperColor ||
          form.paperColor === 'Advise' ||
          r.paperType.toLowerCase().includes(form.paperColor.toLowerCase());
        return gsmMatch && widthMatch && colorMatch && (r.status === 'In Stock' || r.status === 'Allocated');
      })
      .reduce((sum, r) => sum + (Number(r.weightKg) || 0), 0);

    const singleBagWeightG = ((autoCylinder / 100) * (autoPaperWidth / 100) * gsmNum);
    const bagsPerCarton =
      singleBagWeightG >= 45 ? 200 : singleBagWeightG >= 25 ? 250 : 500;
    const cartonsNeeded = Math.max(1, Math.ceil(qtyNum / bagsPerCarton));
    const totalWeightKg = Number((paperKg + cartonsNeeded * 0.65).toFixed(1));
    const palletsNeeded = Math.max(1, Math.ceil(cartonsNeeded / 24));
    const container20Pct = Number(((palletsNeeded / 10) * 100).toFixed(1));
    const container40Pct = Number(((palletsNeeded / 21) * 100).toFixed(1));

    const stockNote =
      matchingReelsKg > 0
        ? `Stock Available: ${Math.round(matchingReelsKg).toLocaleString()} kg`
        : 'Stock Check: No exact reel match in stock';

    const summary = `Paper Req: ${paperKg.toLocaleString()} kg (${gsmNum} GSM · ${autoPaperWidth} cm · Cyl ${autoCylinder} cm) | ${stockNote} | Est. ${cartonsNeeded.toLocaleString()} cartons (${palletsNeeded} pallets)`;

    setForm((prev) => ({
      ...prev,
      computedAt: formatRequestTimestamp(),
      advisoryPaperKg: paperKg,
      advisorySummary: summary,
      stuffingComputed: true,
      stuffingBagsPerCarton: bagsPerCarton,
      stuffingCartonsNeeded: cartonsNeeded,
      stuffingTotalWeightKg: totalWeightKg,
      stuffingPalletsNeeded: palletsNeeded,
      stuffingContainer20Pct: container20Pct,
      stuffingContainer40Pct: container40Pct,
    }));
    onToast('Planning Advisory & Stuffing calculated.');
  };

  const handleSaveDetailsOnly = async () => {
    if (isSubmitting) return;
    if (mode === 'new') {
      if (!validateRequiredSpecs()) {
        onToast('Complete required Material & Specs fields first.');
        return;
      }
      setIsSubmitting(true);
      try {
        await onCreate(buildPayload('Pending'));
        onToast(`Request ${form.id} saved.`);
        onClose();
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Failed to save request');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setIsSubmitting(true);
    try {
      await onUpdate(buildPayload(form.status));
      onToast(`Request details saved for ${form.id}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save details');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (targetStatus: CSRequest['status']) => {
    if (isSubmitting) return;
    if (targetStatus !== 'Rejected' && !validateRequiredSpecs()) {
      setActiveTab('material_specs');
      onToast('Please fill in all required Material & Specs fields.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = buildPayload(targetStatus);
      if (mode === 'new') {
        await onCreate(payload);
        onToast(
          targetStatus === 'Rejected'
            ? `Request ${payload.id} marked as Rejected.`
            : `Request ${payload.id} submitted to Planning.`
        );
      } else {
        await onUpdate(payload);
        onToast(
          targetStatus === 'Rejected'
            ? `Request ${payload.id} marked as Rejected.`
            : `Request ${payload.id} updated (${payload.status}).`
        );
      }
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save request');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="px-6 pt-5 pb-3 flex items-start justify-between gap-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-600 text-[10px] font-extrabold uppercase tracking-wider">
                Request
              </span>
              {mode === 'edit' && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    form.status === 'Answered'
                      ? 'bg-emerald-50 text-emerald-700'
                      : form.status === 'Rejected'
                      ? 'bg-rose-50 text-rose-700'
                      : 'bg-blue-50 text-blue-700'
                  }`}
                >
                  {form.status}
                </span>
              )}
            </div>
            <h2 className="text-base font-extrabold text-slate-900 mt-1">
              {mode === 'new' ? 'New Request' : 'Request Details'}
            </h2>
            <div className="text-[11px] font-mono text-slate-400">{form.id}</div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            aria-label="Close request modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Sub-Tabs */}
        <div className="px-6 border-b border-slate-200 flex items-center gap-6 bg-white">
          <button
            type="button"
            onClick={() => setActiveTab('material_specs')}
            className={`py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'material_specs'
                ? 'border-[#2E7D32] text-[#2E7D32]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Material &amp; Specs
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stuffing')}
            className={`py-2.5 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'stuffing'
                ? 'border-[#2E7D32] text-[#2E7D32]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Package className="w-3.5 h-3.5 text-amber-600" />
            <span>Stuffing</span>
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {activeTab === 'material_specs' ? (
            <>
              {/* Row 1: Bag Type, Width, Gast, Length */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Bag Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={form.bagType}
                    onChange={(e) => {
                      setErrors((prev) => ({ ...prev, bagType: '' }));
                      setForm({ ...form, bagType: e.target.value });
                    }}
                    className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20 ${
                      errors.bagType ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  >
                    <option value="">— Select —</option>
                    <option value="SOS">SOS</option>
                    <option value="Bag">Bag</option>
                    <option value="V Bottom">V Bottom</option>
                    <option value="Flat">Flat</option>
                    <option value="Thermal">Thermal</option>
                    <option value="Flour">Flour</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Width (cm) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={widthInput}
                    onChange={(e) => {
                      setErrors((prev) => ({ ...prev, width: '' }));
                      setWidthInput(cleanNumberString(e.target.value));
                    }}
                    className={`w-full px-3 py-2 bg-white border rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20 ${
                      errors.width ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Gast (cm) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={gastInput}
                    onChange={(e) => {
                      setErrors((prev) => ({ ...prev, gast: '' }));
                      setGastInput(cleanNumberString(e.target.value));
                    }}
                    className={`w-full px-3 py-2 bg-white border rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20 ${
                      errors.gast ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Length (cm) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={lengthInput}
                    onChange={(e) => {
                      setErrors((prev) => ({ ...prev, length: '' }));
                      setLengthInput(cleanNumberString(e.target.value));
                    }}
                    className={`w-full px-3 py-2 bg-white border rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20 ${
                      errors.length ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                </div>
              </div>

              {/* Row 2: Sealing (AUTO), Cylinder (AUTO), Paper Width (AUTO), Paper Quality */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <label className="text-[11px] font-bold text-slate-700">Sealing (cm)</label>
                    <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-600 text-[9px] font-extrabold uppercase">
                      AUTO
                    </span>
                  </div>
                  <input
                    type="text"
                    readOnly
                    value={autoSealing > 0 ? String(autoSealing) : ''}
                    className="w-full px-3 py-2 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs font-mono text-emerald-900 font-semibold focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <label className="text-[11px] font-bold text-slate-700">Cylinder (cm)</label>
                    <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-600 text-[9px] font-extrabold uppercase">
                      AUTO
                    </span>
                  </div>
                  <input
                    type="text"
                    readOnly
                    value={autoCylinder > 0 ? String(autoCylinder) : ''}
                    className="w-full px-3 py-2 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs font-mono text-emerald-900 font-semibold focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <label className="text-[11px] font-bold text-slate-700">Paper Width (cm)</label>
                    <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-600 text-[9px] font-extrabold uppercase">
                      AUTO
                    </span>
                  </div>
                  <input
                    type="text"
                    readOnly
                    value={autoPaperWidth > 0 ? String(autoPaperWidth) : ''}
                    className="w-full px-3 py-2 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs font-mono text-emerald-900 font-semibold focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Paper Quality <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={form.paperQuality}
                    onChange={(e) => {
                      setErrors((prev) => ({ ...prev, paperQuality: '' }));
                      setForm({ ...form, paperQuality: e.target.value });
                    }}
                    className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20 ${
                      errors.paperQuality ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  >
                    <option value="Virgin">Virgin</option>
                    <option value="Recycled">Recycled</option>
                    <option value="Advise">Advise</option>
                    <option value="FSC Virgin">FSC Virgin</option>
                    <option value="FSC Recycled">FSC Recycled</option>
                  </select>
                </div>
              </div>

              {/* Row 3: Bags Quantity, GM/M², Paper Color, Paper Brand */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Bags Quantity <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={qtyInput}
                    onChange={(e) => {
                      setErrors((prev) => ({ ...prev, bagsQuantity: '' }));
                      setQtyInput(e.target.value.replace(/[^0-9]/g, ''));
                    }}
                    className={`w-full px-3 py-2 bg-white border rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20 ${
                      errors.bagsQuantity ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    GM/M² <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={gsmInput}
                    onChange={(e) => {
                      setErrors((prev) => ({ ...prev, gsm: '' }));
                      setGsmInput(cleanNumberString(e.target.value));
                    }}
                    className={`w-full px-3 py-2 bg-white border rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20 ${
                      errors.gsm ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Paper Color <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={form.paperColor}
                    onChange={(e) => {
                      setErrors((prev) => ({ ...prev, paperColor: '' }));
                      setForm({ ...form, paperColor: e.target.value });
                    }}
                    className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20 ${
                      errors.paperColor ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  >
                    <option value="">— Select —</option>
                    <option value="Brown">Brown</option>
                    <option value="White">White</option>
                    <option value="Bleached">Bleached</option>
                    <option value="Kraft">Kraft</option>
                    <option value="Advise">Advise</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Paper Brand</label>
                  <input
                    type="text"
                    value={form.paperBrand || ''}
                    onChange={(e) => setForm({ ...form, paperBrand: e.target.value })}
                    placeholder="e.g., Billerud, Mondi"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20"
                  />
                </div>
              </div>

              {/* Row 4: Hand Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Hand Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={form.handType}
                    onChange={(e) => {
                      setErrors((prev) => ({ ...prev, handType: '' }));
                      setForm({ ...form, handType: e.target.value });
                    }}
                    className={`w-full px-3 py-2 bg-white border rounded-xl text-xs text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20 ${
                      errors.handType ? 'border-rose-400' : 'border-slate-200'
                    }`}
                  >
                    <option value="">— Select —</option>
                    <option value="Twist">Twist</option>
                    <option value="Flat">Flat</option>
                    <option value="Patch">Patch</option>
                    <option value="Without">Without</option>
                    <option value="Banana">Banana</option>
                    <option value="Advise">Advise</option>
                  </select>
                </div>
              </div>

              {/* Nested Box: REQUEST DETAILS */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                    Request Details
                  </span>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleSaveDetailsOnly}
                    className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Save
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">CS Comment</label>
                  <textarea
                    rows={3}
                    value={form.csComment || ''}
                    onChange={(e) => setForm({ ...form, csComment: e.target.value })}
                    placeholder="Any notes for planning..."
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(form.orderConfirmed)}
                      onChange={(e) =>
                        setForm({ ...form, orderConfirmed: e.target.checked })
                      }
                      className="w-4 h-4 text-[#2E7D32] rounded border-slate-300"
                    />
                    <span>Order Confirmed</span>
                  </label>
                  <input
                    type="text"
                    value={form.confirmedOrderId || ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        confirmedOrderId: e.target.value,
                        orderConfirmed: e.target.value.trim() ? true : form.orderConfirmed,
                      })
                    }
                    placeholder="Order #"
                    className="w-36 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20"
                  />
                </div>
              </div>

              {/* Planning Advisory Section */}
              <div className="pt-3 border-t border-dashed border-slate-200 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900">Planning Advisory</span>
                  <button
                    type="button"
                    onClick={handleComputeAdvisory}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-2xs cursor-pointer"
                  >
                    <Calculator className="w-3.5 h-3.5" />
                    <span>Compute</span>
                  </button>
                </div>

                {form.advisorySummary && (
                  <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-emerald-900">
                      <span>Computed Advisory Summary</span>
                      {form.computedAt && (
                        <span className="font-mono text-[10px] text-emerald-700">{form.computedAt}</span>
                      )}
                    </div>
                    <p className="text-xs font-medium text-emerald-950">{form.advisorySummary}</p>
                  </div>
                )}
              </div>

              {/* Decision comment */}
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Decision comment
                </label>
                <textarea
                  rows={3}
                  value={form.decisionComment || ''}
                  onChange={(e) => setForm({ ...form, decisionComment: e.target.value })}
                  placeholder="Optional note about the decision..."
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20"
                />
              </div>
            </>
          ) : (
            /* Tab 2: Stuffing */
            <div className="py-2">
              {!form.stuffingComputed ? (
                <div className="py-6 text-xs text-slate-500 font-medium">
                  Run Compute on the Material &amp; Specs tab first.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                      <div className="text-[11px] font-semibold text-slate-500">Bags / Carton</div>
                      <div className="text-lg font-black font-mono text-slate-900 mt-1">
                        {(form.stuffingBagsPerCarton || 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                      <div className="text-[11px] font-semibold text-slate-500">Cartons Needed</div>
                      <div className="text-lg font-black font-mono text-slate-900 mt-1">
                        {(form.stuffingCartonsNeeded || 0).toLocaleString()}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                      <div className="text-[11px] font-semibold text-slate-500">Est. Gross Weight</div>
                      <div className="text-lg font-black font-mono text-slate-900 mt-1">
                        {(form.stuffingTotalWeightKg || 0).toLocaleString()} kg
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50">
                      <div className="text-[11px] font-semibold text-emerald-700">Pallets Needed</div>
                      <div className="text-lg font-black font-mono text-emerald-900 mt-1">
                        {form.stuffingPalletsNeeded || 0}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/50">
                      <div className="text-[11px] font-semibold text-blue-700">20ft Container Fit</div>
                      <div className="text-lg font-black font-mono text-blue-900 mt-1">
                        {form.stuffingContainer20Pct || 0}%
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl border border-blue-200 bg-blue-50/50">
                      <div className="text-[11px] font-semibold text-blue-700">40ft HQ Container Fit</div>
                      <div className="text-lg font-black font-mono text-blue-900 mt-1">
                        {form.stuffingContainer40Pct || 0}%
                      </div>
                    </div>
                  </div>
                  {form.advisorySummary && (
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700">
                      <span className="font-bold text-slate-900">Spec Summary: </span>
                      {form.advisorySummary}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-100 bg-white flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleSubmit('Rejected')}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <X className="w-3.5 h-3.5" />
            <span>Reject</span>
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleSubmit(mode === 'new' ? 'Pending' : 'Answered')}
            className="px-5 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
          >
            {mode === 'new' ? 'Submit Request' : 'Answer Request'}
          </button>
        </div>
      </div>
    </div>
  );
};
