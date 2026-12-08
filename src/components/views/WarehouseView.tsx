import React, { useState } from 'react';
import {
  Warehouse,
  Package,
  Layers,
  Plus,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  FileSpreadsheet,
  Boxes,
  QrCode,
  Percent,
} from 'lucide-react';
import { exportToCsv } from '../../utils/exportCsv';
import {
  useErpData,
  PaperReelStock,
  FinishedGoodsPallet,
  PackagingConsumable,
} from '../../contexts/ErpDataContext';

interface WarehouseViewProps {
  searchQuery: string;
  onOpenFullWms?: () => void;
}

export const WarehouseView: React.FC<WarehouseViewProps> = ({ searchQuery, onOpenFullWms }) => {
  const {
    warehouseReels: reels,
    finishedGoods,
    warehouseConsumables: consumables,
    warehouses: wmsWarehouses,
    warehouseItems: wmsItems,
    inventoryBalances: wmsBalances,
    paperReels: wmsReels,
    createReel,
    createFinishedPallet,
    updateFinishedPallet,
    createConsumable,
    updateConsumable,
  } = useErpData();

  const [activeSection, setActiveSection] = useState<'reels' | 'finishedGoods' | 'consumables'>('reels');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modal for Inbound Reel
  const [isAddReelModalOpen, setIsAddReelModalOpen] = useState(false);
  const [newReelPaperType, setNewReelPaperType] = useState('Virgin Natural Kraft');
  const [newReelGsm, setNewReelGsm] = useState('90');
  const [newReelWidth, setNewReelWidth] = useState('102');
  const [newReelWeight, setNewReelWeight] = useState('1450');
  const [newReelLocation, setNewReelLocation] = useState('Zone A - Reel Bay 01');
  const [newReelSupplier, setNewReelSupplier] = useState('');

  // Modal for Finished Goods Pallet
  const [isAddPalletModalOpen, setIsAddPalletModalOpen] = useState(false);
  const [newPalletJob, setNewPalletJob] = useState('');
  const [newPalletCustomer, setNewPalletCustomer] = useState('');
  const [newPalletDesc, setNewPalletDesc] = useState('');
  const [newPalletCartons, setNewPalletCartons] = useState('40');
  const [newPalletBagsPerCarton, setNewPalletBagsPerCarton] = useState('250');
  const [newPalletWeight, setNewPalletWeight] = useState('500');
  const [newPalletLocation, setNewPalletLocation] = useState('FG-Bay-01');
  const [newPalletDate, setNewPalletDate] = useState(new Date().toISOString().split('T')[0]);

  // Modal for Consumable
  const [isAddConsumableModalOpen, setIsAddConsumableModalOpen] = useState(false);
  const [newConsName, setNewConsName] = useState('');
  const [newConsCategory, setNewConsCategory] =
    useState<PackagingConsumable['category']>('Carton Boxes');
  const [newConsStock, setNewConsStock] = useState('500');
  const [newConsUnit, setNewConsUnit] = useState('Boxes');
  const [newConsMin, setNewConsMin] = useState('100');
  const [newConsLocation, setNewConsLocation] = useState('Aisle C');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Add New Reel
  const handleAddReel = async (e: React.FormEvent) => {
    e.preventDefault();
    const newReel: PaperReelStock = {
      id: `RL-${Date.now().toString().slice(-6)}`,
      paperType: newReelPaperType,
      gsm: Number(newReelGsm) || 90,
      widthCm: Number(newReelWidth) || 100,
      weightKg: Number(newReelWeight) || 1000,
      location: newReelLocation.trim() || 'Zone A',
      status: 'In Stock',
      supplier: newReelSupplier.trim() || 'Supplier',
      receivedDate: new Date().toISOString().split('T')[0],
    };

    await createReel(newReel);
    setNewReelSupplier('');
    setIsAddReelModalOpen(false);
    showToast(`Paper Reel [${newReel.id}] checked into Firestore inventory.`);
  };

  // Add New Finished Goods Pallet
  const handleAddPallet = async (e: React.FormEvent) => {
    e.preventDefault();
    const cartons = Number(newPalletCartons) || 0;
    const bagsPer = Number(newPalletBagsPerCarton) || 0;
    const pallet: FinishedGoodsPallet = {
      id: `PL-FG-${Date.now().toString().slice(-6)}`,
      jobOrder: newPalletJob.trim() || 'JO-NEW',
      customer: newPalletCustomer.trim() || 'Client',
      bagDescription: newPalletDesc.trim() || 'Paper Bags',
      cartonCount: cartons,
      bagsPerCarton: bagsPer,
      totalBags: cartons * bagsPer,
      weightKg: Number(newPalletWeight) || 0,
      location: newPalletLocation.trim() || 'FG-Bay-01',
      status: 'Staging',
      deliveryDate: newPalletDate,
    };

    await createFinishedPallet(pallet);
    setNewPalletJob('');
    setNewPalletCustomer('');
    setNewPalletDesc('');
    setIsAddPalletModalOpen(false);
    showToast(`Pallet [${pallet.id}] added to Finished Goods.`);
  };

  // Add New Consumable
  const handleAddConsumable = async (e: React.FormEvent) => {
    e.preventDefault();
    const stock = Number(newConsStock) || 0;
    const min = Number(newConsMin) || 0;
    const item: PackagingConsumable = {
      id: `CS-${Date.now().toString().slice(-5)}`,
      name: newConsName.trim(),
      category: newConsCategory,
      currentStock: stock,
      unit: newConsUnit.trim() || 'Units',
      minThreshold: min,
      location: newConsLocation.trim() || 'Warehouse',
      reorderStatus:
        stock <= 0 ? 'Critical Reorder' : stock < min ? 'Low Stock' : 'Sufficient',
    };

    await createConsumable(item);
    setNewConsName('');
    setIsAddConsumableModalOpen(false);
    showToast(`Consumable [${item.name}] added to inventory.`);
  };

  // Quick dispatch pallet
  const handleDispatchPallet = async (fg: FinishedGoodsPallet) => {
    await updateFinishedPallet({ ...fg, status: 'Ready for Dispatch' });
    showToast(`Pallet ${fg.id} status updated to Ready for Dispatch`);
  };

  // Reorder Consumable
  const handleReorderConsumable = async (c: PackagingConsumable) => {
    const newStock = c.currentStock + 500;
    await updateConsumable({
      ...c,
      currentStock: newStock,
      reorderStatus: newStock >= c.minThreshold ? 'Sufficient' : 'Low Stock',
    });
    showToast(`Stock replenished for [${c.name}] (+500 ${c.unit})`);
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
  const totalTrackedItems = reels.length + finishedGoods.length + consumables.length;
  const healthyItems =
    reels.filter((r) => r.status !== 'Low Stock').length +
    finishedGoods.length +
    consumables.filter((c) => c.reorderStatus === 'Sufficient').length;
  const stockHealthPct =
    totalTrackedItems > 0 ? ((healthyItems / totalTrackedItems) * 100).toFixed(1) : '0.0';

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
          {onOpenFullWms && (
            <button
              type="button"
              onClick={onOpenFullWms}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-sky-500/30 transition-all cursor-pointer"
            >
              <Warehouse className="w-4 h-4" />
              <span>Open Full WMS Portal ({wmsWarehouses.length} WH · {wmsItems.length} SKUs)</span>
            </button>
          )}
          {activeSection === 'reels' && (
            <button
              onClick={() => setIsAddReelModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-emerald-500/30 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>استلام رول جديد (Inbound Reel)</span>
            </button>
          )}
          {activeSection === 'finishedGoods' && (
            <button
              onClick={() => setIsAddPalletModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-500 hover:bg-blue-400 active:scale-[0.98] text-white font-black rounded-xl text-xs shadow-lg shadow-blue-500/30 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة باليتة تامة الصنع</span>
            </button>
          )}
          {activeSection === 'consumables' && (
            <button
              onClick={() => setIsAddConsumableModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-purple-500 hover:bg-purple-400 active:scale-[0.98] text-white font-black rounded-xl text-xs shadow-lg shadow-purple-500/30 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة صنف مستلزمات</span>
            </button>
          )}

          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white/10 hover:bg-white/20 active:scale-[0.98] text-white font-bold rounded-xl text-xs border border-white/20 transition-all cursor-pointer backdrop-blur-xs"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>تصدير إكسيل (Excel)</span>
          </button>
        </div>
      </div>

      {/* Live Atomic WMS Overview Strip */}
      {wmsWarehouses.length > 0 || wmsBalances.length > 0 ? (
        <div className="bg-white rounded-2xl border border-sky-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div>
              <span className="text-slate-400 font-bold uppercase text-[10px] block">Active Warehouses</span>
              <span className="font-mono font-black text-slate-900 text-base">{wmsWarehouses.filter((w) => w.isActive).length}</span>
            </div>
            <div className="border-l border-slate-200 pl-4">
              <span className="text-slate-400 font-bold uppercase text-[10px] block">WMS Item Master</span>
              <span className="font-mono font-black text-slate-900 text-base">{wmsItems.length}</span>
            </div>
            <div className="border-l border-slate-200 pl-4">
              <span className="text-slate-400 font-bold uppercase text-[10px] block">Live On-Hand Units</span>
              <span className="font-mono font-black text-emerald-700 text-base">
                {wmsBalances.reduce((a, b) => a + (b.onHandQty || 0), 0).toLocaleString()}
              </span>
            </div>
            <div className="border-l border-slate-200 pl-4">
              <span className="text-slate-400 font-bold uppercase text-[10px] block">Reserved Units</span>
              <span className="font-mono font-black text-amber-700 text-base">
                {wmsBalances.reduce((a, b) => a + (b.reservedQty || 0), 0).toLocaleString()}
              </span>
            </div>
            <div className="border-l border-slate-200 pl-4">
              <span className="text-slate-400 font-bold uppercase text-[10px] block">Tracked Reels (WMS)</span>
              <span className="font-mono font-black text-blue-700 text-base">{wmsReels.length}</span>
            </div>
          </div>
          {onOpenFullWms && (
            <button
              type="button"
              onClick={onOpenFullWms}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              Manage Stock, GRN, Issues &amp; Ledger →
            </button>
          )}
        </div>
      ) : null}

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
            <span>جاهزية أرصدة المخزن</span>
            <Percent className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2">
            <div className="text-2xl sm:text-3xl font-black font-mono text-teal-600">
              {stockHealthPct}%
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {totalTrackedItems} Total Tracked Lots/Items
            </div>
          </div>
        </div>
      </div>

      {/* Main Tab Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div
          role="tablist"
          aria-label="Warehouse Sections"
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'reels'}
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
            type="button"
            role="tab"
            aria-selected={activeSection === 'finishedGoods'}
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
            type="button"
            role="tab"
            aria-selected={activeSection === 'consumables'}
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
          Live Firestore Warehouse Inventory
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
            {filteredReels.length === 0 ? (
              <div className="py-14 text-center text-slate-400 space-y-2">
                <Layers className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-semibold text-slate-600">لا توجد رولات ورق مسجلة حالياً</div>
                <button
                  onClick={() => setIsAddReelModalOpen(true)}
                  className="mt-1 inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>استلام أول رول ورق</span>
                </button>
              </div>
            ) : (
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
            )}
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
            {filteredFinishedGoods.length === 0 ? (
              <div className="py-14 text-center text-slate-400 space-y-2">
                <Boxes className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-semibold text-slate-600">لا توجد باليتات تامة الصنع مسجلة حالياً</div>
                <button
                  onClick={() => setIsAddPalletModalOpen(true)}
                  className="mt-1 inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة باليتة جاهزة</span>
                </button>
              </div>
            ) : (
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
                            onClick={() => handleDispatchPallet(fg)}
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
            )}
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
            {filteredConsumables.length === 0 ? (
              <div className="py-14 text-center text-slate-400 space-y-2">
                <Package className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-semibold text-slate-600">لا توجد مستلزمات أو كراتين مسجلة حالياً</div>
                <button
                  onClick={() => setIsAddConsumableModalOpen(true)}
                  className="mt-1 inline-flex items-center gap-1 px-3 py-1.5 bg-purple-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة صنف مستلزمات</span>
                </button>
              </div>
            ) : (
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
                            onClick={() => handleReorderConsumable(c)}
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
            )}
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
                className="text-slate-400 hover:text-slate-700 text-xs px-2 py-1 rounded-lg cursor-pointer"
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
                  <label className="block text-xs font-bold text-slate-700 mb-1">GSM (جرام)</label>
                  <input
                    type="number"
                    value={newReelGsm}
                    onChange={(e) => setNewReelGsm(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Width (العرض سم)</label>
                  <input
                    type="number"
                    value={newReelWidth}
                    onChange={(e) => setNewReelWidth(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Net Weight (كجم)</label>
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
                  placeholder="e.g. Zone A - Reel Bay 01"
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
                  placeholder="e.g. Mondi, Billerud, Stora Enso"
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
                  حفظ الرول
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: New Finished Goods Pallet */}
      {isAddPalletModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">تسجيل باليتة بضاعة تامة الصنع</h3>
              <button
                onClick={() => setIsAddPalletModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-xs px-2 py-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleAddPallet} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Job Order #</label>
                  <input
                    type="text"
                    value={newPalletJob}
                    onChange={(e) => setNewPalletJob(e.target.value)}
                    placeholder="e.g. 261250"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Customer</label>
                  <input
                    type="text"
                    value={newPalletCustomer}
                    onChange={(e) => setNewPalletCustomer(e.target.value)}
                    placeholder="Client Name"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Bag Description</label>
                <input
                  type="text"
                  value={newPalletDesc}
                  onChange={(e) => setNewPalletDesc(e.target.value)}
                  placeholder="e.g. Twist Bag 26*12*31"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  required
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Cartons</label>
                  <input
                    type="number"
                    value={newPalletCartons}
                    onChange={(e) => setNewPalletCartons(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Bags / Carton</label>
                  <input
                    type="number"
                    value={newPalletBagsPerCarton}
                    onChange={(e) => setNewPalletBagsPerCarton(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Weight (kg)</label>
                  <input
                    type="number"
                    value={newPalletWeight}
                    onChange={(e) => setNewPalletWeight(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Location</label>
                  <input
                    type="text"
                    value={newPalletLocation}
                    onChange={(e) => setNewPalletLocation(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Delivery Date</label>
                  <input
                    type="date"
                    value={newPalletDate}
                    onChange={(e) => setNewPalletDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    required
                  />
                </div>
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddPalletModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  حفظ الباليتة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: New Consumable */}
      {isAddConsumableModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">إضافة صنف مستلزمات تعبئة</h3>
              <button
                onClick={() => setIsAddConsumableModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-xs px-2 py-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleAddConsumable} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Item Name</label>
                <input
                  type="text"
                  value={newConsName}
                  onChange={(e) => setNewConsName(e.target.value)}
                  placeholder="e.g. Corrugated Export Cartons 500x400x350"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                  <select
                    value={newConsCategory}
                    onChange={(e) =>
                      setNewConsCategory(e.target.value as PackagingConsumable['category'])
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  >
                    <option value="Carton Boxes">Carton Boxes</option>
                    <option value="Twisted Cord">Twisted Cord</option>
                    <option value="Flat Handle Tape">Flat Handle Tape</option>
                    <option value="Flexo Ink">Flexo Ink</option>
                    <option value="Adhesive & Glue">Adhesive &amp; Glue</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Location</label>
                  <input
                    type="text"
                    value={newConsLocation}
                    onChange={(e) => setNewConsLocation(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Current Stock</label>
                  <input
                    type="number"
                    value={newConsStock}
                    onChange={(e) => setNewConsStock(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Min Threshold</label>
                  <input
                    type="number"
                    value={newConsMin}
                    onChange={(e) => setNewConsMin(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Unit</label>
                  <input
                    type="text"
                    value={newConsUnit}
                    onChange={(e) => setNewConsUnit(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    required
                  />
                </div>
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddConsumableModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  حفظ الصنف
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
