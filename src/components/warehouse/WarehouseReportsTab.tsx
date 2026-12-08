import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Filter,
  Printer,
} from 'lucide-react';
import { useErpData } from '../../contexts/ErpDataContext';
import { computeManufacturingMaterialTracking } from '../../services/erpIntegrationService';
import { WAREHOUSE_ITEM_CATEGORIES } from '../../types/warehouse';
import { formatQty, roundInventoryQty } from '../../utils/uom';
import { PrintableWmsDoc } from './OperationsTabs';

export type WmsReportId =
  | 'current_stock'
  | 'low_stock'
  | 'out_of_stock'
  | 'valuation'
  | 'movement_summary'
  | 'stock_ledger'
  | 'goods_receiving'
  | 'material_issue'
  | 'material_return'
  | 'paper_reels'
  | 'usage_by_so'
  | 'usage_by_mo'
  | 'material_variance'
  | 'wip_inventory'
  | 'fg_stock'
  | 'delivery_dispatch';

const REPORT_CATALOG: Array<{ id: WmsReportId; label: string; group: string }> = [
  { id: 'current_stock', label: '1. Current Stock Summary', group: 'Inventory' },
  { id: 'low_stock', label: '2. Low Stock Report', group: 'Inventory' },
  { id: 'out_of_stock', label: '3. Out of Stock Report', group: 'Inventory' },
  { id: 'valuation', label: '4. Warehouse Valuation Report', group: 'Inventory' },
  { id: 'movement_summary', label: '5. Stock Movement Summary', group: 'Movements' },
  { id: 'stock_ledger', label: '6. Detailed Stock Ledger', group: 'Movements' },
  { id: 'goods_receiving', label: '7. Goods Receiving Report', group: 'Operations' },
  { id: 'material_issue', label: '8. Material Issue Report', group: 'Operations' },
  { id: 'material_return', label: '9. Material Return Report', group: 'Operations' },
  { id: 'paper_reels', label: '10. Paper Reel Stock & Consumption', group: 'Materials' },
  { id: 'usage_by_so', label: '11. Material Usage by Sales Order', group: 'Production & Orders' },
  { id: 'usage_by_mo', label: '12. Material Usage by Manufacturing Order', group: 'Production & Orders' },
  { id: 'material_variance', label: '13. Material Variance (Planned vs Actual)', group: 'Production & Orders' },
  { id: 'wip_inventory', label: '14. WIP Inventory Report', group: 'Production & Orders' },
  { id: 'fg_stock', label: '15. Finished Goods Stock Report', group: 'Finished Goods' },
  { id: 'delivery_dispatch', label: '16. Delivery & Dispatch Report', group: 'Finished Goods' },
];

interface WarehouseReportsTabProps {
  onPrintDocument: (doc: PrintableWmsDoc) => void;
}

