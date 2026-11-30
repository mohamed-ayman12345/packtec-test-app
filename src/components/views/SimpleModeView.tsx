import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileDown,
  FileSpreadsheet,
  FileText,
  Filter,
  Layers,
  Plus,
  Printer,
  RotateCcw,
  Square,
  CheckSquare,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { CSOrder, Order } from '../../types';
import { useErpData } from '../../contexts/ErpDataContext';

export type BreakdownField =
  | 'Customer'
  | 'Printed/Plain'
  | 'Delivery Type'
  | 'Size W*G'
  | 'Hand Type'
  | 'Bag Type'
  | 'Paper Color'
  | 'gsm'
  | 'Job Order'
  | 'Sales Rep'
  | 'PO & PI';

const ALL_BREAKDOWN_FIELDS: BreakdownField[] = [
  'Customer',
  'Printed/Plain',
  'Delivery Type',
  'Size W*G',
  'Hand Type',
  'Bag Type',
  'Paper Color',
  'gsm',
  'Job Order',
  'Sales Rep',
  'PO & PI',
];

type DetailColumnKey =
  | 'jobOrder'
  | 'poPi'
  | 'customer'
  | 'description'
  | 'orderQty'
  | 'produced'
  | 'remaining'
  | 'totalWeight'
  | 'remainingWeight'
  | 'cbm'
  | 'expectedDelivery'
  | 'printStatus';

const DETAIL_COLUMNS: Array<{ key: DetailColumnKey; label: string }> = [
  { key: 'jobOrder', label: 'Job Order' },
  { key: 'poPi', label: 'PO & PI' },
  { key: 'customer', label: 'Customer' },
  { key: 'description', label: 'Description' },
  { key: 'orderQty', label: 'Order Qty' },
  { key: 'produced', label: 'Produced' },
  { key: 'remaining', label: 'Remaining' },
  { key: 'totalWeight', label: 'Total Weight' },
  { key: 'remainingWeight', label: 'Remaining Weight' },
  { key: 'cbm', label: 'CBM' },
  { key: 'expectedDelivery', label: 'Expected Delivery' },
  { key: 'printStatus', label: 'Print Status' },
];

type SummarySortKey = 'label' | 'ordersCount' | 'totalPcs' | 'totalTons' | 'totalCbm';
type DetailSortKey =
  | 'id'
  | 'poPi'
  | 'customer'
  | 'productDescription'
  | 'orderQty'
  | 'producedQty'
  | 'remainingQty'
  | 'totalWeightTon'
  | 'remainingWeightTon'
  | 'cbm'
  | 'expectedDelivery'
  | 'isPrinted';

interface GroupNode {
  key: string;
  label: string;
  field: BreakdownField;
  depth: number;
  orders: Order[];
  ordersCount: number;
  totalPcs: number;
  totalTons: number;
  totalCbm: number;
  children: GroupNode[];
}

interface SimpleModeViewProps {
  onSwitchToFullMode: () => void;
  onSelectOrder: (order: Order) => void;
  switchLabel?: string;
  embedded?: boolean;
}

function formatCompact(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(Math.round(num));
}

