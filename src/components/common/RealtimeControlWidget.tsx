import React, { useState, useEffect } from 'react';
import {
  Radio,
  Play,
  Pause,
  ChevronDown,
  X,
} from 'lucide-react';
import { realtimePollingService } from '../../services/realtimePollingService';
import { RealtimeToastEvent } from '../../types/realtime';

export const RealtimeControlWidget: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isActive, setIsActive] = useState(realtimePollingService.isPolling());
  const [intervalMs, setIntervalMs] = useState(realtimePollingService.getPollInterval());
  const [history, setHistory] = useState<RealtimeToastEvent[]>([]);

  useEffect(() => {
    const unsub = realtimePollingService.subscribe(() => {
      setHistory(realtimePollingService.getHistory().slice(0, 6));
    });
    return () => unsub();
  }, []);

  const togglePolling = () => {
    const nextState = !isActive;
    setIsActive(nextState);
    realtimePollingService.setPollingActive(nextState);
  };

  const changeInterval = (ms: number) => {
    setIntervalMs(ms);
    realtimePollingService.setPollInterval(ms);
  };

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all shadow-xs cursor-pointer ${
          isActive
            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
            : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
        }`}
        title="Real-time Feed Settings"
      >
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
        </span>
        <span className="font-mono">Live Sync</span>
        <ChevronDown className="w-3 h-3 opacity-60" />
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />

          <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-4 z-50 animate-in fade-in zoom-in-95 duration-150 text-slate-800 dark:text-slate-100 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-emerald-500 animate-pulse" />
                <span className="font-black text-sm">Real-time Stream Center</span>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-3 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold block">Live Alert Stream</span>
                  <span className="text-[11px] text-slate-400">
                    Real-time ERP notifications
                  </span>
                </div>
                <button
                  onClick={togglePolling}
                  className={`px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isActive ? 'Active' : 'Enable'}</span>
                </button>
              </div>

              <div>
                <span className="text-[11px] text-slate-500 font-semibold block mb-1.5">
                  Refresh Frequency:
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { label: '5s (Fast)', ms: 5000 },
                    { label: '12s (Normal)', ms: 12000 },
                    { label: '30s (Slow)', ms: 30000 },
                  ].map((freq) => (
                    <button
                      key={freq.ms}
                      onClick={() => changeInterval(freq.ms)}
                      className={`py-1.5 px-2 rounded-lg font-bold text-center border text-[11px] transition-all cursor-pointer ${
                        intervalMs === freq.ms
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {freq.label}
                    </button>
                  ))}
                </div>
              </div>

              {history.length > 0 ? (
                <div className="space-y-1.5 pt-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 block">
                    Recent Events
                  </span>
                  <div className="space-y-1 max-h-36 overflow-y-auto no-scrollbar">
                    {history.map((h) => (
                      <div
                        key={h.id}
                        className="p-2 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200/50 dark:border-slate-800 text-[11px] flex items-center justify-between"
                      >
                        <span className="font-semibold truncate max-w-[190px]">
                          {h.title}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono shrink-0">
                          {h.timestamp}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 text-center">
                  All changes sync in real time with the production database.
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
