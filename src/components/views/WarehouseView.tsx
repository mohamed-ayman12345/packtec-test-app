import React, { useState } from 'react';
import {
  Warehouse,
  Package,
  Layers,
  ArrowUpDown,
  Search,
  Plus,
  Download,
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  MoveRight,
  TrendingDown,
  TrendingUp,
  FileSpreadsheet,
  Boxes,
  Truck,
  RotateCcw,
  Sparkles,
  QrCode,
  Tag,
  ShieldCheck,
  Percent,
} from 'lucide-react';
import { exportToCsv } from '../../utils/exportCsv';

// Types for Warehouse
export interface PaperReelStock {
  id: string; // Reel Barcode / Lot # e.g. "RL-26-8841"
  paperType: string; // e.g. "Virgin Kraft", "White Top Kraft", "Recycled Fluting"
  gsm: number;
  widthCm: number;
  weightKg: number;
  location: string; // e.g. "Bay A-04", "Rack B-12"
  status: 'In Stock' | 'Allocated' | 'Reserved' | 'Low Stock';
  supplier: string;
  receivedDate: string;
}

export interface FinishedGoodsPallet {
  id: string; // Pallet ID e.g. "PL-FG-9021"
  jobOrder: string; // e.g. "EX261938"
  customer: string;
  bagDescription: string;
  cartonCount: number;
  bagsPerCarton: number;
  totalBags: number;
  weightKg: number;
  location: string; // e.g. "FG Bay 2 - Slot D"
  status: 'Ready for Dispatch' | 'Staging' | 'Quality Inspection' | 'Export Clearance';
  deliveryDate: string;
}

export interface PackagingConsumable {
  id: string;
  name: string;
  category: 'Carton Boxes' | 'Twisted Cord' | 'Flat Handle Tape' | 'Flexo Ink' | 'Adhesive & Glue';
  currentStock: number;
  unit: string;
  minThreshold: number;
  location: string;
  reorderStatus: 'Sufficient' | 'Low Stock' | 'Critical Reorder';
}

// Initial Realistic Warehouse Inventory
const INITIAL_REELS: PaperReelStock[] = [
  {
    id: 'RL-26-8841',
    paperType: 'Virgin Natural Kraft',
    gsm: 90,
    widthCm: 102,
    weightKg: 1420,
    location: 'Zone A - Reel Bay 01',
    status: 'In Stock',
    supplier: 'BillerudKorsnäs',
    receivedDate: '2026-10-24',
  },
  {
    id: 'RL-26-8842',
    paperType: 'Virgin Natural Kraft',
    gsm: 100,
    widthCm: 110,
    weightKg: 1650,
    location: 'Zone A - Reel Bay 02',
    status: 'Allocated',
    supplier: 'Mondi Group',
    receivedDate: '2026-10-25',
  },
  {
    id: 'RL-26-8843',
    paperType: 'White Top Kraft (WTK)',
    gsm: 80,
    widthCm: 95,
    weightKg: 1280,
    location: 'Zone B - Reel Bay 04',
    status: 'In Stock',
    supplier: 'Smurfit Kappa',
    receivedDate: '2026-10-26',
  },
  {
    id: 'RL-26-8844',
    paperType: 'Bleached White Kraft',
    gsm: 70,
    widthCm: 85,
    weightKg: 980,
    location: 'Zone B - Reel Bay 06',
    status: 'Low Stock',
    supplier: 'Stora Enso',
    receivedDate: '2026-10-20',
  },
  {
    id: 'RL-26-8845',
    paperType: 'Recycled Brown Sack Kraft',
    gsm: 120,
    widthCm: 120,
    weightKg: 1950,
    location: 'Zone C - Heavy Bay 01',
    status: 'In Stock',
    supplier: 'National Paper Co.',
    receivedDate: '2026-10-27',
  },
  {
    id: 'RL-26-8846',
    paperType: 'Virgin Natural Kraft',
    gsm: 90,
    widthCm: 102,
    weightKg: 1390,
    location: 'Zone A - Reel Bay 03',
    status: 'In Stock',
    supplier: 'BillerudKorsnäs',
    receivedDate: '2026-10-28',
  },
];

