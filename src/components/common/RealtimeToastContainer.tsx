import React, { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Activity,
  CheckCircle2,
  AlertTriangle,
  X,
  ArrowRight,
  Gauge,
  Radio,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RealtimeToastEvent } from '../../types/realtime';
import { realtimePollingService } from '../../services/realtimePollingService';

interface RealtimeToastContainerProps {
  onSelectOrder?: (orderId: string) => void;
  onNavigateToMachines?: () => void;
}

export const RealtimeToastContainer: React.FC<RealtimeToastContainerProps> = ({
  onSelectOrder,
  onNavigateToMachines,
}) => {
  const [toasts, setToasts] = useState<RealtimeToastEvent[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(false);

  useEffect(() => {
    const unsubscribe = realtimePollingService.subscribe((event) => {
      setToasts((prev) => [event, ...prev.slice(0, 4)]); // Keep at most 4 simultaneous toasts

      // Optional sound chime
      if (soundEnabled && typeof Audio !== 'undefined') {
        try {
          const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.type = 'sine';
          osc.frequency.setValueAtTime(event.type === 'new_order' ? 880 : 587, ctx.currentTime);
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
          osc.start();
          osc.stop(ctx.currentTime + 0.25);
        } catch {
          // Audio error ignored
        }
      }

      // Auto dismiss after duration
      const timer = setTimeout(() => {
        setToasts((current) => current.filter((t) => t.id !== event.id));
      }, event.durationMs || 6500);

      return () => clearTimeout(timer);
    });

    return () => {
      unsubscribe();
    };
  }, [soundEnabled]);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none select-none">
      {toasts.map((toast) => {
        const isOrder = toast.type === 'new_order';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-2xl p-4 shadow-2xl border transition-all duration-300 animate-in slide-in-from-bottom-5 fade-in ${
              isOrder
                ? 'bg-slate-900/95 border-emerald-500/40 text-white backdrop-blur-md ring-1 ring-emerald-500/20'
                : toast.priority === 'urgent'
                ? 'bg-slate-900/95 border-rose-500/50 text-white backdrop-blur-md ring-1 ring-rose-500/20'
                : 'bg-slate-900/95 border-amber-500/40 text-white backdrop-blur-md ring-1 ring-amber-500/20'
            }`}
          >
            {/* Header: Type, Timestamp & Close */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 shadow-md ${
                    isOrder
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : toast.priority === 'urgent'
                      ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                      : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                  }`}
                >
                  {isOrder ? (
                    <ShoppingBag className="w-4 h-4" />
                  ) : toast.priority === 'urgent' ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : (
                    <Activity className="w-4 h-4" />
                  )}
                </div>

                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] uppercase tracking-wider font-mono font-bold text-slate-400">
                      {isOrder ? 'New Sales Order' : 'Shopfloor Machine Update'}
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  </div>
                  <h4 className="text-xs font-black text-white leading-tight">
                    {toast.title}
                  </h4>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <span className="text-[10px] text-slate-500 font-mono">{toast.timestamp}</span>
                <button
                  onClick={() => removeToast(toast.id)}
                  className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Body Description */}
            <p className="text-xs text-slate-300 mt-2 font-normal leading-relaxed">
              {toast.message}
            </p>

            {/* Custom Payload Content (Order or Machine Details) */}
            {isOrder && toast.orderPayload && (
              <div className="mt-2.5 p-2 rounded-xl bg-slate-950/70 border border-slate-800/80 text-[11px] flex items-center justify-between">
                <div>
                  <span className="text-slate-400 font-medium">Bags: </span>
                  <span className="font-mono font-bold text-emerald-400">
                    {toast.orderPayload.qty.toLocaleString()} pcs
                  </span>
                </div>
                <div className="text-slate-400 text-[10px]">
                  Due: <span className="font-mono text-slate-300 font-semibold">{toast.orderPayload.deliveryDate}</span>
                </div>
              </div>
            )}

            {!isOrder && toast.machinePayload && (
              <div className="mt-2.5 p-2 rounded-xl bg-slate-950/70 border border-slate-800/80 text-[11px] flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-amber-400" />
                  <span className="font-mono font-bold text-white">
                    {toast.machinePayload.speedBpm ? `${toast.machinePayload.speedBpm} bpm` : 'Standby'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400">
                  Load: <span className="text-amber-300 font-bold font-mono">{toast.machinePayload.utilizationPercent}%</span>
                </div>
              </div>
            )}

            {/* Action Bar */}
            <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between">
              <span className="text-[10px] text-slate-500 font-mono">
                {isOrder ? 'Auto Synced to Queue' : 'SCADA Feed'}
              </span>

              {isOrder && onSelectOrder && toast.orderPayload ? (
                <button
                  onClick={() => {
                    onSelectOrder(toast.orderPayload!.id);
                    removeToast(toast.id);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                >
                  <span>Open Order Details</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              ) : onNavigateToMachines ? (
                <button
                  onClick={() => {
                    onNavigateToMachines();
                    removeToast(toast.id);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  <span>View Machine Plans</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
};
