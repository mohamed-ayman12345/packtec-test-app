import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  Filter,
  Package,
  PackageX,
  Truck,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import { useErpData } from '../../contexts/ErpDataContext';
import {
  WAREHOUSE_ITEM_CATEGORIES,
  WarehouseDashboardStats,
  WarehouseItemCategory,
} from '../../types/warehouse';
import { formatQty, roundInventoryQty } from '../../utils/uom';

interface WarehouseDashboardTabProps {
  onNavigateTab: (tab: string) => void;
}

export const WarehouseDashboardTab: React.FC<WarehouseDashboardTabProps> = ({ onNavigateTab }) => {
  const {
    warehouses,
    warehouseItems,
    inventoryBalances,
    inventoryTransactions,
    goodsReceipts,
    materialIssues,
    stockTransfers,
    wipInventory,
    warehouseStock,
    warehouseReels,
    finishedGoods,
    warehouseConsumables,
    migrateLegacyWarehouseData,
  } = useErpData();
  const [migratingLegacy, setMigratingLegacy] = useState(false);
  const [migrationMessage, setMigrationMessage] = useState<string | null>(null);

  const [warehouseFilter, setWarehouseFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'REEL' | 'BATCH' | 'STANDARD'>('ALL');
  const [stockStatusFilter, setStockStatusFilter] = useState<'ALL' | 'HEALTHY' | 'LOW' | 'OUT' | 'HOLD'>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  const itemMap = useMemo(() => new Map(warehouseItems.map((i) => [i.id, i])), [warehouseItems]);

  const filteredBalances = useMemo(() => {
    return inventoryBalances.filter((b) => {
      if (warehouseFilter !== 'ALL' && b.warehouseId !== warehouseFilter) return false;
      if (categoryFilter !== 'ALL' && b.category !== categoryFilter) return false;
      const item = itemMap.get(b.itemId);
      if (typeFilter === 'REEL' && !item?.trackByReel) return false;
      if (typeFilter === 'BATCH' && !item?.trackByBatch) return false;
      if (typeFilter === 'STANDARD' && (item?.trackByReel || item?.trackByBatch)) return false;

      const isOut = b.onHandQty <= 0;
      const isLow = !isOut && b.reorderLevel > 0 && b.availableQty <= b.reorderLevel;
      const isHold = b.qualityHoldQty > 0;
      if (stockStatusFilter === 'OUT' && !isOut) return false;
      if (stockStatusFilter === 'LOW' && !isLow) return false;
      if (stockStatusFilter === 'HOLD' && !isHold) return false;
      if (stockStatusFilter === 'HEALTHY' && (isOut || isLow)) return false;
      return true;
    });
  }, [inventoryBalances, warehouseFilter, categoryFilter, typeFilter, stockStatusFilter, itemMap]);

  const filteredTransactions = useMemo(() => {
    const fromMs = dateFrom ? new Date(dateFrom).getTime() : 0;
    const toMs = dateTo ? new Date(dateTo + 'T23:59:59').getTime() : Number.MAX_SAFE_INTEGER;
    return inventoryTransactions
      .filter((tx) => {
        if (warehouseFilter !== 'ALL' && tx.warehouseId !== warehouseFilter) return false;
        if (categoryFilter !== 'ALL' && tx.category !== categoryFilter) return false;
        if (tx.createdAtMs < fromMs || tx.createdAtMs > toMs) return false;
        return true;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [inventoryTransactions, warehouseFilter, categoryFilter, dateFrom, dateTo]);

  const stats: WarehouseDashboardStats = useMemo(() => {
    const sumCat = (cat: WarehouseItemCategory) =>
      roundInventoryQty(filteredBalances.filter((b) => b.category === cat).reduce((a, b) => a + (b.onHandQty || 0), 0));

    const wipActiveQty = roundInventoryQty(
      wipInventory
        .filter((w) => w.stage !== 'Finished Goods' && w.stage !== 'Rejected')
        .reduce((a, w) => a + (w.quantity || 0), 0)
    );

    const lowCount = filteredBalances.filter(
      (b) => b.onHandQty > 0 && b.reorderLevel > 0 && b.availableQty <= b.reorderLevel
    ).length;
    const outCount = filteredBalances.filter((b) => b.onHandQty <= 0).length;

    return {
      totalWarehouses: warehouses.filter((w) => w.isActive).length,
      totalActiveItems: warehouseItems.filter((i) => i.isActive).length,
      totalInventoryQty: roundInventoryQty(filteredBalances.reduce((a, b) => a + (b.onHandQty || 0), 0)),
      totalInventoryValue: roundInventoryQty(filteredBalances.reduce((a, b) => a + (b.totalValue || 0), 0)),
      rawMaterialsStock: sumCat('Raw Materials'),
      wipStock: roundInventoryQty(sumCat('Work In Progress') + wipActiveQty),
      finishedGoodsStock: sumCat('Finished Goods'),
      packagingMaterialsStock: sumCat('Packaging Materials'),
      consumablesStock: sumCat('Consumables'),
      sparePartsStock: sumCat('Spare Parts'),
      lowStockAlertsCount: lowCount,
      outOfStockAlertsCount: outCount,
      pendingReceivingDocs: goodsReceipts.filter((g) => g.status === 'Draft' || g.status === 'Pending QC').length,
      pendingMaterialIssues: materialIssues.filter((i) => i.status === 'Draft' || i.status === 'Pending Approval').length,
      pendingTransfers: stockTransfers.filter(
        (t) => t.status === 'Draft' || t.status === 'Pending Approval' || t.status === 'In Transit' || t.status === 'Partially Received'
      ).length,
      recentMovementsCount: filteredTransactions.length,
    };
  }, [warehouses, warehouseItems, filteredBalances, wipInventory, goodsReceipts, materialIssues, stockTransfers, filteredTransactions]);

  const kpiCards = [
    { label: 'Total Warehouses', value: stats.totalWarehouses.toLocaleString(), icon: WarehouseIcon, target: 'warehouses' },
    { label: 'Active Item Master', value: stats.totalActiveItems.toLocaleString(), icon: Package, target: 'items' },
    { label: 'Total Inventory Qty', value: stats.totalInventoryQty.toLocaleString(), icon: Boxes, target: 'dashboard' },
    { label: 'Inventory Valuation', value: `$${stats.totalInventoryValue.toLocaleString()}`, icon: DollarSign, target: 'reports' },
    { label: 'Raw Materials Stock', value: stats.rawMaterialsStock.toLocaleString(), icon: Boxes, target: 'reels' },
    { label: 'WIP Stock', value: stats.wipStock.toLocaleString(), icon: ClipboardList, target: 'wip_fg' },
    { label: 'Finished Goods Stock', value: stats.finishedGoodsStock.toLocaleString(), icon: CheckCircle2, target: 'wip_fg' },
    { label: 'Packaging Materials', value: stats.packagingMaterialsStock.toLocaleString(), icon: Package, target: 'items' },
    { label: 'Consumables Stock', value: stats.consumablesStock.toLocaleString(), icon: Package, target: 'items' },
    { label: 'Spare Parts Stock', value: stats.sparePartsStock.toLocaleString(), icon: Package, target: 'items' },
    { label: 'Low Stock Alerts', value: stats.lowStockAlertsCount.toLocaleString(), icon: AlertTriangle, tone: stats.lowStockAlertsCount > 0 ? 'amber' : 'neutral', target: 'reports' },
    { label: 'Out of Stock Alerts', value: stats.outOfStockAlertsCount.toLocaleString(), icon: PackageX, tone: stats.outOfStockAlertsCount > 0 ? 'rose' : 'neutral', target: 'reports' },
    { label: 'Pending Receiving Docs', value: stats.pendingReceivingDocs.toLocaleString(), icon: ArrowDownLeft, tone: stats.pendingReceivingDocs > 0 ? 'amber' : 'neutral', target: 'receiving' },
    { label: 'Pending Material Issues', value: stats.pendingMaterialIssues.toLocaleString(), icon: ArrowUpRight, tone: stats.pendingMaterialIssues > 0 ? 'amber' : 'neutral', target: 'issues' },
    { label: 'Pending Transfers', value: stats.pendingTransfers.toLocaleString(), icon: Truck, tone: stats.pendingTransfers > 0 ? 'indigo' : 'neutral', target: 'transfers' },
    { label: 'Filtered Movements', value: stats.recentMovementsCount.toLocaleString(), icon: ClipboardList, target: 'ledger' },
  ];

  const alertRows = useMemo(
    () =>
      filteredBalances
        .filter((b) => b.onHandQty <= 0 || (b.reorderLevel > 0 && b.availableQty <= b.reorderLevel))
        .slice(0, 8),
    [filteredBalances]
  );

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Filter className="w-4 h-4 text-emerald-600" />
            <span>Live Inventory Filters</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setWarehouseFilter('ALL');
              setCategoryFilter('ALL');
              setTypeFilter('ALL');
              setStockStatusFilter('ALL');
              setDateFrom('');
              setDateTo('');
            }}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
          >
            Reset Filters
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Warehouse</label>
            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">All Warehouses ({warehouses.length})</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Category</label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">All 8 Categories</option>
              {WAREHOUSE_ITEM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Tracking Type</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as any)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">All Item Types</option>
              <option value="REEL">Reel-Tracked (Paper)</option>
              <option value="BATCH">Batch-Tracked</option>
              <option value="STANDARD">Standard Qty</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Stock Status</label>
            <select
              value={stockStatusFilter}
              onChange={(e) => setStockStatusFilter(e.target.value as any)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">All Statuses</option>
              <option value="HEALTHY">Healthy</option>
              <option value="LOW">Low Stock</option>
              <option value="OUT">Out of Stock</option>
              <option value="HOLD">On QC Hold</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Movements From</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Movements To</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800"
            />
          </div>
        </div>
      </div>

      {/* Empty Setup Guidance Banner when zero warehouses exist */}
      {warehouses.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-amber-900">Warehouse Architecture Ready — Create Your First Warehouse</h3>
            <p className="text-xs text-amber-800 mt-0.5">
              Zero warehouses are configured yet. Go to Warehouse Master to define your warehouses and storage locations, then register your Item Master and Goods Receipts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('warehouses')}
            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
          >
            Configure Warehouses
          </button>
        </div>
      )}

      {/* 16 Live KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const toneBorder =
            card.tone === 'rose'
              ? 'border-rose-200 bg-rose-50/40'
              : card.tone === 'amber'
              ? 'border-amber-200 bg-amber-50/40'
              : card.tone === 'indigo'
              ? 'border-indigo-200 bg-indigo-50/40'
              : 'border-slate-200 bg-white';
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigateTab(card.target)}
              className={`text-left border rounded-xl p-3 hover:border-emerald-400 transition-colors ${toneBorder}`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <Icon className="w-4 h-4 text-slate-500" />
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Live</span>
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 leading-tight">{card.value}</div>
              <div className="text-[11px] font-medium text-slate-600 mt-1 line-clamp-1">{card.label}</div>
            </button>
          );
        })}
      </div>

      {/* Live Balances Table + Alerts & Movements */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Live Stock Balances by Warehouse & Item</h3>
              <p className="text-xs text-slate-500">Available = On Hand − Reserved − Quality Hold</p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">{filteredBalances.length} rows</span>
          </div>
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Item</th>
                  <th className="text-left px-3 py-2 font-semibold">Category</th>
                  <th className="text-left px-3 py-2 font-semibold">Warehouse</th>
                  <th className="text-right px-3 py-2 font-semibold">On Hand</th>
                  <th className="text-right px-3 py-2 font-semibold">Reserved</th>
                  <th className="text-right px-3 py-2 font-semibold">QC Hold</th>
                  <th className="text-right px-3 py-2 font-semibold">Available</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBalances.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                      No inventory balances match the current filter. Post a Goods Receipt or Stock Adjustment to populate live balances.
                    </td>
                  </tr>
                ) : (
                  filteredBalances.map((b) => {
                    const isOut = b.onHandQty <= 0;
                    const isLow = !isOut && b.reorderLevel > 0 && b.availableQty <= b.reorderLevel;
                    return (
                      <tr key={b.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-900">{b.itemName}</div>
                          <div className="text-[11px] font-mono text-slate-500">{b.itemCode}</div>
                        </td>
                        <td className="px-3 py-2 text-slate-600">{b.category}</td>
                        <td className="px-3 py-2 text-slate-700">{b.warehouseName || b.warehouseId}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {formatQty(b.onHandQty, b.baseUnit)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-700">
                          {formatQty(b.reservedQty)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-indigo-700">
                          {formatQty(b.qualityHoldQty)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-emerald-700">
                          {formatQty(b.availableQty, b.baseUnit)}
                        </td>
                        <td className="px-3 py-2">
                          {isOut ? (
                            <span className="inline-block px-2 py-0.5 text-[10px] font-semibold bg-rose-100 text-rose-800 rounded">
                              Out of Stock
                            </span>
                          ) : isLow ? (
                            <span className="inline-block px-2 py-0.5 text-[10px] font-semibold bg-amber-100 text-amber-800 rounded">
                              Low Stock
                            </span>
                          ) : (
                            <span className="inline-block px-2 py-0.5 text-[10px] font-semibold bg-emerald-100 text-emerald-800 rounded">
                              In Stock
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Alerts + Recent Movements */}
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900">Stock Threshold Alerts</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('reports')}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                View Reports
              </button>
            </div>
            {alertRows.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No low-stock or out-of-stock alerts.</p>
            ) : (
              <div className="space-y-2">
                {alertRows.map((a) => (
                  <div
                    key={a.id}
                    className={`p-2.5 rounded-lg border text-xs flex items-center justify-between ${
                      a.onHandQty <= 0 ? 'bg-rose-50 border-rose-200' : 'bg-amber-50 border-amber-200'
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{a.itemName}</div>
                      <div className="text-[11px] text-slate-600">{a.warehouseName}</div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-bold text-slate-900">{formatQty(a.availableQty, a.baseUnit)}</div>
                      <div className="text-[10px] text-slate-500">Min/Reorder: {a.reorderLevel}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900">Recent Inventory Movements</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('ledger')}
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Full Ledger
              </button>
            </div>
            {filteredTransactions.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No movements posted yet.</p>
            ) : (
              <div className="space-y-2 max-h-[250px] overflow-y-auto">
                {filteredTransactions.slice(0, 8).map((tx) => (
                  <div key={tx.id} className="p-2.5 rounded-lg border border-slate-100 bg-slate-50/70 text-xs flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{tx.itemName}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {tx.txType} · {tx.refDocNumber} · {tx.warehouseName}
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <div className={tx.qtyIn > 0 ? 'text-emerald-700 font-bold' : 'text-rose-700 font-bold'}>
                        {tx.qtyIn > 0 ? `+${tx.qtyIn}` : `-${tx.qtyOut}`} {tx.unit}
                      </div>
                      <div className="text-[10px] text-slate-400">{tx.timestampDisplay}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Legacy Warehouse Safe Consolidation Banner (only shown if legacy collections contain rows) */}
      {(warehouseStock.length > 0 || warehouseReels.length > 0 || finishedGoods.length > 0 || warehouseConsumables.length > 0) && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-sky-900 space-y-0.5">
            <div className="font-bold">Legacy Warehouse Data Migration (Non-Destructive)</div>
            <div className="text-sky-700">
              Detected legacy rows ({warehouseStock.length} stock, {warehouseReels.length} reels, {finishedGoods.length} FG pallets, {warehouseConsumables.length} consumables). Consolidate safely into Warehouse WMS as Opening Balances without deleting historical records.
            </div>
            {migrationMessage && <div className="font-bold text-emerald-700 pt-1">{migrationMessage}</div>}
          </div>
          <button
            type="button"
            disabled={migratingLegacy}
            onClick={async () => {
              setMigratingLegacy(true);
              setMigrationMessage(null);
              try {
                const res = await migrateLegacyWarehouseData();
                setMigrationMessage(`Consolidated ${res.itemsMigrated} items, ${res.reelsMigrated} reels, and ${res.balancesCreated} balances into WMS.`);
              } catch (err) {
                setMigrationMessage(err instanceof Error ? err.message : 'Migration failed.');
              } finally {
                setMigratingLegacy(false);
              }
            }}
            className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 disabled:opacity-60 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            {migratingLegacy ? 'Consolidating...' : 'Consolidate Legacy Data into WMS'}
          </button>
        </div>
      )}
    </div>
  );
};