const INITIAL_FINISHED_GOODS: FinishedGoodsPallet[] = [
  {
    id: 'PL-FG-9021',
    jobOrder: 'EX261938',
    customer: 'Bags ie (UK)',
    bagDescription: 'Twist Bag, TOKYO ASIAN FUSION, 26*12*31',
    cartonCount: 50,
    bagsPerCarton: 250,
    totalBags: 12500,
    weightKg: 625,
    location: 'FG-Export-01',
    status: 'Ready for Dispatch',
    deliveryDate: '2026-11-04',
  },
  {
    id: 'PL-FG-9022',
    jobOrder: 'EX261939',
    customer: 'Bags ie (UK)',
    bagDescription: 'Twist Bag, TOKYO ASIAN FUSION, 32*17*33.5',
    cartonCount: 40,
    bagsPerCarton: 200,
    totalBags: 8000,
    weightKg: 580,
    location: 'FG-Export-02',
    status: 'Export Clearance',
    deliveryDate: '2026-11-05',
  },
  {
    id: 'PL-FG-9023',
    jobOrder: '261208',
    customer: 'انكون هوسبيتاليتي Gernel - تصنيع',
    bagDescription: 'Flat Bag, Gernel Christmas, 32*17*33.5',
    cartonCount: 65,
    bagsPerCarton: 300,
    totalBags: 19500,
    weightKg: 780,
    location: 'FG-Domestic-04',
    status: 'Ready for Dispatch',
    deliveryDate: '2026-11-02',
  },
  {
    id: 'PL-FG-9024',
    jobOrder: '261237',
    customer: 'ترايف لاداره المطاعم',
    bagDescription: 'Flat Bag, LTL brown2026, 28*16*29',
    cartonCount: 45,
    bagsPerCarton: 250,
    totalBags: 11250,
    weightKg: 495,
    location: 'FG-Domestic-02',
    status: 'Staging',
    deliveryDate: '2026-11-03',
  },
  {
    id: 'PL-FG-9025',
    jobOrder: '261238',
    customer: 'العالمية لمهمات المكاتب',
    bagDescription: 'Thermal Sacks, Plain White, 7.9*80',
    cartonCount: 30,
    bagsPerCarton: 500,
    totalBags: 15000,
    weightKg: 420,
    location: 'FG-Domestic-06',
    status: 'Quality Inspection',
    deliveryDate: '2026-11-06',
  },
];

const INITIAL_CONSUMABLES: PackagingConsumable[] = [
  {
    id: 'CS-01',
    name: 'Corrugated Export Cartons (500x350x400)',
    category: 'Carton Boxes',
    currentStock: 4850,
    unit: 'Boxes',
    minThreshold: 1500,
    location: 'Aisle C-Carton Racks',
    reorderStatus: 'Sufficient',
  },
  {
    id: 'CS-02',
    name: 'Natural Twisted Paper Cord (Brown 4mm)',
    category: 'Twisted Cord',
    currentStock: 240,
    unit: 'Spools (500m)',
    minThreshold: 80,
    location: 'Aisle H-Handle Station',
    reorderStatus: 'Sufficient',
  },
  {
    id: 'CS-03',
    name: 'Bleached White Twisted Paper Cord (White 4mm)',
    category: 'Twisted Cord',
    currentStock: 65,
    unit: 'Spools (500m)',
    minThreshold: 75,
    location: 'Aisle H-Handle Station',
    reorderStatus: 'Low Stock',
  },
  {
    id: 'CS-04',
    name: 'Flat Handle Kraft Patch Tape (Brown)',
    category: 'Flat Handle Tape',
    currentStock: 180,
    unit: 'Rolls',
    minThreshold: 50,
    location: 'Aisle H-Handle Station',
    reorderStatus: 'Sufficient',
  },
  {
    id: 'CS-05',
    name: 'Water-Based Flexo Ink (Forest Green Pantone 369U)',
    category: 'Flexo Ink',
    currentStock: 420,
    unit: 'Kg',
    minThreshold: 150,
    location: 'Zone I-Ink Vault',
    reorderStatus: 'Sufficient',
  },
  {
    id: 'CS-06',
    name: 'High-Tack Starch Adhesive (Corn Dextrin)',
    category: 'Adhesive & Glue',
    currentStock: 1200,
    unit: 'Kg',
    minThreshold: 1400,
    location: 'Zone G-Glue Tanks',
    reorderStatus: 'Critical Reorder',
  },
];

