import React from 'react';
import { PackedPlanResult } from './types';
import {
  DollarSign,
  TrendingDown,
  Sparkles,
  AlertCircle,
  ArrowRight,
  PieChart,
  Layers,
  CheckCircle2,
} from 'lucide-react';

interface FinancialCostWidgetProps {
  plan: PackedPlanResult;
  onApplyRecommendation?: (containerId: string) => void;
  onUpdateFreightCost?: (newCost: number) => void;
}

export const FinancialCostWidget: React.FC<FinancialCostWidgetProps> = ({
  plan,
  onApplyRecommendation,
  onUpdateFreightCost,
}) => {
  const { financials, recommendation, skuSummary, utilizationPct, container } = plan;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col gap-4 text-slate-200">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <DollarSign className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Container Financial Analytics
            </h3>
            <p className="text-[10px] text-slate-400">Freight cost allocation & space loss</p>
          </div>
        </div>

        {/* Total Freight Cost Badge / Input */}
        <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1 rounded-xl border border-slate-800">
          <span className="text-[10px] text-slate-400 uppercase font-bold">Ocean Freight:</span>
          <span className="text-xs font-mono font-bold text-emerald-400">
            ${financials.freightCost.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Primary Financial Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {/* Metric 1: Cost per CBM */}
        <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-bold text-slate-400">Freight Rate / CBM</span>
          <div className="text-lg font-black font-mono text-white mt-1">
            ${financials.costPerCbmUSD.toFixed(1)}
            <span className="text-[10px] font-normal text-slate-500 ml-1">/ CBM</span>
          </div>
          <span className="text-[10px] text-emerald-400 font-mono mt-1">
            ${financials.costPerKgUSD.toFixed(2)}/kg
          </span>
        </div>

        {/* Metric 2: Wasted Space Monetary Cost */}
        <div className="p-3 bg-slate-950/60 rounded-xl border border-rose-950/60 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-bold text-rose-400 flex items-center gap-1">
            <TrendingDown className="w-3 h-3 text-rose-400" />
            <span>Unused Space Loss</span>
          </span>
          <div className="text-lg font-black font-mono text-rose-400 mt-1">
            ${financials.emptyCostUSD.toLocaleString()}
          </div>
          <span className="text-[10px] text-slate-400 font-mono mt-1">
            {financials.emptyCbm} CBM empty ({(100 - utilizationPct).toFixed(1)}%)
          </span>
        </div>

        {/* Metric 3: Active Loading Efficiency */}
        <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800 flex flex-col justify-between">
          <span className="text-[10px] uppercase font-bold text-slate-400">Space Utilization</span>
          <div className="text-lg font-black font-mono text-emerald-400 mt-1">
            {utilizationPct}%
          </div>
          {/* Mini progress bar */}
          <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden mt-1">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                utilizationPct >= 85
                  ? 'bg-emerald-500'
                  : utilizationPct >= 70
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${Math.min(100, utilizationPct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Smart Recommender Notification Card */}
      {recommendation && (
        <div className="p-3 bg-gradient-to-r from-emerald-950/60 to-slate-900 border border-emerald-500/40 rounded-xl flex items-start gap-3 shadow-md animate-in fade-in">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-emerald-300">
                Optimization Recommendation Available!
              </span>
              {recommendation.costSavingsUSD > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black">
                  Save ${recommendation.costSavingsUSD}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
              {recommendation.reason}
            </p>
            {onApplyRecommendation && (
              <button
                onClick={() => onApplyRecommendation(recommendation.suggestedContainerId)}
                className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold shadow-xs transition-colors cursor-pointer"
              >
                <span>Switch to {recommendation.suggestedContainerName}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Cost per SKU Breakdown Table */}
      <div className="border border-slate-800 rounded-xl overflow-hidden bg-slate-950/50">
        <div className="p-2.5 bg-slate-900/80 border-b border-slate-800 flex items-center justify-between text-xs">
          <span className="font-bold text-slate-300">Cost Allocated by Volume</span>
          <span className="text-[10px] font-mono text-slate-500">
            {skuSummary.filter((s) => s.loaded > 0).length} active SKUs
          </span>
        </div>

        <div className="divide-y divide-slate-800/80 max-h-40 overflow-y-auto text-xs font-medium">
          {skuSummary
            .filter((s) => s.loaded > 0)
            .map((sku) => (
              <div key={sku.skuId} className="p-2.5 flex items-center justify-between gap-2 hover:bg-slate-900/40">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: `#${sku.color.toString(16).padStart(6, '0')}` }}
                  />
                  <div className="truncate">
                    <div className="text-white font-semibold truncate">{sku.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {sku.loaded} pcs · {sku.volCbm} CBM ({sku.pct}%)
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono font-bold text-emerald-400">
                    ${sku.allocatedFreightCost.toLocaleString()}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    ${sku.costPerUnit.toFixed(2)} / unit
                  </div>
                </div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
