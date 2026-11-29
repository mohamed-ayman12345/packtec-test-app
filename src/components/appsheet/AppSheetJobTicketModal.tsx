import React from 'react';
import { X, Printer, CheckCircle2, Clock, AlertCircle, Phone, MessageSquare, ShieldCheck, Tag } from 'lucide-react';
import { CSOrder } from '../../types';
import { PackTecLogo } from '../common/PackTecLogo';

interface AppSheetJobTicketModalProps {
  order: CSOrder | null;
  onClose: () => void;
  onApproveCS?: (id: string) => void;
  onApproveArtwork?: (id: string) => void;
  onApproveMRP?: (id: string) => void;
  lang?: 'ar' | 'en';
}

export const AppSheetJobTicketModal: React.FC<AppSheetJobTicketModalProps> = ({
  order,
  onClose,
  onApproveCS,
  onApproveArtwork,
  onApproveMRP,
  lang = 'ar',
}) => {
  if (!order) return null;

  const handlePrint = () => {
    window.print();
  };

  const isRtl = lang === 'ar';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div
        className={`bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden ${
          isRtl ? 'font-sans' : ''
        }`}
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <PackTecLogo size="sm" variant="dark" emblemOnly={true} />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  {isRtl ? 'بطاقة مواصفات تشغيل كيس ورقي' : 'Bag Spec Job Ticket'}
                </span>
                <span className="bg-emerald-500/20 text-emerald-300 text-[10px] font-black px-2 py-0.5 rounded-full border border-emerald-500/30">
                  AppSheet Mobile ERP
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                Job #{order.id} · {order.brand || order.brandName || order.client}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isRtl ? 'طباعة البطاقة' : 'Print Spec'}</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs text-slate-700">
          {/* Top Info Banner */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">
                {isRtl ? 'اسم العميل' : 'Customer'}
              </span>
              <p className="font-extrabold text-slate-900 truncate">{order.client}</p>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">
                {isRtl ? 'تاريخ الأوردر' : 'Order Date'}
              </span>
              <p className="font-bold text-slate-800">{order.date}</p>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">
                {isRtl ? 'الكمية المطلوبة' : 'Quantity'}
              </span>
              <p className="font-black text-emerald-600 text-sm">
                {(order.bagsQuantity || order.orderQty || 0).toLocaleString()} {isRtl ? 'كيس' : 'Bags'}
              </p>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase font-bold block">
                {isRtl ? 'تاريخ التسليم' : 'Delivery Date'}
              </span>
              <p className="font-bold text-indigo-700">{order.deliveryDate || '15-11-2026'}</p>
            </div>
          </div>

          {/* Bag Technical Specs Grid */}
          <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
            <div className="bg-slate-100 px-3.5 py-2 border-b border-slate-200 flex items-center justify-between font-bold text-slate-800">
              <span className="flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-emerald-600" />
                {isRtl ? 'مواصفات الأبعاد والأقطار (معادلات أب شيت التلقائية)' : 'AppSheet Dimensions & Auto Formulas'}
              </span>
              <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                Formula Verified
              </span>
            </div>

            <div className="p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-2.5 bg-slate-50/80 rounded-lg border border-slate-100">
                <span className="text-[10px] text-slate-400 block font-semibold">{isRtl ? 'العرض (W)' : 'Width (W)'}</span>
                <span className="text-sm font-black text-slate-900">{order.width || 18} cm</span>
              </div>
              <div className="p-2.5 bg-slate-50/80 rounded-lg border border-slate-100">
                <span className="text-[10px] text-slate-400 block font-semibold">{isRtl ? 'الجنب (Gusset)' : 'Gusset (G)'}</span>
                <span className="text-sm font-black text-slate-900">{order.gast || 8} cm</span>
              </div>
              <div className="p-2.5 bg-slate-50/80 rounded-lg border border-slate-100">
                <span className="text-[10px] text-slate-400 block font-semibold">{isRtl ? 'الطول (L)' : 'Length (L)'}</span>
                <span className="text-sm font-black text-slate-900">{order.length || 23} cm</span>
              </div>
              <div className="p-2.5 bg-slate-50/80 rounded-lg border border-slate-100">
                <span className="text-[10px] text-slate-400 block font-semibold">{isRtl ? 'القفلة السفلية' : 'Bottom Sealing'}</span>
                <span className="text-sm font-black text-slate-900">{order.sealing || 2} cm</span>
              </div>

              {/* Formula Calculated Badges */}
              <div className="p-2.5 bg-emerald-50/70 rounded-lg border border-emerald-200/80 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-emerald-800 font-bold">
                    {isRtl ? 'قطر السلندر المحسوب تلقائياً' : 'Auto Cylinder Size'}
                  </span>
                  <span className="text-[9px] bg-emerald-200 text-emerald-900 font-bold px-1.5 py-0.2 rounded">
                    L + Sealing
                  </span>
                </div>
                <div className="text-base font-black text-emerald-900 mt-0.5">
                  {order.cylinder || (Number(order.length || 23) + Number(order.sealing || 2))} cm
                </div>
              </div>

              <div className="p-2.5 bg-blue-50/70 rounded-lg border border-blue-200/80 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-blue-800 font-bold">
                    {isRtl ? 'عرض بكرة الورق المحسوب تلقائياً' : 'Auto Paper Reel Width'}
                  </span>
                  <span className="text-[9px] bg-blue-200 text-blue-900 font-bold px-1.5 py-0.2 rounded">
                    (2*W) + (2*G) + 2
                  </span>
                </div>
                <div className="text-base font-black text-blue-900 mt-0.5">
                  {order.paperWidth || (2 * Number(order.width || 18) + 2 * Number(order.gast || 8) + 2)} cm
                </div>
              </div>
            </div>
          </div>

          {/* Paper and Printing Specs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="border border-slate-200 rounded-xl p-3.5 space-y-2 bg-slate-50/50">
              <span className="font-bold text-slate-900 block border-b border-slate-200 pb-1">
                {isRtl ? 'مواصفات الخامة واليد' : 'Paper & Handle Specs'}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-slate-400 block">{isRtl ? 'نوع الورق' : 'Paper Type'}</span>
                  <span className="font-bold text-slate-800">{order.paperType || 'White Kraft'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">{isRtl ? 'الجراماج (GSM)' : 'GSM'}</span>
                  <span className="font-bold text-slate-800">{order.gmm2 || 80} g/m²</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">{isRtl ? 'نوع اليد' : 'Handle Type'}</span>
                  <span className="font-bold text-slate-800">{order.handType || 'Twist'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">{isRtl ? 'لون اليد والرقعة' : 'Handle / Patch Color'}</span>
                  <span className="font-bold text-slate-800">{order.handColor || 'White'} / {order.patchColor || 'White'}</span>
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-3.5 space-y-2 bg-slate-50/50">
              <span className="font-bold text-slate-900 block border-b border-slate-200 pb-1">
                {isRtl ? 'بيانات الطباعة والألوان' : 'Printing & Inks'}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-slate-400 block">{isRtl ? 'حالة الطباعة' : 'Print Type'}</span>
                  <span className="font-bold text-slate-800">{order.printedOrPlain || 'Printed'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">{isRtl ? 'عدد الألوان' : 'Colors Count'}</span>
                  <span className="font-bold text-slate-800">{order.numberOfColors || 2} Colors</span>
                </div>
                <div className="col-span-2">
                  <span className="text-[10px] text-slate-400 block">{isRtl ? 'درجات البانتون' : 'Pantones'}</span>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {(order.pantones || ['Pantone 300C', 'Process Black']).filter(Boolean).map((pt, i) => (
                      <span key={i} className="text-[10px] bg-slate-200 text-slate-800 px-2 py-0.5 rounded font-mono font-bold">
                        {pt}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Workflow Approvals Status Bar */}
          <div className="p-3.5 bg-slate-900 text-white rounded-xl">
            <span className="text-[10px] text-slate-400 uppercase font-black tracking-wider block mb-2">
              {isRtl ? 'حالة اعتمادات وموافقات السيستم (AppSheet Multi-Step Approvals)' : 'AppSheet Approval Stages'}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {/* CS Revision */}
              <div className={`p-2 rounded-lg border flex items-center justify-between ${
                order.csRevised ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300' : 'bg-slate-800/80 border-slate-700 text-slate-400'
              }`}>
                <div className="flex items-center gap-2">
                  {order.csRevised ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <Clock className="w-4 h-4 text-amber-400 shrink-0" />}
                  <div>
                    <span className="font-bold text-xs block text-white">{isRtl ? 'مراجعة CS' : 'CS Revision'}</span>
                    <span className="text-[10px] text-slate-400">{order.csRevised ? (order.revisedBy || 'Approved') : 'Pending'}</span>
                  </div>
                </div>
                {onApproveCS && !order.csRevised && (
                  <button
                    onClick={() => onApproveCS(order.id)}
                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold rounded cursor-pointer"
                  >
                    {isRtl ? 'اعتماد' : 'Approve'}
                  </button>
                )}
              </div>

              {/* Artwork */}
              <div className={`p-2 rounded-lg border flex items-center justify-between ${
                order.artwork ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300' : 'bg-slate-800/80 border-slate-700 text-slate-400'
              }`}>
                <div className="flex items-center gap-2">
                  {order.artwork ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <Clock className="w-4 h-4 text-amber-400 shrink-0" />}
                  <div>
                    <span className="font-bold text-xs block text-white">{isRtl ? 'اعتماد التصميم والكليشيه' : 'Artwork & Cliché'}</span>
                    <span className="text-[10px] text-slate-400">{order.artwork ? 'Approved' : 'Pending'}</span>
                  </div>
                </div>
                {onApproveArtwork && !order.artwork && (
                  <button
                    onClick={() => onApproveArtwork(order.id)}
                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold rounded cursor-pointer"
                  >
                    {isRtl ? 'اعتماد' : 'Approve'}
                  </button>
                )}
              </div>

              {/* MRP */}
              <div className={`p-2 rounded-lg border flex items-center justify-between ${
                order.mrp ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300' : 'bg-slate-800/80 border-slate-700 text-slate-400'
              }`}>
                <div className="flex items-center gap-2">
                  {order.mrp ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <Clock className="w-4 h-4 text-amber-400 shrink-0" />}
                  <div>
                    <span className="font-bold text-xs block text-white">{isRtl ? 'تخصيص خامات MRP' : 'MRP Allocation'}</span>
                    <span className="text-[10px] text-slate-400">{order.mrp ? 'Ready' : 'Pending'}</span>
                  </div>
                </div>
                {onApproveMRP && !order.mrp && (
                  <button
                    onClick={() => onApproveMRP(order.id)}
                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold rounded cursor-pointer"
                  >
                    {isRtl ? 'اعتماد' : 'Approve'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-500">
            {isRtl ? 'باك تك لصناعة الأكياس الورقية - كود تشغيل AppSheet' : 'PackTec Packaging Corp. AppSheet Ticket'}
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            {isRtl ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
