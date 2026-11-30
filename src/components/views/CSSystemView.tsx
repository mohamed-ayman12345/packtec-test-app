import React, { useState, useEffect } from 'react';
import {
  Search,
  Calendar,
  Download,
  Plus,
  ArrowUpDown,
  Edit2,
  Trash2,
  ChevronUp,
  ChevronDown,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  FileSpreadsheet,
  ArrowLeft,
  Bell,
  Archive,
  Palette,
  Gift,
  Layers,
  FolderSync,
  X,
  Sparkles,
  ExternalLink,
  FileText,
  Building2,
  ShoppingBag,
  Package,
  MessageSquare,
  Briefcase,
  History,
  ClipboardList,
  Settings,
  Save,
  Check,
  HelpCircle,
  Printer,
  Boxes,
  Truck,
  AlertTriangle,
  RotateCcw,
  Upload,
  Image as ImageIcon,
  Tag,
} from 'lucide-react';
import { CSOrder } from '../../types';
import { exportToCsv } from '../../utils/exportCsv';
import { PackTecLogo } from '../common/PackTecLogo';
import { UserManagementModal } from '../modals/UserManagementModal';
import { useErpData } from '../../contexts/ErpDataContext';
import { useAuth } from '../../contexts/AuthContext';

interface CSSystemViewProps {
  onBackToDashboard: () => void;
  onNavigateToPlanning: () => void;
}

type OrderTab =
  | 'order_info'
  | 'client'
  | 'bag_specs'
  | 'print_design'
  | 'packaging'
  | 'comments'
  | 'approvals'
  | 'mrp'
  | 'timeline'
  | 'audit';

