import React, { useState } from 'react';
import {
  ArrowLeft,
  FileDown,
  Download,
  Plus,
  RotateCcw,
  ChevronDown,
  ChevronRight,
  Search,
  ClipboardList,
  Layers,
  Printer,
  FileText,
  Filter,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { ACTIVE_ORDERS_MOCK } from '../../data/mockData';
import { Order } from '../../types';
import { exportToCsv } from '../../utils/exportCsv';

interface BacklogSummaryViewProps {
  onBack: () => void;
  onSelectOrder: (order: Order) => void;
}

interface CustomerSummaryRow {
  name: string;
  ordersCount: number;
  totalPcs: number;
  totalTons: number;
  totalCbm: number;
}

const CUSTOMER_SUMMARY_DATA: CustomerSummaryRow[] = [
  {
    name: 'Mega market milling ptv Ltd (SSM Agro)',
    ordersCount: 6,
    totalPcs: 22050000,
    totalTons: 383,
    totalCbm: 293,
  },
  {
    name: 'Eco solution for packing',
    ordersCount: 42,
    totalPcs: 13542000,
    totalTons: 410,
    totalCbm: 1958,
  },
  {
    name: 'مطاحن شمال القاهرة',
    ordersCount: 2,
    totalPcs: 10561480,
    totalTons: 106,
    totalCbm: 0,
  },
  {
    name: 'Little & McClean',
    ordersCount: 11,
    totalPcs: 3047000,
    totalTons: 42,
    totalCbm: 92,
  },
  {
    name: 'اندستريا ليمتد ايجيبت للاستيراد والتصدير',
    ordersCount: 9,
    totalPcs: 2610000,
    totalTons: 57,
    totalCbm: 110,
  },
  {
    name: 'شركة جولدن للتجارة',
    ordersCount: 15,
    totalPcs: 2480000,
    totalTons: 50,
    totalCbm: 85,
  },
  {
    name: 'Alonyal Ltd',
    ordersCount: 8,
    totalPcs: 2450000,
    totalTons: 68,
    totalCbm: 145,
  },
  {
    name: 'CCS-McLays',
    ordersCount: 7,
    totalPcs: 1620000,
    totalTons: 63,
    totalCbm: 120,
  },
  {
    name: 'CLARKES',
    ordersCount: 14,
    totalPcs: 1420000,
    totalTons: 38,
    totalCbm: 65,
  },
  {
    name: 'TOKYO ASIAN FUSION',
    ordersCount: 12,
    totalPcs: 1150000,
    totalTons: 32,
    totalCbm: 54,
  },
  {
    name: 'العالمية لمهمات المكاتب',
    ordersCount: 4,
    totalPcs: 326500,
    totalTons: 47,
    totalCbm: 48,
  },
];

export const BacklogSummaryView: React.FC<BacklogSummaryViewProps> = ({
  onBack,
  onSelectOrder,
}) => {
  // Mode toggle: 'simple' (default matching Screenshot) or 'full'
  const [viewMode, setViewMode] = useState<'simple' | 'full'>('simple');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGroupings, setActiveGroupings] = useState<string[]>(['Customer']);
  const [expandedCustomer, setExpandedCustomer] = useState<string | null>(null);

  // Column visibility for full mode
  const [visibleColumns, setVisibleColumns] = useState({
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

  const availableBreakdowns = [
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

  const toggleGrouping = (field: string) => {
    if (activeGroupings.includes(field)) {
      setActiveGroupings(activeGroupings.filter((g) => g !== field));
    } else {
      setActiveGroupings([...activeGroupings, field]);
    }
  };

  const handleExportPdf = () => {
    alert('Generating Pack-tec Backlog Summary PDF Report...');
  };

  const handleExportCsv = () => {
    const data = ACTIVE_ORDERS_MOCK.map((o) => ({
      'Job Order': o.id,
      'PO & PI': o.poPi,
      'Customer': o.customer,
      'Description': o.productDescription,
      'Order Qty': o.orderQty,
      'Produced': o.producedQty,
      'Remaining': o.remainingQty,
      'Total Weight (Ton)': o.totalWeightTon,
      'Remaining Weight (Ton)': o.remainingWeightTon,
      'CBM': o.cbm,
      'Expected Delivery': o.expectedDelivery,
      'Print Status': o.isPrinted ? 'Printed' : 'Plain',
    }));
    exportToCsv('packtec_backlog_summary', data);
  };

  const filteredCustomerSummary = CUSTOMER_SUMMARY_DATA.filter((c) =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredFullOrders = ACTIVE_ORDERS_MOCK.filter(
    (o) =>
      o.customer.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.productDescription.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6 antialiased text-slate-800">
      {/* Top Header matching Screenshot 1 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Backlog Summary
          </h1>

          {/* Mode Switcher Pill matching Screenshot 1 */}
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-full border border-slate-200 shadow-inner">
            <button
              onClick={() => setViewMode('full')}
              className={`px-3.5 py-1 text-xs font-bold rounded-full transition-all cursor-pointer ${
                viewMode === 'full'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Full Mode
            </button>
            <button
              onClick={() => setViewMode('simple')}
              className={`px-3.5 py-1 text-xs font-bold rounded-full transition-all cursor-pointer ${
                viewMode === 'simple'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Simple Mode
            </button>
          </div>
        </div>

        {/* Search Bar & Export Button */}
        <div className="flex items-center gap-3">
          <div className="relative w-64 sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search orders, customers..."
              className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 shadow-2xs font-medium"
            />
          </div>

          <button
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Return Button if in Simple Mode */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => setViewMode(viewMode === 'simple' ? 'full' : 'simple')}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{viewMode === 'simple' ? 'Full Mode' : 'Simple Mode'}</span>
        </button>

        <button
          onClick={onBack}
          className="text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
        >
          Back to Sales Orders
        </button>
      </div>

      {/* 4 KPI CARDS: Matching Screenshot 1 Exactly */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Active Orders */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-500 block">
                Active Orders
              </span>
              <div className="text-3xl font-black font-mono text-slate-900 mt-0.5">
                356
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Total Qty */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-bold text-slate-500 block">
                Total Qty
              </span>
              <div className="text-3xl font-black font-mono text-slate-900 mt-0.5">
                78.7M
              </div>
              <div className="text-[11px] font-semibold text-slate-400 mt-1">
                Total Weight: <span className="text-slate-700">1.9K Ton</span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: Printed Jobs */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Printer className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-500 block">
                  Printed Jobs
                </span>
                <div className="text-3xl font-black font-mono text-slate-900 mt-0.5">
                  273
                </div>
              </div>
            </div>

            <div className="text-[11px] text-slate-500 font-semibold mt-3">
              Total Weight: <span className="font-bold text-slate-800">1.6K Ton</span> |{' '}
              <span className="text-blue-600 font-bold">87%</span> of total
            </div>

            {/* Segmented Horizontal Progress Bar */}
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden flex mt-2.5">
              <div className="w-[30%] bg-blue-500" />
              <div className="w-[45%] bg-purple-500" />
              <div className="w-[10%] bg-amber-500" />
              <div className="w-[15%] bg-cyan-400" />
            </div>

            {/* 4 Columns Breakdown */}
            <div className="grid grid-cols-4 gap-1 mt-3 pt-2 border-t border-slate-100 text-center">
              <div>
                <div className="text-[9px] font-bold uppercase text-slate-400">FLAT</div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">69 <span className="text-[9px] text-slate-400 font-normal">Order</span></div>
                <div className="text-xs font-mono font-bold text-blue-600">512 <span className="text-[9px] text-slate-400 font-normal">Ton</span></div>
              </div>
              <div>
                <div className="text-[9px] font-bold uppercase text-slate-400">TWIST</div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">143 <span className="text-[9px] text-slate-400 font-normal">Order</span></div>
                <div className="text-xs font-mono font-bold text-purple-600">396 <span className="text-[9px] text-slate-400 font-normal">Ton</span></div>
              </div>
              <div>
                <div className="text-[9px] font-bold uppercase text-slate-400">THERMAL</div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">16 <span className="text-[9px] text-slate-400 font-normal">Order</span></div>
                <div className="text-xs font-mono font-bold text-amber-600">57 <span className="text-[9px] text-slate-400 font-normal">Ton</span></div>
              </div>
              <div>
                <div className="text-[9px] font-bold uppercase text-slate-400">SOS</div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">45 <span className="text-[9px] text-slate-400 font-normal">Order</span></div>
                <div className="text-xs font-mono font-bold text-cyan-600">660 <span className="text-[9px] text-slate-400 font-normal">Ton</span></div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 4: Plain Jobs */}
        <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-500 block">
                  Plain Jobs
                </span>
                <div className="text-3xl font-black font-mono text-slate-900 mt-0.5">
                  83
                </div>
              </div>
            </div>

            <div className="text-[11px] text-slate-500 font-semibold mt-3">
              Total Weight: <span className="font-bold text-slate-800">247 Ton</span> |{' '}
              <span className="text-slate-600 font-bold">13%</span> of total
            </div>

            {/* Segmented Horizontal Progress Bar */}
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden flex mt-2.5">
              <div className="w-[25%] bg-blue-500" />
              <div className="w-[35%] bg-purple-500" />
              <div className="w-[18%] bg-amber-500" />
              <div className="w-[22%] bg-cyan-400" />
            </div>

            {/* 4 Columns Breakdown */}
            <div className="grid grid-cols-4 gap-1 mt-3 pt-2 border-t border-slate-100 text-center">
              <div>
                <div className="text-[9px] font-bold uppercase text-slate-400">FLAT</div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">18 <span className="text-[9px] text-slate-400 font-normal">Order</span></div>
                <div className="text-xs font-mono font-bold text-blue-600">99 <span className="text-[9px] text-slate-400 font-normal">Ton</span></div>
              </div>
              <div>
                <div className="text-[9px] font-bold uppercase text-slate-400">TWIST</div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">29 <span className="text-[9px] text-slate-400 font-normal">Order</span></div>
                <div className="text-xs font-mono font-bold text-purple-600">41 <span className="text-[9px] text-slate-400 font-normal">Ton</span></div>
              </div>
              <div>
                <div className="text-[9px] font-bold uppercase text-slate-400">THERMAL</div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">12 <span className="text-[9px] text-slate-400 font-normal">Order</span></div>
                <div className="text-xs font-mono font-bold text-amber-600">70 <span className="text-[9px] text-slate-400 font-normal">Ton</span></div>
              </div>
              <div>
                <div className="text-[9px] font-bold uppercase text-slate-400">SOS</div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">24 <span className="text-[9px] text-slate-400 font-normal">Order</span></div>
                <div className="text-xs font-mono font-bold text-cyan-600">37 <span className="text-[9px] text-slate-400 font-normal">Ton</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Grouping Hierarchy & Breakdown Filters matching Screenshot 1 */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
        <div>
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
            GROUPING HIERARCHY:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {activeGroupings.map((g) => (
              <span
                key={g}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-sky-50 text-sky-700 border border-sky-200 rounded-full text-xs font-bold"
              >
                <span>{g}</span>
                <Filter className="w-3 h-3 text-sky-500" />
                <button
                  onClick={() => toggleGrouping(g)}
                  className="hover:text-sky-900 ml-1 cursor-pointer font-bold"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <div>
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
            ADD BREAKDOWN FIELD:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {availableBreakdowns.map((field) => {
              const isAdded = activeGroupings.includes(field);
              return (
                <button
                  key={field}
                  onClick={() => toggleGrouping(field)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    isAdded
                      ? 'bg-sky-100 text-sky-900 border-sky-300 font-bold'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Plus className="w-3 h-3 text-slate-400" />
                  <span>{field}</span>
                </button>
              );
            })}
            <button
              onClick={() => setActiveGroupings(['Customer'])}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer ml-2"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>

      {/* VIEW 1: SIMPLE MODE TABLE matching Screenshot 1 */}
      {viewMode === 'simple' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Backlog Summary Table
            </h2>
            <span className="text-xs text-slate-400 font-medium">
              Click row to filter details below, click arrow to expand
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50/50">
                  <th className="py-3 px-4">CUSTOMER</th>
                  <th className="py-3 px-4 text-center">ORDERS COUNT</th>
                  <th className="py-3 px-4 text-right">TOTAL PCS (BAGS) ▾</th>
                  <th className="py-3 px-4 text-right">TOTAL TONS</th>
                  <th className="py-3 px-4 text-right">TOTAL CBM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomerSummary.map((cust) => {
                  const isExpanded = expandedCustomer === cust.name;
                  const matchingOrders = ACTIVE_ORDERS_MOCK.filter(
                    (o) => o.customer === cust.name
                  );

                  return (
                    <React.Fragment key={cust.name}>
                      <tr
                        onClick={() =>
                          setExpandedCustomer(isExpanded ? null : cust.name)
                        }
                        className={`hover:bg-slate-50 cursor-pointer transition-colors ${
                          isExpanded ? 'bg-sky-50/40' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center transition-colors ${
                                isExpanded
                                  ? 'border-blue-600 bg-blue-600 text-white'
                                  : 'border-slate-300'
                              }`}
                            >
                              {isExpanded && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                            </span>
                            <span className="font-bold text-slate-900 text-xs sm:text-sm">
                              {cust.name}
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-center font-bold font-mono text-slate-700">
                          {cust.ordersCount}
                        </td>

                        <td className="py-3.5 px-4 text-right font-black font-mono text-blue-600 text-sm">
                          {cust.totalPcs.toLocaleString()}
                        </td>

                        <td className="py-3.5 px-4 text-right font-black font-mono text-amber-700 text-sm">
                          {cust.totalTons.toLocaleString()}
                        </td>

                        <td className="py-3.5 px-4 text-right font-black font-mono text-cyan-700 text-sm">
                          {cust.totalCbm.toLocaleString()}
                        </td>
                      </tr>

                      {/* Expandable Drilldown for Customer Orders */}
                      {isExpanded && (
                        <tr className="bg-slate-50/70 border-y border-blue-100">
                          <td colSpan={5} className="p-4 sm:p-6">
                            <div className="space-y-3">
                              <div className="flex items-center justify-between">
                                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                  Active Job Orders for {cust.name} ({matchingOrders.length || cust.ordersCount} Jobs)
                                </h4>
                                <span className="text-[11px] text-blue-600 font-semibold">
                                  Click any job order to open production details
                                </span>
                              </div>

                              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                                <table className="w-full text-left text-xs">
                                  <thead className="bg-slate-100/70 text-slate-600 font-bold uppercase text-[10px]">
                                    <tr>
                                      <th className="py-2.5 px-3">Job Order</th>
                                      <th className="py-2.5 px-3">Description</th>
                                      <th className="py-2.5 px-3">Bag Type</th>
                                      <th className="py-2.5 px-3 text-right">Order Qty</th>
                                      <th className="py-2.5 px-3 text-right">Remaining</th>
                                      <th className="py-2.5 px-3 text-right">Weight (Ton)</th>
                                      <th className="py-2.5 px-3">Deadline</th>
                                      <th className="py-2.5 px-3 text-center">Status</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {(matchingOrders.length > 0
                                      ? matchingOrders
                                      : ACTIVE_ORDERS_MOCK.slice(0, cust.ordersCount)
                                    ).map((order) => (
                                      <tr
                                        key={order.id}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onSelectOrder(order);
                                        }}
                                        className="hover:bg-blue-50/50 cursor-pointer"
                                      >
                                        <td className="py-2 px-3 font-mono font-bold text-blue-600">
                                          {order.id}
                                        </td>
                                        <td className="py-2 px-3 text-slate-800 font-medium truncate max-w-xs">
                                          {order.productDescription}
                                        </td>
                                        <td className="py-2 px-3 text-slate-600">
                                          {order.bagType} ({order.handleType})
                                        </td>
                                        <td className="py-2 px-3 text-right font-mono font-bold">
                                          {order.orderQty.toLocaleString()}
                                        </td>
                                        <td className="py-2 px-3 text-right font-mono text-amber-600 font-bold">
                                          {order.remainingQty.toLocaleString()}
                                        </td>
                                        <td className="py-2 px-3 text-right font-mono font-bold">
                                          {order.totalWeightTon} t
                                        </td>
                                        <td className="py-2 px-3 font-mono text-slate-500">
                                          {order.deadline}
                                        </td>
                                        <td className="py-2 px-3 text-center">
                                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                            {order.status}
                                          </span>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 2: FULL MODE GRANULAR TABLE */}
      {viewMode === 'full' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Full Detailed Backlog Registry
              </h2>
              <p className="text-xs text-slate-400">
                Itemized production jobs and material allocations
              </p>
            </div>

            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px] bg-slate-50/50">
                  <th className="py-3 px-3">Job Order</th>
                  <th className="py-3 px-3">PO &amp; PI</th>
                  <th className="py-3 px-3">Customer</th>
                  <th className="py-3 px-3">Description</th>
                  <th className="py-3 px-3 text-right">Order Qty</th>
                  <th className="py-3 px-3 text-right">Produced</th>
                  <th className="py-3 px-3 text-right">Remaining</th>
                  <th className="py-3 px-3 text-right">Total Ton</th>
                  <th className="py-3 px-3 text-right">Remaining Ton</th>
                  <th className="py-3 px-3 text-right">CBM</th>
                  <th className="py-3 px-3">Expected Delivery</th>
                  <th className="py-3 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFullOrders.map((order) => (
                  <tr
                    key={order.id}
                    onClick={() => onSelectOrder(order)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-blue-600">
                      {order.id}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">
                      {order.poPi}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-800">
                      {order.customer}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 font-medium truncate max-w-xs">
                      {order.productDescription}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold">
                      {order.orderQty.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-600 font-bold">
                      {order.producedQty.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-amber-600 font-bold">
                      {order.remainingQty.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold">
                      {order.totalWeightTon} t
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                      {order.remainingWeightTon} t
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-cyan-700">
                      {order.cbm}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">
                      {order.expectedDelivery}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        {order.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
