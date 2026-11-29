import React, { useState, useEffect } from 'react';
import {
  Moon,
  Sun,
  FlaskConical,
  Table as TableIcon,
  Headphones,
  LayoutDashboard,
  Calendar,
  Search,
  Filter,
  Download,
  Upload,
  Rocket,
  RotateCcw,
  SlidersHorizontal,
  ChevronDown,
  Printer,
  Scissors,
  CheckCircle2,
  Clock,
  Layers,
  ArrowRight,
  Plus,
  Boxes,
  Database,
  AlertTriangle,
  MoveRight,
  Sliders,
  Check,
  Package,
  FileSpreadsheet,
  FileText,
  Lock,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PlanningJob, BagType, WarehouseStockItem, ProductionShiftLog } from '../../types';
import {
  INITIAL_PLANNING_JOBS,
  INITIAL_WAREHOUSE_STOCK,
  MACHINES_DATA,
  CONVERTING_MACHINES_LIST,
  SLITTING_MACHINES_LIST,
} from '../../data/mockData';
import { exportToCsv } from '../../utils/exportCsv';
import { UserManagementModal } from '../modals/UserManagementModal';
import { ProductivityImportModal } from '../planning/ProductivityImportModal';
import { CartonOptimizerModal } from '../planning/CartonOptimizerModal';
import { MaterialReservationModal } from '../planning/MaterialReservationModal';
import { ConvertingSchedulingScreen } from '../planning/ConvertingSchedulingScreen';
import { SlittingSchedulingScreen } from '../planning/SlittingSchedulingScreen';
import { JobOrderDetailsModal } from '../modals/JobOrderDetailsModal';
import { RealtimeControlWidget } from '../common/RealtimeControlWidget';
import { DataStore } from '../../services/dataStore';
import { CreatePlanningJobModal } from '../modals/CreatePlanningJobModal';
import { CreateWarehouseItemModal } from '../modals/CreateWarehouseItemModal';

interface PlanningSystemViewProps {
  onBackToDashboard: () => void;
  onNavigateToCS: () => void;
  onNavigateToAppSheetCS?: () => void;
  onNavigateToContainerOptimizer?: () => void;
}