interface WarehouseViewProps {
  searchQuery: string;
}

export const WarehouseView: React.FC<WarehouseViewProps> = ({ searchQuery }) => {
  const [activeSection, setActiveSection] = useState<'reels' | 'finishedGoods' | 'consumables' | 'locations'>('reels');
  const [reels, setReels] = useState<PaperReelStock[]>(INITIAL_REELS);
  const [finishedGoods, setFinishedGoods] = useState<FinishedGoodsPallet[]>(INITIAL_FINISHED_GOODS);
  const [consumables, setConsumables] = useState<PackagingConsumable[]>(INITIAL_CONSUMABLES);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modal for New Inbound Stock
  const [isAddReelModalOpen, setIsAddReelModalOpen] = useState(false);
  const [newReelPaperType, setNewReelPaperType] = useState('Virgin Natural Kraft');
  const [newReelGsm, setNewReelGsm] = useState('90');
  const [newReelWidth, setNewReelWidth] = useState('102');
  const [newReelWeight, setNewReelWeight] = useState('1450');
  const [newReelLocation, setNewReelLocation] = useState('Zone A - Reel Bay 05');
  const [newReelSupplier, setNewReelSupplier] = useState('Mondi Group');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Add New Reel
  const handleAddReel = (e: React.FormEvent) => {
    e.preventDefault();
    const newReel: PaperReelStock = {
      id: `RL-26-${Math.floor(8850 + Math.random() * 500)}`,
      paperType: newReelPaperType,
      gsm: Number(newReelGsm) || 90,
      widthCm: Number(newReelWidth) || 102,
      weightKg: Number(newReelWeight) || 1400,
      location: newReelLocation,
      status: 'In Stock',
      supplier: newReelSupplier,
      receivedDate: new Date().toISOString().split('T')[0],
    };

    setReels((prev) => [newReel, ...prev]);
    setIsAddReelModalOpen(false);
    showToast(`Paper Reel [${newReel.id}] successfully checked into inventory!`);
  };

  // Quick dispatch pallet
  const handleDispatchPallet = (id: string) => {
    setFinishedGoods((prev) =>
      prev.map((fg) =>
        fg.id === id ? { ...fg, status: 'Ready for Dispatch' } : fg
      )
    );
    showToast(`Pallet ${id} status updated to Ready for Dispatch`);
  };

  // Reorder Consumable
  const handleReorderConsumable = (id: string, name: string) => {
    setConsumables((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, currentStock: c.currentStock + 500, reorderStatus: 'Sufficient' } : c
      )
    );
    showToast(`Purchase order requisition generated for [${name}] (+500 Units)`);
  };

  // Export Data
  const handleExport = () => {
    if (activeSection === 'reels') {
      const data = reels.map((r) => ({
        'Reel ID': r.id,
        'Paper Grade': r.paperType,
        'GSM': r.gsm,
        'Width (cm)': r.widthCm,
        'Weight (kg)': r.weightKg,
        'Location': r.location,
        'Status': r.status,
        'Supplier': r.supplier,
        'Date In': r.receivedDate,
      }));
      exportToCsv('packtec_paper_reels_inventory', data);
    } else if (activeSection === 'finishedGoods') {
      const data = finishedGoods.map((fg) => ({
        'Pallet ID': fg.id,
        'Job Order': fg.jobOrder,
        'Customer': fg.customer,
        'Description': fg.bagDescription,
        'Cartons': fg.cartonCount,
        'Total Bags': fg.totalBags,
        'Weight (kg)': fg.weightKg,
        'Warehouse Location': fg.location,
        'Status': fg.status,
        'Delivery Date': fg.deliveryDate,
      }));
      exportToCsv('packtec_finished_goods_inventory', data);
    } else {
      const data = consumables.map((c) => ({
        'Item Code': c.id,
        'Item Name': c.name,
        'Category': c.category,
        'Current Stock': c.currentStock,
        'Unit': c.unit,
        'Min Safe Stock': c.minThreshold,
        'Location': c.location,
        'Status': c.reorderStatus,
      }));
      exportToCsv('packtec_warehouse_consumables', data);
    }
  };

  // Search filtering
  const filteredReels = reels.filter(
    (r) =>
      r.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.paperType.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.supplier.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredFinishedGoods = finishedGoods.filter(
    (fg) =>
      fg.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      fg.jobOrder.toLowerCase().includes(searchQuery.toLowerCase()) ||
      fg.customer.toLowerCase().includes(searchQuery.toLowerCase()) ||
      fg.bagDescription.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredConsumables = consumables.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.location.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Aggregate Metrics
  const totalReelTons = Math.round(reels.reduce((acc, r) => acc + r.weightKg, 0) / 100) / 10;
  const totalFgBags = finishedGoods.reduce((acc, f) => acc + f.totalBags, 0);
  const totalFgPallets = finishedGoods.length;
  const lowStockAlerts =
    reels.filter((r) => r.status === 'Low Stock').length +
    consumables.filter((c) => c.reorderStatus !== 'Sufficient').length;

  return (
    <div className="space-y-6 antialiased text-slate-800">
      {/* Top Banner & Quick Controls */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 p-5 sm:p-7 rounded-3xl text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-5 relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-radial from-emerald-500/10 to-transparent pointer-events-none" />

        <div className="relative z-10 space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-500/30">
            <Warehouse className="w-3.5 h-3.5" />
            <span>Pack-tec Smart Warehouse &amp; Inventory Management</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            مستودعات المواد الخام والمنتجات تامة الصنع
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl font-normal">
            إدارة رولات الورق الخام، باليتات الأكياس تامة الصنع المجهزة للتصدير، ومستلزمات الإنتاج من الكراتين وخيوط المقابض واللصق الفليكسو.
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => setIsAddReelModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-emerald-500/30 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>استلام رول جديد (Inbound Reel)</span>
          </button>

          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white/10 hover:bg-white/20 active:scale-[0.98] text-white font-bold rounded-xl text-xs border border-white/20 transition-all cursor-pointer backdrop-blur-xs"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>تصدير إكسيل (Excel)</span>
          </button>
        </div>
      </div>

      {/* 4 Summary Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>مخزون رولات الورق</span>
            <Layers className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black font-mono text-slate-900">
              {totalReelTons} <span className="text-sm font-sans font-bold text-slate-500">Tons</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {reels.length} Active Paper Reels in Bay
            </div>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>باليتات تامة الصنع (FG)</span>
            <Boxes className="w-4 h-4 text-blue-600" />
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black font-mono text-blue-600">
              {totalFgPallets} <span className="text-sm font-sans font-bold text-slate-500">Pallets</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {totalFgBags.toLocaleString()} Bags ready for shipping
            </div>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>تنبيهات نواقص المخزون</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black font-mono text-amber-600">
              {lowStockAlerts} <span className="text-sm font-sans font-bold text-slate-500">Alerts</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Reorder thresholds triggered
            </div>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
            <span>كفاءة التسكين والمساحة</span>
            <Percent className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black font-mono text-teal-600">
              88.4%
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Warehouse Space Capacity Utilized
            </div>
          </div>
        </div>
      </div>

      {/* Main Tab Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveSection('reels')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSection === 'reels'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 font-extrabold'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>رولات الورق الخام ({reels.length})</span>
          </button>

          <button
            onClick={() => setActiveSection('finishedGoods')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSection === 'finishedGoods'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-extrabold'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <Boxes className="w-4 h-4" />
            <span>الأكياس تامة الصنع ({finishedGoods.length})</span>
          </button>

          <button
            onClick={() => setActiveSection('consumables')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              activeSection === 'consumables'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30 font-extrabold'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>الكراتين والمستلزمات ({consumables.length})</span>
          </button>
        </div>

        <div className="text-xs text-slate-400 font-medium">
          Real-time barcode sync active
        </div>
      </div>

      {/* SECTION 1: Paper Reels Inventory */}
      {activeSection === 'reels' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                مخزون رولات الورق الخام (Paper Reels Inventory)
              </h2>
              <p className="text-xs text-slate-400">
                متابعة أوزان الرولات بالمستودع وعرض الباركود والمورد ومكان التخزين
              </p>
            </div>
            <div className="text-xs text-slate-500 font-mono">
              Showing {filteredReels.length} Reels
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Reel Barcode</th>
                  <th className="py-3 px-4">Paper Grade</th>
                  <th className="py-3 px-4 text-center">GSM</th>
                  <th className="py-3 px-4 text-center">Width (cm)</th>
                  <th className="py-3 px-4 text-right">Net Weight</th>
                  <th className="py-3 px-4">Warehouse Bay</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReels.map((reel) => (
                  <tr key={reel.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-mono font-bold text-emerald-700 flex items-center gap-1.5">
                        <QrCode className="w-3.5 h-3.5 text-slate-400" />
                        <span>{reel.id}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono">
                        In: {reel.receivedDate}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {reel.paperType}
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono font-bold text-slate-700">
                      {reel.gsm} GSM
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono font-bold text-slate-700">
                      {reel.widthCm} cm
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-black text-slate-900 text-sm">
                      {reel.weightKg.toLocaleString()} <span className="text-xs font-sans text-slate-500">kg</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 text-slate-700 font-semibold">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{reel.location}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 font-medium">
                      {reel.supplier}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          reel.status === 'In Stock'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : reel.status === 'Allocated'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            reel.status === 'In Stock'
                              ? 'bg-emerald-500'
                              : reel.status === 'Allocated'
                              ? 'bg-blue-500'
                              : 'bg-amber-500'
                          }`}
                        />
                        <span>{reel.status}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: Finished Goods Pallets */}
      {activeSection === 'finishedGoods' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                مستودع البضائع الجاهزة والشحن (Finished Goods Warehouse)
              </h2>
              <p className="text-xs text-slate-400">
                باليتات الأكياس تامة الصنع المجهزة للتسليم المحلي والتصدير بالحاويات
              </p>
            </div>
            <div className="text-xs text-slate-500 font-mono">
              Showing {filteredFinishedGoods.length} Pallets
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Pallet ID</th>
                  <th className="py-3 px-4">Job Order &amp; Client</th>
                  <th className="py-3 px-4">Bag Description</th>
                  <th className="py-3 px-4 text-center">Cartons</th>
                  <th className="py-3 px-4 text-right">Total Bags</th>
                  <th className="py-3 px-4 text-right">Weight</th>
                  <th className="py-3 px-4">Staging Slot</th>
                  <th className="py-3 px-4 text-center">Dispatch Status</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFinishedGoods.map((fg) => (
                  <tr key={fg.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-blue-600">
                      {fg.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-mono font-bold text-slate-900">{fg.jobOrder}</div>
                      <div className="text-[11px] text-slate-500">{fg.customer}</div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-800 font-medium max-w-xs truncate">
                      {fg.bagDescription}
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono font-bold text-slate-700">
                      {fg.cartonCount} Ctn
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-black text-blue-600 text-sm">
                      {fg.totalBags.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-800">
                      {fg.weightKg} kg
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-700">
                      <div className="flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-blue-500" />
                        <span>{fg.location}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          fg.status === 'Ready for Dispatch'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : fg.status === 'Export Clearance'
                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {fg.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      {fg.status !== 'Ready for Dispatch' ? (
                        <button
                          onClick={() => handleDispatchPallet(fg.id)}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold border border-emerald-200 rounded-lg text-[10px] transition-colors cursor-pointer"
                        >
                          Approve Dispatch
                        </button>
                      ) : (
                        <span className="text-emerald-600 font-bold text-[10px] flex items-center justify-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approved</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 3: Packaging Consumables */}
      {activeSection === 'consumables' && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                مستلزمات التعبئة والتصنيع (Consumables &amp; Supplies)
              </h2>
              <p className="text-xs text-slate-400">
                مخزون الكراتين، خيوط المقابض اليدوية، أحبار الفليكسو، ولصق الماكينات
              </p>
            </div>
            <div className="text-xs text-slate-500 font-mono">
              Showing {filteredConsumables.length} Items
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Item Code</th>
                  <th className="py-3 px-4">Item Name</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Current Stock</th>
                  <th className="py-3 px-4 text-right">Safe Min Stock</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredConsumables.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-purple-600">
                      {c.id}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {c.name}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 font-medium">
                      {c.category}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-black text-slate-900 text-sm">
                      {c.currentStock.toLocaleString()} <span className="text-[10px] font-sans text-slate-500">{c.unit}</span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-slate-500 font-semibold">
                      {c.minThreshold.toLocaleString()} {c.unit}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 font-medium">
                      {c.location}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          c.reorderStatus === 'Sufficient'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : c.reorderStatus === 'Low Stock'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {c.reorderStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      {c.reorderStatus !== 'Sufficient' ? (
                        <button
                          onClick={() => handleReorderConsumable(c.id, c.name)}
                          className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold border border-amber-200 rounded-lg text-[10px] transition-colors cursor-pointer"
                        >
                          Reorder Now
                        </button>
                      ) : (
                        <span className="text-slate-400 text-[10px]">Optimal</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: Inbound New Reel */}
      {isAddReelModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    تسجيل استلام رول ورق جديد (Inbound Paper Reel)
                  </h3>
                  <p className="text-xs text-slate-400">إدخال بيانات الباركود والوزن بالمستودع</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddReelModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-xs px-2 py-1 rounded-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddReel} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Paper Grade / نوع الورق
                </label>
                <select
                  value={newReelPaperType}
                  onChange={(e) => setNewReelPaperType(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                >
                  <option value="Virgin Natural Kraft">Virgin Natural Kraft</option>
                  <option value="White Top Kraft (WTK)">White Top Kraft (WTK)</option>
                  <option value="Bleached White Kraft">Bleached White Kraft</option>
                  <option value="Recycled Brown Sack Kraft">Recycled Brown Sack Kraft</option>
                  <option value="Semi-Chemical Fluting">Semi-Chemical Fluting</option>
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    GSM (جرام)
                  </label>
                  <input
                    type="number"
                    value={newReelGsm}
                    onChange={(e) => setNewReelGsm(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Width (العرض سم)
                  </label>
                  <input
                    type="number"
                    value={newReelWidth}
                    onChange={(e) => setNewReelWidth(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Net Weight (كجم)
                  </label>
                  <input
                    type="number"
                    value={newReelWeight}
                    onChange={(e) => setNewReelWeight(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Warehouse Bay Location (مكان التخزين)
                </label>
                <input
                  type="text"
                  value={newReelLocation}
                  onChange={(e) => setNewReelLocation(e.target.value)}
                  placeholder="e.g. Zone A - Reel Bay 05"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Paper Mill Supplier (المورد)
                </label>
                <input
                  type="text"
                  value={newReelSupplier}
                  onChange={(e) => setNewReelSupplier(e.target.value)}
                  placeholder="e.g. Mondi, BillerudKorsnäs, Smurfit Kappa"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  required
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddReelModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md cursor-pointer"
                >
                  حفظ واستخراج باركود
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl text-xs font-medium shadow-2xl flex items-center gap-2 animate-in slide-in-from-bottom-3 duration-200 border border-slate-700">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