export const CSSystemView: React.FC<CSSystemViewProps> = ({
  onBackToDashboard,
  onNavigateToPlanning,
}) => {
  const { csOrders: orders, teamMembers, createCSOrder, updateCSOrder } = useErpData();
  const { user } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);
  const [activeTopTab, setActiveTopTab] = useState<'orders' | 'requests'>('orders');
  const [kpiFilter, setKpiFilter] = useState<string | null>(null);

  // View Mode: 'list' or 'order_form'
  const [viewMode, setViewMode] = useState<'list' | 'order_form'>('list');
  const [orderFormMode, setOrderFormMode] = useState<'new' | 'edit'>('new');
  const [activeOrderTab, setActiveOrderTab] = useState<OrderTab>('order_info');

  // MRP subtab state
  const [mrpSubTab, setMrpSubTab] = useState<'Status (legacy)' | 'BOM' | 'Draft'>('Status (legacy)');

  const todayIso = new Date().toISOString().split('T')[0];
  const todayDisplay = new Date().toLocaleDateString('en-GB');
  const activeActorName = user?.name || 'CS Agent';

  // Default clean order template matching Pack-tec specs
  const buildEmptyOrder = (idOverride?: string): CSOrder => ({
    id: idOverride || `${new Date().getFullYear().toString().slice(-2)}${String(Date.now()).slice(-4)}`,
    date: todayIso,
    client: '',
    clientCode: '',
    country: 'Egypt',
    city: 'Cairo',
    location: '',
    brand: '',
    brandName: '',
    preparedBy: activeActorName,
    csEntryDate: todayDisplay,
    jobType: '',
    printedOrPlain: 'Printed',
    deliveryType: 'Scheduled',
    deliveryDate: '',
    po: '',
    pi: '',
    erpCode: '',
    salesPerson: '',
    width: undefined,
    gast: undefined,
    length: undefined,
    sealing: 2,
    cylinder: '',
    paperWidth: '',
    bagDescription: '',
    paperType: 'White Kraft 80 GSM',
    bagsQuantity: undefined,
    gmm2: 80,
    paperColor: '',
    paperBrand: '',
    handType: '',
    handColor: '',
    patchColor: '',
    thumbHole: 'No',
    numberOfColors: '',
    fscMix: '',
    internalPrint: 'No',
    repeatOrder: '',
    newDesign: '',
    modifiedDesign: '',
    plate: '',
    printingCoverage: '',
    pantones: ['', '', '', '', '', '', '', ''],
    mainDesignFile: '',
    additionalDesignFile: '',
    packagingType: '',
    bagsPerPack: '',
    cartonDimension: '',
    secondLevelPacking: '',
    secondLevelBagsPerPack: '',
    printCartonBoxes: '',
    cartonBoxesPacking: '',
    pallets: '',
    palletDimension: '120x100 cm',
    labelDimensions: '10x15 cm',
    labelPosition: '1 Side , 2 Sides',
    labelDesignFile: '',
    cartonDesignFile: '',
    comment: '',
    csRevised: false,
    markAsRevised: false,
    revisedBy: '',
    reviseDate: '',
    artwork: false,
    artWorkApprovalDate: '',
    plateArrived: false,
    plateArrivalDate: '',
    plateComment: '',
    mrp: false,
    mrpApprovalDate: '',
    paperMaterialSpecs: '',
    paperMaterialStatus: '',
    paperAvailableDate: '',
    paperComment: '',
    cartonDimensionsLinked: '',
    palletDimensionsLinked: '',
    cartonBoxStatus: '',
    cartonAvailableDate: '',
    cartonComment: '',
    designStatus: 'New Awaiting',
    timelineEvents: [],
    auditTrail: [],
  });

  const [currentOrder, setCurrentOrder] = useState<CSOrder>(() => buildEmptyOrder());
  const [isUserManagementOpen, setIsUserManagementOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  // Auto-calculate Cylinder, Paper Width, and Bag Description in real-time (Screenshot 083347)
  useEffect(() => {
    if (viewMode !== 'order_form') return;

    const width = Number(currentOrder.width) || 0;
    const gast = Number(currentOrder.gast) || 0;
    const length = Number(currentOrder.length) || 0;
    const sealing = Number(currentOrder.sealing) || 2;
    const handType = currentOrder.handType || 'Twist';
    const brand = currentOrder.brandName || currentOrder.brand || '';

    // Auto cylinder: Length + sealing
    let calculatedCylinder = '';
    if (length > 0) {
      calculatedCylinder = String(length + sealing);
    }

    // Auto paper width formula: (2 * Width) + (2 * Gast) + 2cm lip/fold
    let calculatedPaperWidth = '';
    if (width > 0 && gast > 0) {
      calculatedPaperWidth = String(2 * width + 2 * gast + 2);
    }

    // Auto bag description: HandType,Bag,Brand,Width*Gast*Length
    let calculatedDesc = currentOrder.bagDescription;
    if (width > 0 && gast > 0 && length > 0) {
      calculatedDesc = `${handType},Bag,${brand || 'Brand'},${width}*${gast}*${length}`;
    }

    setCurrentOrder((prev) => ({
      ...prev,
      cylinder: prev.cylinder || calculatedCylinder,
      paperWidth: prev.paperWidth || calculatedPaperWidth,
      bagDescription: calculatedDesc,
    }));
  }, [
    currentOrder.width,
    currentOrder.gast,
    currentOrder.length,
    currentOrder.sealing,
    currentOrder.handType,
    currentOrder.brandName,
    currentOrder.brand,
    viewMode,
  ]);

  // Open Blank "New Order" Screen
  const handleOpenNewOrder = () => {
    const freshId = `${new Date().getFullYear().toString().slice(-2)}${String(Date.now()).slice(-4)}`;
    setCurrentOrder(buildEmptyOrder(freshId));
    setOrderFormMode('new');
    setActiveOrderTab('order_info');
    setViewMode('order_form');
  };

  // Open "Edit Order" Screen from table row
  const handleOpenEditOrder = (order: CSOrder) => {
    setCurrentOrder({
      ...buildEmptyOrder(order.id),
      ...order,
      brandName: order.brandName || order.brand,
      clientName: order.client,
      date: order.date || todayIso,
      csEntryDate: order.csEntryDate || todayDisplay,
      preparedBy: order.preparedBy || activeActorName,
    });
    setOrderFormMode('edit');
    setActiveOrderTab('order_info');
    setViewMode('order_form');
  };

  // Save order from form
  const handleSaveOrder = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!currentOrder.client && !currentOrder.clientName) {
      showToast('Validation Error: Client Name is mandatory before saving!');
      setActiveOrderTab('client');
      return;
    }

    if (!currentOrder.cartonDimension && (!currentOrder.bagsPerPack || !currentOrder.packagingType)) {
      showToast('Validation Error (Section 5): Complete Job Order submission required! Carton-related information (dimensions & packaging) must be completed before saving for Planning.');
      setActiveOrderTab('packaging');
      return;
    }

    const resolvedClient = (currentOrder.client || currentOrder.clientName || '').trim();
    const orderToSave: CSOrder = {
      ...currentOrder,
      client: resolvedClient,
      brand: (currentOrder.brandName || currentOrder.brand || resolvedClient).trim(),
      csRevised: !!currentOrder.markAsRevised || currentOrder.csRevised,
      artwork: currentOrder.artwork,
      mrp: currentOrder.mrp,
      auditTrail: [
        ...(currentOrder.auditTrail || []),
        {
          id: `audit-${Date.now()}`,
          timestamp: new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString(),
          user: activeActorName,
          field: orderFormMode === 'new' ? 'Order Initialized' : 'Order Updated',
          oldValue: orderFormMode === 'new' ? '—' : 'Draft',
          newValue: currentOrder.id,
        },
      ],
      timelineEvents: [
        ...(currentOrder.timelineEvents || []),
        {
          id: `time-${Date.now()}`,
          step: orderFormMode === 'new' ? 'Order Registered by Customer Service' : 'Order Updated & Verified',
          timestamp: new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString(),
          user: activeActorName,
          status: 'completed',
        },
      ],
    };

    try {
      if (orderFormMode === 'new') {
        await createCSOrder(orderToSave);
        showToast(`Order #${orderToSave.id} saved & synced to Planning successfully!`);
      } else {
        await updateCSOrder(orderToSave);
        showToast(`Order #${orderToSave.id} updated successfully!`);
      }
      setViewMode('list');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save order to database');
    }
  };

  // Filter orders
  const filteredOrders = orders.filter((o) => {
    if (!showCancelled && o.isCancelled) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const match =
        o.id.toLowerCase().includes(q) ||
        o.client.toLowerCase().includes(q) ||
        o.brand.toLowerCase().includes(q) ||
        o.preparedBy.toLowerCase().includes(q) ||
        o.bagDescription.toLowerCase().includes(q);
      if (!match) return false;
    }

    if (kpiFilter === 'total') return true;
    if (kpiFilter === 'pending_cs') return !o.csRevised;
    if (kpiFilter === 'pending_art') return !o.artwork;
    if (kpiFilter === 'need_design') return o.designStatus.includes('Awaiting');
    if (kpiFilter === 'awaiting_plate') return o.designStatus === 'Repeat Awaiting' || o.designStatus === 'New Awaiting';
    if (kpiFilter === 'pending_mrp') return !o.mrp;
    if (kpiFilter === 'revised_cs') return o.csRevised;
    if (kpiFilter === 'artwork_approved') return o.artwork;

    return true;
  });

  // Calculate dynamic KPI counts to match Screenshot 083557 (Total: 23, Pending CS: 17, Pending Art: 2, etc.)
  const totalOrdersCount = orders.length;
  const pendingCsCount = orders.filter((o) => !o.csRevised).length;
  const pendingArtCount = orders.filter((o) => o.csRevised && !o.artwork).length;
  const needDesignCount = orders.filter((o) => o.designStatus.includes('Awaiting')).length;
  const awaitingPlateCount = orders.filter((o) => o.designStatus === 'Repeat Awaiting').length;
  const pendingMrpCount = orders.filter((o) => !o.mrp).length;
  const revisedCsCount = orders.filter((o) => o.csRevised).length;
  const artworkApprovedCount = orders.filter((o) => o.artwork).length;

  const handleExport = () => {
    const data = filteredOrders.map((o) => ({
      'Job Order': o.id,
      'Date': o.date,
      'Client': o.client,
      'Prepared By': o.preparedBy,
      'Brand': o.brand,
      'Bag Description': o.bagDescription,
      'CS Revised': o.csRevised ? 'Yes' : 'No',
      'Artwork': o.artwork ? 'Yes' : 'No',
      'MRP': o.mrp ? 'Yes' : 'No',
      'Design / Plate': o.designStatus,
    }));
    exportToCsv('packtec_cs_sales_orders', data);
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] flex flex-col antialiased text-slate-800">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 text-xs font-semibold animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Main Navigation Header matching all Screenshots */}
      <header className="bg-white border-b border-slate-200/90 px-4 sm:px-6 py-3 sticky top-0 z-30 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 max-w-7xl mx-auto w-full">
          {/* Logo & Module Title */}
          <div className="flex items-center gap-3">
            <PackTecLogo size="md" />
            <div className="border-l border-slate-200 pl-3">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">
                Sales Orders Management
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                {viewMode === 'order_form'
                  ? orderFormMode === 'new'
                    ? 'New Order'
                    : `Order #${currentOrder.id}`
                  : 'Orders List'}
              </p>
            </div>
          </div>

          {/* Top Right Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => showToast('Pack-tec PWA Desktop client is ready!')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install App</span>
            </button>

            <button
              onClick={() => showToast('Viewing MRP Raw Materials Matrix...')}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium transition-colors cursor-pointer"
            >
              <Boxes className="w-3.5 h-3.5 text-slate-500" />
              <span>MRP Materials</span>
            </button>

            <button
              onClick={onNavigateToPlanning}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 rounded-lg text-xs font-bold transition-colors cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Planning System</span>
            </button>

            <button
              onClick={() => showToast('Audit Scanner ready.')}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium transition-colors cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5 text-slate-500" />
              <span>Audit Scanner</span>
            </button>

            <div className="relative p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer">
              <Bell className="w-4 h-4" />
              <span className="absolute top-0 right-0 w-4 h-4 bg-rose-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                9+
              </span>
            </div>

            <button
              onClick={() => setIsUserManagementOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-800 font-mono transition-colors cursor-pointer"
            >
              <span>IT</span>
              <span className="bg-[#2E7D32] text-white text-[10px] px-1.5 py-0.2 rounded font-sans font-bold">
                ADMIN
              </span>
            </button>

            <button
              onClick={onBackToDashboard}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg text-xs font-medium transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      </header>

      {/* VIEW MODE 1: DEDICATED ORDER DETAILS / NEW ORDER SCREEN (Screenshots 083320 to 083536) */}
      {viewMode === 'order_form' && (
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-5 animate-in fade-in duration-200">
          {/* Subheader bar: ← Back to List, New Order badge, + New, Save Order */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <button
              onClick={() => setViewMode('list')}
              className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer group"
            >
              <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:-translate-x-1 transition-transform" />
              <span>Back to List</span>
            </button>

            <div className="flex items-center gap-2.5">
              <span className="px-3 py-1 bg-blue-50 border border-blue-200 text-blue-600 text-xs font-semibold rounded-lg">
                {orderFormMode === 'new' ? 'New Order' : `Order #${currentOrder.id}`}
              </span>

              <button
                onClick={handleOpenNewOrder}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 text-slate-500" />
                <span>New</span>
              </button>

              <button
                onClick={() => handleSaveOrder()}
                className="px-4 py-1.5 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Order</span>
              </button>
            </div>
          </div>

          {/* Sub-navigation Pill Bar matching Screenshots 083320 to 083536 */}
          <div className="bg-white p-1.5 rounded-2xl border border-slate-200/90 shadow-2xs overflow-x-auto">
            <div className="flex items-center gap-1 min-w-max">
              {[
                { id: 'order_info', label: 'Order Info', icon: FileText },
                { id: 'client', label: 'Client', icon: Building2 },
                { id: 'bag_specs', label: 'Bag Specs', icon: ShoppingBag },
                { id: 'print_design', label: 'Print & Design', icon: Palette },
                { id: 'packaging', label: 'Packaging', icon: Package },
                { id: 'comments', label: 'Comments', icon: MessageSquare },
                { id: 'approvals', label: 'Approvals', icon: ShieldCheck },
                { id: 'mrp', label: 'MRP', icon: Briefcase },
                { id: 'timeline', label: 'Timeline', icon: History },
                { id: 'audit', label: 'Audit', icon: ClipboardList },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeOrderTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveOrderTab(tab.id as OrderTab)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#2E7D32] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab 1: Order Information (Screenshot 083320) */}
          {activeOrderTab === 'order_info' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150">
              <div className="flex items-center gap-2.5 pb-6 border-b border-slate-100">
                <FileText className="w-5 h-5 text-[#2E7D32]" />
                <h2 className="text-base font-bold text-slate-900">Order Information</h2>
              </div>

              <form onSubmit={handleSaveOrder} className="pt-6 space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Job Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.jobType || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, jobType: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20"
                    >
                      <option value="">— Select —</option>
                      <option value="Twist Bag">Twist Bag</option>
                      <option value="Flat Bag">Flat Bag</option>
                      <option value="Thermal Sacks">Thermal Sacks</option>
                      <option value="SOS Sacks">SOS Sacks</option>
                      <option value="V-Bottom">V-Bottom</option>
                      <option value="Flour Sack">Flour Sack</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Printed / Plain</label>
                    <select
                      value={currentOrder.printedOrPlain || 'Printed'}
                      onChange={(e) =>
                        setCurrentOrder({
                          ...currentOrder,
                          printedOrPlain: e.target.value as 'Printed' | 'Plain',
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20"
                    >
                      <option value="">— Select —</option>
                      <option value="Printed">Printed</option>
                      <option value="Plain">Plain</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Job Order No.</label>
                    <input
                      type="text"
                      value={currentOrder.id}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, id: e.target.value })}
                      placeholder="e.g. 261249"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-mono font-bold focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Job Order Date</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={currentOrder.date || todayIso}
                        onChange={(e) => setCurrentOrder({ ...currentOrder, date: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-mono focus:bg-white"
                      />
                      <Calendar className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Delivery Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.deliveryType || 'Scheduled'}
                      onChange={(e) =>
                        setCurrentOrder({
                          ...currentOrder,
                          deliveryType: e.target.value as any,
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-medium focus:bg-white"
                    >
                      <option value="">— Select —</option>
                      <option value="Direct">Direct</option>
                      <option value="Scheduled">Scheduled</option>
                      <option value="Export">Export</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Delivery Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={currentOrder.deliveryDate || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, deliveryDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-mono focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">PI</label>
                    <input
                      type="text"
                      placeholder="Proforma Invoice"
                      value={currentOrder.pi || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, pi: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">PO</label>
                    <input
                      type="text"
                      placeholder="Purchase Order"
                      value={currentOrder.po || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, po: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">ERP Code</label>
                    <input
                      type="text"
                      placeholder="e.g. 1212061249"
                      value={currentOrder.erpCode || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, erpCode: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-mono placeholder-slate-400 focus:bg-white"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-700">Sales Person</label>
                      <button
                        type="button"
                        onClick={() => setIsUserManagementOpen(true)}
                        className="text-blue-500 hover:text-blue-700 p-0.5 rounded cursor-pointer"
                        title="Configure Sales Team"
                      >
                        <Settings className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <select
                      value={currentOrder.salesPerson || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, salesPerson: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-medium focus:bg-white"
                    >
                      <option value="">— Select —</option>
                      {teamMembers
                        .filter((m) => m.status === 'Active')
                        .map((m) => (
                          <option key={m.id} value={m.name}>
                            {m.name} ({m.planningRole})
                          </option>
                        ))}
                      {currentOrder.salesPerson &&
                        !teamMembers.some((m) => m.name === currentOrder.salesPerson) && (
                          <option value={currentOrder.salesPerson}>{currentOrder.salesPerson}</option>
                        )}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Prepared By</label>
                    <input
                      type="text"
                      value={currentOrder.preparedBy || activeActorName}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, preparedBy: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-semibold focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">CS Entry Date</label>
                    <input
                      type="text"
                      value={currentOrder.csEntryDate || todayDisplay}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, csEntryDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-mono focus:bg-white"
                    />
                  </div>
                </div>

                <div className="pt-6 border-t border-slate-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveOrderTab('client')}
                      className="px-4 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Next: Client Info →
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Order</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          {/* Tab 2: Client Information (Screenshot 083332) */}
          {activeOrderTab === 'client' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-6">
              <div className="flex items-center gap-2.5 pb-6 border-b border-slate-100">
                <Building2 className="w-5 h-5 text-[#2E7D32]" />
                <h2 className="text-base font-bold text-slate-900">Client Information</h2>
              </div>

              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Client Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.client || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, client: e.target.value })}
                      placeholder="e.g., اي زد لادارة وتطوير المشروعات الدوائية"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Client Code</label>
                    <input
                      type="text"
                      value={currentOrder.clientCode || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, clientCode: e.target.value })}
                      placeholder="e.g., CL-EZ-09"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Country <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.country || 'Egypt'}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, country: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      City <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.city || 'Cairo'}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, city: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Location</label>
                    <input
                      type="text"
                      value={currentOrder.location || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, location: e.target.value })}
                      placeholder="e.g., Nasr City, Factory B"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Brand Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.brandName || currentOrder.brand || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, brandName: e.target.value, brand: e.target.value })}
                      placeholder="e.g., Brand Name"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-6 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveOrderTab('bag_specs')}
                  className="px-4 py-2 bg-[#2E7D32] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                >
                  Next: Bag Specs →
                </button>
              </div>
            </div>
          )}

          {/* Tab 3: Bag Specifications (Screenshot 083347) */}
          {activeOrderTab === 'bag_specs' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-6">
              <div className="flex items-center gap-2.5 pb-6 border-b border-slate-100">
                <ShoppingBag className="w-5 h-5 text-[#2E7D32]" />
                <h2 className="text-base font-bold text-slate-900">Bag Specifications</h2>
              </div>

              <div className="space-y-4">
                {/* Row 1: Bag Type, Width, Gast, Length, Sealing */}
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Bag Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.bagType || currentOrder.jobType || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, bagType: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    >
                      <option value="">— Select —</option>
                      <option value="Twist Bag">Twist Bag</option>
                      <option value="Flat Bag">Flat Bag</option>
                      <option value="SOS Bag">SOS Bag</option>
                      <option value="Thermal Roll">Thermal Roll</option>
                      <option value="V-Bottom">V-Bottom</option>
                      <option value="Flour Sack">Flour Sack</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Width (cm) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      value={currentOrder.width || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, width: Number(e.target.value) })}
                      placeholder="e.g. 18"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Gast (cm) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      value={currentOrder.gast || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, gast: Number(e.target.value) })}
                      placeholder="e.g. 8"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Length (cm) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      value={currentOrder.length || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, length: Number(e.target.value) })}
                      placeholder="e.g. 23"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Sealing (cm) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      value={currentOrder.sealing ?? 2}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, sealing: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white"
                    />
                  </div>
                </div>

                {/* Row 2: Cylinder AUTO, Paper Width AUTO, Bag Description, Paper Type */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
                      <span>Cylinder (cm)</span>
                      <span className="text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.2 rounded font-mono font-bold">
                        AUTO
                      </span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.cylinder || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, cylinder: e.target.value })}
                      placeholder="25"
                      className="w-full px-3 py-2 bg-emerald-50/70 border border-emerald-300 rounded-xl text-xs font-mono font-bold text-emerald-800"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5">
                      <span>Paper Width (cm)</span>
                      <span className="text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.2 rounded font-mono font-bold">
                        AUTO
                      </span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.paperWidth || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, paperWidth: e.target.value })}
                      placeholder="54"
                      className="w-full px-3 py-2 bg-emerald-50/70 border border-emerald-300 rounded-xl text-xs font-mono font-bold text-emerald-800"
                    />
                  </div>

                  <div className="sm:col-span-5">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Bag Description <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.bagDescription || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, bagDescription: e.target.value })}
                      placeholder="e.g. Twist,Bag, Brand,18*8*23"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:bg-white"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Paper Type <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.paperType || 'White Kraft'}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, paperType: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>
                </div>

                {/* Row 3: Bags Quantity, GM/M2, Paper Color, Paper Brand, Hand Type */}
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Bags Quantity <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      value={currentOrder.bagsQuantity || currentOrder.orderQty || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, bagsQuantity: Number(e.target.value), orderQty: Number(e.target.value) })}
                      placeholder="e.g. 40000"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-blue-600 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      GM/M² <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      value={currentOrder.gmm2 || 80}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, gmm2: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Paper Color <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.paperColor || 'White'}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, paperColor: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    >
                      <option value="">— Select —</option>
                      <option value="White">White Kraft</option>
                      <option value="Brown">Brown Kraft</option>
                      <option value="WTK">WTK Top White</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Paper Brand</label>
                    <input
                      type="text"
                      placeholder="e.g., Billerud, Mondi"
                      value={currentOrder.paperBrand || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, paperBrand: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Hand Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.handType || 'Twist'}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, handType: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    >
                      <option value="">— Select —</option>
                      <option value="Twist">Twisted Paper Handle</option>
                      <option value="Flat">Flat Folded Handle</option>
                      <option value="Without">Without Handle</option>
                      <option value="Banana">Banana Handle</option>
                    </select>
                  </div>
                </div>

                {/* Row 4: Hand Color, Patch Color, Thumb Hole */}
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Hand Color <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.handColor || 'White'}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, handColor: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Patch Color</label>
                    <input
                      type="text"
                      value={currentOrder.patchColor || 'White'}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, patchColor: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Thumb Hole</label>
                    <select
                      value={currentOrder.thumbHole || 'No'}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, thumbHole: e.target.value as any })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    >
                      <option value="No">No</option>
                      <option value="Yes">Yes</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="pt-6 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveOrderTab('print_design')}
                  className="px-4 py-2 bg-[#2E7D32] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                >
                  Next: Print & Design →
                </button>
              </div>
            </div>
          )}

          {/* Tab 4: Print & Design (Screenshot 083429) */}
          {activeOrderTab === 'print_design' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-6">
              <div className="flex items-center gap-2.5 pb-6 border-b border-slate-100">
                <Palette className="w-5 h-5 text-[#2E7D32]" />
                <h2 className="text-base font-bold text-slate-900">Print & Design</h2>
              </div>

              {/* Main Print Specs */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Number of Colors <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.numberOfColors || '2'}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, numberOfColors: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    >
                      <option value="">— Select —</option>
                      <option value="1">1 Color</option>
                      <option value="2">2 Colors</option>
                      <option value="3">3 Colors</option>
                      <option value="4">4 Colors</option>
                      <option value="5">5 Colors</option>
                      <option value="6">6 Colors</option>
                      <option value="7">7 Colors</option>
                      <option value="8">8 Colors</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">FSC/MIX</label>
                    <input
                      type="text"
                      value={currentOrder.fscMix || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, fscMix: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Internal Print</label>
                    <select
                      value={currentOrder.internalPrint || 'No'}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, internalPrint: e.target.value as any })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    >
                      <option value="No">No</option>
                      <option value="Yes">Yes</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Repeat Order</label>
                    <input
                      type="text"
                      value={currentOrder.repeatOrder || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, repeatOrder: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">New Design</label>
                    <input
                      type="text"
                      value={currentOrder.newDesign || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, newDesign: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Modified Design</label>
                    <input
                      type="text"
                      value={currentOrder.modifiedDesign || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, modifiedDesign: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Plate</label>
                    <input
                      type="text"
                      value={currentOrder.plate || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, plate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Printing Coverage</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={currentOrder.printingCoverage || ''}
                        onChange={(e) => setCurrentOrder({ ...currentOrder, printingCoverage: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white pr-7"
                      />
                      <span className="text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold">%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pantone Colors Section (Screenshot 083429) */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#2E7D32]" />
                  <h3 className="text-xs font-bold text-slate-900">Pantone Colors</h3>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <div key={num}>
                      <label className="block text-xs text-slate-600 mb-1">Pantone {num}</label>
                      <input
                        type="text"
                        value={currentOrder.pantones?.[num - 1] || ''}
                        onChange={(e) => {
                          const updated = [...(currentOrder.pantones || ['', '', '', '', '', '', '', ''])];
                          updated[num - 1] = e.target.value;
                          setCurrentOrder({ ...currentOrder, pantones: updated });
                        }}
                        className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {[6, 7, 8].map((num) => (
                    <div key={num}>
                      <label className="block text-xs text-slate-600 mb-1">Pantone {num}</label>
                      <input
                        type="text"
                        value={currentOrder.pantones?.[num - 1] || ''}
                        onChange={(e) => {
                          const updated = [...(currentOrder.pantones || ['', '', '', '', '', '', '', ''])];
                          updated[num - 1] = e.target.value;
                          setCurrentOrder({ ...currentOrder, pantones: updated });
                        }}
                        className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Artwork Designs Upload Zones (Screenshot 083429) */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-[#2E7D32]" />
                  <h3 className="text-xs font-bold text-slate-900">Artwork Designs</h3>
                </div>

                <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 flex flex-col items-center justify-center gap-2 text-center">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <FileText className="w-4 h-4 text-slate-400" />
                    <span>Main Design</span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono">No file chosen</span>
                  <label className="mt-1 px-3 py-1 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer shadow-2xs">
                    <span>Upload File</span>
                    <input type="file" className="hidden" />
                  </label>
                </div>

                <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 flex flex-col items-center justify-center gap-2 text-center">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <FileText className="w-4 h-4 text-slate-400" />
                    <span>Additional Design</span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono">No file chosen</span>
                  <label className="mt-1 px-3 py-1 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer shadow-2xs">
                    <span>Upload File</span>
                    <input type="file" className="hidden" />
                  </label>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveOrderTab('packaging')}
                  className="px-4 py-2 bg-[#2E7D32] text-white rounded-xl text-xs font-bold"
                >
                  Next: Packaging →
                </button>
              </div>
            </div>
          )}

          {/* Tab 5: Packaging Details (Screenshot 083417) */}
          {activeOrderTab === 'packaging' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-6">
              <div className="flex items-center gap-2.5 pb-6 border-b border-slate-100">
                <Package className="w-5 h-5 text-[#2E7D32]" />
                <h2 className="text-base font-bold text-slate-900">Packaging Details</h2>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Packaging Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.packagingType || 'Carton Box'}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, packagingType: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    >
                      <option value="">— Select —</option>
                      <option value="Carton Box">Carton Box</option>
                      <option value="Paper Wrapping">Paper Wrapping</option>
                      <option value="Poly Wrap">Poly Wrap</option>
                      <option value="Bale">Bale</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Bags per Pack <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.bagsPerPack || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, bagsPerPack: e.target.value })}
                      placeholder="e.g. 50"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white"
                    />
                  </div>

                  {/* Requirement 4: Carton Dimensions divided into three separate fields */}
                  <div className="sm:col-span-3 grid grid-cols-3 gap-2 bg-slate-50/80 p-2.5 rounded-xl border border-slate-200">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 mb-1">
                        Carton Width (cm) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="number"
                        value={currentOrder.cartonWidth || (currentOrder.cartonDimension ? Number(currentOrder.cartonDimension.split('x')[0]) : '')}
                        onChange={(e) => {
                          const w = Number(e.target.value);
                          const l = currentOrder.cartonLength || 55;
                          const h = currentOrder.cartonHeight || 30;
                          setCurrentOrder({
                            ...currentOrder,
                            cartonWidth: w,
                            cartonDimension: `${w}x${l}x${h} cm`,
                          });
                        }}
                        placeholder="Width"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 mb-1">
                        Carton Length (cm) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="number"
                        value={currentOrder.cartonLength || (currentOrder.cartonDimension ? Number(currentOrder.cartonDimension.split('x')[1]) : '')}
                        onChange={(e) => {
                          const l = Number(e.target.value);
                          const w = currentOrder.cartonWidth || 40;
                          const h = currentOrder.cartonHeight || 30;
                          setCurrentOrder({
                            ...currentOrder,
                            cartonLength: l,
                            cartonDimension: `${w}x${l}x${h} cm`,
                          });
                        }}
                        placeholder="Length"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 mb-1">
                        Carton Height (cm) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="number"
                        value={currentOrder.cartonHeight || (currentOrder.cartonDimension ? Number(currentOrder.cartonDimension.split('x')[2]) : '')}
                        onChange={(e) => {
                          const h = Number(e.target.value);
                          const w = currentOrder.cartonWidth || 40;
                          const l = currentOrder.cartonLength || 55;
                          setCurrentOrder({
                            ...currentOrder,
                            cartonHeight: h,
                            cartonDimension: `${w}x${l}x${h} cm`,
                          });
                        }}
                        placeholder="Height"
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">2nd Level Packing</label>
                    <select
                      value={currentOrder.secondLevelPacking || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, secondLevelPacking: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    >
                      <option value="">— Select —</option>
                      <option value="Standard Euro Pallet">Standard Euro Pallet</option>
                      <option value="Sea Export Heavy Pallet">Sea Export Heavy Pallet</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">2nd Level Bags/Pack</label>
                    <input
                      type="text"
                      value={currentOrder.secondLevelBagsPerPack || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, secondLevelBagsPerPack: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Print Carton Boxes <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.printCartonBoxes || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, printCartonBoxes: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    >
                      <option value="">— Select —</option>
                      <option value="Printed Pack-tec">Printed Pack-tec</option>
                      <option value="Plain Brown">Plain Brown</option>
                      <option value="Custom Client Print">Custom Client Print</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Carton Boxes Packing</label>
                    <input
                      type="text"
                      value={currentOrder.cartonBoxesPacking || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, cartonBoxesPacking: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Pallets <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.pallets || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, pallets: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    >
                      <option value="">— Select —</option>
                      <option value="Standard 120x100">Standard 120x100</option>
                      <option value="Euro Pallet 120x80">Euro Pallet 120x80</option>
                      <option value="Heat Treated ISPM-15">Heat Treated ISPM-15</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Pallet Dimension (CM)</label>
                    <input
                      type="text"
                      placeholder="e.g., 120x100 cm"
                      value={currentOrder.palletDimension || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, palletDimension: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Label Dimensions</label>
                    <input
                      type="text"
                      placeholder="e.g., 10x15 cm"
                      value={currentOrder.labelDimensions || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, labelDimensions: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Label Position</label>
                    <input
                      type="text"
                      placeholder="e.g., 1 Side , 2 Sides"
                      value={currentOrder.labelPosition || '1 Side , 2 Sides'}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, labelPosition: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Packaging Designs Upload Zones (Screenshot 083417) */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-[#2E7D32]" />
                  <h3 className="text-xs font-bold text-slate-900">Packaging Designs</h3>
                </div>

                <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 flex flex-col items-center justify-center gap-2 text-center">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <FileText className="w-4 h-4 text-slate-400" />
                    <span>Label Design</span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono">No file chosen</span>
                  <label className="mt-1 px-3 py-1 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer shadow-2xs">
                    <span>Upload File</span>
                    <input type="file" className="hidden" />
                  </label>
                </div>

                <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 flex flex-col items-center justify-center gap-2 text-center">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <FileText className="w-4 h-4 text-slate-400" />
                    <span>Carton Design</span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono">No file chosen</span>
                  <label className="mt-1 px-3 py-1 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer shadow-2xs">
                    <span>Upload File</span>
                    <input type="file" className="hidden" />
                  </label>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveOrderTab('comments')}
                  className="px-4 py-2 bg-[#2E7D32] text-white rounded-xl text-xs font-bold"
                >
                  Next: Comments →
                </button>
              </div>
            </div>
          )}

          {/* Tab 6: Comments (Screenshot 083358) */}
          {activeOrderTab === 'comments' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-4">
              <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
                <MessageSquare className="w-5 h-5 text-[#2E7D32]" />
                <h2 className="text-base font-bold text-slate-900">Comments</h2>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Comment</label>
                <textarea
                  rows={6}
                  value={currentOrder.comment || ''}
                  onChange={(e) => setCurrentOrder({ ...currentOrder, comment: e.target.value })}
                  placeholder="Enter any additional notes..."
                  className="w-full p-3.5 bg-slate-50 border border-emerald-500 rounded-2xl text-xs text-slate-800 focus:bg-white focus:outline-none ring-2 ring-emerald-500/10"
                />
              </div>
            </div>
          )}

          {/* Tab 7: Approvals (Screenshot 083449) */}
          {activeOrderTab === 'approvals' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* Card 1: CS Revision with Blue Left Accent */}
              <div className="bg-white rounded-2xl border border-slate-200/90 border-l-4 border-l-blue-500 shadow-xs p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">CS Revision</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!currentOrder.markAsRevised || currentOrder.csRevised}
                      onChange={(e) =>
                        setCurrentOrder({
                          ...currentOrder,
                          markAsRevised: e.target.checked,
                          csRevised: e.target.checked,
                        })
                      }
                      className="w-4 h-4 text-[#2E7D32] rounded"
                    />
                    <span>Mark as Revised</span>
                  </label>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Revised By</label>
                    <input
                      type="text"
                      value={currentOrder.revisedBy || currentOrder.preparedBy || activeActorName}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, revisedBy: e.target.value })}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Revise Date</label>
                    <input
                      type="date"
                      value={currentOrder.reviseDate || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, reviseDate: e.target.value })}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Card 2: ArtWork Approval with Purple Left Accent */}
              <div className="bg-white rounded-2xl border border-slate-200/90 border-l-4 border-l-purple-500 shadow-xs p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Palette className="w-4 h-4 text-purple-600" />
                  <h3 className="text-sm font-bold text-slate-900">ArtWork Approval</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentOrder.artwork}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, artwork: e.target.checked })}
                      className="w-4 h-4 text-purple-600 rounded"
                    />
                    <span>Approve ArtWork</span>
                  </label>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Approval Date</label>
                    <input
                      type="date"
                      value={currentOrder.artWorkApprovalDate || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, artWorkApprovalDate: e.target.value })}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Card 3: Plate Status with Amber Left Accent */}
              <div className="bg-white rounded-2xl border border-slate-200/90 border-l-4 border-l-amber-500 shadow-xs p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Tag className="w-4 h-4 text-amber-600" />
                  <h3 className="text-sm font-bold text-slate-900">Plate Status</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentOrder.plateArrived}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, plateArrived: e.target.checked })}
                      className="w-4 h-4 text-amber-600 rounded"
                    />
                    <span>Plate Arrived?</span>
                  </label>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Arrival Date</label>
                    <input
                      type="date"
                      value={currentOrder.plateArrivalDate || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, plateArrivalDate: e.target.value })}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Plate Comment</label>
                    <input
                      type="text"
                      value={currentOrder.plateComment || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, plateComment: e.target.value })}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 8: Material Requirements Planning (MRP) (Screenshot 083503) */}
          {activeOrderTab === 'mrp' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-6">
              <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
                <Briefcase className="w-5 h-5 text-[#2E7D32]" />
                <h2 className="text-base font-bold text-slate-900">Material Requirements Planning (MRP)</h2>
              </div>

              {/* Subtabs matching Screenshot 083503: Status (legacy), BOM, Draft */}
              <div className="flex items-center gap-4 border-b border-slate-200 text-xs font-bold">
                {(['Status (legacy)', 'BOM', 'Draft'] as const).map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setMrpSubTab(sub)}
                    className={`pb-2.5 transition-colors cursor-pointer ${
                      mrpSubTab === sub
                        ? 'text-[#2E7D32] border-b-2 border-[#2E7D32]'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>

              {/* Status (legacy) Form Fields */}
              <div className="space-y-4 pt-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentOrder.mrp}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, mrp: e.target.checked })}
                      className="w-4 h-4 text-[#2E7D32] rounded"
                    />
                    <span>Approve MRP</span>
                  </label>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Approval Date</label>
                    <input
                      type="date"
                      value={currentOrder.mrpApprovalDate || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, mrpApprovalDate: e.target.value })}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Paper Material Specs</label>
                  <input
                    type="text"
                    value={currentOrder.paperMaterialSpecs || ''}
                    onChange={(e) => setCurrentOrder({ ...currentOrder, paperMaterialSpecs: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Paper Material Status</label>
                    <select
                      value={currentOrder.paperMaterialStatus || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, paperMaterialStatus: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    >
                      <option value="">— Select Status —</option>
                      <option value="Available In Stock">Available In Stock</option>
                      <option value="Ordered Awaiting Delivery">Ordered Awaiting Delivery</option>
                      <option value="Required Procurement">Required Procurement</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Paper Available Date</label>
                    <div className="relative">
                      <input
                        type="date"
                        value={currentOrder.paperAvailableDate || ''}
                        onChange={(e) => setCurrentOrder({ ...currentOrder, paperAvailableDate: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Paper Comment</label>
                  <input
                    type="text"
                    value={currentOrder.paperComment || ''}
                    onChange={(e) => setCurrentOrder({ ...currentOrder, paperComment: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Carton Dimensions (Linked to Packaging) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., 40x30x20 cm"
                    value={currentOrder.cartonDimensionsLinked || currentOrder.cartonDimension || ''}
                    onChange={(e) => setCurrentOrder({ ...currentOrder, cartonDimensionsLinked: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Pallet Dimensions (Linked to Packaging) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., 120x100 cm"
                    value={currentOrder.palletDimensionsLinked || currentOrder.palletDimension || ''}
                    onChange={(e) => setCurrentOrder({ ...currentOrder, palletDimensionsLinked: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Carton Box Status</label>
                    <select
                      value={currentOrder.cartonBoxStatus || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, cartonBoxStatus: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                    >
                      <option value="">— Select Status —</option>
                      <option value="Ready in warehouse">Ready in warehouse</option>
                      <option value="Supplier purchase needed">Supplier purchase needed</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Carton Available Date</label>
                    <input
                      type="date"
                      value={currentOrder.cartonAvailableDate || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, cartonAvailableDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Carton Comment</label>
                  <input
                    type="text"
                    value={currentOrder.cartonComment || ''}
                    onChange={(e) => setCurrentOrder({ ...currentOrder, cartonComment: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Tab 9: Timeline (Screenshot 083514) */}
          {activeOrderTab === 'timeline' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-6">
              <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
                <History className="w-5 h-5 text-[#2E7D32]" />
                <h2 className="text-base font-bold text-slate-900">Order Timeline & Audit Log</h2>
              </div>

              {!currentOrder.timelineEvents || currentOrder.timelineEvents.length === 0 ? (
                <div className="py-16 text-center text-slate-400 italic font-medium text-xs">
                  No history recorded yet.
                </div>
              ) : (
                <div className="space-y-4 pt-2">
                  {currentOrder.timelineEvents.map((evt, idx) => (
                    <div key={idx} className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-[#2E7D32] text-white flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                        ✓
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-800">{evt.step}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {evt.timestamp} · {evt.user}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 10: Audit (Screenshot 083536) */}
          {activeOrderTab === 'audit' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-6">
              <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
                <ClipboardList className="w-5 h-5 text-[#2E7D32]" />
                <h2 className="text-base font-bold text-slate-900">Forensic Audit — Every Change</h2>
              </div>

              {!currentOrder.auditTrail || currentOrder.auditTrail.length === 0 ? (
                <div className="py-16 text-center text-slate-400 italic font-medium text-xs">
                  Save the order first — no audit trail yet.
                </div>
              ) : (
                <table className="w-full text-xs text-left border border-slate-200 rounded-xl overflow-hidden">
                  <thead className="bg-slate-50 font-bold text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Timestamp</th>
                      <th className="p-3">User</th>
                      <th className="p-3">Field Modified</th>
                      <th className="p-3">Old Value</th>
                      <th className="p-3">New Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {currentOrder.auditTrail.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="p-3 text-slate-500">{log.timestamp}</td>
                        <td className="p-3 font-bold text-slate-900">{log.user}</td>
                        <td className="p-3 font-semibold text-blue-600">{log.field}</td>
                        <td className="p-3 text-slate-400">{log.oldValue}</td>
                        <td className="p-3 font-bold text-emerald-600">{log.newValue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </main>
      )}

      {/* VIEW MODE 2: MAIN LIVE ORDERS LIST (Matching Screenshot 083557) */}
      {viewMode === 'list' && (
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-5">
          {/* Subheader bar: Orders vs Requests (31) pill toggle matching Screenshot 083557 */}
          <div className="flex items-center justify-end">
            <div className="inline-flex items-center p-1 bg-white border border-slate-200 rounded-full shadow-2xs">
              <button
                onClick={() => setActiveTopTab('orders')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-full transition-all cursor-pointer ${
                  activeTopTab === 'orders'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5 text-emerald-600" />
                <span>Orders</span>
              </button>
              <button
                onClick={() => setActiveTopTab('requests')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-full transition-all cursor-pointer ${
                  activeTopTab === 'requests'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                <span>Requests</span>
                <span className="w-4 h-4 rounded-full bg-slate-200 text-slate-700 text-[9px] font-bold flex items-center justify-center">
                  {orders.filter((o) => !o.csRevised).length}
                </span>
              </button>
            </div>
          </div>

          {/* Filter and Action Bar matching Screenshot 083557 */}
          <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
            {/* Search Input */}
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Orders or clien"
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20"
              />
            </div>

            {/* Date range From / To */}
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-400 font-semibold">From</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
              />
              <span className="text-slate-400 font-semibold">To</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
              />
            </div>

            {/* Backup Attachments */}
            <button
              onClick={() => showToast('Backup Attachments exported successfully.')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5 text-slate-500" />
              <span>Backup Attachments</span>
            </button>

            {/* Show Cancelled Checkbox */}
            <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showCancelled}
                onChange={(e) => setShowCancelled(e.target.checked)}
                className="w-3.5 h-3.5 text-[#2E7D32] rounded border-slate-300"
              />
              <span>Show Cancelled</span>
            </label>

            {/* Export Excel */}
            <button
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export Excel</span>
            </button>

            {/* + New Order Button (Green) */}
            <button
              onClick={handleOpenNewOrder}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Order</span>
            </button>
          </div>

          {/* 8 Status KPI Cards Matching Screenshot 083557 */}
          {/* Row 1: 6 Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {/* 1. Total Orders */}
            <div
              onClick={() => setKpiFilter(kpiFilter === 'total' ? null : 'total')}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                kpiFilter === 'total'
                  ? 'bg-emerald-50/40 border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs'
                  : 'bg-white border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-100/60 border border-emerald-200 flex items-center justify-center shrink-0">
                <ClipboardList className="w-5 h-5 text-[#2E7D32]" />
              </div>
              <div>
                <div className="text-2xl font-black font-mono text-slate-900 leading-none">
                  {totalOrdersCount}
                </div>
                <div className="text-[11px] font-bold text-slate-600 mt-1">Total Orders</div>
              </div>
            </div>

            {/* 2. Pending CS Revision */}
            <div
              onClick={() => setKpiFilter(kpiFilter === 'pending_cs' ? null : 'pending_cs')}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                kpiFilter === 'pending_cs'
                  ? 'bg-blue-50/40 border-blue-500 ring-2 ring-blue-500/20 shadow-xs'
                  : 'bg-white border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                <Edit2 className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <div className="text-2xl font-black font-mono text-slate-900 leading-none">
                  {pendingCsCount}
                </div>
                <div className="text-[11px] font-bold text-slate-600 mt-1">Pending CS Revision</div>
              </div>
            </div>

            {/* 3. Pending ArtWork (Highlighted with green outline matching Screenshot 083557) */}
            <div
              onClick={() => setKpiFilter(kpiFilter === 'pending_art' ? null : 'pending_art')}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                kpiFilter === 'pending_art' || kpiFilter === null
                  ? 'bg-emerald-50/40 border-emerald-500 ring-2 ring-emerald-500/30 shadow-xs'
                  : 'bg-white border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center shrink-0">
                <Palette className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <div className="text-2xl font-black font-mono text-slate-900 leading-none">
                  {pendingArtCount}
                </div>
                <div className="text-[11px] font-bold text-slate-600 mt-1">Pending ArtWork</div>
              </div>
            </div>

            {/* 4. Need Design */}
            <div
              onClick={() => setKpiFilter(kpiFilter === 'need_design' ? null : 'need_design')}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                kpiFilter === 'need_design'
                  ? 'bg-rose-50/40 border-rose-500 ring-2 ring-rose-500/20 shadow-xs'
                  : 'bg-white border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center shrink-0">
                <Gift className="w-5 h-5 text-rose-500" />
              </div>
              <div>
                <div className="text-2xl font-black font-mono text-slate-900 leading-none">
                  {needDesignCount}
                </div>
                <div className="text-[11px] font-bold text-slate-600 mt-1">Need Design</div>
              </div>
            </div>

            {/* 5. Awaiting Plate */}
            <div
              onClick={() => setKpiFilter(kpiFilter === 'awaiting_plate' ? null : 'awaiting_plate')}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                kpiFilter === 'awaiting_plate'
                  ? 'bg-amber-50/40 border-amber-500 ring-2 ring-amber-500/20 shadow-xs'
                  : 'bg-white border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <div className="text-2xl font-black font-mono text-slate-900 leading-none">
                  {awaitingPlateCount}
                </div>
                <div className="text-[11px] font-bold text-slate-600 mt-1">Awaiting Plate</div>
              </div>
            </div>

            {/* 6. Pending MRP */}
            <div
              onClick={() => setKpiFilter(kpiFilter === 'pending_mrp' ? null : 'pending_mrp')}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                kpiFilter === 'pending_mrp'
                  ? 'bg-blue-50/40 border-blue-500 ring-2 ring-blue-500/20 shadow-xs'
                  : 'bg-white border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                <Briefcase className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <div className="text-2xl font-black font-mono text-slate-900 leading-none">
                  {pendingMrpCount}
                </div>
                <div className="text-[11px] font-bold text-slate-600 mt-1">Pending MRP</div>
              </div>
            </div>
          </div>

          {/* Row 2: 2 Cards Matching Screenshot 083557 */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {/* 7. Revised CS */}
            <div
              onClick={() => setKpiFilter(kpiFilter === 'revised_cs' ? null : 'revised_cs')}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                kpiFilter === 'revised_cs'
                  ? 'bg-amber-50/40 border-amber-500 ring-2 ring-amber-500/20 shadow-xs'
                  : 'bg-white border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 text-amber-500" />
              </div>
              <div>
                <div className="text-2xl font-black font-mono text-slate-900 leading-none">
                  {revisedCsCount}
                </div>
                <div className="text-[11px] font-bold text-slate-600 mt-1">Revised CS</div>
              </div>
            </div>

            {/* 8. ArtWork Approved */}
            <div
              onClick={() => setKpiFilter(kpiFilter === 'artwork_approved' ? null : 'artwork_approved')}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                kpiFilter === 'artwork_approved'
                  ? 'bg-emerald-50/40 border-emerald-500 ring-2 ring-emerald-500/20 shadow-xs'
                  : 'bg-white border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              </div>
              <div>
                <div className="text-2xl font-black font-mono text-slate-900 leading-none">
                  {artworkApprovedCount}
                </div>
                <div className="text-[11px] font-bold text-slate-600 mt-1">ArtWork Approved</div>
              </div>
            </div>
          </div>

          {/* Orders Table with exact rows from Screenshot 083557 */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-3.5">JOB ORDER</th>
                    <th className="py-3 px-3.5">DATE</th>
                    <th className="py-3 px-3.5">CLIENT</th>
                    <th className="py-3 px-3.5">PREPARED BY</th>
                    <th className="py-3 px-3.5">BRAND</th>
                    <th className="py-3 px-3.5">BAG DESCRIPTION</th>
                    <th className="py-3 px-3.5 text-center">CS_REVISED</th>
                    <th className="py-3 px-3.5 text-center">ARTWORK</th>
                    <th className="py-3 px-3.5 text-center">MRP</th>
                    <th className="py-3 px-3.5 text-center">DESIGN / PLATE</th>
                    <th className="py-3 px-3 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {(activeTopTab === 'requests'
                    ? filteredOrders.filter((o) => !o.csRevised)
                    : filteredOrders
                  ).length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-12 px-4 text-center text-slate-400">
                        <div className="max-w-sm mx-auto space-y-2">
                          <ClipboardList className="w-8 h-8 mx-auto text-slate-300" />
                          <p className="text-sm font-bold text-slate-600">
                            {orders.length === 0
                              ? 'No CS Sales Orders recorded yet'
                              : 'No matching orders found'}
                          </p>
                          <p className="text-xs text-slate-400">
                            {orders.length === 0
                              ? 'Create your first customer order to sync directly with Production Planning in Firestore.'
                              : 'Try adjusting your search or KPI status filter.'}
                          </p>
                          {orders.length === 0 && (
                            <button
                              type="button"
                              onClick={handleOpenNewOrder}
                              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Create First Order</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    (activeTopTab === 'requests'
                      ? filteredOrders.filter((o) => !o.csRevised)
                      : filteredOrders
                    ).map((o) => (
                    <tr
                      key={o.id}
                      className="hover:bg-slate-50/90 transition-colors group cursor-pointer"
                      onClick={() => handleOpenEditOrder(o)}
                    >
                      {/* JOB ORDER */}
                      <td className="py-3.5 px-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {o.id}
                      </td>

                      {/* DATE */}
                      <td className="py-3.5 px-3.5 font-mono text-slate-600 whitespace-nowrap">
                        {o.date}
                      </td>

                      {/* CLIENT */}
                      <td className="py-3.5 px-3.5 font-semibold text-slate-900 max-w-[220px] truncate">
                        {o.client}
                      </td>

                      {/* PREPARED BY */}
                      <td className="py-3.5 px-3.5 text-slate-600 whitespace-nowrap">
                        {o.preparedBy}
                      </td>

                      {/* BRAND */}
                      <td className="py-3.5 px-3.5 font-medium text-slate-800 max-w-[150px] truncate">
                        {o.brand}
                      </td>

                      {/* BAG DESCRIPTION */}
                      <td className="py-3.5 px-3.5 text-slate-600 max-w-[240px] truncate font-mono text-[11px]">
                        {o.bagDescription}
                      </td>

                      {/* CS_REVISED badge */}
                      <td className="py-3.5 px-3.5 text-center whitespace-nowrap">
                        {o.csRevised ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ✓ Yes
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-600 border border-rose-200">
                            ✕ No
                          </span>
                        )}
                      </td>

                      {/* ARTWORK badge */}
                      <td className="py-3.5 px-3.5 text-center whitespace-nowrap">
                        {o.artwork ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ✓ Yes
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-600 border border-rose-200">
                            ✕ No
                          </span>
                        )}
                      </td>

                      {/* MRP badge */}
                      <td className="py-3.5 px-3.5 text-center whitespace-nowrap">
                        {o.mrp ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ✓ Yes
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-600 border border-rose-200">
                            ✕ No
                          </span>
                        )}
                      </td>

                      {/* DESIGN / PLATE pill */}
                      <td className="py-3.5 px-3.5 text-center whitespace-nowrap">
                        {o.designStatus === 'Repeat Arrived' ? (
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span className="px-2 py-0.2 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              Repeat
                            </span>
                            <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                              ✓ Arrived
                            </span>
                          </div>
                        ) : o.designStatus === 'Repeat Awaiting' ? (
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span className="px-2 py-0.2 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              Repeat
                            </span>
                            <span className="px-2.5 py-0.5 rounded-md bg-amber-100/80 text-amber-800 text-[11px] font-bold">
                              Awaiting
                            </span>
                          </div>
                        ) : o.designStatus === 'New Awaiting' ? (
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span className="px-2.5 py-0.2 rounded-md bg-blue-100 text-blue-700 text-[10px] font-semibold">
                              New
                            </span>
                            <span className="px-2.5 py-0.5 rounded-md bg-amber-100/80 text-amber-800 text-[11px] font-bold">
                              Awaiting
                            </span>
                          </div>
                        ) : (
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span className="px-2 py-0.2 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              {o.designStatus.split(' ')[0]}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                              ✓ Arrived
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Action: Open in Full Editor button */}
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenEditOrder(o);
                          }}
                          className="p-1.5 text-[#2E7D32] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                          title="Open Order Details"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      )}

      {/* User Management & RBAC Modal */}
      {isUserManagementOpen && (
        <UserManagementModal onClose={() => setIsUserManagementOpen(false)} />
      )}
    </div>
  );
};