export const WarehouseReportsTab: React.FC<WarehouseReportsTabProps> = ({ onPrintDocument }) => {
  const {
    warehouses,
    warehouseItems,
    inventoryBalances,
    inventoryTransactions,
    materialReservations,
    goodsReceipts,
    materialIssues,
    materialReturns,
    paperReels,
    wipInventory,
    productionReceipts,
    finishedGoodsDeliveries,
    planningJobs,
    csOrders,
  } = useErpData();

  const [reportId, setReportId] = useState<WmsReportId>('current_stock');
  const [whFilter, setWhFilter] = useState<string>('ALL');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [orderFilter, setOrderFilter] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');

  const itemMap = useMemo(() => new Map(warehouseItems.map((i) => [i.id, i])), [warehouseItems]);
  const csMap = useMemo(() => new Map(csOrders.map((c) => [c.id, c])), [csOrders]);

  const inDateRange = (dateStr?: string) => {
    if (!dateStr) return true;
    const d = dateStr.slice(0, 10);
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  const reportData = useMemo<{
    title: string;
    subtitle: string;
    columns: string[];
    rows: Array<Array<string | number>>;
    summary: Array<{ label: string; value: string }>;
  }>(() => {
    const q = orderFilter.trim().toLowerCase();

    switch (reportId) {
      case 'current_stock': {
        const list = inventoryBalances.filter(
          (b) =>
            (whFilter === 'ALL' || b.warehouseId === whFilter) &&
            (catFilter === 'ALL' || b.category === catFilter) &&
            (!q || `${b.itemCode} ${b.itemName}`.toLowerCase().includes(q))
        );
        return {
          title: 'Current Stock Summary',
          subtitle: 'Live atomic warehouse balances across On-Hand, Reserved, QC Hold & Available',
          columns: ['Item Code', 'Item Name', 'Category', 'Warehouse', 'UOM', 'On Hand', 'Reserved', 'QC Hold', 'Available', 'Reorder Lvl'],
          rows: list.map((b) => [
            b.itemCode,
            b.itemName,
            b.category,
            b.warehouseName || '-',
            b.baseUnit,
            b.onHandQty,
            b.reservedQty,
            b.qualityHoldQty,
            b.availableQty,
            b.reorderLevel,
          ]),
          summary: [
            { label: 'Rows', value: String(list.length) },
            { label: 'Total On Hand', value: formatQty(list.reduce((a, b) => a + b.onHandQty, 0)) },
            { label: 'Total Reserved', value: formatQty(list.reduce((a, b) => a + b.reservedQty, 0)) },
            { label: 'Total Available', value: formatQty(list.reduce((a, b) => a + b.availableQty, 0)) },
          ],
        };
      }

      case 'low_stock': {
        const list = inventoryBalances.filter(
          (b) =>
            (whFilter === 'ALL' || b.warehouseId === whFilter) &&
            (catFilter === 'ALL' || b.category === catFilter) &&
            b.onHandQty > 0 &&
            b.reorderLevel > 0 &&
            b.availableQty <= b.reorderLevel
        );
        return {
          title: 'Low Stock Alert Report',
          subtitle: 'Items at or below configured reorder level',
          columns: ['Item Code', 'Item Name', 'Category', 'Warehouse', 'UOM', 'Available', 'Reorder Level', 'Shortfall to Reorder'],
          rows: list.map((b) => [
            b.itemCode,
            b.itemName,
            b.category,
            b.warehouseName || '-',
            b.baseUnit,
            b.availableQty,
            b.reorderLevel,
            roundInventoryQty(Math.max(0, b.reorderLevel - b.availableQty)),
          ]),
          summary: [{ label: 'Low Stock Balances', value: String(list.length) }],
        };
      }

      case 'out_of_stock': {
        const list = inventoryBalances.filter(
          (b) =>
            (whFilter === 'ALL' || b.warehouseId === whFilter) &&
            (catFilter === 'ALL' || b.category === catFilter) &&
            b.onHandQty <= 0
        );
        return {
          title: 'Out of Stock Report',
          subtitle: 'Balances with zero On-Hand quantity',
          columns: ['Item Code', 'Item Name', 'Category', 'Warehouse', 'UOM', 'On Hand', 'Reserved', 'Reorder Level'],
          rows: list.map((b) => [
            b.itemCode,
            b.itemName,
            b.category,
            b.warehouseName || '-',
            b.baseUnit,
            b.onHandQty,
            b.reservedQty,
            b.reorderLevel,
          ]),
          summary: [{ label: 'Zero Stock Records', value: String(list.length) }],
        };
      }

      case 'valuation': {
        const list = inventoryBalances.filter(
          (b) =>
            (whFilter === 'ALL' || b.warehouseId === whFilter) &&
            (catFilter === 'ALL' || b.category === catFilter)
        );
        let grandTotal = 0;
        const rows = list.map((b) => {
          const item = itemMap.get(b.itemId);
          const cost = item?.unitCost || b.unitCost || 0;
          const totalVal = roundInventoryQty(b.onHandQty * cost);
          grandTotal += totalVal;
          return [
            b.itemCode,
            b.itemName,
            b.warehouseName || '-',
            b.onHandQty,
            b.baseUnit,
            cost,
            item?.currency || 'EGP',
            totalVal,
          ];
        });
        return {
          title: 'Warehouse Valuation Report',
          subtitle: 'Stock valuation based on Item Master unit cost',
          columns: ['Item Code', 'Item Name', 'Warehouse', 'On Hand', 'UOM', 'Unit Cost', 'Currency', 'Total Value'],
          rows,
          summary: [
            { label: 'Valued Lines', value: String(rows.length) },
            { label: 'Total Valuation', value: grandTotal.toLocaleString(undefined, { maximumFractionDigits: 2 }) },
          ],
        };
      }

      case 'movement_summary': {
        const txs = inventoryTransactions.filter(
          (t) =>
            !t.isReversed &&
            (whFilter === 'ALL' || t.warehouseId === whFilter) &&
            (catFilter === 'ALL' || t.category === catFilter) &&
            inDateRange(t.timestampDisplay)
        );
        const byItem = new Map<string, { code: string; name: string; unit: string; inQty: number; outQty: number; adjQty: number }>();
        txs.forEach((t) => {
          const cur = byItem.get(t.itemId) || { code: t.itemCode, name: t.itemName, unit: t.unit, inQty: 0, outQty: 0, adjQty: 0 };
          const signedQty = roundInventoryQty((t.qtyIn || 0) - (t.qtyOut || 0));
          if (t.txType.includes('ADJUST')) {
            cur.adjQty = roundInventoryQty(cur.adjQty + signedQty);
          } else if (signedQty >= 0) {
            cur.inQty = roundInventoryQty(cur.inQty + (t.qtyIn || 0));
          } else {
            cur.outQty = roundInventoryQty(cur.outQty + (t.qtyOut || 0));
          }
          byItem.set(t.itemId, cur);
        });
        const rows = Array.from(byItem.values()).map((r) => [
          r.code,
          r.name,
          r.unit,
          r.inQty,
          r.outQty,
          r.adjQty,
          roundInventoryQty(r.inQty - r.outQty + r.adjQty),
        ]);
        return {
          title: 'Stock Movement Summary',
          subtitle: 'Aggregated Inflow, Outflow, Adjustment & Net Change per Item',
          columns: ['Item Code', 'Item Name', 'UOM', 'Total In', 'Total Out', 'Net Adjustments', 'Net Movement'],
          rows,
          summary: [
            { label: 'Items Moved', value: String(rows.length) },
            { label: 'Transactions', value: String(txs.length) },
          ],
        };
      }

      case 'stock_ledger': {
        const txs = inventoryTransactions.filter(
          (t) =>
            (whFilter === 'ALL' || t.warehouseId === whFilter) &&
            (catFilter === 'ALL' || t.category === catFilter) &&
            inDateRange(t.timestampDisplay) &&
            (!q || `${t.refDocNumber} ${t.salesOrderId || ''} ${t.manufacturingOrderId || ''} ${t.itemCode} ${t.itemName}`.toLowerCase().includes(q))
        );
        return {
          title: 'Detailed Stock Ledger',
          subtitle: 'Immutable transaction ledger with before/after balances',
          columns: ['Tx #', 'Date', 'Type', 'Item', 'Warehouse', 'Before', 'Signed Qty', 'After', 'Reference', 'By', 'Reversed'],
          rows: txs.map((t) => {
            const signedQty = roundInventoryQty((t.qtyIn || 0) - (t.qtyOut || 0));
            const balBefore = roundInventoryQty((t.balanceAfter || 0) - (t.qtyIn || 0) + (t.qtyOut || 0));
            return [
              t.txNumber,
              t.timestampDisplay,
              t.txType,
              `${t.itemCode} - ${t.itemName}`,
              t.warehouseName || '-',
              balBefore,
              `${signedQty >= 0 ? '+' : ''}${signedQty} ${t.unit}`,
              t.balanceAfter,
              `${t.refDocType} ${t.refDocNumber}`,
              t.createdBy,
              t.isReversed ? 'Yes' : 'No',
            ];
          }),
          summary: [{ label: 'Ledger Entries', value: String(txs.length) }],
        };
      }

      case 'goods_receiving': {
        const list = goodsReceipts.filter(
          (g) =>
            (whFilter === 'ALL' || g.warehouseId === whFilter) &&
            inDateRange(g.receivedDate) &&
            (!q || `${g.receiptNumber} ${g.supplierName} ${g.purchaseOrderNumber || ''} ${g.salesOrderId || ''}`.toLowerCase().includes(q))
        );
        return {
          title: 'Goods Receiving Report',
          subtitle: 'All GRNs, Suppliers, PO References & QC Status',
          columns: ['GRN #', 'Date', 'Type', 'Warehouse', 'Supplier', 'PO #', 'Status', 'Total Accepted Qty', 'Created By'],
          rows: list.map((g) => [
            g.receiptNumber,
            g.receivedDate,
            g.receiptType,
            g.warehouseName || '-',
            g.supplierName,
            g.purchaseOrderNumber || '-',
            g.status,
            g.lines.reduce((a, l) => a + (l.acceptedQty || 0), 0),
            g.createdBy,
          ]),
          summary: [{ label: 'Total GRNs', value: String(list.length) }],
        };
      }

      case 'material_issue': {
        const list = materialIssues.filter(
          (i) =>
            (whFilter === 'ALL' || i.lines.some((l) => l.warehouseId === whFilter)) &&
            inDateRange(i.issueDate) &&
            (!q || `${i.issueNumber} ${i.salesOrderId || ''} ${i.manufacturingOrderId || ''}`.toLowerCase().includes(q))
        );
        return {
          title: 'Material Issue Report',
          subtitle: 'Production, Slitting, Converting, Packaging & Scrap Issues',
          columns: ['Issue #', 'Date', 'Dept / Line', 'SO #', 'MO #', 'Machine / Line', 'Warehouse', 'Status', 'Total Issued'],
          rows: list.map((i) => [
            i.issueNumber,
            i.issueDate,
            i.departmentOrLine || 'Production',
            i.salesOrderId || '-',
            i.manufacturingOrderId || '-',
            i.machineName || '-',
            i.lines[0]?.warehouseName || '-',
            i.status,
            i.lines.reduce((a, l) => a + (l.issuedQty || 0), 0),
          ]),
          summary: [{ label: 'Total Issues', value: String(list.length) }],
        };
      }

      case 'material_return': {
        const list = materialReturns.filter(
          (r) =>
            (whFilter === 'ALL' || r.destinationWarehouseId === whFilter) &&
            inDateRange(r.returnDate) &&
            (!q || `${r.returnNumber} ${r.salesOrderId || ''} ${r.manufacturingOrderId || ''}`.toLowerCase().includes(q))
        );
        return {
          title: 'Material Return Report',
          subtitle: 'Production & Unused Material Returns back to Warehouse',
          columns: ['Return #', 'Date', 'Orig Issue #', 'SO #', 'MO #', 'Warehouse', 'Status', 'Total Returned'],
          rows: list.map((r) => [
            r.returnNumber,
            r.returnDate,
            r.originalIssueNumber || '-',
            r.salesOrderId || '-',
            r.manufacturingOrderId || '-',
            r.destinationWarehouseName || '-',
            r.status,
            r.lines.reduce((a, l) => a + (l.returnedQty || 0), 0),
          ]),
          summary: [{ label: 'Total Returns', value: String(list.length) }],
        };
      }

      case 'paper_reels': {
        const list = paperReels.filter(
          (r) =>
            (whFilter === 'ALL' || r.warehouseId === whFilter) &&
            (!q || `${r.reelNumber} ${r.itemCode} ${r.paperType} ${r.supplier}`.toLowerCase().includes(q))
        );
        const totalOrig = roundInventoryQty(list.reduce((a, r) => a + (r.originalWeightKg || 0), 0));
        const totalRem = roundInventoryQty(list.reduce((a, r) => a + (r.remainingWeightKg || 0), 0));
        const totalConsumed = roundInventoryQty(list.reduce((a, r) => a + (r.consumedWeightKg || 0), 0));
        return {
          title: 'Paper Reel Stock & Consumption Report',
          subtitle: 'Reel-by-reel original weight, consumed weight & remaining balance',
          columns: ['Reel #', 'Item Code', 'Paper Type', 'GSM', 'Width (cm)', 'Warehouse', 'Supplier', 'Orig (kg)', 'Consumed (kg)', 'Remaining (kg)', 'Status'],
          rows: list.map((r) => [
            r.reelNumber,
            r.itemCode,
            r.paperType,
            r.gsm,
            r.widthCm,
            r.warehouseName || '-',
            r.supplier,
            r.originalWeightKg,
            r.consumedWeightKg,
            r.remainingWeightKg,
            r.status,
          ]),
          summary: [
            { label: 'Reels', value: String(list.length) },
            { label: 'Original Weight', value: `${totalOrig.toLocaleString()} KG` },
            { label: 'Consumed Weight', value: `${totalConsumed.toLocaleString()} KG` },
            { label: 'Remaining Weight', value: `${totalRem.toLocaleString()} KG` },
          ],
        };
      }

      case 'usage_by_so': {
        const filteredOrders = csOrders.filter(
          (o) => !q || `${o.id} ${o.client} ${o.bagDescription}`.toLowerCase().includes(q)
        );
        const rows = filteredOrders.map((o) => {
          const res = materialReservations.filter((r) => r.salesOrderId === o.id && r.status !== 'Released' && r.status !== 'Cancelled');
          const iss = materialIssues.filter((i) => i.salesOrderId === o.id && (i.status === 'Issued' || i.status === 'Partially Issued'));
          const ret = materialReturns.filter((r) => r.salesOrderId === o.id && r.status === 'Approved');
          const resQty = roundInventoryQty(res.reduce((a, r) => a + r.reservedQty, 0));
          const issQty = roundInventoryQty(iss.reduce((a, i) => a + i.lines.reduce((x, l) => x + l.issuedQty, 0), 0));
          const retQty = roundInventoryQty(ret.reduce((a, r) => a + r.lines.reduce((x, l) => x + l.returnedQty, 0), 0));
          return [
            o.id,
            o.client,
            o.bagDescription,
            o.bomLines?.reduce((a, b) => a + (Number(b.qty) || 0), 0) || 0,
            resQty,
            issQty,
            retQty,
            roundInventoryQty(Math.max(0, issQty - retQty)),
          ];
        });
        return {
          title: 'Material Usage by Sales Order',
          subtitle: 'BOM Planned vs Reserved vs Issued vs Returned vs Net Consumed per Sales Order',
          columns: ['SO #', 'Client', 'Product', 'Planned BOM Qty', 'Reserved', 'Issued', 'Returned', 'Net Consumed'],
          rows,
          summary: [{ label: 'Sales Orders', value: String(rows.length) }],
        };
      }

      case 'usage_by_mo': {
        const jobs = planningJobs.filter(
          (j) => !q || `${j.id} ${j.customer} ${j.bagDescription}`.toLowerCase().includes(q)
        );
        const rows = jobs.map((job) => {
          const track = computeManufacturingMaterialTracking({
            job,
            csOrder: csMap.get(job.id),
            warehouseItems,
            reservations: materialReservations,
            materialIssues,
            materialReturns,
            productionReceipts,
          });
          return [
            job.id,
            job.customer,
            job.status,
            track.totalPlannedQty,
            track.totalReservedQty,
            track.totalIssuedQty,
            track.totalConsumedQty,
            track.totalReturnedQty,
            track.producedQty,
            track.acceptedFinishedQty,
          ];
        });
        return {
          title: 'Material Usage by Manufacturing Order',
          subtitle: 'Planned, Reserved, Issued, Consumed, Returned & Output per Manufacturing Order',
          columns: ['MO #', 'Customer', 'Status', 'Planned Mat', 'Reserved', 'Issued', 'Consumed', 'Returned', 'Produced FG', 'Accepted FG'],
          rows,
          summary: [{ label: 'Manufacturing Orders', value: String(rows.length) }],
        };
      }

      case 'material_variance': {
        const rows: Array<Array<string | number>> = [];
        planningJobs
          .filter((j) => !q || `${j.id} ${j.customer}`.toLowerCase().includes(q))
          .forEach((job) => {
            const track = computeManufacturingMaterialTracking({
              job,
              csOrder: csMap.get(job.id),
              warehouseItems,
              reservations: materialReservations,
              materialIssues,
              materialReturns,
              productionReceipts,
            });
            track.lines.forEach((l) => {
              rows.push([
                job.id,
                job.customer,
                l.itemCode,
                l.itemName,
                l.unit,
                l.plannedQty,
                l.issuedQty,
                l.actualConsumedQty,
                l.returnedQty,
                l.varianceQty,
                l.wasteQty,
              ]);
            });
          });
        return {
          title: 'Material Variance Report',
          subtitle: 'Line-by-line Planned vs Issued vs Actual Consumed vs Returned & Waste Variance',
          columns: ['MO #', 'Customer', 'Item Code', 'Material', 'UOM', 'Planned', 'Issued', 'Consumed', 'Returned', 'Variance (Actual-Plan)', 'Waste'],
          rows,
          summary: [{ label: 'Variance Lines', value: String(rows.length) }],
        };
      }

      case 'wip_inventory': {
        const list = wipInventory.filter(
          (w) => !q || `${w.manufacturingOrderId} ${w.salesOrderId || ''} ${w.stage} ${w.itemName}`.toLowerCase().includes(q)
        );
        return {
          title: 'WIP Inventory Report',
          subtitle: 'Semi-finished material & intermediate work across all production stages',
          columns: ['WIP #', 'MO #', 'SO #', 'Stage', 'Item', 'Machine', 'Quantity', 'Waste Qty', 'UOM', 'Operator', 'Stage Date'],
          rows: list.map((w) => [
            w.wipNumber,
            w.manufacturingOrderId,
            w.salesOrderId || '-',
            w.stage,
            w.itemName,
            w.machineName || '-',
            w.quantity,
            w.wasteQty || 0,
            w.unit,
            w.operatorName,
            w.stageDate,
          ]),
          summary: [{ label: 'WIP Records', value: String(list.length) }],
        };
      }

      case 'fg_stock': {
        const fgIds = new Set(warehouseItems.filter((i) => i.category === 'Finished Goods').map((i) => i.id));
        const list = inventoryBalances.filter(
          (b) =>
            fgIds.has(b.itemId) &&
            (whFilter === 'ALL' || b.warehouseId === whFilter) &&
            (!q || `${b.itemCode} ${b.itemName}`.toLowerCase().includes(q))
        );
        return {
          title: 'Finished Goods Stock Report',
          subtitle: 'Completed product balances, QC Holds, Reservations & Available to Dispatch',
          columns: ['Product Code', 'Product Name', 'Warehouse', 'UOM', 'On Hand', 'Reserved', 'QC Hold', 'Available'],
          rows: list.map((b) => [
            b.itemCode,
            b.itemName,
            b.warehouseName || '-',
            b.baseUnit,
            b.onHandQty,
            b.reservedQty,
            b.qualityHoldQty,
            b.availableQty,
          ]),
          summary: [
            { label: 'FG SKUs', value: String(list.length) },
            { label: 'Total Available', value: formatQty(list.reduce((a, b) => a + b.availableQty, 0)) },
          ],
        };
      }

      case 'delivery_dispatch': {
        const list = finishedGoodsDeliveries.filter(
          (d) =>
            (whFilter === 'ALL' || d.warehouseId === whFilter) &&
            inDateRange(d.deliveryDate) &&
            (!q || `${d.deliveryNumber} ${d.salesOrderId} ${d.customer}`.toLowerCase().includes(q))
        );
        return {
          title: 'Delivery & Dispatch Report',
          subtitle: 'Customer dispatches, reserved FG orders & completed deliveries',
          columns: ['Delivery #', 'Date', 'SO #', 'Customer', 'Product', 'Warehouse', 'Reserved', 'Dispatched', 'Delivered', 'Status'],
          rows: list.map((d) => [
            d.deliveryNumber,
            d.deliveryDate,
            d.salesOrderId,
            d.customer,
            d.itemName,
            d.warehouseName || '-',
            d.reservedQty,
            d.dispatchedQty,
            d.deliveredQty,
            d.status,
          ]),
          summary: [
            { label: 'Deliveries', value: String(list.length) },
            { label: 'Total Dispatched', value: formatQty(list.reduce((a, d) => a + d.dispatchedQty, 0)) },
          ],
        };
      }
    }
  }, [
    reportId,
    whFilter,
    catFilter,
    orderFilter,
    dateFrom,
    dateTo,
    inventoryBalances,
    inventoryTransactions,
    goodsReceipts,
    materialIssues,
    materialReturns,
    paperReels,
    wipInventory,
    productionReceipts,
    finishedGoodsDeliveries,
    materialReservations,
    planningJobs,
    csOrders,
    warehouseItems,
    itemMap,
    csMap,
  ]);

  const handleExportExcel = () => {
    const ws = XLSX.utils.aoa_to_sheet([reportData.columns, ...reportData.rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    XLSX.writeFile(wb, `PackTec_${reportId}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-600" />
              <span>Warehouse Operational & Management Reports (16 Live Reports)</span>
            </h3>
            <p className="text-xs text-slate-500">All reports calculate dynamically from immutable Firestore InventoryEngine records</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onPrintDocument({
                  title: reportData.title,
                  docNumber: `RPT-${reportId.toUpperCase()}`,
                  date: new Date().toISOString().slice(0, 10),
                  subtitle: reportData.subtitle,
                  meta: [
                    { label: 'Warehouse Filter', value: whFilter === 'ALL' ? 'All Warehouses' : warehouses.find((w) => w.id === whFilter)?.name || whFilter },
                    { label: 'Category Filter', value: catFilter },
                    ...reportData.summary,
                  ],
                  columns: reportData.columns,
                  rows: reportData.rows,
                })
              }
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Report</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100">
          <div className="md:col-span-2">
            <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
              <Filter className="w-3 h-3" /> Select Report
            </label>
            <select
              value={reportId}
              onChange={(e) => setReportId(e.target.value as WmsReportId)}
              className="mt-1 w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white"
            >
              {REPORT_CATALOG.map((r) => (
                <option key={r.id} value={r.id}>
                  [{r.group}] {r.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-600">Warehouse</label>
            <select
              value={whFilter}
              onChange={(e) => setWhFilter(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs bg-white"
            >
              <option value="ALL">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-600">Category</label>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs bg-white"
            >
              <option value="ALL">All Categories</option>
              {WAREHOUSE_ITEM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-600">SO / MO / Item Search</label>
            <input
              value={orderFilter}
              onChange={(e) => setOrderFilter(e.target.value)}
              placeholder="Filter SO, MO, code..."
              className="mt-1 w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">From:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2 py-1 border border-slate-300 rounded-md text-xs"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">To:</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2 py-1 border border-slate-300 rounded-md text-xs"
            />
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            {reportData.summary.map((s) => (
              <span key={s.label} className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                {s.label}: <span className="text-slate-950 font-mono">{s.value}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h4 className="text-xs font-bold text-slate-900">{reportData.title}</h4>
            <p className="text-[11px] text-slate-500">{reportData.subtitle}</p>
          </div>
          <span className="text-[11px] font-mono text-slate-500">{reportData.rows.length} rows</span>
        </div>
        <div className="overflow-x-auto max-h-[540px]">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
              <tr>
                {reportData.columns.map((c) => (
                  <th key={c} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reportData.rows.length === 0 ? (
                <tr>
                  <td colSpan={reportData.columns.length} className="px-4 py-10 text-center text-slate-400">
                    No matching records for this report and filter selection.
                  </td>
                </tr>
              ) : (
                reportData.rows.slice(0, 500).map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 whitespace-nowrap font-medium text-slate-700">
                        {typeof cell === 'number' ? cell.toLocaleString() : cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
