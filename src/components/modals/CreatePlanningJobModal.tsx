import React, { useState, useEffect } from 'react';
import {
  X,
  Plus,
  Package,
  Layers,
  Sparkles,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Truck,
  Boxes,
} from 'lucide-react';
import { PlanningJob, BagType } from '../../types';
import { SLITTING_MACHINES_LIST } from '../../constants/factoryConfig';
import { useErpData } from '../../contexts/ErpDataContext';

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
  const { allMachineDefinitions } = useErpData();
  // Form fields for real user input
  const [jobId, setJobId] = useState('');
  const [customer, setCustomer] = useState('');
  const [bagType, setBagType] = useState<BagType>('Bag');
  const [width, setWidth] = useState<number>(22);
  const [gast, setGast] = useState<number>(10);
  const [length, setLength] = useState<number>(28);
  const [sealing, setSealing] = useState<number>(2);
  const [qtyBags, setQtyBags] = useState<number>(25000);
  const [paperType, setPaperType] = useState('White Kraft 80 GSM');
  const [handColor, setHandColor] = useState('White');
  const [convertingMachine, setConvertingMachine] = useState<string>(allMachineDefinitions[0]?.name || 'Twist1');
  const [slittingMachine, setSlittingMachine] = useState<string>(SLITTING_MACHINES_LIST[0]?.name || 'Slitter 1 Jumbo');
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

  // Auto-calculated fields
  const autoCylinder = length > 0 ? String(length + sealing) : '30';
  const autoPaperWidth = width > 0 && gast > 0 ? String(2 * width + 2 * gast + 2) : '66';
  const autoDescription = `Twist,${bagType},${customer || 'Customer'},${width}*${gast}*${length}`;
  const cartonsNeeded = Math.ceil(qtyBags / (bagsPerCarton || 500));

  useEffect(() => {
    if (isOpen) {
      // Auto-suggest next real Job ID if empty
      if (!jobId) {
        setJobId(`JO-${Math.floor(261300 + Math.random() * 500)}`);
      }
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobId.trim()) {
      setError('يرجى إدخال رقم أمر الشغل (Job Order No.)');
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

    const newJob: PlanningJob = {
      id: jobId.trim(),
      poNumber: `PO-${jobId.trim()}`,
      customer: customer.trim(),
      bagDescription: autoDescription,
      qtyBags: Number(qtyBags) || 25000,
      onHand: 0,
      producedQty: 0,
      scrapQty: 0,
      progressPercent: 0,
      jobOrderDate: new Date().toISOString().split('T')[0],
      deliveryType: 'Scheduled',
      deliveryDate: deliveryDate,
      deadline: deliveryDate,
      cylinder: autoCylinder,
      bagType: bagType,
      handColor: handColor,
      mrpPaperReady: false,
      mrpCartonReady: false,
      machine: isExternalPrinting ? 'External Flexo' : convertingMachine,
      convertingMachine: convertingMachine,
      slittingMachine: slittingMachine,
      status: 'Converting',
      productionStatus: 'Not Started',
      printStatus: isExternalPrinting ? 'OUT' : 'In House',
      isExternalPrinting: isExternalPrinting,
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
                إدخال أمر شغل حقيقي جديد (Manual Real Job Entry)
              </h3>
              <p className="text-xs text-slate-400">
                أدخل بيانات الأوردر الحقيقية بيدك للاختبار والتشغيل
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
                placeholder="e.g. 261350 أو EX262000"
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

          {/* 4. Quantity, Machines & External Printing */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