function pctOf(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

function extractSizeWG(order: Order, csOrder?: CSOrder): string {
  if (csOrder?.width && csOrder?.gast) {
    return `${csOrder.width}*${csOrder.gast}`;
  }
  const match = (order.productDescription || '').match(/(\d+(?:\.\d+)?)\s*\*\s*(\d+(?:\.\d+)?)/);
  if (match) {
    return `${match[1]}*${match[2]}`;
  }
  return 'N/A';
}

function getBreakdownValue(
  order: Order,
  csOrder: CSOrder | undefined,
  field: BreakdownField
): string {
  switch (field) {
    case 'Customer':
      return order.customer || 'Unknown';
    case 'Printed/Plain':
      return order.isPrinted ? 'Printed' : 'Plain';
    case 'Delivery Type':
      return csOrder?.deliveryType || 'Scheduled';
    case 'Size W*G':
      return extractSizeWG(order, csOrder);
    case 'Hand Type':
      return order.handleType || 'Twist';
    case 'Bag Type':
      return order.bagType || 'Bag';
    case 'Paper Color':
      return order.paperColor || 'White';
    case 'gsm':
      return `${order.gsm || 80} GSM`;
    case 'Job Order':
      return order.id;
    case 'Sales Rep':
      return order.salesRep || 'Sales Team';
    case 'PO & PI':
      return order.poPi || order.id;
  }
}

export const SimpleModeView: React.FC<SimpleModeViewProps> = ({
  onSwitchToFullMode,
  onSelectOrder,
  switchLabel = 'Full Mode',
  embedded = false,
}) => {
  const { orders, csOrders, overviewKpis, salesKpis } = useErpData();

  const [activeGroupings, setActiveGroupings] = useState<BreakdownField[]>(['Customer']);
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);

  const [summarySortKey, setSummarySortKey] = useState<SummarySortKey>('totalPcs');
  const [summarySortAsc, setSummarySortAsc] = useState<boolean>(false);

  const [detailSortKey, setDetailSortKey] = useState<DetailSortKey>('id');
  const [detailSortAsc, setDetailSortAsc] = useState<boolean>(false);

  const [visibleColumns, setVisibleColumns] = useState<Record<DetailColumnKey, boolean>>({
    jobOrder: true,
    poPi: true,
    customer: true,
    description: true,
    orderQty: true,
    produced: true,
    remaining: true,
    totalWeight: true,
    remainingWeight: true,
    cbm: true,
    expectedDelivery: true,
    printStatus: true,
  });

  const csOrderMap = useMemo(() => new Map(csOrders.map((c) => [c.id, c])), [csOrders]);
  const openOrders = useMemo(() => orders.filter((o) => o.status !== 'Completed'), [orders]);

  // Build recursive grouping tree from activeGroupings
  const { rootNodes, nodeByKey } = useMemo(() => {
    const map = new Map<string, GroupNode>();
    if (activeGroupings.length === 0) {
      return { rootNodes: [] as GroupNode[], nodeByKey: map };
    }

    const buildLevel = (
      list: Order[],
      depth: number,
      parentKey: string
    ): GroupNode[] => {
      if (depth >= activeGroupings.length) return [];
      const field = activeGroupings[depth];
      const buckets = new Map<string, Order[]>();

      for (const order of list) {
        const val = getBreakdownValue(order, csOrderMap.get(order.id), field);
        const existing = buckets.get(val);
        if (existing) existing.push(order);
        else buckets.set(val, [order]);
      }

      const nodes: GroupNode[] = Array.from(buckets.entries()).map(([label, bucketOrders]) => {
        const key = parentKey ? `${parentKey} > ${label}` : label;
        const totalPcs = bucketOrders.reduce((s, o) => s + o.orderQty, 0);
        const totalTons = Number(
          bucketOrders.reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)
        );
        const totalCbm = Number(bucketOrders.reduce((s, o) => s + o.cbm, 0).toFixed(1));
        const children = buildLevel(bucketOrders, depth + 1, key);
        const node: GroupNode = {
          key,
          label,
          field,
          depth,
          orders: bucketOrders,
          ordersCount: bucketOrders.length,
          totalPcs,
          totalTons,
          totalCbm,
          children,
        };
        map.set(key, node);
        return node;
      });

      nodes.sort((a, b) => {
        let cmp = 0;
        if (summarySortKey === 'label') cmp = a.label.localeCompare(b.label);
        else if (summarySortKey === 'ordersCount') cmp = a.ordersCount - b.ordersCount;
        else if (summarySortKey === 'totalPcs') cmp = a.totalPcs - b.totalPcs;
        else if (summarySortKey === 'totalTons') cmp = a.totalTons - b.totalTons;
        else if (summarySortKey === 'totalCbm') cmp = a.totalCbm - b.totalCbm;
        return summarySortAsc ? cmp : -cmp;
      });

      return nodes;
    };

    const roots = buildLevel(openOrders, 0, '');
    return { rootNodes: roots, nodeByKey: map };
  }, [openOrders, activeGroupings, csOrderMap, summarySortKey, summarySortAsc]);

  const selectedNode = selectedGroupKey ? nodeByKey.get(selectedGroupKey) || null : null;

  // Filtered and sorted Order Details
  const detailOrders = useMemo(() => {
    const base = selectedNode ? selectedNode.orders : openOrders;
    const sorted = [...base].sort((a, b) => {
      let cmp = 0;
      switch (detailSortKey) {
        case 'id':
          cmp = a.id.localeCompare(b.id, undefined, { numeric: true });
          break;
        case 'poPi':
          cmp = (a.poPi || '').localeCompare(b.poPi || '');
          break;
        case 'customer':
          cmp = a.customer.localeCompare(b.customer);
          break;
        case 'productDescription':
          cmp = a.productDescription.localeCompare(b.productDescription);
          break;
        case 'orderQty':
          cmp = a.orderQty - b.orderQty;
          break;
        case 'producedQty':
          cmp = a.producedQty - b.producedQty;
          break;
        case 'remainingQty':
          cmp = a.remainingQty - b.remainingQty;
          break;
        case 'totalWeightTon':
          cmp = a.totalWeightTon - b.totalWeightTon;
          break;
        case 'remainingWeightTon':
          cmp = a.remainingWeightTon - b.remainingWeightTon;
          break;
        case 'cbm':
          cmp = a.cbm - b.cbm;
          break;
        case 'expectedDelivery':
          cmp = (a.expectedDelivery || '').localeCompare(b.expectedDelivery || '');
          break;
        case 'isPrinted':
          cmp = Number(a.isPrinted) - Number(b.isPrinted);
          break;
      }
      return detailSortAsc ? cmp : -cmp;
    });
    return sorted;
  }, [openOrders, selectedNode, detailSortKey, detailSortAsc]);

  const detailStats = useMemo(() => {
    const totalWeight = detailOrders.reduce((s, o) => s + o.totalWeightTon, 0);
    const totalCbm = detailOrders.reduce((s, o) => s + o.cbm, 0);
    return {
      totalWeight: Math.round(totalWeight),
      totalCbm,
    };
  }, [detailOrders]);

  const availableAddFields = ALL_BREAKDOWN_FIELDS.filter(
    (field) => !activeGroupings.includes(field)
  );

  const handleAddGrouping = (field: BreakdownField) => {
    if (!activeGroupings.includes(field)) {
      setActiveGroupings([...activeGroupings, field]);
      setSelectedGroupKey(null);
    }
  };

  const handleRemoveGrouping = (field: BreakdownField) => {
    setActiveGroupings(activeGroupings.filter((g) => g !== field));
    setSelectedGroupKey(null);
    setExpandedKeys({});
  };

  const handleResetHierarchy = () => {
    setActiveGroupings(['Customer']);
    setSelectedGroupKey(null);
    setExpandedKeys({});
  };

  const toggleExpand = (e: React.MouseEvent, key: string) => {
    e.stopPropagation();
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSummarySort = (key: SummarySortKey) => {
    if (summarySortKey === key) {
      setSummarySortAsc(!summarySortAsc);
    } else {
      setSummarySortKey(key);
      setSummarySortAsc(key === 'label');
    }
  };

  const handleDetailSort = (key: DetailSortKey) => {
    if (detailSortKey === key) {
      setDetailSortAsc(!detailSortAsc);
    } else {
      setDetailSortKey(key);
      setDetailSortAsc(key === 'customer' || key === 'poPi');
    }
  };

  const toggleColumn = (key: DetailColumnKey) => {
    setVisibleColumns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleExportExcel = () => {
    const rows = detailOrders.map((order) => {
      const row: Record<string, string | number> = {};
      if (visibleColumns.jobOrder) row['Job Order'] = order.id;
      if (visibleColumns.poPi) row['PO & PI'] = order.poPi;
      if (visibleColumns.customer) row['Customer'] = order.customer;
      if (visibleColumns.description) row['Product Description'] = order.productDescription;
      if (visibleColumns.orderQty) row['Order Qty (Pcs)'] = order.orderQty;
      if (visibleColumns.produced) row['Produced (Pcs)'] = order.producedQty;
      if (visibleColumns.remaining) row['Remaining (Pcs)'] = order.remainingQty;
      if (visibleColumns.totalWeight) row['Total Weight (Ton)'] = order.totalWeightTon;
      if (visibleColumns.remainingWeight) row['Remaining Weight (Ton)'] = order.remainingWeightTon;
      if (visibleColumns.cbm) row['CBM'] = order.cbm;
      if (visibleColumns.expectedDelivery) row['Expected Delivery'] = order.expectedDelivery;
      if (visibleColumns.printStatus) row['Print Status'] = order.isPrinted ? 'Printed' : 'Plain';
      return row;
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Order Details');
    const filename = `packtec_backlog_details_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(workbook, filename);
  };

  const handleExportPdf = () => {
    window.print();
  };

  const printedTotal =
    salesKpis.printedJobs.breakdown.flat.orders +
    salesKpis.printedJobs.breakdown.twist.orders +
    salesKpis.printedJobs.breakdown.thermal.orders +
    salesKpis.printedJobs.breakdown.sos.orders;

  const plainTotal =
    salesKpis.plainJobs.breakdown.flat.orders +
    salesKpis.plainJobs.breakdown.twist.orders +
    salesKpis.plainJobs.breakdown.thermal.orders +
    salesKpis.plainJobs.breakdown.sos.orders;

  const renderGroupRows = (nodes: GroupNode[]): React.ReactNode => {
    return nodes.map((node) => {
      const isExpanded = Boolean(expandedKeys[node.key]);
      const isSelected = selectedGroupKey === node.key;
      const hasNextLevel = node.depth + 1 < activeGroupings.length;

      return (
        <React.Fragment key={node.key}>
          <tr
            onClick={() => setSelectedGroupKey(isSelected ? null : node.key)}
            className={`cursor-pointer transition-colors border-b border-slate-100 ${
              isSelected
                ? 'bg-indigo-50/70 hover:bg-indigo-50'
                : 'hover:bg-slate-50/90'
            }`}
          >
            <td className="py-3 px-4">
              <div
                className="flex items-center gap-2.5"
                style={{ paddingLeft: `${node.depth * 22}px` }}
              >
                <button
                  type="button"
                  onClick={(e) => toggleExpand(e, node.key)}
                  className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                    isExpanded
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-300 text-slate-400 hover:border-blue-500 hover:text-blue-600'
                  }`}
                  title={isExpanded ? 'Collapse' : 'Expand'}
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3 h-3" />
                  ) : (
                    <ChevronRight className="w-3 h-3" />
                  )}
                </button>
                <span className="font-bold text-slate-900 text-xs sm:text-sm">
                  {node.label}
                </span>
                {node.depth > 0 && (
                  <span className="text-[10px] font-semibold text-slate-400 bg-slate-100 px-1.5 py-0.2 rounded">
                    {node.field}
                  </span>
                )}
              </div>
            </td>

            <td className="py-3 px-4 text-center font-bold font-mono text-slate-700">
              {node.ordersCount}
            </td>

            <td className="py-3 px-4 text-right font-black font-mono text-blue-600 text-sm">
              {node.totalPcs.toLocaleString()}
            </td>

            <td className="py-3 px-4 text-right font-black font-mono text-orange-600 text-sm">
              {Math.round(node.totalTons).toLocaleString()}
            </td>

            <td className="py-3 px-4 text-right font-black font-mono text-sky-600 text-sm">
              {Math.round(node.totalCbm).toLocaleString()}
            </td>
          </tr>

          {isExpanded && hasNextLevel && renderGroupRows(node.children)}

          {isExpanded && !hasNextLevel && (
            <tr className="bg-slate-50/80 border-b border-slate-200">
              <td colSpan={5} className="px-6 py-3">
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-100/80 text-slate-500 font-bold uppercase">
                      <tr>
                        <th className="py-2 px-3">Job Order</th>
                        <th className="py-2 px-3">Customer</th>
                        <th className="py-2 px-3">Description</th>
                        <th className="py-2 px-3 text-right">Order Qty</th>
                        <th className="py-2 px-3 text-right">Remaining</th>
                        <th className="py-2 px-3 text-right">Weight (Ton)</th>
                        <th className="py-2 px-3 text-right">CBM</th>
                        <th className="py-2 px-3">Expected Delivery</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {node.orders.map((order) => (
                        <tr
                          key={order.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectOrder(order);
                          }}
                          className="hover:bg-blue-50/50 cursor-pointer"
                        >
                          <td className="py-2 px-3 font-mono font-bold text-indigo-600">
                            {order.id}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-800">
                            {order.customer}
                          </td>
                          <td className="py-2 px-3 text-slate-600 truncate max-w-xs">
                            {order.productDescription}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold">
                            {order.orderQty.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-amber-600">
                            {order.remainingQty.toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold">
                            {order.totalWeightTon}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-sky-600">
                            {order.cbm}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-500">
                            {order.expectedDelivery}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </td>
            </tr>
          )}
        </React.Fragment>
      );
    });
  };

  const sortArrow = (active: boolean, asc: boolean) =>
    active ? (asc ? ' ▴' : ' ▾') : '';

  return (
    <div
      className={
        embedded
          ? 'text-slate-800 antialiased'
          : 'min-h-screen bg-[#F5F7FB] text-slate-800 antialiased p-4 sm:p-6'
      }
    >
      <div className="max-w-[1440px] mx-auto space-y-5">
        {/* Top Mode & Export Bar */}
        <div className="flex items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={onSwitchToFullMode}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-700 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{switchLabel}</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm shadow-indigo-600/20 transition-all cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>

        {/* Top KPI Bento Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr_1fr] gap-4">
          {/* Left Column: Active Orders & Total Qty */}
          <div className="flex flex-col gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs flex items-center gap-4 flex-1">
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500 block">
                  Active Orders
                </span>
                <div className="text-3xl font-black font-mono text-slate-900 mt-0.5 tracking-tight">
                  {salesKpis.activeOrders}
                </div>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs flex items-center gap-4 flex-1">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-500 block">
                  Total Qty
                </span>
                <div className="text-3xl font-black font-mono text-slate-900 mt-0.5 tracking-tight">
                  {overviewKpis.totalPcs}
                </div>
                <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                  Total Weight:{' '}
                  <span className="font-bold text-slate-800">
                    {overviewKpis.totalWeightTon} Ton
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Middle Card: Printed Jobs */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 block">
                    Printed Jobs
                  </span>
                  <div className="text-3xl font-black font-mono text-slate-900 mt-0.5 tracking-tight">
                    {salesKpis.printedJobs.count}
                  </div>
                </div>
              </div>

              <div className="text-xs text-slate-500 font-medium mt-4">
                Total Weight:{' '}
                <span className="font-bold text-slate-900">
                  {salesKpis.printedJobs.weightTon} Ton
                </span>{' '}
                <span className="text-slate-300 mx-1">|</span>{' '}
                <span className="text-blue-600 font-bold">
                  {salesKpis.printedJobs.percent}%
                </span>{' '}
                of total
              </div>

              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex mt-3">
                <div
                  style={{
                    width: `${pctOf(salesKpis.printedJobs.breakdown.flat.orders, printedTotal)}%`,
                  }}
                  className="bg-blue-500"
                />
                <div
                  style={{
                    width: `${pctOf(salesKpis.printedJobs.breakdown.twist.orders, printedTotal)}%`,
                  }}
                  className="bg-purple-500"
                />
                <div
                  style={{
                    width: `${pctOf(salesKpis.printedJobs.breakdown.thermal.orders, printedTotal)}%`,
                  }}
                  className="bg-amber-500"
                />
                <div
                  style={{
                    width: `${pctOf(salesKpis.printedJobs.breakdown.sos.orders, printedTotal)}%`,
                  }}
                  className="bg-cyan-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
              {(
                [
                  { label: 'FLAT', data: salesKpis.printedJobs.breakdown.flat, color: 'text-blue-600' },
                  { label: 'TWIST', data: salesKpis.printedJobs.breakdown.twist, color: 'text-purple-600' },
                  { label: 'THERMAL', data: salesKpis.printedJobs.breakdown.thermal, color: 'text-amber-600' },
                  { label: 'SOS', data: salesKpis.printedJobs.breakdown.sos, color: 'text-cyan-600' },
                ] as const
              ).map((item) => (
                <div
                  key={item.label}
                  className="p-2.5 rounded-xl bg-slate-50/70 border border-slate-200/70"
                >
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    {item.label}
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-sm font-black text-slate-900 font-mono">
                      {item.data.orders}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">Order</span>
                  </div>
                  <div className="flex items-baseline justify-between mt-0.5">
                    <span className={`text-xs font-black font-mono ${item.color}`}>
                      {Math.round(item.data.ton)}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">Ton</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Card: Plain Jobs */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-500 block">
                    Plain Jobs
                  </span>
                  <div className="text-3xl font-black font-mono text-slate-900 mt-0.5 tracking-tight">
                    {salesKpis.plainJobs.count}
                  </div>
                </div>
              </div>

              <div className="text-xs text-slate-500 font-medium mt-4">
                Total Weight:{' '}
                <span className="font-bold text-slate-900">
                  {salesKpis.plainJobs.weightTon} Ton
                </span>{' '}
                <span className="text-slate-300 mx-1">|</span>{' '}
                <span className="text-slate-700 font-bold">
                  {salesKpis.plainJobs.percent}%
                </span>{' '}
                of total
              </div>

              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex mt-3">
                <div
                  style={{
                    width: `${pctOf(salesKpis.plainJobs.breakdown.flat.orders, plainTotal)}%`,
                  }}
                  className="bg-blue-500"
                />
                <div
                  style={{
                    width: `${pctOf(salesKpis.plainJobs.breakdown.twist.orders, plainTotal)}%`,
                  }}
                  className="bg-purple-500"
                />
                <div
                  style={{
                    width: `${pctOf(salesKpis.plainJobs.breakdown.thermal.orders, plainTotal)}%`,
                  }}
                  className="bg-amber-500"
                />
                <div
                  style={{
                    width: `${pctOf(salesKpis.plainJobs.breakdown.sos.orders, plainTotal)}%`,
                  }}
                  className="bg-cyan-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
              {(
                [
                  { label: 'FLAT', data: salesKpis.plainJobs.breakdown.flat, color: 'text-blue-600' },
                  { label: 'TWIST', data: salesKpis.plainJobs.breakdown.twist, color: 'text-purple-600' },
                  { label: 'THERMAL', data: salesKpis.plainJobs.breakdown.thermal, color: 'text-amber-600' },
                  { label: 'SOS', data: salesKpis.plainJobs.breakdown.sos, color: 'text-cyan-600' },
                ] as const
              ).map((item) => (
                <div
                  key={item.label}
                  className="p-2.5 rounded-xl bg-slate-50/70 border border-slate-200/70"
                >
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    {item.label}
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-sm font-black text-slate-900 font-mono">
                      {item.data.orders}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">Order</span>
                  </div>
                  <div className="flex items-baseline justify-between mt-0.5">
                    <span className={`text-xs font-black font-mono ${item.color}`}>
                      {Math.round(item.data.ton)}
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium">Ton</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Grouping Hierarchy & Breakdown Selector */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-xs space-y-4">
          <div>
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2.5">
              GROUPING HIERARCHY:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {activeGroupings.length === 0 ? (
                <span className="text-xs text-slate-400 italic">
                  No grouping active — click any field below to group backlog summary.
                </span>
              ) : (
                activeGroupings.map((field, index) => (
                  <React.Fragment key={field}>
                    {index > 0 && <span className="text-slate-300 font-bold">›</span>}
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-xs font-bold">
                      <span>{field}</span>
                      <Filter className="w-3 h-3 text-blue-500" />
                      <button
                        type="button"
                        onClick={() => handleRemoveGrouping(field)}
                        className="hover:text-blue-950 ml-0.5 cursor-pointer"
                        title={`Remove ${field}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  </React.Fragment>
                ))
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-dashed border-slate-200">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2.5">
              ADD BREAKDOWN FIELD:
            </span>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {availableAddFields.map((field) => (
                  <button
                    key={field}
                    type="button"
                    onClick={() => handleAddGrouping(field)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-slate-400" />
                    <span>{field}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleResetHierarchy}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold text-rose-600 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </div>

        {/* Backlog Summary Table */}
        <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Backlog Summary Table
            </h2>
            <span className="text-xs text-slate-500 font-medium">
              Click row to filter details below, click arrow to expand
            </span>
          </div>

          <div className="overflow-auto max-h-[420px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                <tr>
                  <th
                    onClick={() => handleSummarySort('label')}
                    className="py-3 px-4 cursor-pointer hover:text-slate-900 select-none"
                  >
                    {(activeGroupings[0] || 'GROUP').toUpperCase()}
                    {sortArrow(summarySortKey === 'label', summarySortAsc)}
                  </th>
                  <th
                    onClick={() => handleSummarySort('ordersCount')}
                    className="py-3 px-4 text-center cursor-pointer hover:text-slate-900 select-none"
                  >
                    ORDERS COUNT
                    {sortArrow(summarySortKey === 'ordersCount', summarySortAsc)}
                  </th>
                  <th
                    onClick={() => handleSummarySort('totalPcs')}
                    className="py-3 px-4 text-right cursor-pointer hover:text-slate-900 select-none"
                  >
                    TOTAL PCS (BAGS)
                    {sortArrow(summarySortKey === 'totalPcs', summarySortAsc)}
                  </th>
                  <th
                    onClick={() => handleSummarySort('totalTons')}
                    className="py-3 px-4 text-right cursor-pointer hover:text-slate-900 select-none"
                  >
                    TOTAL TONS
                    {sortArrow(summarySortKey === 'totalTons', summarySortAsc)}
                  </th>
                  <th
                    onClick={() => handleSummarySort('totalCbm')}
                    className="py-3 px-4 text-right cursor-pointer hover:text-slate-900 select-none"
                  >
                    TOTAL CBM
                    {sortArrow(summarySortKey === 'totalCbm', summarySortAsc)}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rootNodes.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-400">
                      {openOrders.length === 0
                        ? 'No active backlog orders recorded yet.'
                        : 'Select a grouping field above to display the Backlog Summary Table.'}
                    </td>
                  </tr>
                ) : (
                  renderGroupRows(rootNodes)
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Order Details Section */}
        <div className="bg-white rounded-2xl border border-slate-200/70 shadow-xs overflow-hidden">
          {/* Header & Export Excel */}
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <ClipboardList className="w-4 h-4" />
              </div>
              <span className="text-sm font-bold text-slate-900">Order Details:</span>
              <span className="text-sm font-bold text-indigo-600">
                {selectedNode ? selectedNode.key : 'All Matching Backlog'}
              </span>
              {selectedNode && (
                <button
                  type="button"
                  onClick={() => setSelectedGroupKey(null)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-xs transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Export Excel</span>
              </button>

              <div className="flex flex-wrap items-center gap-2.5 text-slate-600 font-medium">
                <span>
                  Showing <strong className="text-slate-900 font-mono">{detailOrders.length}</strong> records
                </span>
                <span className="text-slate-300">|</span>
                <span>
                  Total Weight:{' '}
                  <strong className="text-orange-600 font-mono">
                    {detailStats.totalWeight.toLocaleString()}
                  </strong>
                </span>
                <span className="text-slate-300">|</span>
                <span>
                  Total Volume:{' '}
                  <strong className="text-blue-600 font-mono">
                    {detailStats.totalCbm.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    m³
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Show/Hide Columns Bar */}
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/40 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
              SHOW/HIDE COLUMNS:
            </span>
            {DETAIL_COLUMNS.map((col) => {
              const isVisible = visibleColumns[col.key];
              return (
                <button
                  key={col.key}
                  type="button"
                  onClick={() => toggleColumn(col.key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    isVisible
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {isVisible ? (
                    <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>{col.label}</span>
                </button>
              );
            })}
          </div>

          {/* Order Details Table */}
          <div className="overflow-auto max-h-[460px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] whitespace-nowrap">
                <tr>
                  {visibleColumns.jobOrder && (
                    <th
                      onClick={() => handleDetailSort('id')}
                      className="py-3 px-4 cursor-pointer hover:text-slate-900 select-none"
                    >
                      JOB ORDER{sortArrow(detailSortKey === 'id', detailSortAsc)}
                    </th>
                  )}
                  {visibleColumns.poPi && (
                    <th
                      onClick={() => handleDetailSort('poPi')}
                      className="py-3 px-4 cursor-pointer hover:text-slate-900 select-none"
                    >
                      PO &amp; PI{sortArrow(detailSortKey === 'poPi', detailSortAsc)}
                    </th>
                  )}
                  {visibleColumns.customer && (
                    <th
                      onClick={() => handleDetailSort('customer')}
                      className="py-3 px-4 cursor-pointer hover:text-slate-900 select-none"
                    >
                      CUSTOMER{sortArrow(detailSortKey === 'customer', detailSortAsc)}
                    </th>
                  )}
                  {visibleColumns.description && (
                    <th
                      onClick={() => handleDetailSort('productDescription')}
                      className="py-3 px-4 cursor-pointer hover:text-slate-900 select-none"
                    >
                      PRODUCT DESCRIPTION
                      {sortArrow(detailSortKey === 'productDescription', detailSortAsc)}
                    </th>
                  )}
                  {visibleColumns.orderQty && (
                    <th
                      onClick={() => handleDetailSort('orderQty')}
                      className="py-3 px-4 text-right cursor-pointer hover:text-slate-900 select-none"
                    >
                      ORDER QTY (PCS)
                      {sortArrow(detailSortKey === 'orderQty', detailSortAsc)}
                    </th>
                  )}
                  {visibleColumns.produced && (
                    <th
                      onClick={() => handleDetailSort('producedQty')}
                      className="py-3 px-4 text-right cursor-pointer hover:text-slate-900 select-none"
                    >
                      PRODUCED (PCS)
                      {sortArrow(detailSortKey === 'producedQty', detailSortAsc)}
                    </th>
                  )}
                  {visibleColumns.remaining && (
                    <th
                      onClick={() => handleDetailSort('remainingQty')}
                      className="py-3 px-4 text-right cursor-pointer hover:text-slate-900 select-none"
                    >
                      REMAINING (PCS)
                      {sortArrow(detailSortKey === 'remainingQty', detailSortAsc)}
                    </th>
                  )}
                  {visibleColumns.totalWeight && (
                    <th
                      onClick={() => handleDetailSort('totalWeightTon')}
                      className="py-3 px-4 text-right cursor-pointer hover:text-slate-900 select-none"
                    >
                      TOTAL WEIGHT
                      {sortArrow(detailSortKey === 'totalWeightTon', detailSortAsc)}
                    </th>
                  )}
                  {visibleColumns.remainingWeight && (
                    <th
                      onClick={() => handleDetailSort('remainingWeightTon')}
                      className="py-3 px-4 text-right cursor-pointer hover:text-slate-900 select-none"
                    >
                      REMAINING WEIGHT
                      {sortArrow(detailSortKey === 'remainingWeightTon', detailSortAsc)}
                    </th>
                  )}
                  {visibleColumns.cbm && (
                    <th
                      onClick={() => handleDetailSort('cbm')}
                      className="py-3 px-4 text-right cursor-pointer hover:text-slate-900 select-none"
                    >
                      CBM{sortArrow(detailSortKey === 'cbm', detailSortAsc)}
                    </th>
                  )}
                  {visibleColumns.expectedDelivery && (
                    <th
                      onClick={() => handleDetailSort('expectedDelivery')}
                      className="py-3 px-4 cursor-pointer hover:text-slate-900 select-none"
                    >
                      EXPECTED DELIVERY
                      {sortArrow(detailSortKey === 'expectedDelivery', detailSortAsc)}
                    </th>
                  )}
                  {visibleColumns.printStatus && (
                    <th
                      onClick={() => handleDetailSort('isPrinted')}
                      className="py-3 px-4 text-center cursor-pointer hover:text-slate-900 select-none"
                    >
                      PRINT STATUS
                      {sortArrow(detailSortKey === 'isPrinted', detailSortAsc)}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detailOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={Object.values(visibleColumns).filter(Boolean).length || 1}
                      className="py-10 text-center text-slate-400"
                    >
                      No matching backlog order records found.
                    </td>
                  </tr>
                ) : (
                  detailOrders.map((order) => (
                    <tr
                      key={order.id}
                      onClick={() => onSelectOrder(order)}
                      className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                    >
                      {visibleColumns.jobOrder && (
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                          {order.id}
                        </td>
                      )}
                      {visibleColumns.poPi && (
                        <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                          {order.poPi}
                        </td>
                      )}
                      {visibleColumns.customer && (
                        <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                          {order.customer}
                        </td>
                      )}
                      {visibleColumns.description && (
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap max-w-md truncate">
                          {order.productDescription}
                        </td>
                      )}
                      {visibleColumns.orderQty && (
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                          {order.orderQty.toLocaleString()}
                        </td>
                      )}
                      {visibleColumns.produced && (
                        <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-600 whitespace-nowrap">
                          {order.producedQty.toLocaleString()}
                        </td>
                      )}
                      {visibleColumns.remaining && (
                        <td className="py-3 px-4 text-right font-mono font-semibold text-amber-600 whitespace-nowrap">
                          {order.remainingQty.toLocaleString()}
                        </td>
                      )}
                      {visibleColumns.totalWeight && (
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-800 whitespace-nowrap">
                          {order.totalWeightTon.toFixed(2)} t
                        </td>
                      )}
                      {visibleColumns.remainingWeight && (
                        <td className="py-3 px-4 text-right font-mono text-slate-600 whitespace-nowrap">
                          {order.remainingWeightTon.toFixed(2)} t
                        </td>
                      )}
                      {visibleColumns.cbm && (
                        <td className="py-3 px-4 text-right font-mono font-bold text-sky-600 whitespace-nowrap">
                          {order.cbm.toFixed(2)}
                        </td>
                      )}
                      {visibleColumns.expectedDelivery && (
                        <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                          {order.expectedDelivery}
                        </td>
                      )}
                      {visibleColumns.printStatus && (
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              order.isPrinted
                                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {order.isPrinted ? 'Printed' : 'Plain'}
                          </span>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
