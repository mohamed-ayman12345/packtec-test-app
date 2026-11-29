import React, { useState, useEffect } from 'react';
import {
  Search,
  Plus,
  RefreshCw,
  Smartphone,
  Tablet,
  Monitor,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Phone,
  MessageSquare,
  FileSpreadsheet,
  ArrowLeft,
  Filter,
  Check,
  ChevronRight,
  Printer,
  Copy,
  Layers,
  Sparkles,
  ShoppingBag,
  Package,
  Boxes,
  Truck,
  Users,
  ShieldCheck,
  FileText,
  HelpCircle,
  X,
  ExternalLink,
  ChevronDown,
  LayoutGrid,
  List,
  Columns,
  Eye,
  Send,
  Calendar,
  AlertCircle,
} from 'lucide-react';
import { CSOrder } from '../../types';
import { INITIAL_CS_ORDERS } from '../../data/mockData';
import {
  AppSheetClient,
  AppSheetComplaint,
  AppSheetDevice,
  AppSheetNavTab,
  AppSheetViewMode,
  ComplaintCategory,
  ComplaintSeverity,
} from '../../types/appsheet';
import { INITIAL_APPSHEET_CLIENTS, INITIAL_APPSHEET_COMPLAINTS } from '../../data/appsheetMockData';
import { downloadAppSheetExcelWorkbook } from '../../utils/appsheetGenerator';
import { AppSheetJobTicketModal } from './AppSheetJobTicketModal';
import { AppSheetKitTab } from './AppSheetKitTab';
import { PackTecLogo } from '../common/PackTecLogo';
import { DataStore } from '../../services/dataStore';

interface AppSheetCSViewProps {
  onBackToDashboard: () => void;
  onNavigateToClassicCS: () => void;
}

