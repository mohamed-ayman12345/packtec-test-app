import React from 'react';
import {
  X,
  Printer,
  Calendar,
  Layers,
  Factory,
  User,
  Package,
  FileText,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { Order } from '../../types';
import { useErpData } from '../../contexts/ErpDataContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { OrderAuditHistoryPanel } from '../common/OrderAuditHistoryPanel';

interface OrderDetailsModalProps {
  order: Order | null;
  onClose: () => void;
}

export const OrderDetailsModal: React.FC<OrderDetailsModalProps> = ({ order, onClose }) => {
  const { planningJobs, csOrders } = useErpData();
  const { t, isRTL, translateStatus, formatNumber, formatDate } = useLanguage();
  if (!order) return null;

  const job = planningJobs.find((j) => j.id === order.id);
  const csOrder = csOrders.find((c) => c.id === order.id);
  const cartonW = job?.cartonWidth ?? 0;
  const cartonL = job?.cartonLength ?? 0;
  const cartonH = job?.cartonHeight ?? 0;
  const tolerance = job?.cartonTolerance ?? 1.5;
  const isLocked = job?.materialReservationStatus === 'Reserved';

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-3">
            <span className="font-mono text-lg font-black text-blue-600 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
              {order.id}
            </span>
            <div>
              <h3 className="font-bold text-slate-900 text-base leading-tight">
                {order.customer}
              </h3>
              <span className="text-xs text-slate-500 font-mono">{order.poPi}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="p-2 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="Print Traveler Sheet"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Product Description Banner */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              PRODUCT SPECIFICATION
            </span>
            <div className="text-sm font-semibold text-slate-800 mt-1">
              {order.productDescription}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
              <span className="px-2 py-0.5 bg-white border border-slate-200 rounded font-medium text-slate-600">
                Bag Type: <b>{order.bagType}</b>
              </span>
              <span className="px-2 py-0.5 bg-white border border-slate-200 rounded font-medium text-slate-600">
                Handle: <b>{order.handleType}</b>
              </span>
              <span className="px-2 py-0.5 bg-white border border-slate-200 rounded font-medium text-slate-600">
                Print: <b>{translateStatus(order.isPrinted ? 'Printed' : 'Plain')}</b>
              </span>
              <span className="px-2 py-0.5 bg-white border border-slate-200 rounded font-medium text-slate-600">
                Paper: <b>{order.paperColor} ({order.gsm} gsm)</b>
              </span>
            </div>
          </div>

          {/* Quantities & Weights */}
          <div>
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5">
              {t('sales.totalQty', 'QUANTITY & TONNAGE')}
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
              <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-xl">
                <span className="text-[11px] text-blue-600 font-sans block">Order Qty</span>
                <span className="text-base font-bold text-blue-900">
                  {formatNumber(order.orderQty, 0)} Pcs
                </span>
              </div>
              <div className="p-3 bg-emerald-50/60 border border-emerald-100 rounded-xl">
                <span className="text-[11px] text-emerald-600 font-sans block">Produced</span>
                <span className="text-base font-bold text-emerald-900">
                  {formatNumber(order.producedQty, 0)} Pcs
                </span>
              </div>
              <div className="p-3 bg-amber-50/60 border border-amber-100 rounded-xl">
                <span className="text-[11px] text-amber-600 font-sans block">Remaining</span>
                <span className="text-base font-bold text-amber-900">
                  {formatNumber(order.remainingQty, 0)} Pcs
                </span>
              </div>
              <div className="p-3 bg-purple-50/60 border border-purple-100 rounded-xl">
                <span className="text-[11px] text-purple-600 font-sans block">Total Weight</span>
                <span className="text-base font-bold text-purple-900">
                  {order.totalWeightTon} Ton
                </span>
              </div>
            </div>
          </div>

          {/* Reel & Paper Width Specs */}
          <div>
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5">
              REEL &amp; CUTTING PARAMETERS
            </h4>
            <div className="grid grid-cols-3 gap-3 text-xs font-mono">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[11px] text-slate-500 font-sans block">Paper Width</span>
                <span className="text-sm font-bold text-slate-800">{order.paperWidth} cm</span>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[11px] text-slate-500 font-sans block">Boundel</span>
                <span className="text-sm font-bold text-slate-800">{order.boundel}</span>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <span className="text-[11px] text-slate-500 font-sans block">Adjusted Width</span>
                <span className="text-sm font-bold text-slate-800">{order.adjustedPaperWidth} cm</span>
              </div>
            </div>
          </div>

          {/* Carton Packaging & Reservation Details (Requirements Section 4 & 5) */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-blue-600" />
                <span>CARTON SPECIFICATIONS &amp; STOCK LOCK</span>
              </span>
              <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded font-mono font-semibold">
                Tolerance: ±{tolerance} cm
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs font-mono">
              <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                <span className="text-[10px] text-slate-400 font-sans block">Carton Width (W)</span>
                <span className="text-sm font-bold text-slate-800">{cartonW} cm</span>
              </div>
              <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                <span className="text-[10px] text-slate-400 font-sans block">Carton Length (L)</span>
                <span className="text-sm font-bold text-slate-800">{cartonL} cm</span>
              </div>
              <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                <span className="text-[10px] text-slate-400 font-sans block">Carton Height (H)</span>
                <span className="text-sm font-bold text-slate-800">{cartonH} cm</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/60 text-slate-600">
              <span>
                Carton Code:{' '}
                <b className="font-mono text-slate-800">
                  {cartonL && cartonW && cartonH ? `CTN-${cartonL}${cartonW}${cartonH}` : '—'}
                </b>
              </span>
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  isLocked ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                <CheckCircle2
                  className={`w-3.5 h-3.5 ${isLocked ? 'text-emerald-600' : 'text-amber-500'}`}
                />
                <span>
                  {isLocked
                    ? 'Stock Locked in Warehouse'
                    : job?.materialReservationStatus || 'Not Reserved'}
                </span>
              </span>
            </div>
          </div>

          {/* Shopfloor Status & Assigned Machine */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2 text-xs">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                PRODUCTION STATUS
              </span>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">{t('common.status', 'Status')}:</span>
                <span className="font-semibold text-slate-900">{translateStatus(order.status)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Current Phase:</span>
                <span className="font-semibold text-slate-900">{translateStatus(order.phase)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Assigned Machine:</span>
                <span className="font-mono font-bold text-blue-600">{order.machine || 'Unassigned'}</span>
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2 text-xs">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                TIMELINE &amp; SALES REP
              </span>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Sales Representative:</span>
                <span className="font-semibold text-slate-900">{order.salesRep}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Order Date:</span>
                <span className="font-mono text-slate-700">{formatDate(order.orderDate)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Delivery Deadline:</span>
                <span className="font-mono font-bold text-rose-600">{formatDate(order.deadline)}</span>
              </div>
            </div>
          </div>

          {/* Complete Order Edit History / Audit Log */}
          <OrderAuditHistoryPanel
            csTrail={csOrder?.auditTrail}
            jobTrail={job?.auditTrail}
            compact={true}
          />
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-500 font-mono">Live Firestore Order Record</span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-xl transition-colors cursor-pointer"
          >
            {t('common.close', 'Close Details')}
          </button>
        </div>
      </div>
    </div>
  );
};