export const PlanningSystemView: React.FC<PlanningSystemViewProps> = ({
  onBackToDashboard,
  onNavigateToCS,
  onNavigateToAppSheetCS,
  onNavigateToContainerOptimizer,
}) => {
  // Core Jobs & Stock Data backed by persistent DataStore
  const [jobs, setJobs] = useState<PlanningJob[]>(() => DataStore.getPlanningJobs());
  const [stockItems, setStockItems] = useState<WarehouseStockItem[]>(() => DataStore.getWarehouseStock());
  const [isCleanMode, setIsCleanMode] = useState<boolean>(() => DataStore.isCleanMode());
  const [isSqlSyncEnabled, setIsSqlSyncEnabled] = useState(true);

  // New Job and Stock Modals
  const [isCreateJobOpen, setIsCreateJobOpen] = useState(false);
  const [isCreateStockOpen, setIsCreateStockOpen] = useState(false);

  // Active Tab: unscheduled | printing | converting | slitting | optimizer | warehouse | all | summary | digest
  const [activeTab, setActiveTab] = useState<
    | 'unscheduled'
    | 'printing'
    | 'converting'
    | 'slitting'
    | 'optimizer'
    | 'warehouse'
    | 'all'
    | 'summary'
    | 'digest'
  >('printing');

  // Toolbar filters
  const [selectedMachine, setSelectedMachine] = useState<string>('All Machines');
  const [clientFilter, setClientFilter] = useState('');
  const [poFilter, setPoFilter] = useState('');
  const [descFilter, setDescFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [bagTypeFilter, setBagTypeFilter] = useState<string>('All Types');
  const [statusCategoryFilter, setStatusCategoryFilter] = useState<
    | 'all'
    | 'completed'
    | 'waiting_raw'
    | 'waiting_cartons'
    | 'high_risk'
    | 'over_production'
    | 'external_out'
  >('all');

  const [sortField, setSortField] = useState<'deadline' | 'orderDate' | 'qty' | 'progress'>('deadline');
  const [sortAsc, setSortAsc] = useState(true);

  // Selection for scheduling & multi-selection (Requirement 2)
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([]);
  const [bulkTargetMachine, setBulkTargetMachine] = useState<string>('Twist5');
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [showColumnsMenu, setShowColumnsMenu] = useState(false);
  const [isUserManagementOpen, setIsUserManagementOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modals state
  const [isProductivityModalOpen, setIsProductivityModalOpen] = useState(false);
  const [isCartonOptimizerOpen, setIsCartonOptimizerOpen] = useState(false);
  const [isMaterialReservationOpen, setIsMaterialReservationOpen] = useState(false);
  const [selectedJobDetailsId, setSelectedJobDetailsId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  // Sync state when dataStore changes (cross-component or manual updates)
  useEffect(() => {
    const handleDataUpdate = () => {
      setJobs(DataStore.getPlanningJobs());
      setStockItems(DataStore.getWarehouseStock());
      setIsCleanMode(DataStore.isCleanMode());
    };

    window.addEventListener('packtec_data_updated', handleDataUpdate);
    return () => {
      window.removeEventListener('packtec_data_updated', handleDataUpdate);
    };
  }, []);

  // Clean mode handlers
  const handleClearAllData = () => {
    const confirmed = window.confirm(
      'تنبيه: هل أنت متأكد من مسح كافة البيانات والبدء على نظيف؟\nسيتم تفريغ كافة أوامر الشغل وأرصدة المخزن حتى تتمكن من إدخال بياناتك الحقيقية بيدك لاختبار المصنع.'
    );
    if (!confirmed) return;

    DataStore.clearAllData();
    setJobs([]);
    setStockItems([]);
    setIsCleanMode(true);
    showToast('تم مسح كافة البيانات بنجاح! يمكنك الآن تسجيل أوامر الشغل والمخزون الحقيقي بيدك.');
  };

  const handleRestoreDemoData = () => {
    DataStore.restoreDefaultData();
    setJobs(DataStore.getPlanningJobs());
    setStockItems(DataStore.getWarehouseStock());
    setIsCleanMode(false);
    showToast('تمت استعادة البيانات التوضيحية للاختبار بنجاح!');
  };

  const handleSaveNewJob = (newJob: PlanningJob) => {
    DataStore.addPlanningJob(newJob);
    setJobs(DataStore.getPlanningJobs());
    showToast(`تم حفظ أمر الشغل رقم #${newJob.id} بنجاح وحساب السلندر وعرض الورق تلقائياً!`);
  };

  const handleSaveNewStockItem = (newItem: WarehouseStockItem) => {
    DataStore.addStockItem(newItem);
    setStockItems(DataStore.getWarehouseStock());
    showToast(`تمت إضافة الصنف [${newItem.description || newItem.itemCode}] إلى المخزن بنجاح!`);
  };

  // Column visibility
  const [visibleColumns, setVisibleColumns] = useState({
    customer: true,
    orderNo: true,
    bagDescription: true,
    qtyBags: true,
    producedQty: true,
    progress: true,
    onHand: false,
    jobOrderDate: true,
    deliveryType: true,
    deliveryDate: true,
    deadline: true,
    cylinder: true,
    cartonDims: true,
    machine: true,
    printStatus: true,
    reservationStatus: true,
  });

  // Tab counts
  const unscheduledCount = jobs.filter((j) => j.status === 'Unscheduled').length;
  const printingCount = jobs.filter((j) => j.status === 'Printing').length;
  const convertingCount = jobs.filter((j) => j.status === 'Converting').length;
  const highRiskCount = jobs.filter((j) => j.isHighRisk).length;
  const overProductionCount = jobs.filter((j) => j.productionStatus === 'Over Production').length;

  // Filter jobs based on active tab and search filters (Requirement 5: Order Filtering categories)
  const filteredJobs = jobs.filter((job) => {
    // Tab filter
    if (activeTab === 'unscheduled' && job.status !== 'Unscheduled') return false;
    if (activeTab === 'printing' && job.status !== 'Printing') return false;
    if (activeTab === 'converting' && job.status !== 'Converting') return false;

    // Requirement 5: Order Filtering Categories
    if (statusCategoryFilter === 'completed' && job.productionStatus !== 'Completed') return false;
    if (statusCategoryFilter === 'waiting_raw' && job.mrpPaperReady) return false;
    if (statusCategoryFilter === 'waiting_cartons' && job.mrpCartonReady) return false;
    if (statusCategoryFilter === 'high_risk' && !job.isHighRisk) return false;
    if (statusCategoryFilter === 'over_production' && job.productionStatus !== 'Over Production') return false;
    if (statusCategoryFilter === 'external_out' && !job.isExternalPrinting && job.printStatus !== 'OUT') return false;

    // Machine filter
    if (selectedMachine !== 'All Machines' && job.machine !== selectedMachine) return false;

    // Text filters
    if (clientFilter && !job.customer.toLowerCase().includes(clientFilter.toLowerCase())) return false;
    if (poFilter && !job.id.toLowerCase().includes(poFilter.toLowerCase())) return false;
    if (descFilter && !job.bagDescription.toLowerCase().includes(descFilter.toLowerCase())) return false;
    if (bagTypeFilter !== 'All Types' && job.bagType !== bagTypeFilter) return false;

    return true;
  });

  // Sorting
  filteredJobs.sort((a, b) => {
    if (sortField === 'deadline') {
      return sortAsc
        ? a.deadline.localeCompare(b.deadline)
        : b.deadline.localeCompare(a.deadline);
    }
    if (sortField === 'qty') {
      return sortAsc ? a.qtyBags - b.qtyBags : b.qtyBags - a.qtyBags;
    }
    if (sortField === 'progress') {
      return sortAsc
        ? (a.progressPercent || 0) - (b.progressPercent || 0)
        : (b.progressPercent || 0) - (a.progressPercent || 0);
    }
    return 0;
  });

  // Multi-Selection Functionality (Requirement 2)
  const toggleSelectAll = () => {
    if (selectedJobIds.length === filteredJobs.length) {
      setSelectedJobIds([]);
    } else {
      setSelectedJobIds(filteredJobs.map((j) => j.id));
    }
  };

  const toggleSelectJob = (id: string) => {
    if (selectedJobIds.includes(id)) {
      setSelectedJobIds(selectedJobIds.filter((item) => item !== id));
    } else {
      setSelectedJobIds([...selectedJobIds, id]);
    }
  };

  // Schedule / Transfer selected orders to machine (Requirement 2 & 5)
  const handleBulkTransferSelected = () => {
    if (selectedJobIds.length === 0) {
      showToast('Please select at least one job order to transfer.');
      return;
    }

    setJobs((prev) =>
      prev.map((j) => {
        if (selectedJobIds.includes(j.id)) {
          return {
            ...j,
            machine: bulkTargetMachine,
            status: 'Printing' as const,
          };
        }
        return j;
      })
    );

    showToast(`Successfully moved ${selectedJobIds.length} orders to line [${bulkTargetMachine}]!`);
    setSelectedJobIds([]);
  };

  // Bulk reserve materials
  const handleBulkReserveMaterials = () => {
    if (selectedJobIds.length === 0) return;

    setJobs((prev) =>
      prev.map((j) => {
        if (selectedJobIds.includes(j.id)) {
          return {
            ...j,
            materialReservationStatus: 'Reserved' as const,
            cartonsReserved: j.cartonsNeeded,
            mrpPaperReady: true,
            mrpCartonReady: true,
          };
        }
        return j;
      })
    );

    showToast(`Reserved 100% warehouse materials for ${selectedJobIds.length} selected orders!`);
    setSelectedJobIds([]);
  };

  // Productivity Log added handler
  const handleAddShiftLog = (jobId: string, log: ProductionShiftLog) => {
    setJobs((prev) =>
      prev.map((j) => {
        if (j.id === jobId) {
          const newProducedQty = (j.producedQty || 0) + log.quantity;
          const newProgressPercent = Math.round((newProducedQty / j.qtyBags) * 100);

          let autoStatus: 'Not Started' | 'In Progress' | 'Completed' | 'Over Production' =
            'In Progress';
          let autoJobStatus = j.status;

          // Requirement 3 & 5: Automatic status updates
          if (newProgressPercent >= 110) {
            autoStatus = 'Over Production';
            autoJobStatus = 'Completed';
          } else if (newProgressPercent >= 100) {
            autoStatus = 'Completed';
            autoJobStatus = 'Completed';
          }

          return {
            ...j,
            producedQty: newProducedQty,
            scrapQty: (j.scrapQty || 0) + log.scrap,
            progressPercent: newProgressPercent,
            productionStatus: autoStatus,
            status: autoJobStatus,
            shiftLogs: [log, ...(j.shiftLogs || [])],
          };
        }
        return j;
      })
    );

    // If SQL sync enabled, deduct stock from warehouse
    if (isSqlSyncEnabled) {
      setStockItems((prev) =>
        prev.map((item) => {
          if (item.category === 'Paper Reels' && item.availableStock > 0.5) {
            return {
              ...item,
              availableStock: Math.max(0, Math.round((item.availableStock - 0.2) * 10) / 10),
            };
          }
          return item;
        })
      );
    }
  };

  // Apply carton specs from optimizer
  const handleApplyCartonSpecs = (
    jobId: string,
    specs: {
      cartonWidth: number;
      cartonLength: number;
      cartonHeight: number;
      cartonTolerance: number;
      cartonsNeeded: number;
    }
  ) => {
    setJobs((prev) =>
      prev.map((j) => {
        if (j.id === jobId) {
          return {
            ...j,
            cartonWidth: specs.cartonWidth,
            cartonLength: specs.cartonLength,
            cartonHeight: specs.cartonHeight,
            cartonTolerance: specs.cartonTolerance,
            cartonsNeeded: specs.cartonsNeeded,
            cartonsReserved: specs.cartonsNeeded,
            mrpCartonReady: true,
          };
        }
        return j;
      })
    );
    showToast(`Updated and linked carton specifications for Job #${jobId}!`);
  };

  // Material reservation update
  const handleUpdateReservation = (
    jobId: string,
    reservation: {
      status: 'Reserved' | 'Partial' | 'Not Reserved';
      cartonsReserved: number;
      paperStockReserved: number;
    }
  ) => {
    setJobs((prev) =>
      prev.map((j) => {
        if (j.id === jobId) {
          return {
            ...j,
            materialReservationStatus: reservation.status,
            cartonsReserved: reservation.cartonsReserved,
            paperStockReserved: reservation.paperStockReserved,
            mrpPaperReady: reservation.status === 'Reserved',
            mrpCartonReady: reservation.status === 'Reserved',
          };
        }
        return j;
      })
    );
  };

  const handleExport = () => {
    const data = filteredJobs.map((j) => ({
      'Customer': j.customer,
      'Order No.': j.id,
      'Bag Description': j.bagDescription,
      'Qty (Bags)': j.qtyBags,
      'Produced Qty': j.producedQty,
      'Progress %': `${j.progressPercent}%`,
      'Production Status': j.productionStatus,
      'Print Status': j.printStatus,
      'Carton Width (cm)': j.cartonWidth,
      'Carton Length (cm)': j.cartonLength,
      'Carton Height (cm)': j.cartonHeight,
      'Cartons Needed': j.cartonsNeeded,
      'Cartons Reserved': j.cartonsReserved,
      'High Risk': j.isHighRisk ? 'YES' : 'NO',
      'Machine': j.machine || 'Unassigned',
      'Delivery Date': j.deliveryDate,
      'Deadline': j.deadline,
    }));
    exportToCsv('packtec_planning_schedule', data);
  };

  const handleClearFilters = () => {
    setClientFilter('');
    setPoFilter('');
    setDescFilter('');
    setFromDate('');
    setToDate('');
    setBagTypeFilter('All Types');
    setSelectedMachine('All Machines');
    setStatusCategoryFilter('all');
  };

  // Job for details modal
  const activeDetailJob = jobs.find((j) => j.id === selectedJobDetailsId) || null;

  return (
    <div
      className={`min-h-screen ${
        isDarkMode ? 'bg-slate-950 text-slate-100' : 'bg-[#FAFCFF] text-slate-800'
      } flex flex-col antialiased transition-colors`}
    >
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white font-bold text-xs sm:text-sm px-4 py-2.5 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-2 animate-in slide-in-from-top-4 duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Main Header */}
      <header
        className={`px-3 sm:px-6 py-3 border-b ${
          isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/80'
        } shadow-2xs sticky top-0 z-30`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 max-w-7xl mx-auto w-full">
          {/* Logo Brand */}
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50 shrink-0" />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-black text-slate-900 dark:text-white tracking-wide">
                  PACKTEC
                </span>
                <span className="text-base font-black text-amber-500 tracking-wide">
                  PLANNING SYSTEM
                </span>
                <span className="text-[10px] bg-indigo-500/10 text-indigo-700 font-extrabold px-2 py-0.2 rounded-full border border-indigo-500/20">
                  Enhanced
                </span>
              </div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                PRODUCTION PLANNING, CONVERTING &amp; CARTON OPTIMIZER
              </p>
            </div>
          </div>

          {/* Right Header Navigation & Actions */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Dark mode toggle */}
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                isDarkMode
                  ? 'bg-slate-800 text-yellow-400 border-slate-700'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
              title="Toggle Theme"
            >
              {isDarkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            {/* Realtime Live Feed & Polling Widget */}
            <RealtimeControlWidget />

            {/* Manual Real Data Entry Actions */}
            <button
              onClick={() => setIsCreateJobOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-black shadow-xs cursor-pointer border border-emerald-500 hover:shadow-emerald-500/20"
              title="إدخال أمر شغل حقيقي جديد بيدك مع حساب السلندر وعرض الورق وأبعاد الكرتونة"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>أمر شغل جديد +</span>
            </button>

            <button
              onClick={() => setIsCreateStockOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold shadow-xs cursor-pointer border border-teal-500"
              title="إدخال صنف مخزن حقيقي (رولات كرافت، كراتين، يد)"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>صنف مخزن +</span>
            </button>

            {/* Clean Slate vs Restore Demo Toggle */}
            {isCleanMode ? (
              <button
                onClick={handleRestoreDemoData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-400/50 rounded-lg font-bold cursor-pointer transition-colors"
                title="استعادة البيانات التوضيحية للاختبار السريع"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>استعادة بيانات ديمو</span>
              </button>
            ) : (
              <button
                onClick={handleClearAllData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70 border border-rose-300 dark:border-rose-800 rounded-lg font-bold cursor-pointer transition-colors"
                title="مسح كافة البيانات التوضيحية وتفريغ الجداول للبدء بإدخال بياناتك الحقيقية"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                <span>مسح الكل والبدء على نظيف</span>
              </button>
            )}

            {/* Requirement 3: Productivity Excel Import & Shift Entry */}
            <button
              onClick={() => setIsProductivityModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white rounded-lg font-bold shadow-xs cursor-pointer"
              title="Import productivity from Excel or record shifts directly"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Productivity Entry</span>
            </button>

            {/* Requirement 4: Carton Optimizer */}
            <button
              onClick={() => setIsCartonOptimizerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white rounded-lg font-bold shadow-xs cursor-pointer"
              title="Calculate carton sizing, tolerance & stock"
            >
              <Boxes className="w-3.5 h-3.5" />
              <span>Carton Optimizer</span>
            </button>

            {/* Requirement 1: Warehouse Stock & Material Reservation */}
            <button
              onClick={() => setIsMaterialReservationOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white rounded-lg font-bold shadow-xs cursor-pointer"
              title="Check warehouse stock balances and reserve materials"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Warehouse &amp; Stock</span>
            </button>

            {/* Requirement 6: 3D Container Optimizer Integration */}
            {onNavigateToContainerOptimizer && (
              <button
                onClick={onNavigateToContainerOptimizer}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-amber-300 border border-amber-500/30 rounded-lg font-bold cursor-pointer"
                title="Open 3D Container Loading & CoG Optimizer"
              >
                <Package className="w-3.5 h-3.5 text-amber-400" />
                <span>3D Container</span>
              </button>
            )}

            {/* Jump to CS System */}
            <button
              onClick={onNavigateToCS}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg font-bold cursor-pointer"
            >
              <Headphones className="w-3.5 h-3.5 text-emerald-600" />
              <span>CS System</span>
            </button>

            {/* Jump to AppSheet CS */}
            {onNavigateToAppSheetCS && (
              <button
                onClick={onNavigateToAppSheetCS}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 text-white rounded-lg font-bold shadow-xs cursor-pointer"
                title="Open AppSheet CS Mobile & Companion System"
              >
                <span>AppSheet CS</span>
              </button>
            )}

            {/* Jump back to Main Dashboard */}
            <button
              onClick={onBackToDashboard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-xs cursor-pointer"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Dashboard</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Planning Container */}
      <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-4">
        {/* High Risk Orders Urgent Alert Banner (Requirement 5) */}
        {highRiskCount > 0 && (
          <div className="bg-gradient-to-r from-rose-500/10 via-rose-500/20 to-amber-500/10 border border-rose-300 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-ping shrink-0" />
              <div>
                <span className="font-black text-rose-950 block">
                  High-Risk Orders Alert: {highRiskCount} order(s) approaching delivery dates within &le; 4 days!
                </span>
                <span className="text-[11px] text-rose-800 font-medium">
                  Prioritize these jobs in Printing &amp; Converting to avoid delivery breach penalties.
                </span>
              </div>
            </div>
            <button
              onClick={() => {
                setStatusCategoryFilter('high_risk');
                setActiveTab('all');
              }}
              className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-black rounded-xl text-xs shadow-xs cursor-pointer shrink-0"
            >
              Filter High Risk Jobs
            </button>
          </div>
        )}

        {/* Planning Navigation Tabs Bar (Enhanced per Requirement 2) */}
        <div
          className={`p-1.5 rounded-2xl border ${
            isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/90'
          } shadow-xs flex flex-wrap items-center gap-1.5`}
        >
          {/* PRINTING POS */}
          <button
            onClick={() => setActiveTab('printing')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'printing'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PRINTING POS</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                activeTab === 'printing' ? 'bg-blue-700 text-white' : 'bg-blue-100 text-blue-800'
              }`}
            >
              {printingCount}
            </span>
          </button>

          {/* CONVERTING POS (Dedicated Screen - Requirement 2) */}
          <button
            onClick={() => setActiveTab('converting')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'converting'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>CONVERTING SCREEN</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                activeTab === 'converting' ? 'bg-emerald-700 text-white' : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {convertingCount}
            </span>
          </button>

          {/* SLITTING & REWINDING (Dedicated Screen - Requirement 2) */}
          <button
            onClick={() => setActiveTab('slitting')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'slitting'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>SLITTING &amp; REWINDING</span>
            <span className="text-[10px] bg-indigo-100 text-indigo-800 px-1.5 py-0.2 rounded-full font-mono font-bold">
              3 Lines
            </span>
          </button>

          {/* CARTON OPTIMIZER TAB (Requirement 4) */}
          <button
            onClick={() => setIsCartonOptimizerOpen(true)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold text-amber-700 hover:bg-amber-50 cursor-pointer"
          >
            <Boxes className="w-3.5 h-3.5 text-amber-600" />
            <span>CARTON OPTIMIZER</span>
          </button>

          {/* WAREHOUSE STOCK TAB (Requirement 1) */}
          <button
            onClick={() => setIsMaterialReservationOpen(true)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold text-teal-700 hover:bg-teal-50 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-teal-600" />
            <span>STOCK &amp; RESERVATIONS</span>
          </button>

          {/* UNSCHEDULED */}
          <button
            onClick={() => setActiveTab('unscheduled')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'unscheduled'
                ? 'bg-amber-500 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>UNSCHEDULED</span>
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                activeTab === 'unscheduled' ? 'bg-amber-600 text-white' : 'bg-amber-100 text-amber-800'
              }`}
            >
              {unscheduledCount}
            </span>
          </button>

          {/* ALL POS */}
          <button
            onClick={() => setActiveTab('all')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'all'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>ALL POS</span>
          </button>
        </div>

        {/* SUBVIEW 1: Dedicated Converting Scheduling Screen */}
        {activeTab === 'converting' && (
          <ConvertingSchedulingScreen
            jobs={jobs}
            onUpdateJobs={setJobs}
            onOpenJobDetails={(id) => setSelectedJobDetailsId(id)}
          />
        )}

        {/* SUBVIEW 2: Dedicated Slitting & Rewinding Screen */}
        {activeTab === 'slitting' && (
          <SlittingSchedulingScreen
            jobs={jobs}
            stockItems={stockItems}
            onUpdateJobs={setJobs}
            onOpenJobDetails={(id) => setSelectedJobDetailsId(id)}
          />
        )}

        {/* SUBVIEW 3: Standard Printing & All POs Views with Full Multi-Selection and Requirement 5 filters */}
        {(activeTab === 'printing' || activeTab === 'unscheduled' || activeTab === 'all') && (
          <div className="space-y-4">
            {/* Actions & Filters Card */}
            <div
              className={`p-4 rounded-2xl border ${
                isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/90'
              } shadow-xs space-y-3`}
            >
              {/* Requirement 5: Order Filtering Categories */}
              <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-slate-100">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  STATUS FILTER:
                </span>
                <button
                  onClick={() => setStatusCategoryFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    statusCategoryFilter === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  All Statuses ({jobs.length})
                </button>
                <button
                  onClick={() => setStatusCategoryFilter('completed')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    statusCategoryFilter === 'completed'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  Completed Production
                </button>
                <button
                  onClick={() => setStatusCategoryFilter('waiting_raw')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    statusCategoryFilter === 'waiting_raw'
                      ? 'bg-amber-600 text-white'
                      : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  Waiting for Raw Materials
                </button>
                <button
                  onClick={() => setStatusCategoryFilter('waiting_cartons')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    statusCategoryFilter === 'waiting_cartons'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                  }`}
                >
                  Waiting for Cartons
                </button>
                <button
                  onClick={() => setStatusCategoryFilter('high_risk')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    statusCategoryFilter === 'high_risk'
                      ? 'bg-rose-600 text-white'
                      : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                  }`}
                >
                  High Risk ({highRiskCount})
                </button>
                <button
                  onClick={() => setStatusCategoryFilter('over_production')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    statusCategoryFilter === 'over_production'
                      ? 'bg-purple-600 text-white'
                      : 'bg-purple-50 text-purple-900 hover:bg-purple-100'
                  }`}
                >
                  Over Production 110%+ ({overProductionCount})
                </button>
                <button
                  onClick={() => setStatusCategoryFilter('external_out')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    statusCategoryFilter === 'external_out'
                      ? 'bg-amber-500 text-slate-950 font-black'
                      : 'bg-amber-50 text-amber-900 hover:bg-amber-100 font-bold'
                  }`}
                >
                  External Printing (&quot;OUT&quot;)
                </button>
              </div>

              {/* Machine and Text Filter Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 font-semibold">Machine:</span>
                    <select
                      value={selectedMachine}
                      onChange={(e) => setSelectedMachine(e.target.value)}
                      className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800"
                    >
                      <option value="All Machines">All Machines</option>
                      {MACHINES_DATA.map((m) => (
                        <option key={m.id} value={m.name}>
                          {m.name} ({m.type})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search customer, ID, or description..."
                      value={clientFilter}
                      onChange={(e) => setClientFilter(e.target.value)}
                      className="pl-8 pr-3 py-1 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 w-52 sm:w-64"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleExport}
                    className="inline-flex items-center gap-1 px-3 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg font-bold transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>

                  <button
                    onClick={handleClearFilters}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              {/* Sticky Multi-Selection Functionality (Requirement 2 & 5) */}
              {selectedJobIds.length > 0 && (
                <div className="p-3 bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-200 rounded-xl flex flex-wrap items-center justify-between gap-3 animate-in fade-in duration-200">
                  <div className="flex items-center gap-2">
                    <span className="font-black text-indigo-950 text-xs">
                      {selectedJobIds.length} Job Order(s) Selected
                    </span>
                    <span className="text-slate-400">|</span>
                    <span className="text-slate-600 font-bold">Transfer to Machine:</span>
                    <select
                      value={bulkTargetMachine}
                      onChange={(e) => setBulkTargetMachine(e.target.value)}
                      className="bg-white border border-indigo-300 rounded-lg px-2.5 py-1 text-xs font-bold text-indigo-950"
                    >
                      <optgroup label="Printing Lines">
                        {MACHINES_DATA.map((m) => (
                          <option key={m.id} value={m.name}>
                            {m.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Converting Lines">
                        {CONVERTING_MACHINES_LIST.map((m) => (
                          <option key={m.id} value={m.name}>
                            {m.name}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <button
                      onClick={handleBulkTransferSelected}
                      className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-lg text-xs cursor-pointer shadow-xs flex items-center gap-1"
                    >
                      <MoveRight className="w-3.5 h-3.5" />
                      <span>Move Orders</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleBulkReserveMaterials}
                      className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-lg text-xs cursor-pointer shadow-xs flex items-center gap-1"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Reserve Materials Bulk</span>
                    </button>
                    <button
                      onClick={() => setSelectedJobIds([])}
                      className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Deselect
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Main Planning Grid / Table */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-[10px] text-slate-400 uppercase font-black border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 w-8">
                      <input
                        type="checkbox"
                        checked={
                          filteredJobs.length > 0 &&
                          selectedJobIds.length === filteredJobs.length
                        }
                        onChange={toggleSelectAll}
                        className="rounded border-slate-300 accent-indigo-600 cursor-pointer"
                      />
                    </th>
                    <th className="px-3 py-2.5">Job Order</th>
                    <th className="px-3 py-2.5">Customer &amp; Brand</th>
                    <th className="px-3 py-2.5">Bag Description</th>
                    <th className="px-3 py-2.5 text-right">Order Qty</th>
                    <th className="px-3 py-2.5 text-right">Produced</th>
                    <th className="px-3 py-2.5">Progress</th>
                    <th className="px-3 py-2.5">Carton (W&times;L&times;H)</th>
                    <th className="px-3 py-2.5">Machine</th>
                    <th className="px-3 py-2.5 text-center">Print Status</th>
                    <th className="px-3 py-2.5">Delivery</th>
                    <th className="px-3 py-2.5 text-center">Order Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredJobs.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="p-10 text-center">
                        {jobs.length === 0 ? (
                          <div className="max-w-md mx-auto space-y-3 py-4 text-center">
                            <div className="w-12 h-12 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
                              <Sparkles className="w-6 h-6" />
                            </div>
                            <h3 className="text-base font-black text-slate-900 dark:text-white">
                              الوضع النظيف مفعل — لا توجد أي بيانات وهمية ✨
                            </h3>
                            <p className="text-xs text-slate-500 leading-relaxed">
                              تم تفريغ كافة البيانات الوهمية بنجاح بناءً على طلبك. يمكنك الآن البدء بإدخال بياناتك الحقيقية من أوامر شغل وأرصدة مخزون لاختبار المصنع بدقة.
                            </p>
                            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                              <button
                                onClick={() => setIsCreateJobOpen(true)}
                                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl text-xs shadow-sm cursor-pointer flex items-center gap-1.5"
                              >
                                <Plus className="w-4 h-4 stroke-[3]" />
                                <span>إدخال أول أمر شغل حقيقي</span>
                              </button>
                              <button
                                onClick={() => setIsCreateStockOpen(true)}
                                className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer flex items-center gap-1.5"
                              >
                                <Plus className="w-4 h-4 stroke-[3]" />
                                <span>إضافة رصيد مخزن</span>
                              </button>
                              <button
                                onClick={handleRestoreDemoData}
                                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer flex items-center gap-1"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>استعادة بيانات ديمو</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="py-6 text-slate-400">
                            <p className="font-bold text-sm text-slate-600 dark:text-slate-300">
                              لا توجد أوامر شغل تطابق معايير الفلترة المحددة.
                            </p>
                            <button
                              onClick={handleClearFilters}
                              className="mt-2 text-xs text-indigo-600 hover:text-indigo-800 font-bold underline cursor-pointer"
                            >
                              إعادة ضبط الفلاتر وعرض الكل
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredJobs.map((job) => {
                      const isSelected = selectedJobIds.includes(job.id);
                      return (
                        <tr
                          key={job.id}
                          className={`hover:bg-slate-50/70 transition-colors ${
                            isSelected ? 'bg-indigo-50/30' : ''
                          } ${job.isHighRisk ? 'border-l-4 border-l-rose-500' : ''}`}
                        >
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectJob(job.id)}
                              className="rounded border-slate-300 accent-indigo-600 cursor-pointer"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            {/* Requirement 5: Click to view details */}
                            <button
                              onClick={() => setSelectedJobDetailsId(job.id)}
                              className="font-mono font-bold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer flex items-center gap-1"
                              title="Click to view full Job Order details"
                            >
                              <span>#{job.id}</span>
                            </button>
                          </td>
                          <td className="px-3 py-2.5 font-bold text-slate-900 max-w-[150px] truncate">
                            {job.customer}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-slate-700 max-w-[180px] truncate">
                            {job.bagDescription}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                            {job.qtyBags.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-600">
                            {(job.producedQty || 0).toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="w-20">
                              <span className="text-[10px] text-slate-500 font-bold block mb-0.5">
                                {job.progressPercent || 0}%
                              </span>
                              <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                                <div
                                  className={`h-full ${
                                    (job.progressPercent || 0) >= 110
                                      ? 'bg-purple-600'
                                      : (job.progressPercent || 0) >= 100
                                      ? 'bg-emerald-500'
                                      : 'bg-blue-500'
                                  }`}
                                  style={{
                                    width: `${Math.min(100, job.progressPercent || 0)}%`,
                                  }}
                                />
                              </div>
                            </div>
                          </td>
                          {/* Requirement 4: Carton Dimensions divided into 3 separate fields */}
                          <td className="px-3 py-2.5 font-mono text-[11px] text-slate-800 whitespace-nowrap">
                            <span className="font-bold text-slate-900">{job.cartonWidth || 40}</span>
                            <span className="text-slate-400">&times;</span>
                            <span className="font-bold text-slate-900">{job.cartonLength || 55}</span>
                            <span className="text-slate-400">&times;</span>
                            <span className="font-bold text-slate-900">{job.cartonHeight || 30}</span>
                            <span className="text-slate-400 text-[10px] ml-1">cm</span>
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md text-[11px]">
                              {job.machine || 'Unassigned'}
                            </span>
                          </td>
                          {/* Requirement 5: External printing displays "OUT" instead of "HOLD" */}
                          <td className="px-3 py-2.5 text-center">
                            {job.isExternalPrinting || job.printStatus === 'OUT' ? (
                              <span className="bg-amber-500 text-slate-950 font-black px-2 py-0.5 rounded-full text-[10px] shadow-2xs">
                                OUT
                              </span>
                            ) : (
                              <span className="bg-slate-100 text-slate-700 font-bold px-2 py-0.5 rounded-full text-[10px]">
                                {job.printStatus || 'In House'}
                              </span>
                            )}
                          </td>
                          {/* Delivery with High Risk alert */}
                          <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span>{job.deliveryDate}</span>
                              {job.isHighRisk && (
                                <span
                                  className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping shrink-0"
                                  title="High Risk Order: Approaching Delivery"
                                />
                              )}
                            </div>
                          </td>
                          {/* Requirement 3 & 5: Automatic status updates */}
                          <td className="px-3 py-2.5 text-center">
                            {job.productionStatus === 'Over Production' ? (
                              <span className="bg-purple-100 text-purple-900 font-black px-2 py-0.5 rounded-full text-[10px] border border-purple-300">
                                Over Production
                              </span>
                            ) : job.productionStatus === 'Completed' ? (
                              <span className="bg-emerald-100 text-emerald-800 font-black px-2 py-0.5 rounded-full text-[10px] border border-emerald-300">
                                Completed
                              </span>
                            ) : job.productionStatus === 'In Progress' ? (
                              <span className="bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded-full text-[10px]">
                                In Progress
                              </span>
                            ) : (
                              <span className="bg-slate-100 text-slate-600 font-bold px-2 py-0.5 rounded-full text-[10px]">
                                {job.status}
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
        )}
      </main>

      {/* Modal 1: Productivity Excel Import & Shift Entry */}
      {isProductivityModalOpen && (
        <ProductivityImportModal
          jobs={jobs}
          onClose={() => setIsProductivityModalOpen(false)}
          onUpdateJobProductivity={(updated) => setJobs(updated)}
          onAddShiftLog={handleAddShiftLog}
        />
      )}

      {/* Modal 2: Carton Optimizer Engine */}
      {isCartonOptimizerOpen && (
        <CartonOptimizerModal
          jobs={jobs}
          stockItems={stockItems}
          onClose={() => setIsCartonOptimizerOpen(false)}
          onApplyCartonSpecs={handleApplyCartonSpecs}
        />
      )}

      {/* Modal 3: Warehouse Stock & Material Reservation */}
      {isMaterialReservationOpen && (
        <MaterialReservationModal
          jobs={jobs}
          stockItems={stockItems}
          onClose={() => setIsMaterialReservationOpen(false)}
          onUpdateReservation={handleUpdateReservation}
          onToggleAutoSqlSync={() => setIsSqlSyncEnabled(!isSqlSyncEnabled)}
          isSqlSyncEnabled={isSqlSyncEnabled}
        />
      )}

      {/* Modal 4: Comprehensive Job Order Details */}
      {activeDetailJob && (
        <JobOrderDetailsModal
          job={activeDetailJob}
          onClose={() => setSelectedJobDetailsId(null)}
          onUpdateJob={(updated) => {
            setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
            setSelectedJobDetailsId(null);
          }}
          onOpenCartonOptimizer={(jobId) => {
            setSelectedJobDetailsId(null);
            setIsCartonOptimizerOpen(true);
          }}
          onOpenMaterialReservation={(jobId) => {
            setSelectedJobDetailsId(null);
            setIsMaterialReservationOpen(true);
          }}
        />
      )}

      {/* User Management Modal */}
      {isUserManagementOpen && (
        <UserManagementModal onClose={() => setIsUserManagementOpen(false)} />
      )}

      {/* Real Manual Job Entry Modal */}
      <CreatePlanningJobModal
        isOpen={isCreateJobOpen}
        onClose={() => setIsCreateJobOpen(false)}
        onSaveJob={handleSaveNewJob}
      />

      {/* Real Manual Warehouse Stock Item Modal */}
      <CreateWarehouseItemModal
        isOpen={isCreateStockOpen}
        onClose={() => setIsCreateStockOpen(false)}
        onSaveItem={handleSaveNewStockItem}
      />
    </div>
  );
};