export const AppSheetCSView: React.FC<AppSheetCSViewProps> = ({
  onBackToDashboard,
  onNavigateToClassicCS,
}) => {
  // Core Data States backed by persistent DataStore
  const [orders, setOrders] = useState<CSOrder[]>(() => DataStore.getOrders());
  const [clients, setClients] = useState<AppSheetClient[]>(INITIAL_APPSHEET_CLIENTS);
  const [complaints, setComplaints] = useState<AppSheetComplaint[]>(INITIAL_APPSHEET_COMPLAINTS);

  // Sync when orders change across the ERP
  useEffect(() => {
    const handleSync = () => {
      setOrders(DataStore.getOrders());
    };
    window.addEventListener('packtec_data_updated', handleSync);
    return () => window.removeEventListener('packtec_data_updated', handleSync);
  }, []);

  // AppSheet Navigation & Presentation state
  const [activeTab, setActiveTab] = useState<AppSheetNavTab>('orders');
  const [viewMode, setViewMode] = useState<AppSheetViewMode>('deck');
  const [device, setDevice] = useState<AppSheetDevice>('mobile');
  const [lang, setLang] = useState<'ar' | 'en'>('ar');
  const isRtl = lang === 'ar';

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending_cs' | 'pending_artwork' | 'pending_mrp' | 'ready'>('all');

  // Modals & Active Selections
  const [selectedOrder, setSelectedOrder] = useState<CSOrder | null>(null);
  const [isJobTicketOpen, setIsJobTicketOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isNewComplaintOpen, setIsNewComplaintOpen] = useState(false);
  const [whatsAppModalOrder, setWhatsAppModalOrder] = useState<CSOrder | null>(null);

  // New Order Form State (AppSheet Form View)
  const [formStep, setFormStep] = useState<1 | 2 | 3 | 4>(1);
  const [newOrder, setNewOrder] = useState<Partial<CSOrder>>({
    id: `26${Math.floor(1251 + Math.random() * 80)}`,
    date: '03-11-2026',
    client: INITIAL_APPSHEET_CLIENTS[0].name,
    brand: 'El Ezaby',
    jobType: 'Twist Bag',
    printedOrPlain: 'Printed',
    deliveryType: 'Scheduled',
    deliveryDate: '2026-11-20',
    salesPerson: 'Mohamed Ayman',
    preparedBy: 'CS Team',
    width: 22,
    gast: 10,
    length: 28,
    sealing: 2,
    cylinder: '30',
    paperWidth: '66',
    bagDescription: 'Twist,Bag,El Ezaby,22*10*28',
    paperType: 'White Kraft 80 GSM',
    gmm2: 80,
    paperColor: 'White',
    paperBrand: 'Billerud',
    handType: 'Twist',
    handColor: 'White',
    patchColor: 'White',
    bagsQuantity: 30000,
    numberOfColors: 2,
    pantones: ['Pantone 300C', 'Process Black', '', ''],
    packagingType: 'Carton Box',
    bagsPerPack: 50,
    cartonWidth: 40,
    cartonLength: 50,
    cartonHeight: 35,
    cartonTolerance: 1.5,
    cartonDimension: '50x40x35 cm',
    palletDimension: '120x100 cm',
    comment: 'AppSheet Fast Entry order',
    csRevised: true,
    artwork: false,
    mrp: false,
    designStatus: 'New Awaiting',
  });

  // New Complaint Form State
  const [complaintForm, setComplaintForm] = useState({
    clientName: INITIAL_APPSHEET_CLIENTS[0].name,
    orderId: '261249',
    category: 'Printing Shade / Color' as ComplaintCategory,
    severity: 'Medium' as ComplaintSeverity,
    description: '',
    contactPhone: '+201001234567',
  });

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  // Trigger simulated AppSheet cloud sync
  const handleSync = () => {
    setIsSyncing(true);
    setTimeout(() => {
      setIsSyncing(false);
      showToast(isRtl ? 'تم مزامنة بيانات AppSheet مع Google Sheets بنجاح! ☁️' : 'AppSheet successfully synced with Google Sheets! ☁️');
    }, 1100);
  };

  // Dynamic calculations for AppSheet Form
  useEffect(() => {
    const w = Number(newOrder.width) || 0;
    const g = Number(newOrder.gast) || 0;
    const l = Number(newOrder.length) || 0;
    const s = Number(newOrder.sealing) || 2;
    const brand = newOrder.brand || 'Brand';
    const hand = newOrder.handType || 'Twist';

    const cyl = l > 0 ? String(l + s) : '';
    const pWidth = w > 0 && g > 0 ? String(2 * w + 2 * g + 2) : '';
    const desc = w > 0 && g > 0 && l > 0 ? `${hand},Bag,${brand},${w}*${g}*${l}` : '';

    setNewOrder((prev) => ({
      ...prev,
      cylinder: cyl,
      paperWidth: pWidth,
      bagDescription: desc,
    }));
  }, [newOrder.width, newOrder.gast, newOrder.length, newOrder.sealing, newOrder.brand, newOrder.handType]);

  // Handle Save New Order
  const handleSaveNewOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrder.client) {
      showToast(isRtl ? 'يرجى اختيار اسم العميل' : 'Please select a client');
      return;
    }

    if (!newOrder.cartonWidth || !newOrder.cartonLength || !newOrder.cartonHeight) {
      showToast(isRtl ? 'تنبيه: أبعاد الكرتونة (الطول، العرض، الارتفاع) إلزامية قبل تسليم الأوردر للتخطيط!' : 'Carton dimensions (Length, Width, Height) are mandatory before submission to Planning!');
      setFormStep(4);
      return;
    }

    const created: CSOrder = {
      ...(newOrder as CSOrder),
      id: newOrder.id || `26${Math.floor(1251 + Math.random() * 80)}`,
      date: newOrder.date || '03-11-2026',
      timelineEvents: [
        {
          id: '1',
          step: 'Order Created via AppSheet Mobile',
          timestamp: '03-11-2026 10:00 AM',
          user: 'AppSheet User',
          status: 'completed',
        },
      ],
      auditTrail: [
        {
          id: 'a1',
          timestamp: '03-11-2026 10:00:00',
          user: 'AppSheet User',
          field: 'Order Created',
          oldValue: '—',
          newValue: newOrder.id || '26XXXX',
        },
      ],
    };

    DataStore.addOrder(created);
    setOrders(DataStore.getOrders());
    showToast(isRtl ? `تم حفظ ومزامنة الأوردر رقم #${created.id} في شيت الإكسيل والـ Planning!` : `Order #${created.id} saved & synced to Planning!`);
    setActiveTab('orders');
    setViewMode('deck');

    // Reset for next
    setNewOrder({
      id: `26${Math.floor(1251 + Math.random() * 80)}`,
      date: '03-11-2026',
      client: INITIAL_APPSHEET_CLIENTS[0].name,
      brand: 'New Brand',
      jobType: 'Twist Bag',
      width: 22,
      gast: 10,
      length: 28,
      sealing: 2,
      cylinder: '30',
      paperWidth: '66',
      bagsQuantity: 25000,
      csRevised: true,
      artwork: false,
      mrp: false,
      designStatus: 'New Awaiting',
    });
    setFormStep(1);
  };

  // Quick Action: 1-Click Fast Approve
  const handleFastApprove = (orderId: string, stage: 'cs' | 'artwork' | 'mrp') => {
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        if (stage === 'cs') return { ...o, csRevised: true, revisedBy: 'AppSheet CS' };
        if (stage === 'artwork') return { ...o, artwork: true, designStatus: 'Repeat Arrived' };
        if (stage === 'mrp') return { ...o, mrp: true };
        return o;
      })
    );
    showToast(isRtl ? `تم اعتماد ${stage.toUpperCase()} بنجاح للأوردر #${orderId}` : `${stage.toUpperCase()} approved for Order #${orderId}`);
  };

  // Add Complaint
  const handleSaveComplaint = (e: React.FormEvent) => {
    e.preventDefault();
    const newComp: AppSheetComplaint = {
      id: `CMP-${Date.now().toString().slice(-4)}`,
      ticketNumber: `TK-2026-0${complaints.length + 90}`,
      orderId: complaintForm.orderId,
      clientName: complaintForm.clientName,
      contactPhone: complaintForm.contactPhone,
      category: complaintForm.category,
      severity: complaintForm.severity,
      description: complaintForm.description || 'Customer inquiry submitted via AppSheet.',
      status: 'New',
      assignedTo: 'Mohamed Ayman (CS Lead)',
      reportedDate: '2026-11-03',
    };
    setComplaints((prev) => [newComp, ...prev]);
    setIsNewComplaintOpen(false);
    showToast(isRtl ? `تم فتح التذكرة رقم ${newComp.ticketNumber} بنجاح` : `Ticket ${newComp.ticketNumber} created`);
  };

  // Filtered Orders
  const filteredOrders = orders.filter((o) => {
    const q = searchQuery.toLowerCase();
    const matchesQuery =
      o.id.toLowerCase().includes(q) ||
      o.client.toLowerCase().includes(q) ||
      (o.brand || '').toLowerCase().includes(q) ||
      (o.bagDescription || '').toLowerCase().includes(q);

    if (!matchesQuery) return false;

    if (statusFilter === 'pending_cs') return !o.csRevised;
    if (statusFilter === 'pending_artwork') return !o.artwork;
    if (statusFilter === 'pending_mrp') return !o.mrp;
    if (statusFilter === 'ready') return o.csRevised && o.artwork && o.mrp;

    return true;
  });

  return (
    <div className={`min-h-screen bg-slate-950 text-slate-100 flex flex-col ${isRtl ? 'font-sans' : ''}`} dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white font-extrabold text-xs sm:text-sm px-4 py-2.5 rounded-2xl shadow-2xl border border-emerald-400 flex items-center gap-2 animate-in slide-in-from-top-4 duration-200">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-200" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Application Bar */}
      <header className="sticky top-0 z-30 bg-[#0B1120]/95 backdrop-blur-md border-b border-slate-800 px-4 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Brand & Mode Identification */}
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToDashboard}
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 transition-colors cursor-pointer"
              title={isRtl ? 'الرجوع للوحة التحكم الرئيسية' : 'Back to Dashboard'}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5">
              <PackTecLogo size="sm" variant="dark" emblemOnly={true} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-white tracking-tight">PackTec CS Mobile</span>
                  <span className="bg-gradient-to-r from-teal-500 to-emerald-500 text-slate-950 text-[10px] font-black px-2 py-0.2 rounded-full shadow-xs">
                    AppSheet Edition
                  </span>
                </div>
                <p className="text-[10px] text-slate-400">
                  {isRtl ? 'بديل سيستم خدمة العملاء المتوافق مع Google AppSheet' : 'Official Google AppSheet Alternative & Companion'}
                </p>
              </div>
            </div>
          </div>

          {/* Center: Device Frame Switcher */}
          <div className="hidden sm:inline-flex items-center p-1 bg-slate-900 rounded-xl border border-slate-800">
            <button
              onClick={() => setDevice('mobile')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                device === 'mobile' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>{isRtl ? 'موبايل' : 'Mobile'}</span>
            </button>

            <button
              onClick={() => setDevice('tablet')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                device === 'tablet' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Tablet className="w-3.5 h-3.5" />
              <span>{isRtl ? 'تابلت' : 'Tablet'}</span>
            </button>

            <button
              onClick={() => setDevice('desktop')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                device === 'desktop' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>{isRtl ? 'شاشة كاملة' : 'Desktop'}</span>
            </button>
          </div>

          {/* Right: Sync & Actions */}
          <div className="flex items-center gap-2">
            {/* Sync Button */}
            <button
              onClick={handleSync}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-emerald-400 border border-emerald-500/30 rounded-xl text-xs font-bold transition-all cursor-pointer"
              title="Sync data with Google Sheets"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-emerald-300' : ''}`} />
              <span className="hidden md:inline">{isSyncing ? (isRtl ? 'جاري المزامنة...' : 'Syncing...') : (isRtl ? 'مزامنة السحاب' : 'Sync')}</span>
            </button>

            {/* Language Toggle */}
            <button
              onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
              className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 rounded-xl text-xs font-black transition-colors cursor-pointer"
            >
              {lang === 'ar' ? 'English' : 'عربي'}
            </button>

            {/* Switch to Classic CS */}
            <button
              onClick={onNavigateToClassicCS}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-slate-400" />
              <span className="hidden lg:inline">{isRtl ? 'السيستم الكلاسيكي' : 'Classic View'}</span>
            </button>

            {/* Quick Export Excel */}
            <button
              onClick={() => downloadAppSheetExcelWorkbook(orders, clients, complaints)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white rounded-xl text-xs font-extrabold shadow-md shadow-emerald-500/20 active:scale-[0.98] transition-all cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isRtl ? 'تصدير إكسيل' : 'Excel (.xlsx)'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container: Device frame rendering */}
      <main className="flex-1 flex items-center justify-center p-2 sm:p-6 overflow-x-hidden">
        <div
          className={`transition-all duration-300 ease-in-out ${
            device === 'mobile'
              ? 'w-full max-w-[430px] h-[860px] bg-slate-900 border-8 border-slate-800 rounded-[44px] shadow-2xl overflow-hidden flex flex-col relative ring-1 ring-slate-700'
              : device === 'tablet'
              ? 'w-full max-w-[820px] h-[840px] bg-slate-900 border-8 border-slate-800 rounded-[32px] shadow-2xl overflow-hidden flex flex-col relative ring-1 ring-slate-700'
              : 'w-full max-w-6xl min-h-[780px] bg-slate-900/90 border border-slate-800 rounded-2xl shadow-xl flex flex-col overflow-hidden'
          }`}
        >
          {/* Simulated Mobile Status Bar (Visible in Mobile/Tablet) */}
          {(device === 'mobile' || device === 'tablet') && (
            <div className="bg-slate-950 px-6 pt-3 pb-1.5 flex items-center justify-between text-[11px] font-bold text-slate-400 shrink-0 select-none">
              <span>09:41</span>
              {/* Dynamic Island Pill */}
              <div className="w-20 h-4 bg-slate-900 rounded-full border border-slate-800 flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px]">5G</span>
                <span className="text-[10px]">100%</span>
              </div>
            </div>
          )}

          {/* AppSheet Inner Header */}
          <div className="bg-[#0F172A] border-b border-slate-800 px-4 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center text-slate-950 font-black text-sm shadow-md shadow-emerald-500/30">
                P
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-black text-white tracking-tight">
                  {activeTab === 'orders' && (isRtl ? 'أوردرات العملاء' : 'Customer Orders')}
                  {activeTab === 'form' && (isRtl ? 'إدخال أوردر جديد' : 'New Order Entry')}
                  {activeTab === 'approvals' && (isRtl ? 'مركز الموافقات' : 'Approvals Hub')}
                  {activeTab === 'complaints' && (isRtl ? 'شكاوى وتذاكر العملاء' : 'CS Tickets & Complaints')}
                  {activeTab === 'clients' && (isRtl ? 'دليل عملاء باك تك' : 'Clients Directory')}
                  {activeTab === 'appsheet_kit' && (isRtl ? 'عدة بناء وتصدير أب شيت' : 'AppSheet Deployment Kit')}
                </h3>
                <div className="flex items-center gap-1.5 text-[10px] text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  <span>Google Sheets Synced</span>
                </div>
              </div>
            </div>

            {/* Right Header icons: View Type switcher (in Orders tab) */}
            {activeTab === 'orders' && (
              <div className="inline-flex items-center p-0.5 bg-slate-800 rounded-lg border border-slate-700">
                <button
                  onClick={() => setViewMode('deck')}
                  className={`p-1.5 rounded-md transition-all cursor-pointer ${
                    viewMode === 'deck' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-400 hover:text-white'
                  }`}
                  title="AppSheet Deck View"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode('table')}
                  className={`p-1.5 rounded-md transition-all cursor-pointer ${
                    viewMode === 'table' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-400 hover:text-white'
                  }`}
                  title="AppSheet Table View"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode('card')}
                  className={`p-1.5 rounded-md transition-all cursor-pointer ${
                    viewMode === 'card' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-400 hover:text-white'
                  }`}
                  title="AppSheet Kanban Cards View"
                >
                  <Columns className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {activeTab === 'complaints' && (
              <button
                onClick={() => setIsNewComplaintOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-xs font-black transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isRtl ? 'تذكرة جديدة' : 'New Ticket'}</span>
              </button>
            )}
          </div>

          {/* AppSheet Inner Scrollable Body */}
          <div className="flex-1 overflow-y-auto bg-slate-950 p-3 sm:p-4 text-slate-200">
            {/* TAB 1: ORDERS */}
            {activeTab === 'orders' && (
              <div className="space-y-3.5">
                {/* Search Bar & Quick Filters */}
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      placeholder={isRtl ? 'بحث برقم الأوردر، العميل، المقاس، أو الماركة...' : 'Search by ID, client, size, brand...'}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-emerald-500"
                    />
                  </div>

                  {/* Filter Chips */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-[11px]">
                    <button
                      onClick={() => setStatusFilter('all')}
                      className={`px-2.5 py-1 rounded-lg font-bold shrink-0 transition-colors cursor-pointer ${
                        statusFilter === 'all'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                      }`}
                    >
                      {isRtl ? 'الكل' : 'All'} ({orders.length})
                    </button>
                    <button
                      onClick={() => setStatusFilter('pending_cs')}
                      className={`px-2.5 py-1 rounded-lg font-bold shrink-0 transition-colors cursor-pointer ${
                        statusFilter === 'pending_cs'
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                      }`}
                    >
                      {isRtl ? 'معلق CS' : 'Pending CS'}
                    </button>
                    <button
                      onClick={() => setStatusFilter('pending_artwork')}
                      className={`px-2.5 py-1 rounded-lg font-bold shrink-0 transition-colors cursor-pointer ${
                        statusFilter === 'pending_artwork'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                      }`}
                    >
                      {isRtl ? 'معلق كليشيه' : 'Pending Cliché'}
                    </button>
                    <button
                      onClick={() => setStatusFilter('pending_mrp')}
                      className={`px-2.5 py-1 rounded-lg font-bold shrink-0 transition-colors cursor-pointer ${
                        statusFilter === 'pending_mrp'
                          ? 'bg-purple-600 text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                      }`}
                    >
                      {isRtl ? 'معلق خامات MRP' : 'Pending MRP'}
                    </button>
                    <button
                      onClick={() => setStatusFilter('ready')}
                      className={`px-2.5 py-1 rounded-lg font-bold shrink-0 transition-colors cursor-pointer ${
                        statusFilter === 'ready'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                      }`}
                    >
                      {isRtl ? 'جاهز للتشغيل' : 'Ready to Run'}
                    </button>
                  </div>
                </div>

                {/* Subview 1: Deck View (Classic AppSheet Deck) */}
                {viewMode === 'deck' && (
                  <div className="space-y-2.5">
                    {filteredOrders.length === 0 ? (
                      <div className="p-8 text-center text-slate-500 bg-slate-900/50 rounded-2xl border border-slate-800">
                        <ShoppingBag className="w-8 h-8 mx-auto text-slate-600 mb-2 opacity-50" />
                        <p className="text-xs font-bold">{isRtl ? 'لا توجد أوردرات مطابقة للبحث' : 'No matching orders found'}</p>
                      </div>
                    ) : (
                      filteredOrders.map((ord) => (
                        <div
                          key={ord.id}
                          className="p-3 bg-slate-900/90 hover:bg-slate-900 rounded-xl border border-slate-800/80 hover:border-emerald-500/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                        >
                          {/* Left: Bag Thumbnail & Title Details */}
                          <div className="flex items-start gap-3">
                            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-slate-800 to-slate-950 border border-slate-700 flex items-center justify-center shrink-0">
                              <ShoppingBag className="w-5 h-5 text-emerald-400" />
                            </div>

                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-black text-white text-xs sm:text-sm">
                                  #{ord.id} · {ord.brand || ord.client}
                                </span>
                                <span className="text-[10px] bg-slate-800 text-slate-300 font-bold px-2 py-0.2 rounded-md">
                                  {ord.jobType || 'Twist Bag'}
                                </span>
                                {(ord.printStatus === 'OUT' || ord.isExternalPrinting) && (
                                  <span className="text-[10px] bg-purple-950 text-purple-300 border border-purple-500/40 font-black px-2 py-0.2 rounded-md">
                                    OUT (خارجي)
                                  </span>
                                )}
                                {(ord.productionStatus === 'Over Production' || (ord.progressPercent && ord.progressPercent >= 110)) && (
                                  <span className="text-[10px] bg-cyan-950 text-cyan-300 border border-cyan-500/40 font-black px-2 py-0.2 rounded-md">
                                    Over Production ({ord.progressPercent || 111}%)
                                  </span>
                                )}
                              </div>

                              <p className="text-[11px] text-slate-400 font-medium">
                                {ord.bagDescription || `${ord.width || 18}*${ord.gast || 8}*${ord.length || 23}`}
                              </p>

                              {/* Calculations Pills */}
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                <span className="bg-emerald-950/80 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.2 rounded font-mono font-bold">
                                  Cyl: {ord.cylinder || 25}cm
                                </span>
                                <span className="bg-blue-950/80 text-blue-300 border border-blue-500/30 px-1.5 py-0.2 rounded font-mono font-bold">
                                  Paper: {ord.paperWidth || 54}cm
                                </span>
                                <span className="bg-slate-800 text-slate-300 px-1.5 py-0.2 rounded font-bold">
                                  {(ord.bagsQuantity || ord.orderQty || 0).toLocaleString()} pcs
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Right: Quick Action Buttons (AppSheet Actions Bar) */}
                          <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800 w-full sm:w-auto justify-end">
                            {/* WhatsApp Button */}
                            <button
                              onClick={() => setWhatsAppModalOrder(ord)}
                              className="p-2 rounded-xl bg-emerald-950/60 hover:bg-emerald-900/80 text-emerald-400 border border-emerald-500/30 transition-colors cursor-pointer"
                              title={isRtl ? 'إرسال تأكيد عبر واتساب' : 'Send WhatsApp Confirmation'}
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>

                            {/* Job Ticket Spec Button */}
                            <button
                              onClick={() => {
                                setSelectedOrder(ord);
                                setIsJobTicketOpen(true);
                              }}
                              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
                              title={isRtl ? 'عرض بطاقة مواصفات الكيس' : 'View Spec Ticket'}
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>

                            {/* Fast Approval Action Badge */}
                            {!ord.csRevised ? (
                              <button
                                onClick={() => handleFastApprove(ord.id, 'cs')}
                                className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black rounded-xl transition-all cursor-pointer"
                              >
                                {isRtl ? 'اعتماد CS' : 'Approve CS'}
                              </button>
                            ) : !ord.artwork ? (
                              <button
                                onClick={() => handleFastApprove(ord.id, 'artwork')}
                                className="px-2.5 py-1.5 bg-blue-500 hover:bg-blue-400 text-white text-[10px] font-black rounded-xl transition-all cursor-pointer"
                              >
                                {isRtl ? 'اعتماد كليشيه' : 'Approve Cliché'}
                              </button>
                            ) : !ord.mrp ? (
                              <button
                                onClick={() => handleFastApprove(ord.id, 'mrp')}
                                className="px-2.5 py-1.5 bg-purple-500 hover:bg-purple-400 text-white text-[10px] font-black rounded-xl transition-all cursor-pointer"
                              >
                                {isRtl ? 'اعتماد خامات' : 'Approve MRP'}
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-xl text-[10px] font-black">
                                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                                <span>{isRtl ? 'معتمد' : 'Ready'}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Subview 2: Table View */}
                {viewMode === 'table' && (
                  <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-x-auto shadow-xs">
                    <table className="w-full text-left text-xs text-slate-300">
                      <thead className="bg-slate-950 text-[10px] text-slate-400 uppercase font-black tracking-wider border-b border-slate-800">
                        <tr>
                          <th className="px-3 py-2.5">Job ID</th>
                          <th className="px-3 py-2.5">Client & Brand</th>
                          <th className="px-3 py-2.5">Size (W*G*L)</th>
                          <th className="px-3 py-2.5">Cyl</th>
                          <th className="px-3 py-2.5">Paper</th>
                          <th className="px-3 py-2.5">Qty</th>
                          <th className="px-3 py-2.5">CS</th>
                          <th className="px-3 py-2.5">Artwork</th>
                          <th className="px-3 py-2.5">MRP</th>
                          <th className="px-3 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/80">
                        {filteredOrders.map((ord) => (
                          <tr key={ord.id} className="hover:bg-slate-800/50 transition-colors">
                            <td className="px-3 py-2 font-mono font-bold text-emerald-400">#{ord.id}</td>
                            <td className="px-3 py-2 font-bold text-white max-w-[160px] truncate">
                              {ord.brand || ord.client}
                            </td>
                            <td className="px-3 py-2 text-slate-400 font-mono">
                              {ord.width || 18}*{ord.gast || 8}*{ord.length || 23}
                            </td>
                            <td className="px-3 py-2 font-mono text-emerald-300">{ord.cylinder || 25}cm</td>
                            <td className="px-3 py-2 font-mono text-blue-300">{ord.paperWidth || 54}cm</td>
                            <td className="px-3 py-2 font-bold">
                              {(ord.bagsQuantity || ord.orderQty || 0).toLocaleString()}
                            </td>
                            <td className="px-3 py-2">
                              {ord.csRevised ? (
                                <Check className="w-4 h-4 text-emerald-400" />
                              ) : (
                                <Clock className="w-4 h-4 text-amber-400" />
                              )}
                            </td>
                            <td className="px-3 py-2">
                              {ord.artwork ? (
                                <Check className="w-4 h-4 text-emerald-400" />
                              ) : (
                                <Clock className="w-4 h-4 text-amber-400" />
                              )}
                            </td>
                            <td className="px-3 py-2">
                              {ord.mrp ? (
                                <Check className="w-4 h-4 text-emerald-400" />
                              ) : (
                                <Clock className="w-4 h-4 text-amber-400" />
                              )}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                onClick={() => {
                                  setSelectedOrder(ord);
                                  setIsJobTicketOpen(true);
                                }}
                                className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[10px] font-bold cursor-pointer"
                              >
                                {isRtl ? 'بطاقة' : 'Ticket'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Subview 3: Kanban Cards View */}
                {viewMode === 'card' && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* Column 1: Awaiting CS */}
                    <div className="bg-slate-900/70 rounded-xl p-3 border border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                        <span className="text-xs font-black text-amber-400">
                          {isRtl ? 'بانتظار مراجعة CS' : 'Awaiting CS Revision'}
                        </span>
                        <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.2 rounded-full font-bold">
                          {orders.filter((o) => !o.csRevised).length}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {orders
                          .filter((o) => !o.csRevised)
                          .slice(0, 5)
                          .map((o) => (
                            <div key={o.id} className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-white text-xs">#{o.id}</span>
                                <span className="text-[10px] text-slate-400">{o.date}</span>
                              </div>
                              <p className="text-[11px] text-slate-300 font-semibold truncate">{o.client}</p>
                              <button
                                onClick={() => handleFastApprove(o.id, 'cs')}
                                className="w-full py-1 bg-amber-600 hover:bg-amber-500 text-slate-950 font-black text-[10px] rounded cursor-pointer"
                              >
                                {isRtl ? 'اعتماد الآن' : 'Approve Now'}
                              </button>
                            </div>
                          ))}
                      </div>
                    </div>

                    {/* Column 2: Awaiting Artwork */}
                    <div className="bg-slate-900/70 rounded-xl p-3 border border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                        <span className="text-xs font-black text-blue-400">
                          {isRtl ? 'بانتظار الكليشيه' : 'Awaiting Cliché / Plates'}
                        </span>
                        <span className="text-[10px] bg-blue-500/20 text-blue-300 px-2 py-0.2 rounded-full font-bold">
                          {orders.filter((o) => o.csRevised && !o.artwork).length}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {orders
                          .filter((o) => o.csRevised && !o.artwork)
                          .slice(0, 5)
                          .map((o) => (
                            <div key={o.id} className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-white text-xs">#{o.id}</span>
                                <span className="text-[10px] text-slate-400">{o.cylinder || 25}cm Cyl</span>
                              </div>
                              <p className="text-[11px] text-slate-300 font-semibold truncate">{o.client}</p>
                              <button
                                onClick={() => handleFastApprove(o.id, 'artwork')}
                                className="w-full py-1 bg-blue-600 hover:bg-blue-500 text-white font-black text-[10px] rounded cursor-pointer"
                              >
                                {isRtl ? 'اعتماد الكليشيه' : 'Approve Cliché'}
                              </button>
                            </div>
                          ))}
                      </div>
                    </div>

                    {/* Column 3: Ready to Run */}
                    <div className="bg-slate-900/70 rounded-xl p-3 border border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                        <span className="text-xs font-black text-emerald-400">
                          {isRtl ? 'جاهز للجدولة والتشغيل' : 'Ready to Run'}
                        </span>
                        <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.2 rounded-full font-bold">
                          {orders.filter((o) => o.csRevised && o.artwork && o.mrp).length}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {orders
                          .filter((o) => o.csRevised && o.artwork && o.mrp)
                          .slice(0, 5)
                          .map((o) => (
                            <div key={o.id} className="p-2.5 bg-slate-950 rounded-lg border border-slate-800 space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-white text-xs">#{o.id}</span>
                                <span className="text-[10px] text-emerald-400 font-bold">100% Approved</span>
                              </div>
                              <p className="text-[11px] text-slate-300 font-semibold truncate">{o.client}</p>
                              <button
                                onClick={() => {
                                  setSelectedOrder(o);
                                  setIsJobTicketOpen(true);
                                }}
                                className="w-full py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[10px] rounded cursor-pointer"
                              >
                                {isRtl ? 'طباعة التيكت' : 'Print Ticket'}
                              </button>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: FAST ENTRY FORM VIEW */}
            {activeTab === 'form' && (
              <form onSubmit={handleSaveNewOrder} className="space-y-4">
                {/* Form Progress Wizard */}
                <div className="flex items-center justify-between bg-slate-900 p-2.5 rounded-xl border border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => setFormStep(1)}
                    className={`flex items-center gap-1.5 font-bold cursor-pointer ${
                      formStep === 1 ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-slate-800 flex items-center justify-center text-[10px]">1</span>
                    <span>{isRtl ? 'العميل' : 'Client'}</span>
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                  <button
                    type="button"
                    onClick={() => setFormStep(2)}
                    className={`flex items-center gap-1.5 font-bold cursor-pointer ${
                      formStep === 2 ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-slate-800 flex items-center justify-center text-[10px]">2</span>
                    <span>{isRtl ? 'الأبعاد' : 'Specs'}</span>
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                  <button
                    type="button"
                    onClick={() => setFormStep(3)}
                    className={`flex items-center gap-1.5 font-bold cursor-pointer ${
                      formStep === 3 ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-slate-800 flex items-center justify-center text-[10px]">3</span>
                    <span>{isRtl ? 'الطباعة' : 'Print'}</span>
                  </button>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                  <button
                    type="button"
                    onClick={() => setFormStep(4)}
                    className={`flex items-center gap-1.5 font-bold cursor-pointer ${
                      formStep === 4 ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-slate-800 flex items-center justify-center text-[10px]">4</span>
                    <span>{isRtl ? 'الكمية' : 'Qty'}</span>
                  </button>
                </div>

                {/* Step 1: Client & General Info */}
                {formStep === 1 && (
                  <div className="bg-slate-900 rounded-xl p-4 border border-slate-800 space-y-3">
                    <span className="text-xs font-black text-emerald-400 block border-b border-slate-800 pb-2">
                      {isRtl ? '1. بيانات العميل والأمر' : '1. Client & Job Details'}
                    </span>

                    <div className="space-y-2">
                      <label className="text-[11px] text-slate-400 block font-bold">
                        {isRtl ? 'اسم العميل (قائمة AppSheet المنسدلة)' : 'Client (AppSheet Enum Ref)'}
                      </label>
                      <select
                        value={newOrder.client}
                        onChange={(e) => setNewOrder({ ...newOrder, client: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                      >
                        {clients.map((c) => (
                          <option key={c.id} value={c.name}>
                            {c.name} ({c.arabicName})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] text-slate-400 block font-bold">{isRtl ? 'الماركة' : 'Brand'}</label>
                        <input
                          type="text"
                          value={newOrder.brand || ''}
                          onChange={(e) => setNewOrder({ ...newOrder, brand: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                          placeholder="Brand name"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block font-bold">{isRtl ? 'نوع الكيس' : 'Job Type'}</label>
                        <select
                          value={newOrder.jobType}
                          onChange={(e) => setNewOrder({ ...newOrder, jobType: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                        >
                          <option value="Twist Bag">Twist Bag</option>
                          <option value="Flat Bag">Flat Bag</option>
                          <option value="Thermal Sacks">Thermal Sacks</option>
                          <option value="SOS Sacks">SOS Sacks</option>
                          <option value="V-Bottom">V-Bottom</option>
                          <option value="Flour Sack">Flour Sack</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 2: Dimensions & Auto Formula Calculation */}
                {formStep === 2 && (
                  <div className="bg-slate-900 rounded-xl p-4 border border-slate-800 space-y-3">
                    <span className="text-xs font-black text-emerald-400 block border-b border-slate-800 pb-2">
                      {isRtl ? '2. أبعاد الكيس وحسابات السلندر وعرض الورق تلقائياً' : '2. Dimensions & Live Formulas'}
                    </span>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="text-[11px] text-slate-400 block font-bold">{isRtl ? 'العرض (W)' : 'Width (W)'}</label>
                        <input
                          type="number"
                          value={newOrder.width || ''}
                          onChange={(e) => setNewOrder({ ...newOrder, width: Number(e.target.value) })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                          placeholder="e.g. 22"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block font-bold">{isRtl ? 'الجنب (G)' : 'Gusset (G)'}</label>
                        <input
                          type="number"
                          value={newOrder.gast || ''}
                          onChange={(e) => setNewOrder({ ...newOrder, gast: Number(e.target.value) })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                          placeholder="e.g. 10"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block font-bold">{isRtl ? 'الطول (L)' : 'Length (L)'}</label>
                        <input
                          type="number"
                          value={newOrder.length || ''}
                          onChange={(e) => setNewOrder({ ...newOrder, length: Number(e.target.value) })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                          placeholder="e.g. 28"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 block font-bold">{isRtl ? 'القفلة' : 'Sealing'}</label>
                        <input
                          type="number"
                          value={newOrder.sealing || 2}
                          onChange={(e) => setNewOrder({ ...newOrder, sealing: Number(e.target.value) })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                          placeholder="e.g. 2"
                        />
                      </div>
                    </div>

                    {/* Live AppSheet Formula Preview Badges */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      <div className="p-3 bg-emerald-950/60 rounded-xl border border-emerald-500/40">
                        <div className="flex items-center justify-between text-[10px] text-emerald-400 font-bold">
                          <span>{isRtl ? 'قطر السلندر المحسوب' : 'Auto Cylinder Size'}</span>
                          <span>[L] + [Sealing]</span>
                        </div>
                        <div className="text-xl font-black text-emerald-300 mt-1">
                          {newOrder.cylinder || '—'} cm
                        </div>
                      </div>

                      <div className="p-3 bg-blue-950/60 rounded-xl border border-blue-500/40">
                        <div className="flex items-center justify-between text-[10px] text-blue-400 font-bold">
                          <span>{isRtl ? 'عرض بكرة الورق' : 'Auto Web Width'}</span>
                          <span>(2*W) + (2*G) + 2</span>
                        </div>
                        <div className="text-xl font-black text-blue-300 mt-1">
                          {newOrder.paperWidth || '—'} cm
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 3: Printing & Colors */}
                {formStep === 3 && (
                  <div className="bg-slate-900 rounded-xl p-4 border border-slate-800 space-y-3">
                    <span className="text-xs font-black text-emerald-400 block border-b border-slate-800 pb-2">
                      {isRtl ? '3. مواصفات الورق والطباعة' : '3. Paper & Print Specs'}
                    </span>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] text-slate-400 block font-bold">{isRtl ? 'جراماج الورق (GSM)' : 'Paper GSM'}</label>
                        <select
                          value={newOrder.gmm2}
                          onChange={(e) => setNewOrder({ ...newOrder, gmm2: Number(e.target.value) })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                        >
                          <option value="60">60 GSM</option>
                          <option value="70">70 GSM</option>
                          <option value="80">80 GSM</option>
                          <option value="90">90 GSM</option>
                          <option value="100">100 GSM</option>
                          <option value="120">120 GSM</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[11px] text-slate-400 block font-bold">{isRtl ? 'لون الورق' : 'Paper Color'}</label>
                        <select
                          value={newOrder.paperColor}
                          onChange={(e) => setNewOrder({ ...newOrder, paperColor: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                        >
                          <option value="White">White Kraft</option>
                          <option value="Brown">Brown Kraft</option>
                          <option value="Wtk">White Top Kraft (WTK)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] text-slate-400 block font-bold">{isRtl ? 'نوع اليد' : 'Handle Type'}</label>
                        <select
                          value={newOrder.handType}
                          onChange={(e) => setNewOrder({ ...newOrder, handType: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                        >
                          <option value="Twist">Twist Handle</option>
                          <option value="Flat">Flat Handle</option>
                          <option value="Without">Without Handle</option>
                          <option value="Thermal">Thermal</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[11px] text-slate-400 block font-bold">{isRtl ? 'عدد ألوان الطباعة' : 'Number of Colors'}</label>
                        <input
                          type="number"
                          value={newOrder.numberOfColors || 2}
                          onChange={(e) => setNewOrder({ ...newOrder, numberOfColors: Number(e.target.value) })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                          min="0"
                          max="8"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 4: Quantity & Delivery */}
                {formStep === 4 && (
                  <div className="bg-slate-900 rounded-xl p-4 border border-slate-800 space-y-3">
                    <span className="text-xs font-black text-emerald-400 block border-b border-slate-800 pb-2">
                      {isRtl ? '4. الكمية وموعد التسليم' : '4. Quantity & Delivery'}
                    </span>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] text-slate-400 block font-bold">{isRtl ? 'الكمية المطلوبة (أكياس)' : 'Total Bags Qty'}</label>
                        <input
                          type="number"
                          value={newOrder.bagsQuantity || 30000}
                          onChange={(e) => setNewOrder({ ...newOrder, bagsQuantity: Number(e.target.value) })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white font-mono"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] text-slate-400 block font-bold">{isRtl ? 'تاريخ التسليم المتوقع' : 'Delivery Date'}</label>
                        <input
                          type="date"
                          value={newOrder.deliveryDate || '2026-11-20'}
                          onChange={(e) => setNewOrder({ ...newOrder, deliveryDate: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                        />
                      </div>
                    </div>

                    {/* Carton 3-Dimensions & Tolerance (Mandatory per Section 4 & 5 Requirements) */}
                    <div className="p-3 bg-slate-950/80 rounded-xl border border-amber-500/30 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-black text-amber-400">
                          <span>📦</span>
                          <span>{isRtl ? 'أبعاد الكرتونة الإلزامية (3 حقول منفصلة)' : 'Mandatory Carton Dimensions (3 Fields)'}</span>
                        </div>
                        <span className="text-[10px] text-emerald-400 font-mono bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-500/30">
                          {isRtl ? 'سماحية: ±1.5 سم' : 'Tol: ±1.5 cm'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[10px] text-slate-400 block font-bold mb-1">
                            {isRtl ? 'العرض W (سم)' : 'Width W (cm)'} <span className="text-amber-400">*</span>
                          </label>
                          <input
                            type="number"
                            value={newOrder.cartonWidth || ''}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setNewOrder({
                                ...newOrder,
                                cartonWidth: val,
                                cartonDimension: `${newOrder.cartonLength || 50}x${val}x${newOrder.cartonHeight || 35} cm`,
                              });
                            }}
                            placeholder="40"
                            className="w-full bg-slate-900 border border-amber-500/40 rounded-xl px-2.5 py-1.5 text-xs text-white font-mono"
                            required
                          />
                        </div>

                        <div>
                          <label className="text-[10px] text-slate-400 block font-bold mb-1">
                            {isRtl ? 'الطول L (سم)' : 'Length L (cm)'} <span className="text-amber-400">*</span>
                          </label>
                          <input
                            type="number"
                            value={newOrder.cartonLength || ''}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setNewOrder({
                                ...newOrder,
                                cartonLength: val,
                                cartonDimension: `${val}x${newOrder.cartonWidth || 40}x${newOrder.cartonHeight || 35} cm`,
                              });
                            }}
                            placeholder="50"
                            className="w-full bg-slate-900 border border-amber-500/40 rounded-xl px-2.5 py-1.5 text-xs text-white font-mono"
                            required
                          />
                        </div>

                        <div>
                          <label className="text-[10px] text-slate-400 block font-bold mb-1">
                            {isRtl ? 'الارتفاع H (سم)' : 'Height H (cm)'} <span className="text-amber-400">*</span>
                          </label>
                          <input
                            type="number"
                            value={newOrder.cartonHeight || ''}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setNewOrder({
                                ...newOrder,
                                cartonHeight: val,
                                cartonDimension: `${newOrder.cartonLength || 50}x${newOrder.cartonWidth || 40}x${val} cm`,
                              });
                            }}
                            placeholder="35"
                            className="w-full bg-slate-900 border border-amber-500/40 rounded-xl px-2.5 py-1.5 text-xs text-white font-mono"
                            required
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                        <span>{isRtl ? 'معادلة التحقق: م. أسماء وم. أحمد محسن' : 'Formula verified: Eng. Asmaa & Eng. Ahmed Mohsen'}</span>
                        <span className="font-mono text-emerald-400 font-bold">
                          {newOrder.cartonWidth && newOrder.cartonLength && newOrder.cartonHeight
                            ? `${newOrder.cartonLength}×${newOrder.cartonWidth}×${newOrder.cartonHeight} cm`
                            : '—'}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] text-slate-400 block font-bold">{isRtl ? 'ملاحظات الأوردر' : 'Internal Notes'}</label>
                      <textarea
                        value={newOrder.comment || ''}
                        onChange={(e) => setNewOrder({ ...newOrder, comment: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white h-16"
                        placeholder="Add notes..."
                      />
                    </div>
                  </div>
                )}

                {/* Navigation and Submit Buttons */}
                <div className="flex items-center justify-between pt-2">
                  {formStep > 1 ? (
                    <button
                      type="button"
                      onClick={() => setFormStep((prev) => (prev > 1 ? ((prev - 1) as any) : 1))}
                      className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl cursor-pointer"
                    >
                      {isRtl ? 'السابق' : 'Back'}
                    </button>
                  ) : <div />}

                  {formStep < 4 ? (
                    <button
                      type="button"
                      onClick={() => setFormStep((prev) => (prev < 4 ? ((prev + 1) as any) : 4))}
                      className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black rounded-xl cursor-pointer"
                    >
                      {isRtl ? 'التالي' : 'Next'}
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 text-slate-950 text-xs font-black rounded-xl shadow-lg shadow-emerald-500/25 active:scale-[0.98] cursor-pointer"
                    >
                      {isRtl ? 'حفظ ومزامنة مع شيت الإكسيل 🚀' : 'Save & Sync to Sheet 🚀'}
                    </button>
                  )}
                </div>
              </form>
            )}

            {/* TAB 3: APPROVALS HUB */}
            {activeTab === 'approvals' && (
              <div className="space-y-4">
                {/* Stats cards */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-center">
                    <span className="text-[10px] text-amber-400 block font-bold">CS Pending</span>
                    <span className="text-lg font-black text-white">{orders.filter((o) => !o.csRevised).length}</span>
                  </div>
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-center">
                    <span className="text-[10px] text-blue-400 block font-bold">Artwork Pending</span>
                    <span className="text-lg font-black text-white">{orders.filter((o) => !o.artwork).length}</span>
                  </div>
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-center">
                    <span className="text-[10px] text-purple-400 block font-bold">MRP Pending</span>
                    <span className="text-lg font-black text-white">{orders.filter((o) => !o.mrp).length}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-white">
                      {isRtl ? 'الأوردرات التي تنتظر موافقة CS أو التصميم' : 'Pending Approvals Queue'}
                    </span>
                    <button
                      onClick={() => {
                        setOrders((prev) =>
                          prev.map((o) => ({ ...o, csRevised: true, artwork: true, mrp: true }))
                        );
                        showToast(isRtl ? 'تم اعتماد جميع الأوردرات بنجاح!' : 'All pending orders approved!');
                      }}
                      className="text-[10px] bg-emerald-600 hover:bg-emerald-500 text-white font-black px-2.5 py-1 rounded-lg cursor-pointer"
                    >
                      {isRtl ? 'اعتماد الكل دفعة واحدة' : 'Approve All Batch'}
                    </button>
                  </div>

                  {orders
                    .filter((o) => !o.csRevised || !o.artwork || !o.mrp)
                    .slice(0, 8)
                    .map((ord) => (
                      <div
                        key={ord.id}
                        className="p-3 bg-slate-900 rounded-xl border border-slate-800 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-emerald-400 text-xs">#{ord.id}</span>
                            <span className="text-xs font-bold text-white truncate max-w-[140px]">
                              {ord.brand || ord.client}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400">{ord.bagDescription}</p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {!ord.csRevised && (
                            <button
                              onClick={() => handleFastApprove(ord.id, 'cs')}
                              className="px-2 py-1 bg-amber-600 hover:bg-amber-500 text-slate-950 font-black text-[10px] rounded cursor-pointer"
                            >
                              CS
                            </button>
                          )}
                          {!ord.artwork && (
                            <button
                              onClick={() => handleFastApprove(ord.id, 'artwork')}
                              className="px-2 py-1 bg-blue-600 hover:bg-blue-500 text-white font-black text-[10px] rounded cursor-pointer"
                            >
                              Art
                            </button>
                          )}
                          {!ord.mrp && (
                            <button
                              onClick={() => handleFastApprove(ord.id, 'mrp')}
                              className="px-2 py-1 bg-purple-600 hover:bg-purple-500 text-white font-black text-[10px] rounded cursor-pointer"
                            >
                              MRP
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* TAB 4: COMPLAINTS & TICKETS */}
            {activeTab === 'complaints' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-white">
                    {isRtl ? 'سجل شكاوى وتذاكر العملاء النشطة' : 'Customer Complaints Log'}
                  </span>
                  <span className="text-[10px] bg-slate-800 text-slate-300 font-bold px-2 py-0.5 rounded-full">
                    {complaints.length} Tickets
                  </span>
                </div>

                <div className="space-y-2.5">
                  {complaints.map((c) => (
                    <div
                      key={c.id}
                      className="p-3.5 bg-slate-900 rounded-xl border border-slate-800 hover:border-amber-500/40 transition-all space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-amber-400 text-xs">{c.ticketNumber}</span>
                          <span
                            className={`text-[9px] font-black px-2 py-0.2 rounded-full uppercase ${
                              c.severity === 'High' || c.severity === 'Critical'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            }`}
                          >
                            {c.severity}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400">{c.reportedDate}</span>
                      </div>

                      <div>
                        <span className="text-xs font-bold text-white block">{c.clientName}</span>
                        <span className="text-[10px] text-slate-400 font-mono">Job Reference #{c.orderId}</span>
                      </div>

                      <p className="text-[11px] text-slate-300 bg-slate-950 p-2 rounded-lg border border-slate-800/80">
                        {c.description}
                      </p>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[10px] text-emerald-400 font-bold">
                          Status: {c.status}
                        </span>

                        <div className="flex items-center gap-1.5">
                          <a
                            href={`https://wa.me/${c.contactPhone.replace(/\+/g, '')}?text=${encodeURIComponent(
                              `مرحباً بكم، بخصوص تذكرة الشكوى رقم ${c.ticketNumber} في مصنع باك تك للأكياس الورقية، نود إعلامكم بأن الموضوع قيد المتابعة مع الإدارة الفنية.`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[10px] font-bold cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </a>

                          {c.status !== 'Resolved' && (
                            <button
                              onClick={() => {
                                setComplaints((prev) =>
                                  prev.map((item) => (item.id === c.id ? { ...item, status: 'Resolved' } : item))
                                );
                                showToast(isRtl ? `تم إغلاق وحل التذكرة ${c.ticketNumber}` : `Ticket ${c.ticketNumber} marked resolved`);
                              }}
                              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[10px] font-bold cursor-pointer"
                            >
                              {isRtl ? 'إغلاق' : 'Resolve'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 5: CLIENTS DIRECTORY */}
            {activeTab === 'clients' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-white">
                    {isRtl ? 'دليل عملاء الأكياس الورقية' : 'Packaging Clients Master List'}
                  </span>
                  <span className="text-[10px] bg-slate-800 text-slate-300 font-bold px-2 py-0.5 rounded-full">
                    {clients.length} Clients
                  </span>
                </div>

                <div className="space-y-2.5">
                  {clients.map((c) => (
                    <div
                      key={c.id}
                      className="p-3.5 bg-slate-900 rounded-xl border border-slate-800 hover:border-emerald-500/40 transition-all space-y-2"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="font-extrabold text-white text-xs sm:text-sm block">{c.name}</span>
                          <span className="text-[11px] text-slate-400 font-medium">{c.arabicName}</span>
                        </div>
                        <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-500/30 font-mono font-bold px-2 py-0.5 rounded-full">
                          {c.totalOrders} Orders
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-400 space-y-0.5">
                        <p>{c.contactPerson}</p>
                        <p>{c.city} · {c.address}</p>
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                        <span className="text-[10px] text-slate-400 font-bold">
                          Credit Limit: <span className="text-emerald-400 font-mono">{c.creditLimit}</span>
                        </span>

                        <div className="flex items-center gap-1.5">
                          <a
                            href={`tel:${c.phone}`}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                            title="Call client"
                          >
                            <Phone className="w-3.5 h-3.5" />
                          </a>
                          <a
                            href={`https://wa.me/${c.phone.replace(/\+/g, '')}?text=${encodeURIComponent(
                              `تحياتنا من إدارة خدمة العملاء بشركة باك تك لصناعة الأكياس الورقية.`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold rounded-lg"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 6: APPSHEET SETUP KIT */}
            {activeTab === 'appsheet_kit' && (
              <AppSheetKitTab
                orders={orders}
                clients={clients}
                complaints={complaints}
                lang={lang}
              />
            )}
          </div>

          {/* AppSheet Mobile Bottom Navigation Bar */}
          <nav className="bg-[#0B1120] border-t border-slate-800 px-2 py-2 flex items-center justify-around shrink-0 select-none">
            <button
              onClick={() => setActiveTab('orders')}
              className={`flex flex-col items-center gap-1 px-2.5 py-1 rounded-xl transition-all cursor-pointer ${
                activeTab === 'orders' ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="text-[10px]">{isRtl ? 'الأوردرات' : 'Orders'}</span>
            </button>

            <button
              onClick={() => setActiveTab('form')}
              className={`flex flex-col items-center gap-1 px-2.5 py-1 rounded-xl transition-all cursor-pointer ${
                activeTab === 'form' ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center -mt-1 shadow-sm shadow-emerald-500/50">
                <Plus className="w-3.5 h-3.5" />
              </div>
              <span className="text-[10px]">{isRtl ? 'إضافة أوردر' : 'New Order'}</span>
            </button>

            <button
              onClick={() => setActiveTab('approvals')}
              className={`flex flex-col items-center gap-1 px-2.5 py-1 rounded-xl transition-all cursor-pointer relative ${
                activeTab === 'approvals' ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span className="text-[10px]">{isRtl ? 'الموافقات' : 'Approvals'}</span>
              {orders.filter((o) => !o.csRevised || !o.artwork || !o.mrp).length > 0 && (
                <span className="absolute top-0 right-1 w-2 h-2 rounded-full bg-amber-500" />
              )}
            </button>

            <button
              onClick={() => setActiveTab('complaints')}
              className={`flex flex-col items-center gap-1 px-2.5 py-1 rounded-xl transition-all cursor-pointer relative ${
                activeTab === 'complaints' ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span className="text-[10px]">{isRtl ? 'الشكاوى' : 'Tickets'}</span>
            </button>

            <button
              onClick={() => setActiveTab('clients')}
              className={`flex flex-col items-center gap-1 px-2.5 py-1 rounded-xl transition-all cursor-pointer ${
                activeTab === 'clients' ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Users className="w-4 h-4" />
              <span className="text-[10px]">{isRtl ? 'العملاء' : 'Clients'}</span>
            </button>

            <button
              onClick={() => setActiveTab('appsheet_kit')}
              className={`flex flex-col items-center gap-1 px-2.5 py-1 rounded-xl transition-all cursor-pointer ${
                activeTab === 'appsheet_kit' ? 'text-teal-400 font-black' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-4 h-4 text-teal-400" />
              <span className="text-[10px]">{isRtl ? 'عدة أب شيت' : 'AppSheet Kit'}</span>
            </button>
          </nav>

          {/* iPhone Home Bar (in mobile) */}
          {device === 'mobile' && (
            <div className="bg-slate-950 py-1.5 flex items-center justify-center shrink-0">
              <div className="w-32 h-1 bg-slate-700 rounded-full" />
            </div>
          )}
        </div>
      </main>

      {/* Printable Job Ticket Modal */}
      {isJobTicketOpen && selectedOrder && (
        <AppSheetJobTicketModal
          order={selectedOrder}
          onClose={() => {
            setIsJobTicketOpen(false);
            setSelectedOrder(null);
          }}
          onApproveCS={(id) => handleFastApprove(id, 'cs')}
          onApproveArtwork={(id) => handleFastApprove(id, 'artwork')}
          onApproveMRP={(id) => handleFastApprove(id, 'mrp')}
          lang={lang}
        />
      )}

      {/* WhatsApp Quick Message Modal */}
      {whatsAppModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-emerald-400" />
                <h3 className="font-extrabold text-sm text-white">
                  {isRtl ? 'إرسال تأكيد الأوردر عبر واتساب' : 'Send WhatsApp Confirmation'}
                </h3>
              </div>
              <button
                onClick={() => setWhatsAppModalOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <span className="text-slate-400 block font-bold">
                {isRtl ? 'نص الرسالة الجاهزة للعميل:' : 'Pre-composed Message:'}
              </span>
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-slate-300 font-sans leading-relaxed text-xs">
                {`أهلاً بحضرتك، من مصنع باك تك لصناعة الأكياس الورقية 📦
نود تأكيد استلام ومراجعة أمر التشغيل رقم #${whatsAppModalOrder.id}
المواصفة: ${whatsAppModalOrder.bagDescription || 'أكياس ورقية فاخرة'}
الكمية: ${(whatsAppModalOrder.bagsQuantity || whatsAppModalOrder.orderQty || 0).toLocaleString()} كيس
السلندر المحسوب: ${whatsAppModalOrder.cylinder || 25} سم
حالة الاعتماد: ${whatsAppModalOrder.csRevised && whatsAppModalOrder.artwork ? 'معتمد وجاري التجهيز' : 'قيد المراجعة الفنية'}
شكراً لثقتكم بنا.`}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setWhatsAppModalOrder(null)}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
              >
                {isRtl ? 'إلغاء' : 'Cancel'}
              </button>

              <a
                href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                  `أهلاً بحضرتك، من مصنع باك تك لصناعة الأكياس الورقية 📦\nنود تأكيد استلام ومراجعة أمر التشغيل رقم #${whatsAppModalOrder.id}\nالمواصفة: ${whatsAppModalOrder.bagDescription || 'أكياس ورقية'}\nالكمية: ${(whatsAppModalOrder.bagsQuantity || whatsAppModalOrder.orderQty || 0).toLocaleString()} كيس\nالسلندر المحسوب: ${whatsAppModalOrder.cylinder || 25} سم\nحالة الاعتماد: ${whatsAppModalOrder.csRevised && whatsAppModalOrder.artwork ? 'معتمد وجاري التجهيز' : 'قيد المراجعة الفنية'}`
                )}`}
                target="_blank"
                rel="noreferrer"
                onClick={() => setWhatsAppModalOrder(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black cursor-pointer shadow-md shadow-emerald-600/30"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isRtl ? 'فتح واتساب وإرسال' : 'Open WhatsApp & Send'}</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* New Complaint Modal */}
      {isNewComplaintOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
                <h3 className="font-extrabold text-sm text-white">
                  {isRtl ? 'تسجيل تذكرة شكوى / استفسار عميل' : 'Log CS Ticket / Complaint'}
                </h3>
              </div>
              <button
                onClick={() => setIsNewComplaintOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveComplaint} className="space-y-3 text-xs">
              <div>
                <label className="text-[11px] text-slate-400 block font-bold mb-1">
                  {isRtl ? 'اسم العميل' : 'Customer'}
                </label>
                <select
                  value={complaintForm.clientName}
                  onChange={(e) => setComplaintForm({ ...complaintForm, clientName: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-400 block font-bold mb-1">
                    {isRtl ? 'رقم الأوردر' : 'Order ID'}
                  </label>
                  <input
                    type="text"
                    value={complaintForm.orderId}
                    onChange={(e) => setComplaintForm({ ...complaintForm, orderId: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                    placeholder="261249"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block font-bold mb-1">
                    {isRtl ? 'درجة الأهمية' : 'Severity'}
                  </label>
                  <select
                    value={complaintForm.severity}
                    onChange={(e) => setComplaintForm({ ...complaintForm, severity: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] text-slate-400 block font-bold mb-1">
                  {isRtl ? 'نوع المشكلة' : 'Issue Category'}
                </label>
                <select
                  value={complaintForm.category}
                  onChange={(e) => setComplaintForm({ ...complaintForm, category: e.target.value as any })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                >
                  <option value="Printing Shade / Color">Printing Shade / Color</option>
                  <option value="Dimension Discrepancy">Dimension Discrepancy</option>
                  <option value="Handle Tearing / Weak Glue">Handle Tearing / Weak Glue</option>
                  <option value="Delivery Delay">Delivery Delay</option>
                  <option value="Carton / Pallet Damage">Carton / Pallet Damage</option>
                  <option value="Paper Quality / GSM">Paper Quality / GSM</option>
                  <option value="General Inquiry">General Inquiry</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] text-slate-400 block font-bold mb-1">
                  {isRtl ? 'تفاصيل الشكوى' : 'Description'}
                </label>
                <textarea
                  value={complaintForm.description}
                  onChange={(e) => setComplaintForm({ ...complaintForm, description: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white h-20"
                  placeholder={isRtl ? 'اكتب ملاحظات العميل بالتفصيل...' : 'Write customer complaint details...'}
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewComplaintOpen(false)}
                  className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black cursor-pointer shadow-md"
                >
                  {isRtl ? 'حفظ التذكرة' : 'Save Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
