import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Plus,
  CheckCircle2,
  AlertCircle,
  Boxes,
  ShieldAlert,
  Link2,
} from 'lucide-react';
import { PlanningJob, BagType, CSOrder } from '../../types';
import { SLITTING_MACHINES_LIST } from '../../constants/factoryConfig';
import { useErpData } from '../../contexts/ErpDataContext';
import { useAuth } from '../../contexts/AuthContext';
import {
  canScheduleJobInPrinting,
  validateTransferGate,
} from '../../services/approvalWorkflowService';
import { isJobOrderNumberUnique, resolveOrderJobNumber } from '../../services/jobOrderService';

interface CreatePlanningJobModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveJob: (job: PlanningJob) => void;
}

export const CreatePlanningJobModal: React.FC<CreatePlanningJobModalProps> = ({
  isOpen,
  onClose,
  onSaveJob,
}) => {
  const { allMachineDefinitions, csOrders, planningJobs } = useErpData();
  const { user, permissions } = useAuth();

  const [entryMode, setEntryMode] = useState<'sales_order' | 'exceptional'>('sales_order');
  const [selectedCsOrderId, setSelectedCsOrderId] = useState<string>('');
  const [exceptionalReason, setExceptionalReason] = useState<string>('');

  // Form fields for real user input
  const [jobId, setJobId] = useState('');
  const [customer, setCustomer] = useState('');
  const [bagType, setBagType] = useState<BagType>('Bag');
  const [width, setWidth] = useState<number>(22);
  const [gast, setGast] = useState<number>(10);
  const [length, setLength] = useState<number>(28);
  const [sealing, setSealing] = useState<number>(2);
  const [qtyBags, setQtyBags] = useState<number>(25000);
  const [handColor, setHandColor] = useState('White');
  const [convertingMachine, setConvertingMachine] = useState<string>(allMachineDefinitions[0]?.name || 'Twist1');
  const [slittingMachine, setSlittingMachine] = useState<string>(SLITTING_MACHINES_LIST[0]?.name || 'Slitter 1 Jumbo');
  const [initialStatus, setInitialStatus] = useState<'Unscheduled' | 'Printing' | 'Converting'>('Unscheduled');
  const [isExternalPrinting, setIsExternalPrinting] = useState(false);
  const [deliveryDate, setDeliveryDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split('T')[0];
  });

  // Mandatory Carton Dimensions (Section 4 & 5)
  const [cartonWidth, setCartonWidth] = useState<number>(40);
  const [cartonLength, setCartonLength] = useState<number>(50);
  const [cartonHeight, setCartonHeight] = useState<number>(35);
  const [cartonTolerance, setCartonTolerance] = useState<number>(1.5);
  const [bagsPerCarton, setBagsPerCarton] = useState<number>(500);

  const [error, setError] = useState<string | null>(null);

  const eligibleSalesOrders = useMemo(() => {
    const scheduledKeys = new Set(
      planningJobs.flatMap((j) =>
        [j.id, j.jobOrderNumber, j.salesOrderId, j.csOrderId]
          .filter(Boolean)
          .map((s) => String(s).trim().toUpperCase())
      )
    );
    return csOrders.filter((o) => {
      if (o.isDraft || o.isCancelled) return false;
      const gate = validateTransferGate(o);
      if (!gate.canTransfer) return false;
      const key = resolveOrderJobNumber(o).toUpperCase();
      return !scheduledKeys.has(key) && !scheduledKeys.has(o.id.toUpperCase());
    });
  }, [csOrders, planningJobs]);

  const selectedCsOrder: CSOrder | undefined = useMemo(
    () => csOrders.find((o) => o.id === selectedCsOrderId),
    [csOrders, selectedCsOrderId]
  );

  // Auto-calculated fields
  const autoCylinder = length > 0 ? String(length + sealing) : '30';
  const autoPaperWidth = width > 0 && gast > 0 ? String(2 * width + 2 * gast + 2) : '66';
  const autoDescription = selectedCsOrder?.bagDescription || `Twist,${bagType},${customer || 'Customer'},${width}*${gast}*${length}`;
  const cartonsNeeded = Math.ceil(qtyBags / (bagsPerCarton || 500));

  useEffect(() => {
    if (isOpen) {
      setEntryMode('sales_order');
      setExceptionalReason('');
      setInitialStatus('Unscheduled');
      setError(null);
      if (eligibleSalesOrders.length > 0) {
        setSelectedCsOrderId(eligibleSalesOrders[0].id);
      } else {
        setSelectedCsOrderId('');
        setJobId(`EXC-${Math.floor(261300 + Math.random() * 699)}`);
      }
    }
  }, [isOpen, eligibleSalesOrders]);

  const printEligibility = useMemo(
    () =>
      canScheduleJobInPrinting({
        printedOrPlain: entryMode === 'sales_order' ? selectedCsOrder?.printedOrPlain : undefined,
        isExternalPrinting,
        printStatus: isExternalPrinting ? 'OUT' : 'In House',
        numberOfColors: entryMode === 'sales_order' ? selectedCsOrder?.numberOfColors : undefined,
      }),
    [entryMode, selectedCsOrder, isExternalPrinting]
  );

  useEffect(() => {
    if (entryMode === 'sales_order' && selectedCsOrder) {
      const canonical = resolveOrderJobNumber(selectedCsOrder);
      setJobId(canonical);
      setCustomer(selectedCsOrder.clientName || selectedCsOrder.client || '');
      if (typeof selectedCsOrder.width === 'number') setWidth(selectedCsOrder.width);
      if (typeof selectedCsOrder.gast === 'number') setGast(selectedCsOrder.gast);
      if (typeof selectedCsOrder.length === 'number') setLength(selectedCsOrder.length);
      if (typeof selectedCsOrder.sealing === 'number') setSealing(selectedCsOrder.sealing);
      const q = Number(selectedCsOrder.bagsQuantity ?? selectedCsOrder.orderQty ?? 0);
      if (q > 0) setQtyBags(q);
      if (selectedCsOrder.handColor) setHandColor(selectedCsOrder.handColor);
      if (selectedCsOrder.deliveryDate) setDeliveryDate(selectedCsOrder.deliveryDate);
      if (typeof selectedCsOrder.cartonWidth === 'number') setCartonWidth(selectedCsOrder.cartonWidth);
      if (typeof selectedCsOrder.cartonLength === 'number') setCartonLength(selectedCsOrder.cartonLength);
      if (typeof selectedCsOrder.cartonHeight === 'number') setCartonHeight(selectedCsOrder.cartonHeight);
      setIsExternalPrinting(Boolean(selectedCsOrder.isExternalPrinting));
    }
  }, [entryMode, selectedCsOrder]);

  useEffect(() => {
    if (!printEligibility.allowed && initialStatus === 'Printing') {
      setInitialStatus('Converting');
    }
  }, [printEligibility.allowed, initialStatus]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (entryMode === 'sales_order') {
      if (!selectedCsOrder) {
        setError('لا يمكن إنشاء أمر تصنيع بدون أمر بيع معتمد ومحوّل من قسم خدمة العملاء و MRP. اختر أمر بيع جاهز أو استخدم التصريح الاستثنائي للمسؤول.');
        return;
      }
      const gate = validateTransferGate(selectedCsOrder);
      if (!gate.canTransfer) {
        setError(`الأمر غير مستوفي للاعتمادات الأربعة: ${gate.summaryText}`);
        return;
      }
    } else {
      if (!permissions.isAdmin) {
        setError('Only System Administrators can create an exceptional manufacturing job without a Sales Order.');
        return;
      }
      if (exceptionalReason.trim().length < 6) {
        setError('A clear audited authorization reason (at least 6 characters) is required for an exceptional job.');
        return;
      }
      const uniq = isJobOrderNumberUnique(jobId, csOrders, planningJobs);
      if (!uniq.unique) {
        setError(`Job Order number "${jobId}" is already in use (${uniq.conflictSource}: ${uniq.conflictId}). Enter a globally unique Job Order #.`);
        return;
      }
    }

    const sanitizedJobId = jobId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (!sanitizedJobId) {
      setError('يرجى إدخال رقم أمر شغل صحيح (حروف إنجليزية وأرقام أو - فقط)');
      return;
    }
    if (!customer.trim()) {
      setError('يرجى إدخال اسم العميل الحقيقي (Customer Name)');
      return;
    }
    if (cartonWidth <= 0 || cartonLength <= 0 || cartonHeight <= 0) {
      setError('أبعاد الكرتونة (العرض، الطول، الارتفاع) إلزامية وفقاً لتعليمات قسم التخطيط.');
      return;
    }

    if (initialStatus === 'Printing' && !printEligibility.allowed) {
      setError(printEligibility.reason || 'Plain / External Printing orders cannot enter Printing.');
      return;
    }

    const effectiveStatus = !printEligibility.allowed && initialStatus === 'Printing' ? 'Converting' : initialStatus;
    const isPlainSelected = entryMode === 'sales_order' && selectedCsOrder?.printedOrPlain === 'Plain';
    const canonicalJobNumber = selectedCsOrder ? resolveOrderJobNumber(selectedCsOrder) : sanitizedJobId;

    const newJob: PlanningJob = {
      id: selectedCsOrder ? selectedCsOrder.id : sanitizedJobId,
      jobOrderNumber: canonicalJobNumber,
      salesOrderId: selectedCsOrder ? (selectedCsOrder.salesOrderId || selectedCsOrder.id) : undefined,
      csOrderId: selectedCsOrder ? selectedCsOrder.id : undefined,
      planningJobId: selectedCsOrder ? selectedCsOrder.id : sanitizedJobId,
      manufacturingOrderId: selectedCsOrder ? selectedCsOrder.id : sanitizedJobId,
      isExceptionalJob: entryMode === 'exceptional',
      exceptionalReason: entryMode === 'exceptional' ? exceptionalReason.trim() : undefined,
      exceptionalAuthorizedBy: entryMode === 'exceptional' ? (user?.name || user?.email || 'Admin') : undefined,
      exceptionalAuthorizedAt: entryMode === 'exceptional' ? new Date().toISOString() : undefined,
      transferredFromCsAt: selectedCsOrder ? (selectedCsOrder.transferredAt || new Date().toISOString()) : undefined,
      transferredFromCsBy: selectedCsOrder ? (selectedCsOrder.transferredBy || user?.name) : undefined,
      artworkVersionNumber: selectedCsOrder?.latestArtworkVersion,
      bag3dConfigId: selectedCsOrder?.bag3dConfigId,
      bag3dApproved: selectedCsOrder?.bag3dApproved,
      poNumber: selectedCsOrder?.po || `PO-${sanitizedJobId}`,
      customer: customer.trim(),
      bagDescription: autoDescription,
      qtyBags: Number(qtyBags) || 25000,
      onHand: 0,
      producedQty: 0,
      scrapQty: 0,
      progressPercent: 0,
      jobOrderDate: new Date().toISOString().split('T')[0],
      deliveryType: (selectedCsOrder?.deliveryType === 'Direct' || selectedCsOrder?.deliveryType === 'Export'
        ? selectedCsOrder.deliveryType
        : 'Scheduled'),
      deliveryDate: deliveryDate,
      deadline: deliveryDate,
      cylinder: autoCylinder,
      bagType: bagType,
      handColor: handColor,
      mrpPaperReady: Boolean(selectedCsOrder?.mrp),
      mrpCartonReady: Boolean(selectedCsOrder?.mrp),
      machine: isExternalPrinting ? 'External Flexo' : convertingMachine,
      convertingMachine: convertingMachine,
      slittingMachine: slittingMachine,
      status: effectiveStatus,
      productionStatus: 'Not Started',
      printStatus: isPlainSelected ? 'Pending' : isExternalPrinting ? 'OUT' : 'In House',
      isExternalPrinting: !isPlainSelected && isExternalPrinting,
      colorsCount: isPlainSelected ? 0 : selectedCsOrder?.numberOfColors && selectedCsOrder.numberOfColors !== '-' ? Number(selectedCsOrder.numberOfColors) : undefined,
      widthCm: Number(width),
      gussetCm: Number(gast),
      lengthCm: Number(length),
      paperWidthCm: Number(autoPaperWidth) || 66,
      cartonWidth: Number(cartonWidth),
      cartonLength: Number(cartonLength),
      cartonHeight: Number(cartonHeight),
      cartonTolerance: Number(cartonTolerance) || 1.5,
      cartonsNeeded: cartonsNeeded,
      cartonsReserved: 0,
      cartonStockAvailable: 0,
      paperStockAvailable: 0,
      paperStockReserved: 0,
      materialReservationStatus: 'Not Reserved',
      isHighRisk: false,
    };

    onSaveJob(newJob);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-200 text-slate-800 dark:text-slate-100 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center font-bold shadow-md shadow-emerald-500/20">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black tracking-tight">
                Schedule Manufacturing Job from Sales Order
              </h3>
              <p className="text-xs text-slate-400">
                Sales Orders are the official starting point (4 approvals required before manufacturing)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          {/* Source Selection: Approved Sales Order vs Admin Exceptional Override */}
          <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEntryMode('sales_order')}
                className={`px-3 py-1.5 rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  entryMode === 'sales_order'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-600'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Approved Sales Order ({eligibleSalesOrders.length} ready)</span>
              </button>

              {permissions.isAdmin && (
                <button
                  type="button"
                  onClick={() => setEntryMode('exceptional')}
                  className={`px-3 py-1.5 rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                    entryMode === 'exceptional'
                      ? 'bg-amber-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-600'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Admin Exceptional Override</span>
                </button>
              )}
            </div>

            {entryMode === 'sales_order' ? (
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Select Approved Sales Order (CS + Artwork + Plate + MRP Approved) *
                </label>
                {eligibleSalesOrders.length === 0 ? (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs">
                    No unscheduled Sales Orders have completed all 4 department approvals yet. Approve &amp; Transfer a Sales Order in CS System first.
                  </div>
                ) : (
                  <select
                    value={selectedCsOrderId}
                    onChange={(e) => setSelectedCsOrderId(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-bold text-slate-900 dark:text-white"
                  >
                    {eligibleSalesOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {resolveOrderJobNumber(o)} — {o.clientName || o.client} ({o.bagDescription}) · Qty:{' '}
                        {o.bagsQuantity ?? o.orderQty ?? 0}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : (
              <div>
                <label className="font-bold text-amber-700 dark:text-amber-400 block mb-1">
                  Audited Exceptional Authorization Reason *
                </label>
                <input
                  type="text"
                  value={exceptionalReason}
                  onChange={(e) => setExceptionalReason(e.target.value)}
                  placeholder="e.g. Emergency machine test run / sample order authorized by Plant Director"
                  className="w-full bg-white dark:bg-slate-900 border border-amber-400 rounded-xl px-3 py-2 font-semibold"
                  required
                />
              </div>
            )}
          </div>

          {/* 1. Identification & Customer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                رقم أمر الشغل (Job Order #) *
              </label>
              <input
                type="text"
                value={jobId}
                onChange={(e) => setJobId(e.target.value)}
                readOnly={entryMode === 'sales_order' && Boolean(selectedCsOrder)}
                placeholder="e.g. JO-26-1001"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                required
              />
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                اسم العميل الحقيقي (Customer Name) *
              </label>
              <input
                type="text"
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                placeholder="e.g. صيدليات العزبي / كارفور مصر"
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-bold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                required
              />
            </div>
          </div>

          {/* 2. Bag Specs: Width, Gusset, Length, Sealing */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-950/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
            <span className="font-bold text-emerald-600 dark:text-emerald-400 block text-xs">
              أبعاد ومواصفات الكيس (Bag Dimensions)
            </span>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="text-[11px] text-slate-500 block mb-0.5">العرض W (سم)</label>
                <input
                  type="number"
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                />
              </div>

              <div>
                <label className="text-[11px] text-slate-500 block mb-0.5">الجنب G (سم)</label>
                <input
                  type="number"
                  value={gast}
                  onChange={(e) => setGast(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                />
              </div>

              <div>
                <label className="text-[11px] text-slate-500 block mb-0.5">الطول L (سم)</label>
                <input
                  type="number"
                  value={length}
                  onChange={(e) => setLength(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                />
              </div>

              <div>
                <label className="text-[11px] text-slate-500 block mb-0.5">القفلة Sealing</label>
                <input
                  type="number"
                  value={sealing}
                  onChange={(e) => setSealing(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                />
              </div>
            </div>

            {/* Auto calculations pills */}
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px]">
              <span className="p-1.5 bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 rounded-lg font-mono font-bold">
                Cylinder Auto: {autoCylinder} cm
              </span>
              <span className="p-1.5 bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 border border-blue-300 dark:border-blue-700 rounded-lg font-mono font-bold">
                Paper Web Auto: {autoPaperWidth} cm
              </span>
            </div>
          </div>

          {/* 3. Mandatory Carton Dimensions (Section 4 & 5 Requirements) */}
          <div className="p-3.5 bg-amber-50/60 dark:bg-amber-950/30 rounded-2xl border border-amber-300/80 dark:border-amber-500/40 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-amber-700 dark:text-amber-400 block text-xs flex items-center gap-1.5">
                <Boxes className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>أبعاد الكرتونة الإلزامية (3 حقول منفصلة)</span>
              </span>
              <span className="text-[10px] bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 px-2 py-0.5 rounded-full font-mono font-bold">
                سماحية: ±{cartonTolerance} سم
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-0.5">
                  العرض W (سم) *
                </label>
                <input
                  type="number"
                  value={cartonWidth}
                  onChange={(e) => setCartonWidth(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-900 border border-amber-400 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                  required
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-0.5">
                  الطول L (سم) *
                </label>
                <input
                  type="number"
                  value={cartonLength}
                  onChange={(e) => setCartonLength(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-900 border border-amber-400 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                  required
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-0.5">
                  الارتفاع H (سم) *
                </label>
                <input
                  type="number"
                  value={cartonHeight}
                  onChange={(e) => setCartonHeight(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-900 border border-amber-400 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                  required
                />
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
              <span>الكراتين المطلوبة المحسوبة: <b className="font-mono text-amber-600 dark:text-amber-300">{cartonsNeeded} كرتونة</b></span>
              <span>سماحية م/ أسماء: ±1.5 سم</span>
            </div>
          </div>

          {/* 4. Quantity, Machines, Stage & Delivery Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                الكمية المطلوبة (أكياس)
              </label>
              <input
                type="number"
                value={qtyBags}
                onChange={(e) => setQtyBags(Number(e.target.value))}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-mono font-bold"
                required
              />
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                ماكينة التشكيل (Converting Line)
              </label>
              <select
                value={convertingMachine}
                onChange={(e) => setConvertingMachine(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-bold"
              >
                {allMachineDefinitions
                  .filter((m) => m.category !== 'Printing')
                  .map((m) => (
                  <option key={m.id} value={m.name}>
                    {m.name} ({m.type})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                الحالة المبدئية (Stage)
              </label>
              <select
                value={initialStatus}
                onChange={(e) => setInitialStatus(e.target.value as 'Unscheduled' | 'Printing' | 'Converting')}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-bold"
              >
                <option value="Unscheduled">Unscheduled (غير مجدول)</option>
                <option value="Printing" disabled={!printEligibility.allowed}>
                  Printing (طباعة){!printEligibility.allowed ? ' — غير متاح للسادة / الخارجي' : ''}
                </option>
                <option value="Converting">Converting (تشكيل)</option>
              </select>
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                تاريخ التسليم (Delivery Date)
              </label>
              <input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-bold"
                required
              />
            </div>
          </div>

          {/* External Printing Toggle (OUT Status) */}
          <div className="flex items-center justify-between p-3 bg-purple-50/60 dark:bg-purple-950/30 rounded-xl border border-purple-200 dark:border-purple-800">
            <div>
              <span className="font-bold text-purple-900 dark:text-purple-300 block">
                طباعة خارجية (External Printing - حالة OUT)
              </span>
              <span className="text-[11px] text-purple-600 dark:text-purple-400">
                تحديد هذا الخيار يعرض حالة الأوردر كـ "OUT" بدلاً من "HOLD"
              </span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={isExternalPrinting}
                onChange={(e) => setIsExternalPrinting(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600" />
            </label>
          </div>

          {/* Footer Submit */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl hover:bg-slate-200 cursor-pointer"
            >
              إلغاء
            </button>

            <button
              type="submit"
              className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/25 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>حفظ أمر الشغل الحقيقي 🚀</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
