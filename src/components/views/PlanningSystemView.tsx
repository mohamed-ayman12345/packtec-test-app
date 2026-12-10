import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Moon,
  Sun,
  FlaskConical,
  Headphones,
  LayoutDashboard,
  Clock,
  Printer,
  BarChart3,
  RefreshCw,
  Table as TableIcon,
  TrendingUp,
  History,
  Settings,
  Rocket,
  Download,
  Upload,
  Sparkles,
  Search,
  Lock,
  Unlock,
  ArrowUp,
  ArrowDown,
  Palette,
  Columns3,
  Plus,
  Boxes,
  Database,
  Package,
  Trash2,
  CheckCircle2,
  SlidersHorizontal,
  GripVertical,
  Warehouse,
  Globe,
  ShieldCheck,
} from 'lucide-react';
import {
  DigestCause,
  PlanningConfig,
  PlanningJob,
  ProductionShiftLog,
  ScheduleShiftLog,
  WarehouseStockItem,
} from '../../types';
import { MachineDefinition, normalizeMachineCategory } from '../../constants/factoryConfig';
import { useErpData } from '../../contexts/ErpDataContext';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { canScheduleJobInPrinting } from '../../services/approvalWorkflowService';
import { PlanningAdminTab } from '../planning/PlanningAdminTab';
import {
  EnrichedPlanningJob,
  PrintingPlanAnalysisTab,
  ProductionSummaryTab,
  SalesDigestTab,
  enrichJobs,
} from '../planning/PlanningAnalysisAndSummary';
import { WhatIfModal } from '../planning/WhatIfModal';
import { ProductivityImportModal } from '../planning/ProductivityImportModal';
import { CartonOptimizerModal } from '../planning/CartonOptimizerModal';
import { MaterialReservationModal } from '../planning/MaterialReservationModal';
import { CreatePlanningJobModal } from '../modals/CreatePlanningJobModal';
import { CreateWarehouseItemModal } from '../modals/CreateWarehouseItemModal';
import { JobOrderDetailsModal } from '../modals/JobOrderDetailsModal';
import { Order17StageTimelineModal } from '../warehouse/Order17StageTimelineModal';
import { RealtimeControlWidget } from '../common/RealtimeControlWidget';
import { ImportChecklistModal } from '../planning/ImportChecklistModal';

interface PlanningSystemViewProps {
  onBackToDashboard: () => void;
  onNavigateToCS: () => void;
  onNavigateToMRP?: () => void;
  onNavigateToWarehouse?: (tab?: string) => void;
  onNavigateToQuality?: () => void;
  onNavigateToContainerOptimizer?: () => void;
}

type PlanningTabKey =
  | 'unscheduled'
  | 'printing'
  | 'printing_analysis'
  | 'converting'
  | 'all'
  | 'summary'
  | 'digest'
  | 'admin';

const TAB_COLUMNS: Record<
  'unscheduled' | 'printing' | 'converting' | 'all',
  Array<{ id: string; label: string }>
> = {
  unscheduled: [
    { id: 'select', label: 'Select' },
    { id: 'customer', label: 'Customer' },
    { id: 'orderNo', label: 'Order No.' },
    { id: 'bagDescription', label: 'Bag Description' },
    { id: 'qtyBags', label: 'Qty (bags)' },
    { id: 'onHand', label: 'On Hand' },
    { id: 'jobOrderDate', label: 'Job Order Date' },
    { id: 'deliveryType', label: 'Delivery Type' },
    { id: 'deliveryDate', label: 'Delivery Date' },
    { id: 'deadline', label: 'Deadline' },
    { id: 'cylinder', label: 'Cylinder' },
    { id: 'bagType', label: 'Bag Type' },
    { id: 'handColor', label: 'Hand Color' },
    { id: 'mrpPaperReady', label: 'MRP Paper Ready' },
    { id: 'mrpCartonReady', label: 'MRP Carton Ready' },
  ],
  printing: [
    { id: 'eye', label: '👁' },
    { id: 'pri', label: 'Pri.' },
    { id: 'orderNo', label: 'Order No.' },
    { id: 'status', label: 'Status' },
    { id: 'machine', label: 'Machine' },
    { id: 'customer', label: 'Customer' },
    { id: 'bagDescription', label: 'Bag Description' },
    { id: 'qtyBags', label: 'Qty Bags' },
    { id: 'qtyPlus10', label: 'Qty+10%' },
    { id: 'colors', label: 'Colors' },
    { id: 'cylinder', label: 'Cylinder' },
    { id: 'meters', label: 'Meters' },
    { id: 'produced', label: 'Produced' },
    { id: 'remaining', label: 'Remaining' },
    { id: 'boundel', label: 'Boundel' },
    { id: 'paperW', label: 'Paper W.' },
    { id: 'plannedStart', label: 'Planned Start' },
    { id: 'plannedEnd', label: 'Planned End' },
    { id: 'convertingStart', label: 'Converting Start' },
    { id: 'hours', label: 'Hours' },
    { id: 'speedMpm', label: 'Speed (m/min)' },
    { id: 'paperColor', label: 'Paper Color' },
    { id: 'materialComment', label: 'Material Comment' },
    { id: 'materialErpCode', label: 'Material ERP Code' },
    { id: 'gsm', label: 'GM/M²' },
    { id: 'weightKg', label: 'Weight (kg)' },
    { id: 'prodComment', label: 'Prod. Comment' },
    { id: 'comment', label: 'Comment' },
    { id: 'csComment', label: 'CS Comment' },
    { id: 'hc', label: 'HC' },
    { id: 'art', label: '🎨' },
  ],
  converting: [
    { id: 'eye', label: '👁' },
    { id: 'pri', label: 'Pri.' },
    { id: 'orderNo', label: 'Order No.' },
    { id: 'status', label: 'Status' },
    { id: 'machine', label: 'Machine' },
    { id: 'customer', label: 'Customer' },
    { id: 'bagDescription', label: 'Bag Description' },
    { id: 'orderQty', label: 'Order Qty' },
    { id: 'printStatus', label: 'Print Status' },
    { id: 'produced', label: 'Produced' },
    { id: 'remaining', label: 'Remaining' },
    { id: 'pctDone', label: '% Done' },
    { id: 'plannedStart', label: 'Planned Start' },
    { id: 'plannedEnd', label: 'Planned End' },
    { id: 'hours', label: 'Hours' },
    { id: 'onHand', label: 'On Hand' },
    { id: 'actualStart', label: 'Actual Start' },
    { id: 'w', label: 'W' },
    { id: 'g', label: 'G' },
    { id: 'l', label: 'L' },
    { id: 'jobDate', label: 'Job Date' },
    { id: 'expectedDelivery', label: 'Expected Delivery' },
    { id: 'deadline', label: 'Deadline' },
    { id: 'shipDate', label: 'Ship Date' },
    { id: 'handColor', label: 'Hand Color' },
    { id: 'patchColor', label: 'Patch Color' },
    { id: 'cartonDims', label: 'Carton Dims' },
    { id: 'bagsPerPack', label: 'Bags/Pack' },
    { id: 'prodComment', label: 'Prod. Comment' },
    { id: 'comment', label: 'Comment' },
    { id: 'csComment', label: 'CS Comment' },
    { id: 'art', label: '🎨' },
  ],
  all: [
    { id: 'jobNo', label: 'Order No.' },
    { id: 'customer', label: 'Customer' },
    { id: 'description', label: 'Bag Description' },
    { id: 'qty', label: 'Order Qty' },
    { id: 'converting', label: 'Converting' },
    { id: 'convPlanStart', label: 'Conv. Plan Start' },
    { id: 'convPlanEnd', label: 'Conv. Plan End' },
    { id: 'convActualStart', label: 'Conv. Actual Start' },
    { id: 'convActualEnd', label: 'Conv. Actual End' },
    { id: 'convProduced', label: 'Conv. Produced' },
    { id: 'printing', label: 'Printing' },
    { id: 'printPlanStart', label: 'Print Plan Start' },
    { id: 'printPlanEnd', label: 'Print Plan End' },
    { id: 'printActualStart', label: 'Print Actual Start' },
    { id: 'printActualEnd', label: 'Print Actual End' },
    { id: 'printProduced', label: 'Print Produced' },
    { id: 'shipDate', label: 'Ship Date' },
  ],
};

function formatShortDate(val?: string): string {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatPlanDateTime(val?: string): string {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  const day = String(d.getDate()).padStart(2, '0');
  const mon = d.toLocaleDateString('en-GB', { month: 'short' });
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${mon} ${hh}:${mm}`;
}

function isMachineCompatible(
  job: EnrichedPlanningJob,
  machine: MachineDefinition,
  toleranceCm: number
): boolean {
  if (machine.category === 'Printing') {
    if (machine.maxColors && job._colors > machine.maxColors) return false;
    if (machine.maxBagWidth && job._paperWidthCm > machine.maxBagWidth + toleranceCm) return false;
    if (machine.maxGsm && job._gsm > machine.maxGsm) return false;
    return true;
  }
  const jobCat =
    job.bagType === 'Thermal'
      ? 'Thermal'
      : job.bagType === 'Flour' || job.bagType === 'Sos' || job.bagType === 'V bottom' || job.bagType === 'Envelope'
      ? 'SOS'
      : job.bagDescription.toLowerCase().includes('flat')
      ? 'Flat'
      : 'Twist';
  const machCat = normalizeMachineCategory(machine.type);
  if (jobCat !== machCat) return false;
  if (machine.minBagWidth && job._widthCm < machine.minBagWidth - toleranceCm) return false;
  if (machine.maxBagWidth && job._widthCm > machine.maxBagWidth + toleranceCm) return false;
  if (machine.minGusset && job._gussetCm < machine.minGusset - toleranceCm) return false;
  if (machine.maxGusset && job._gussetCm > machine.maxGusset + toleranceCm) return false;
  if (machine.minGsm && job._gsm < machine.minGsm) return false;
  if (machine.maxGsm && job._gsm > machine.maxGsm) return false;
  return true;
}

function advanceWorkingHours(
  startIso: string,
  hoursToAdd: number,
  machineName: string,
  config: PlanningConfig
): string {
  const cursor = new Date(startIso);
  if (Number.isNaN(cursor.getTime())) {
    const now = new Date();
    now.setHours(config.workStartHour || 8, 0, 0, 0);
    cursor.setTime(now.getTime());
  }
  let remaining = Math.max(0.5, hoursToAdd);
  const holidayMap = new Map(config.publicHolidays.map((h) => [h.date, h]));
  let safetyLoop = 0;

  while (remaining > 0 && safetyLoop < 365 * 24) {
    safetyLoop++;
    const dateKey = cursor.toISOString().split('T')[0];
    const dayOfWeek = cursor.getDay();
    const holiday = holidayMap.get(dateKey);
    const isHolidayOff =
      holiday && !holiday.exceptions.some((e) => e.toLowerCase() === machineName.toLowerCase());

    if (dayOfWeek === config.offDay || isHolidayOff) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(config.workStartHour || 8, 0, 0, 0);
      continue;
    }

    const maint = config.plannedMaintenance.find((m) => {
      if (m.machine.toLowerCase() !== machineName.toLowerCase()) return false;
      const ms = new Date(m.startDateTime).getTime();
      const me = ms + m.durationHours * 3600000;
      return cursor.getTime() >= ms && cursor.getTime() < me;
    });
    if (maint) {
      const me = new Date(maint.startDateTime).getTime() + maint.durationHours * 3600000;
      cursor.setTime(me);
      continue;
    }

    const step = Math.min(1, remaining);
    cursor.setMinutes(cursor.getMinutes() + Math.round(step * 60));
    remaining -= step;
  }
  return cursor.toISOString();
}

export const PlanningSystemView: React.FC<PlanningSystemViewProps> = ({
  onBackToDashboard,
  onNavigateToCS,
  onNavigateToMRP,
  onNavigateToWarehouse,
  onNavigateToQuality,
  onNavigateToContainerOptimizer,
}) => {
  const [lifecycleOrderId, setLifecycleOrderId] = useState<string | null>(null);
  const {
    planningJobs: rawJobs,
    csOrders,
    warehouseStock: stockItems,
    allMachineDefinitions,
    planningConfig,
    scheduleShiftLogs,
    createCSOrder,
    createPlanningJob,
    updatePlanningJob,
    bulkUpdatePlanningJobs,
    createStockItem,
    updateStockItem,
    savePlanningConfig,
    upsertMachineSpecs,
    createCustomMachine,
    deleteCustomMachine,
    addScheduleShiftLogs,
    toggleShiftLogWatchlist,
    clearAllData,
  } = useErpData();
  const { permissions } = useAuth();
  const { language, toggleLanguage, t, isRTL, translateStatus, formatNumber } = useLanguage();

  const jobs = useMemo(() => enrichJobs(rawJobs, csOrders), [rawJobs, csOrders]);
  const printingMachines = useMemo(
    () =>
      allMachineDefinitions
        .filter((m) => m.category === 'Printing')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allMachineDefinitions]
  );
  const convertingMachines = useMemo(
    () =>
      allMachineDefinitions
        .filter((m) => m.category !== 'Printing')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allMachineDefinitions]
  );

  const [isDarkMode, setIsDarkMode] = useState(true);
  const [activeTab, setActiveTab] = useState<PlanningTabKey>('printing');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Per-tab dynamic column visibility initialized to all visible
  const [tabColumnsState, setTabColumnsState] = useState<Record<string, Record<string, boolean>>>(() => {
    const init: Record<string, Record<string, boolean>> = {};
    (Object.keys(TAB_COLUMNS) as Array<keyof typeof TAB_COLUMNS>).forEach((tab) => {
      init[tab] = {};
      TAB_COLUMNS[tab].forEach((c) => {
        init[tab][c.id] = true;
      });
    });
    return init;
  });
  const [showColumnsDropdown, setShowColumnsDropdown] = useState(false);

  // Toolbar Actions & Filters
  const [actionMachine, setActionMachine] = useState<string>('All Machines');
  const [filterMachine, setFilterMachine] = useState<string>('All Machines');
  const [clientFilter, setClientFilter] = useState('');
  const [poFilter, setPoFilter] = useState('');
  const [descFilter, setDescFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [bagTypeFilter, setBagTypeFilter] = useState<'All Types' | 'Immediate' | 'Scheduled'>('All Types');
  const [sortField, setSortField] = useState<'deadline' | 'orderDate' | 'deliveryDate' | 'qty' | 'customer'>('deadline');
  const [sortAsc, setSortAsc] = useState(true);

  // All POs filters
  const [allPoSearch, setAllPoSearch] = useState('');
  const [allPoStatusFilter, setAllPoStatusFilter] = useState('All Statuses');
  const [allPoTypeFilter, setAllPoTypeFilter] = useState('All Jobs');

  // Row selection in Unscheduled & Finding gaps highlight
  const [selectedUnscheduledIds, setSelectedUnscheduledIds] = useState<string[]>([]);
  const [gapHighlightIds, setGapHighlightIds] = useState<string[]>([]);

  // Modals & Utility Popover
  const [showQuickTools, setShowQuickTools] = useState(false);
  const [isWhatIfOpen, setIsWhatIfOpen] = useState(false);
  const [isImportChecklistOpen, setIsImportChecklistOpen] = useState(false);
  const [isCreateJobOpen, setIsCreateJobOpen] = useState(false);
  const [isCreateStockOpen, setIsCreateStockOpen] = useState(false);
  const [isProductivityModalOpen, setIsProductivityModalOpen] = useState(false);
  const [isCartonOptimizerOpen, setIsCartonOptimizerOpen] = useState(false);
  const [isMaterialReservationOpen, setIsMaterialReservationOpen] = useState(false);
  const [selectedJobDetailsId, setSelectedJobDetailsId] = useState<string | null>(null);
  const [isConfirmClearOpen, setIsConfirmClearOpen] = useState(false);
  const [isClearingData, setIsClearingData] = useState(false);
  const [isSqlSyncEnabled, setIsSqlSyncEnabled] = useState(true);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  // Column helpers
  const activeColumnTab: 'unscheduled' | 'printing' | 'converting' | 'all' | null =
    activeTab === 'unscheduled' || activeTab === 'printing' || activeTab === 'converting' || activeTab === 'all'
      ? activeTab
      : null;

  const isColVisible = (tab: 'unscheduled' | 'printing' | 'converting' | 'all', colId: string) =>
    tabColumnsState[tab]?.[colId] ?? true;

  const toggleCol = (tab: 'unscheduled' | 'printing' | 'converting' | 'all', colId: string) => {
    setTabColumnsState((prev) => ({
      ...prev,
      [tab]: {
        ...prev[tab],
        [colId]: !(prev[tab]?.[colId] ?? true),
      },
    }));
  };

  const setAllCols = (tab: 'unscheduled' | 'printing' | 'converting' | 'all', val: boolean) => {
    const next: Record<string, boolean> = {};
    TAB_COLUMNS[tab].forEach((c) => {
      next[c.id] = val;
    });
    setTabColumnsState((prev) => ({ ...prev, [tab]: next }));
  };

  // Tab Counts
  const unscheduledJobs = useMemo(() => jobs.filter((j) => j.status === 'Unscheduled'), [jobs]);
  const printingJobs = useMemo(() => {
    return jobs.filter((j) => {
      if (j.status !== 'Printing') return false;
      if (j.isTabExceptionVisible) return true;
      const start = (j.printPlannedStart || '').slice(0, 10);
      if (planningConfig.printingTabFrom && start && start < planningConfig.printingTabFrom) return false;
      if (planningConfig.printingTabTo && start && start > planningConfig.printingTabTo) return false;
      return true;
    });
  }, [jobs, planningConfig.printingTabFrom, planningConfig.printingTabTo]);

  const convertingJobs = useMemo(() => {
    return jobs.filter((j) => {
      if (j.status !== 'Converting') return false;
      if (j.isTabExceptionVisible) return true;
      const start = (j.convPlannedStart || '').slice(0, 10);
      if (planningConfig.convertingTabFrom && start && start < planningConfig.convertingTabFrom) return false;
      if (planningConfig.convertingTabTo && start && start > planningConfig.convertingTabTo) return false;
      return true;
    });
  }, [jobs, planningConfig.convertingTabFrom, planningConfig.convertingTabTo]);

  const digestCount = useMemo(
    () => new Set(scheduleShiftLogs.map((l) => l.jobId)).size,
    [scheduleShiftLogs]
  );

  // Common Filter Logic for Unscheduled / Printing / Converting
  const applyCommonFilters = (list: EnrichedPlanningJob[], stage: 'unscheduled' | 'printing' | 'converting') => {
    return list.filter((j) => {
      if (stage === 'printing') {
        if (actionMachine !== 'All Machines' && j._printMachine.toLowerCase() !== actionMachine.toLowerCase()) {
          return false;
        }
        if (filterMachine !== 'All Machines' && j._convMachine.toLowerCase() !== filterMachine.toLowerCase()) {
          return false;
        }
      } else if (stage === 'converting') {
        if (actionMachine !== 'All Machines' && j._convMachine.toLowerCase() !== actionMachine.toLowerCase()) {
          return false;
        }
        if (filterMachine !== 'All Machines' && j._convMachine.toLowerCase() !== filterMachine.toLowerCase()) {
          return false;
        }
      } else {
        if (filterMachine !== 'All Machines' && j._convMachine.toLowerCase() !== filterMachine.toLowerCase()) {
          return false;
        }
      }
      if (clientFilter && !j.customer.toLowerCase().includes(clientFilter.toLowerCase())) return false;
      if (
        poFilter &&
        !j.id.toLowerCase().includes(poFilter.toLowerCase()) &&
        !(j.poNumber || '').toLowerCase().includes(poFilter.toLowerCase())
      ) {
        return false;
      }
      if (descFilter && !j.bagDescription.toLowerCase().includes(descFilter.toLowerCase())) return false;
      if (bagTypeFilter === 'Immediate' && j.deliveryType !== 'Direct') return false;
      if (bagTypeFilter === 'Scheduled' && j.deliveryType === 'Direct') return false;
      const dateVal =
        stage === 'unscheduled'
          ? j.deadline
          : stage === 'printing'
          ? (j.printPlannedStart || j.deadline).slice(0, 10)
          : (j.convPlannedStart || j.deadline).slice(0, 10);
      if (fromDate && dateVal && dateVal < fromDate) return false;
      if (toDate && dateVal && dateVal > toDate) return false;
      return true;
    });
  };

  const filteredUnscheduled = useMemo(() => {
    const base = applyCommonFilters(unscheduledJobs, 'unscheduled');
    return [...base].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'deadline') cmp = (a.deadline || '').localeCompare(b.deadline || '');
      else if (sortField === 'orderDate') cmp = (a.jobOrderDate || '').localeCompare(b.jobOrderDate || '');
      else if (sortField === 'deliveryDate') cmp = (a.deliveryDate || '').localeCompare(b.deliveryDate || '');
      else if (sortField === 'qty') cmp = (a.qtyBags || 0) - (b.qtyBags || 0);
      else if (sortField === 'customer') cmp = a.customer.localeCompare(b.customer);
      return sortAsc ? cmp : -cmp;
    });
  }, [unscheduledJobs, filterMachine, clientFilter, poFilter, descFilter, bagTypeFilter, fromDate, toDate, sortField, sortAsc]);

  const groupedPrinting = useMemo(() => {
    const list = applyCommonFilters(printingJobs, 'printing');
    const groups = new Map<string, EnrichedPlanningJob[]>();
    for (const j of list) {
      const m = j._printMachine || 'Ekova2';
      if (!groups.has(m)) groups.set(m, []);
      groups.get(m)!.push(j);
    }
    groups.forEach((arr) =>
      arr.sort((a, b) => (a.priority ?? 9999) - (b.priority ?? 9999) || (a.deadline || '').localeCompare(b.deadline || ''))
    );
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [printingJobs, actionMachine, filterMachine, clientFilter, poFilter, descFilter, fromDate, toDate]);

  const groupedConverting = useMemo(() => {
    const list = applyCommonFilters(convertingJobs, 'converting');
    const groups = new Map<string, EnrichedPlanningJob[]>();
    for (const j of list) {
      const m = j._convMachine || 'Twist1';
      if (!groups.has(m)) groups.set(m, []);
      groups.get(m)!.push(j);
    }
    groups.forEach((arr) =>
      arr.sort((a, b) => (a.priority ?? 9999) - (b.priority ?? 9999) || (a.deadline || '').localeCompare(b.deadline || ''))
    );
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [convertingJobs, actionMachine, filterMachine, clientFilter, poFilter, descFilter, fromDate, toDate]);

  const filteredAllPos = useMemo(() => {
    return jobs.filter((j) => {
      if (allPoSearch) {
        const q = allPoSearch.toLowerCase();
        const match =
          j.id.toLowerCase().includes(q) ||
          (j.poNumber || '').toLowerCase().includes(q) ||
          j._erpCode.toLowerCase().includes(q) ||
          j.customer.toLowerCase().includes(q) ||
          j.bagDescription.toLowerCase().includes(q);
        if (!match) return false;
      }
      if (allPoStatusFilter !== 'All Statuses' && j.status !== allPoStatusFilter) return false;
      if (allPoTypeFilter === 'Printed Only' && j._colors === 0) return false;
      if (allPoTypeFilter === 'Plain Only' && j._colors > 0) return false;
      if (allPoTypeFilter === 'High Risk Only' && !j.isHighRisk) return false;
      return true;
    });
  }, [jobs, allPoSearch, allPoStatusFilter, allPoTypeFilter]);

  const handleClearFilters = () => {
    setFilterMachine('All Machines');
    setClientFilter('');
    setPoFilter('');
    setDescFilter('');
    setFromDate('');
    setToDate('');
    setBagTypeFilter('All Types');
  };

  // ============================================================================
  // REAL SCHEDULING ENGINE (Machine Capabilities + Admin Config + Sales Digest)
  // ============================================================================
  const computePrintingHours = (job: EnrichedPlanningJob, mDef?: MachineDefinition) => {
    const speedMpm = mDef?.speedMpm || job.printSpeedMpm || 200;
    const waste = planningConfig.printingWaste || 1.1;
    const eff = Math.max(0.2, (planningConfig.productionEfficiency || 90) / 100);
    const downtime = planningConfig.downtimeOverhead || 1.1;
    const remMeters = Math.max(0, job._meters * waste - (job.printProducedMeters || 0));
    const hrs = (remMeters / (speedMpm * 60 * eff)) * downtime + (planningConfig.safetyBufferHours || 0);
    return {
      speedMpm,
      hours: Math.max(0.5, Number(hrs.toFixed(1))),
    };
  };

  const computeConvertingHours = (job: EnrichedPlanningJob, mDef?: MachineDefinition) => {
    const speedPcsHr = mDef?.speedPcsHour || 7500;
    const eff = Math.max(0.2, (planningConfig.productionEfficiency || 90) / 100);
    const downtime = planningConfig.downtimeOverhead || 1.1;
    const waste = job.bagType === 'Thermal' ? planningConfig.thermalWaste || 1.05 : 1;
    const remQty = Math.max(0, (job.qtyBags - job.producedQty) * waste);
    const hrs = (remQty / (speedPcsHr * eff)) * downtime + (planningConfig.safetyBufferHours || 0);
    return {
      speedPcsHr,
      hours: Math.max(0.5, Number(hrs.toFixed(1))),
    };
  };

  const scheduleQueueAndPersist = async (
    targetJobs: EnrichedPlanningJob[],
    stage: 'Printing' | 'Converting',
    cause: DigestCause,
    jitSort = false,
    smartOptimize = false
  ) => {
    if (targetJobs.length === 0) {
      showToast(`No ${stage} jobs to reschedule.`);
      return;
    }

    const eligibleTargetJobs =
      stage === 'Printing'
        ? targetJobs.filter((j) => {
            const linkedCs = csOrders.find(
              (c) => c.id === j.id || c.id === j.csOrderId || (j.jobOrderNumber && c.jobOrderNumber === j.jobOrderNumber)
            );
            return canScheduleJobInPrinting({
              printedOrPlain: linkedCs?.printedOrPlain,
              isExternalPrinting: j.isExternalPrinting ?? linkedCs?.isExternalPrinting,
              printStatus: j.printStatus,
              colorsCount: j._colors,
              numberOfColors: linkedCs?.numberOfColors,
            }).allowed;
          })
        : targetJobs;

    if (eligibleTargetJobs.length === 0) {
      showToast(
        stage === 'Printing'
          ? 'No eligible Printed in-house jobs to schedule on Printing (Plain / External orders route directly to Converting).'
          : `No ${stage} jobs to reschedule.`
      );
      return;
    }

    const machineMap = new Map(allMachineDefinitions.map((m) => [m.name.toLowerCase(), m]));
    const byMachine = new Map<string, EnrichedPlanningJob[]>();

    for (const j of eligibleTargetJobs) {
      const mName = stage === 'Printing' ? j._printMachine : j._convMachine;
      if (!byMachine.has(mName)) byMachine.set(mName, []);
      byMachine.get(mName)!.push(j);
    }

    const updates: PlanningJob[] = [];
    const digestLogs: Omit<ScheduleShiftLog, 'id'>[] = [];
    const nowIso = new Date().toISOString();

    byMachine.forEach((list, mName) => {
      const mDef = machineMap.get(mName.toLowerCase());
      const locked = list.filter((j) => j.isLocked);
      let unlocked = list.filter((j) => !j.isLocked);

      if (jitSort) {
        unlocked = [...unlocked].sort((a, b) => (a.deadline || '').localeCompare(b.deadline || ''));
      } else if (smartOptimize) {
        unlocked = [...unlocked].sort(
          (a, b) =>
            a._widthCm - b._widthCm ||
            a._gussetCm - b._gussetCm ||
            (a.deadline || '').localeCompare(b.deadline || '')
        );
      } else {
        unlocked = [...unlocked].sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999));
      }

      const ordered = [...locked, ...unlocked];
      let cursorIso = new Date().toISOString();
      const baseCursor = new Date();
      baseCursor.setHours(planningConfig.workStartHour || 8, 0, 0, 0);
      cursorIso = baseCursor.toISOString();

      ordered.forEach((job, idx) => {
        const cleanOriginal: PlanningJob = rawJobs.find((r) => r.id === job.id) || job;
        const prevEnd = stage === 'Printing' ? job.printPlannedEnd : job.convPlannedEnd;

        if (stage === 'Printing') {
          const { speedMpm, hours } = computePrintingHours(job, mDef);
          const startIso = job.isLocked && job.printPlannedStart ? job.printPlannedStart : cursorIso;
          const endIso = advanceWorkingHours(startIso, hours, mName, planningConfig);
          cursorIso = endIso;

          updates.push({
            ...cleanOriginal,
            priority: idx + 1,
            printMachine: mName,
            machine: mName,
            printSpeedMpm: speedMpm,
            printHours: hours,
            printPlannedStart: startIso,
            printPlannedEnd: endIso,
            meters: job._meters,
            weightKg: job._weightKg,
            colorsCount: job._colors,
            gsm: job._gsm,
            paperWidthCm: job._paperWidthCm,
            paperColor: job._paperColor,
          });

          if (prevEnd && prevEnd.slice(0, 10) !== endIso.slice(0, 10)) {
            const deltaDays =
              (new Date(endIso).getTime() - new Date(prevEnd).getTime()) / 86400000;
            if (Math.abs(deltaDays) >= 0.2) {
              digestLogs.push({
                jobId: job.id,
                customer: job.customer,
                machine: mName,
                originalEdd: prevEnd.slice(0, 10),
                currentEdd: endIso.slice(0, 10),
                deltaDays: Number(deltaDays.toFixed(1)),
                cause,
                comment: `${stage} queue updated (${cause})`,
                timestamp: nowIso,
              });
            }
          }
        } else {
          const { hours } = computeConvertingHours(job, mDef);
          let startIso = job.isLocked && job.convPlannedStart ? job.convPlannedStart : cursorIso;

          if (
            planningConfig.schedulingMode === 'coupled' &&
            job._colors > 0 &&
            job.printPlannedEnd &&
            !job.isLocked
          ) {
            const anchorIso = planningConfig.printingOverlap
              ? job.printPlannedStart || job.printPlannedEnd
              : job.printPlannedEnd;
            const withTransfer = advanceWorkingHours(
              anchorIso,
              planningConfig.transferBufferHours || 3,
              mName,
              planningConfig
            );
            if (withTransfer > startIso) startIso = withTransfer;
          }

          const endIso = advanceWorkingHours(startIso, hours, mName, planningConfig);
          cursorIso = endIso;

          updates.push({
            ...cleanOriginal,
            priority: idx + 1,
            convertingMachine: mName,
            machine: mName,
            convHours: hours,
            convPlannedStart: startIso,
            convPlannedEnd: endIso,
          });

          if (prevEnd && prevEnd.slice(0, 10) !== endIso.slice(0, 10)) {
            const deltaDays =
              (new Date(endIso).getTime() - new Date(prevEnd).getTime()) / 86400000;
            if (Math.abs(deltaDays) >= 0.2) {
              digestLogs.push({
                jobId: job.id,
                customer: job.customer,
                machine: mName,
                originalEdd: prevEnd.slice(0, 10),
                currentEdd: endIso.slice(0, 10),
                deltaDays: Number(deltaDays.toFixed(1)),
                cause,
                comment: `${stage} queue updated (${cause})`,
                timestamp: nowIso,
              });
            }
          }
        }
      });
    });

    await bulkUpdatePlanningJobs(updates);
    if (digestLogs.length > 0) {
      await addScheduleShiftLogs(digestLogs);
    }
    showToast(`${stage} schedule recalculated across ${updates.length} order(s).`);
  };

  // Schedule from UNSCHEDULED tab using machine capabilities
  const handleScheduleUnscheduled = async () => {
    const targets =
      selectedUnscheduledIds.length > 0
        ? filteredUnscheduled.filter((j) => selectedUnscheduledIds.includes(j.id))
        : filteredUnscheduled;

    if (targets.length === 0) {
      showToast('Select or filter at least one unscheduled order first.');
      return;
    }

    const updates: PlanningJob[] = [];
    const nowCursor = new Date();
    nowCursor.setHours(planningConfig.workStartHour || 8, 0, 0, 0);
    const baseIso = nowCursor.toISOString();

    let skippedPlainPrintWarning = false;
    for (const job of targets) {
      const cleanOriginal = rawJobs.find((r) => r.id === job.id) || job;
      const linkedCs = csOrders.find(
        (c) => c.id === job.id || c.id === job.csOrderId || (job.jobOrderNumber && c.jobOrderNumber === job.jobOrderNumber)
      );
      const explicitConv =
        actionMachine !== 'All Machines' &&
        convertingMachines.find((m) => m.name === actionMachine);
      const explicitPrint =
        actionMachine !== 'All Machines' &&
        printingMachines.find((m) => m.name === actionMachine);

      // Find capability-compatible converting machine
      const chosenConv =
        explicitConv ||
        convertingMachines.find((m) =>
          isMachineCompatible(job, m, planningConfig.sizeToleranceCm)
        ) ||
        convertingMachines[0];

      // Determine whether job needs printing stage first (Plain & External OUT orders never enter Printing)
      const printEligibility = canScheduleJobInPrinting({
        printedOrPlain: linkedCs?.printedOrPlain,
        isExternalPrinting: job.isExternalPrinting ?? linkedCs?.isExternalPrinting,
        printStatus: job.printStatus,
        colorsCount: job._colors,
        numberOfColors: linkedCs?.numberOfColors,
      });
      if (explicitPrint && !printEligibility.allowed) {
        skippedPlainPrintWarning = true;
      }
      const needsPrinting = printEligibility.allowed && (Boolean(explicitPrint) || job._colors > 0);
      const isPlainOrder = linkedCs?.printedOrPlain === 'Plain' || (!printEligibility.allowed && job._colors === 0 && !job.isExternalPrinting && job.printStatus !== 'OUT');

      const chosenPrint =
        explicitPrint ||
        printingMachines.find((m) =>
          isMachineCompatible(job, m, planningConfig.sizeToleranceCm)
        ) ||
        printingMachines[0];

      const { speedMpm, hours: printHours } = computePrintingHours(job, chosenPrint);
      const { hours: convHours } = computeConvertingHours(job, chosenConv);

      const printStart = baseIso;
      const printEnd = advanceWorkingHours(printStart, printHours, chosenPrint?.name || 'Ekova2', planningConfig);
      const convStart = needsPrinting
        ? advanceWorkingHours(printEnd, planningConfig.transferBufferHours || 3, chosenConv?.name || 'Twist1', planningConfig)
        : baseIso;
      const convEnd = advanceWorkingHours(convStart, convHours, chosenConv?.name || 'Twist1', planningConfig);

      updates.push({
        ...cleanOriginal,
        status: needsPrinting ? 'Printing' : 'Converting',
        machine: needsPrinting ? chosenPrint?.name || 'Ekova2' : chosenConv?.name || 'Twist1',
        printMachine: needsPrinting ? chosenPrint?.name || 'Ekova2' : undefined,
        convertingMachine: chosenConv?.name || 'Twist1',
        printStatus: isPlainOrder ? 'Pending' : job.isExternalPrinting ? 'OUT' : 'In House',
        printSpeedMpm: needsPrinting ? speedMpm : undefined,
        printHours: needsPrinting ? printHours : undefined,
        printPlannedStart: needsPrinting ? printStart : undefined,
        printPlannedEnd: needsPrinting ? printEnd : undefined,
        convHours,
        convPlannedStart: convStart,
        convPlannedEnd: convEnd,
        meters: job._meters,
        weightKg: job._weightKg,
        colorsCount: isPlainOrder ? 0 : job._colors,
        gsm: job._gsm,
        paperWidthCm: job._paperWidthCm,
        paperColor: job._paperColor,
      });
    }

    await bulkUpdatePlanningJobs(updates);
    setSelectedUnscheduledIds([]);
    showToast(
      skippedPlainPrintWarning
        ? `Scheduled ${updates.length} order(s). Plain/External orders automatically bypassed Printing and routed to Converting.`
        : `Scheduled ${updates.length} order(s) using machine capabilities & admin buffers.`
    );
  };

  // Priority bump / lock / eye exception handlers
  const handleBumpPriority = async (
    job: EnrichedPlanningJob,
    machineGroup: EnrichedPlanningJob[],
    direction: -1 | 1,
    stage: 'Printing' | 'Converting'
  ) => {
    const idx = machineGroup.findIndex((x) => x.id === job.id);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= machineGroup.length) return;

    const a = machineGroup[idx];
    const b = machineGroup[swapIdx];
    const origA = rawJobs.find((r) => r.id === a.id) || a;
    const origB = rawJobs.find((r) => r.id === b.id) || b;

    const priA = a.priority ?? idx + 1;
    const priB = b.priority ?? swapIdx + 1;

    await bulkUpdatePlanningJobs([
      { ...origA, priority: priB },
      { ...origB, priority: priA },
    ]);

    const mName = stage === 'Printing' ? job._printMachine : job._convMachine;
    await addScheduleShiftLogs([
      {
        jobId: job.id,
        customer: job.customer,
        machine: mName,
        originalEdd: (stage === 'Printing' ? a.printPlannedEnd : a.convPlannedEnd)?.slice(0, 10) || job.deadline,
        currentEdd: (stage === 'Printing' ? b.printPlannedEnd : b.convPlannedEnd)?.slice(0, 10) || job.deadline,
        deltaDays: direction,
        cause: 'Priority change',
        comment: `Priority shifted ${direction < 0 ? 'up' : 'down'} on ${mName}`,
        timestamp: new Date().toISOString(),
      },
    ]);
  };

  const handleToggleLock = async (job: EnrichedPlanningJob) => {
    const orig = rawJobs.find((r) => r.id === job.id) || job;
    await updatePlanningJob({ ...orig, isLocked: !orig.isLocked });
  };

  const handleToggleEye = async (job: EnrichedPlanningJob) => {
    const orig = rawJobs.find((r) => r.id === job.id) || job;
    await updatePlanningJob({ ...orig, isTabExceptionVisible: !orig.isTabExceptionVisible });
  };

  const handleFindGaps = () => {
    const gaps = convertingJobs
      .filter((j) => {
        const hrs = j.convHours || 8;
        return hrs <= (planningConfig.loadBalanceThresholdHours || 12);
      })
      .map((j) => j.id);
    setGapHighlightIds(gaps);
    showToast(`Identified ${gaps.length} short-batch Converting order(s) suitable for gap filling.`);
  };

  // Excel Export via XLSX
  const handleExportExcel = (tabName: string) => {
    let rows: Record<string, any>[] = [];
    if (tabName === 'unscheduled') {
      rows = filteredUnscheduled.map((j) => ({
        Customer: j.customer,
        'Order No.': j.id,
        'Bag Description': j.bagDescription,
        'Qty (bags)': j.qtyBags,
        'On Hand': j.onHand,
        'Job Order Date': j.jobOrderDate,
        'Delivery Type': j.deliveryType,
        'Delivery Date': j.deliveryDate,
        Deadline: j.deadline,
        Cylinder: j.cylinder,
        'Bag Type': j.bagType,
        'Hand Color': j.handColor,
        'MRP Paper Ready': j.mrpPaperReady ? 'Yes' : 'No',
        'MRP Carton Ready': j.mrpCartonReady ? 'Yes' : 'No',
      }));
    } else if (tabName === 'printing') {
      rows = applyCommonFilters(printingJobs, 'printing').map((j, i) => ({
        'Pri.': j.priority ?? i + 1,
        'Order No.': j.id,
        Status: j.productionStatus,
        Machine: j._printMachine,
        Customer: j.customer,
        'Bag Description': j.bagDescription,
        'Qty Bags': j.qtyBags,
        'Qty+10%': Math.round(j.qtyBags * (planningConfig.printingWaste || 1.1)),
        Colors: j._colors,
        Cylinder: j.cylinder,
        Meters: j._meters,
        Produced: j.printProducedMeters || 0,
        Remaining: Math.max(0, j._meters - (j.printProducedMeters || 0)),
        'Paper W.': j._paperWidthCm,
        'Planned Start': formatPlanDateTime(j.printPlannedStart),
        'Planned End': formatPlanDateTime(j.printPlannedEnd),
        'GM/M²': j._gsm,
        'Weight (kg)': j._weightKg,
      }));
    } else if (tabName === 'converting') {
      rows = applyCommonFilters(convertingJobs, 'converting').map((j, i) => ({
        'Pri.': j.priority ?? i + 1,
        'Order No.': j.id,
        Status: j.productionStatus,
        Machine: j._convMachine,
        Customer: j.customer,
        'Bag Description': j.bagDescription,
        'Order Qty': j.qtyBags,
        'Print Status': j.printStatus,
        Produced: j.producedQty,
        Remaining: Math.max(0, j.qtyBags - j.producedQty),
        '% Done': `${j.progressPercent || 0}%`,
        'Planned Start': formatPlanDateTime(j.convPlannedStart),
        'Planned End': formatPlanDateTime(j.convPlannedEnd),
        W: j._widthCm,
        G: j._gussetCm,
        L: j._lengthCm,
        Deadline: j.deadline,
      }));
    } else {
      rows = filteredAllPos.map((j) => ({
        'Order No.': j.id,
        Customer: j.customer,
        'Bag Description': j.bagDescription,
        'Order Qty': j.qtyBags,
        Converting: j._convMachine,
        'Conv. Status': j.status === 'Completed' ? 'Completed' : j.productionStatus,
        'Conv. Produced': j.producedQty,
        Printing: j._printMachine,
        'Print Status': j.printStatus,
        'Print Produced (m)': j.printProducedMeters || 0,
        'Ship Date': j.shipDate || j.deliveryDate,
      }));
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tabName.toUpperCase());
    XLSX.writeFile(wb, `packtec_${tabName}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  // Shift log handler
  const handleAddShiftLog = async (jobId: string, log: ProductionShiftLog) => {
    const target = rawJobs.find((j) => j.id === jobId);
    if (!target) return;

    const newProducedQty = (target.producedQty || 0) + log.quantity;
    const newProgressPercent = target.qtyBags > 0 ? Math.round((newProducedQty / target.qtyBags) * 100) : 0;
    let autoStatus: PlanningJob['productionStatus'] = 'In Progress';
    let autoJobStatus = target.status;

    if (newProgressPercent >= 110) {
      autoStatus = 'Over Production';
      autoJobStatus = 'Completed';
    } else if (newProgressPercent >= 100) {
      autoStatus = 'Completed';
      autoJobStatus = 'Completed';
    }

    await updatePlanningJob({
      ...target,
      producedQty: newProducedQty,
      scrapQty: (target.scrapQty || 0) + log.scrap,
      progressPercent: newProgressPercent,
      productionStatus: autoStatus,
      status: autoJobStatus,
      shiftLogs: [log, ...(target.shiftLogs || [])],
    });

    if (isSqlSyncEnabled) {
      const paperReel = stockItems.find(
        (item) => item.category === 'Paper Reels' && item.availableStock > 0.5
      );
      if (paperReel) {
        await updateStockItem({
          ...paperReel,
          availableStock: Math.max(0, Math.round((paperReel.availableStock - 0.2) * 10) / 10),
        });
      }
    }
  };

  const handleApplyCartonSpecs = async (
    jobId: string,
    specs: {
      cartonWidth: number;
      cartonLength: number;
      cartonHeight: number;
      cartonTolerance: number;
      cartonsNeeded: number;
    }
  ) => {
    const target = rawJobs.find((j) => j.id === jobId);
    if (!target) return;
    await updatePlanningJob({
      ...target,
      cartonWidth: specs.cartonWidth,
      cartonLength: specs.cartonLength,
      cartonHeight: specs.cartonHeight,
      cartonTolerance: specs.cartonTolerance,
      cartonsNeeded: specs.cartonsNeeded,
      cartonsReserved: specs.cartonsNeeded,
      mrpCartonReady: true,
    });
    showToast(`Updated carton specs for #${jobId}.`);
  };

  const handleUpdateReservation = async (
    jobId: string,
    reservation: {
      status: 'Reserved' | 'Partial' | 'Not Reserved';
      cartonsReserved: number;
      paperStockReserved: number;
    }
  ) => {
    const target = rawJobs.find((j) => j.id === jobId);
    if (!target) return;
    await updatePlanningJob({
      ...target,
      materialReservationStatus: reservation.status,
      cartonsReserved: reservation.cartonsReserved,
      paperStockReserved: reservation.paperStockReserved,
      mrpPaperReady: reservation.status === 'Reserved',
      mrpCartonReady: reservation.status === 'Reserved',
    });
  };

  const activeDetailJob = rawJobs.find((j) => j.id === selectedJobDetailsId) || null;

  // Shared Styling Helpers
  const shellBg = isDarkMode ? 'bg-[#070B14] text-slate-100' : 'bg-[#F8FAFC] text-slate-800';
  const headerBg = isDarkMode ? 'bg-[#0A101E] border-slate-800/90' : 'bg-white border-slate-200';
  const navBarBg = isDarkMode ? 'bg-[#0D1322] border-slate-800' : 'bg-white border-slate-200';
  const inputBg = isDarkMode
    ? 'bg-[#090E1A] border-slate-700/80 text-slate-200 placeholder:text-slate-500'
    : 'bg-white border-slate-300 text-slate-800 placeholder:text-slate-400';
  const tableCardBg = isDarkMode ? 'bg-[#0B1120] border-slate-800/90' : 'bg-white border-slate-200';
  const rowHover = isDarkMode ? 'hover:bg-slate-800/35' : 'hover:bg-slate-50';

  const statusBadgeCls = (status: PlanningJob['productionStatus']) => {
    if (status === 'In Progress') return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
    if (status === 'Completed' || status === 'Over Production')
      return 'bg-sky-500/15 text-sky-400 border-sky-500/30';
    return 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';
  };

  const printBadgeCls = (ps: PlanningJob['printStatus']) => {
    if (ps === 'OUT') return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
    if (ps === 'In House') return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
    return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
  };

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className={`min-h-screen flex flex-col antialiased transition-colors ${shellBg}`}>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP HEADER BAR */}
      <header className={`px-4 sm:px-6 py-2.5 border-b sticky top-0 z-30 ${headerBg}`}>
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400/60 shrink-0" />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-black tracking-wide">
                <span className={isDarkMode ? 'text-white' : 'text-slate-900'}>PACKTEC</span>
                <span className="text-amber-400">{t('planning.title', 'PLANNING SYSTEM')}</span>
              </div>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                {t('nav.planningSystem', 'PRODUCTION PLANNING & SCHEDULING')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <RealtimeControlWidget />

            <button
              type="button"
              onClick={toggleLanguage}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer ${
                isDarkMode
                  ? 'bg-[#10192D] border-slate-700 text-slate-200 hover:border-emerald-500/60'
                  : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
              title={t('common.language', 'Language')}
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>{language === 'ar' ? 'EN' : 'عربي'}</span>
            </button>

            <button
              onClick={() => setIsDarkMode((d) => !d)}
              className={`p-2 rounded-lg border cursor-pointer ${
                isDarkMode
                  ? 'bg-[#10192D] border-slate-700 text-slate-300 hover:text-amber-400'
                  : 'bg-slate-50 border-slate-300 text-slate-600 hover:bg-slate-100'
              }`}
              title="Toggle Theme"
            >
              {isDarkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <button
              onClick={() => setIsWhatIfOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                isDarkMode
                  ? 'bg-[#10192D] border-slate-700 text-slate-200 hover:border-cyan-500/60'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5 text-cyan-400" />
              <span>What-If</span>
            </button>

            {/* Quick Tools / Modals Menu */}
            <div className="relative">
              <button
                onClick={() => setShowQuickTools((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer ${
                  isDarkMode
                    ? 'bg-[#10192D] border-slate-700 text-slate-200 hover:border-cyan-500/60'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
                title="Production Tools (New Order, Shift Entry, Carton Optimizer, Warehouse)"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
              </button>
              {showQuickTools && (
                <div
                  className={`absolute right-0 mt-1.5 w-56 rounded-xl border p-1.5 shadow-2xl z-40 space-y-1 ${
                    isDarkMode ? 'bg-[#0D1322] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                  }`}
                >
                  <button
                    onClick={() => {
                      setIsCreateJobOpen(true);
                      setShowQuickTools(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold hover:bg-emerald-500/15 text-emerald-400 cursor-pointer text-left"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ New Job Order</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsProductivityModalOpen(true);
                      setShowQuickTools(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold hover:bg-indigo-500/15 text-indigo-300 cursor-pointer text-left"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Productivity Entry</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsCartonOptimizerOpen(true);
                      setShowQuickTools(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold hover:bg-amber-500/15 text-amber-400 cursor-pointer text-left"
                  >
                    <Boxes className="w-3.5 h-3.5" />
                    <span>Carton Optimizer</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsMaterialReservationOpen(true);
                      setShowQuickTools(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold hover:bg-teal-500/15 text-teal-400 cursor-pointer text-left"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>Warehouse &amp; Stock</span>
                  </button>
                  <button
                    onClick={() => {
                      setIsCreateStockOpen(true);
                      setShowQuickTools(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold hover:bg-slate-800 cursor-pointer text-left"
                  >
                    <Plus className="w-3.5 h-3.5 text-slate-400" />
                    <span>+ Add Stock Item</span>
                  </button>
                  {onNavigateToContainerOptimizer && permissions.canAccessContainerOptimizer && (
                    <button
                      onClick={() => {
                        onNavigateToContainerOptimizer();
                        setShowQuickTools(false);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold hover:bg-slate-800 cursor-pointer text-left"
                    >
                      <Package className="w-3.5 h-3.5 text-amber-400" />
                      <span>3D Container Optimizer</span>
                    </button>
                  )}
                  {permissions.isAdmin && (rawJobs.length > 0 || stockItems.length > 0) && (
                    <button
                      onClick={() => {
                        setIsConfirmClearOpen(true);
                        setShowQuickTools(false);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold hover:bg-rose-500/15 text-rose-400 cursor-pointer text-left"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear All Data</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {permissions.canAccessMRPMaterials && onNavigateToMRP && (
              <button
                onClick={onNavigateToMRP}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                  isDarkMode
                    ? 'bg-[#10192D] border-slate-700 text-slate-200 hover:border-amber-500/60'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Boxes className="w-3.5 h-3.5 text-amber-400" />
                <span>{t('nav.materials', 'MRP Materials')}</span>
              </button>
            )}

            {permissions.canAccessWarehouseSystem && onNavigateToWarehouse && (
              <button
                onClick={() => onNavigateToWarehouse()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                  isDarkMode
                    ? 'bg-[#10192D] border-slate-700 text-slate-200 hover:border-sky-500/60'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Warehouse className="w-3.5 h-3.5 text-sky-400" />
                <span>{t('nav.warehouseWms', 'Warehouse (WMS)')}</span>
              </button>
            )}

            {permissions.canAccessQualitySystem && onNavigateToQuality && (
              <button
                onClick={onNavigateToQuality}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                  isDarkMode
                    ? 'bg-[#10192D] border-slate-700 text-slate-200 hover:border-emerald-500/60'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>{t('header.quality', 'Quality QMS')}</span>
              </button>
            )}

            {permissions.canAccessCS && (
              <button
                onClick={onNavigateToCS}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                  isDarkMode
                    ? 'bg-[#10192D] border-slate-700 text-slate-200 hover:border-emerald-500/60'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Headphones className="w-3.5 h-3.5 text-slate-400" />
                <span>{t('header.csSystem', 'CS System')}</span>
              </button>
            )}

            <button
              onClick={onBackToDashboard}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${
                isDarkMode
                  ? 'bg-[#10192D] border-slate-700 text-slate-200 hover:border-blue-500/60'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-slate-400" />
              <span>{t('nav.dashboard', 'Dashboard')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTAINER */}
      <main className="flex-1 p-4 sm:p-5 max-w-[1600px] w-full mx-auto space-y-4">
        {/* 8-TAB NAVIGATION BAR */}
        <div className={`rounded-xl border px-2 pt-1.5 overflow-x-auto ${navBarBg}`}>
          <div
            role="tablist"
            aria-label="Planning System Sections"
            className="flex items-center gap-1 min-w-max"
          >
            {(
              [
                {
                  id: 'unscheduled',
                  label: t('planning.tab.unscheduled', 'UNSCHEDULED'),
                  icon: Clock,
                  badge: unscheduledJobs.length,
                  badgeCls: 'bg-amber-500 text-slate-950',
                },
                {
                  id: 'printing',
                  label: t('planning.tab.printing', 'PRINTING POS'),
                  icon: Printer,
                  badge: printingJobs.length,
                  badgeCls: 'bg-amber-500 text-slate-950',
                },
                {
                  id: 'printing_analysis',
                  label: t('planning.tab.printingAnalysis', 'PRINTING PLAN ANALYSIS'),
                  icon: BarChart3,
                },
                {
                  id: 'converting',
                  label: t('planning.tab.converting', 'CONVERTING POS'),
                  icon: RefreshCw,
                  badge: convertingJobs.length,
                  badgeCls: 'bg-amber-500 text-slate-950',
                },
                {
                  id: 'all',
                  label: t('planning.tab.all', 'ALL POS'),
                  icon: TableIcon,
                },
                {
                  id: 'summary',
                  label: t('planning.tab.summary', 'PRODUCTION SUMMARY'),
                  icon: TrendingUp,
                },
                {
                  id: 'digest',
                  label: t('planning.tab.digest', 'SALES DIGEST'),
                  icon: History,
                  badge: digestCount,
                  badgeCls: 'bg-rose-500 text-white',
                },
                {
                  id: 'admin',
                  label: t('planning.tab.admin', 'ADMIN'),
                  icon: Settings,
                },
              ] as Array<{
                id: PlanningTabKey;
                label: string;
                icon: React.ComponentType<{ className?: string }>;
                badge?: number;
                badgeCls?: string;
              }>
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setShowColumnsDropdown(false);
                    setActionMachine('All Machines');
                    handleClearFilters();
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold tracking-wider whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-amber-400 text-amber-400 bg-amber-400/5'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-black tabular-nums ${tab.badgeCls}`}
                    >
                      {formatNumber(tab.badge, 0)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* SHARED TOOLBAR FOR UNSCHEDULED / PRINTING POS / CONVERTING POS */}
        {(activeTab === 'unscheduled' || activeTab === 'printing' || activeTab === 'converting') && (
          <div className="space-y-2.5 text-xs">
            {/* Row 1: ACTIONS */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 w-16">
                {t('common.actions', 'ACTIONS')}
              </span>

              <select
                value={actionMachine}
                onChange={(e) => setActionMachine(e.target.value)}
                className={`rounded-lg border px-3 py-1.5 font-semibold min-w-[150px] ${inputBg}`}
              >
                <option value="All Machines">{t('common.allMachines', 'All Machines')}</option>
                {(activeTab === 'printing' ? printingMachines : convertingMachines).map((m) => (
                  <option key={m.id} value={m.name}>
                    {m.name}
                  </option>
                ))}
              </select>

              {activeTab === 'unscheduled' && (
                <>
                  <button
                    onClick={handleScheduleUnscheduled}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black cursor-pointer"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    <span>{t('planning.btn.schedule', 'SCHEDULE')}</span>
                  </button>
                  <button
                    onClick={() => handleExportExcel('unscheduled')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t('common.exportExcel', 'EXPORT')}</span>
                  </button>
                  <button
                    onClick={() => setIsImportChecklistOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 font-bold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t('common.importOrder', 'IMPORT ORDER')}</span>
                  </button>
                  <button
                    onClick={() => setIsCreateJobOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('common.newOrder', 'NEW ORDER')}</span>
                  </button>
                </>
              )}

              {activeTab === 'printing' && (
                <>
                  <button
                    onClick={() =>
                      scheduleQueueAndPersist(
                        applyCommonFilters(printingJobs, 'printing'),
                        'Printing',
                        'Manual reschedule',
                        false
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 font-black cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{t('planning.btn.rescheduleAll', 'RESCHEDULE ALL')}</span>
                  </button>
                  <button
                    onClick={() =>
                      scheduleQueueAndPersist(
                        applyCommonFilters(printingJobs, 'printing'),
                        'Printing',
                        'Recalc cascade',
                        true
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 font-bold cursor-pointer"
                  >
                    <span>{t('planning.btn.jitSchedule', 'JIT SCHEDULE')}</span>
                  </button>
                  <button
                    onClick={() => handleExportExcel('printing')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t('common.exportExcel', 'EXPORT')}</span>
                  </button>
                </>
              )}

              {activeTab === 'converting' && (
                <>
                  <button
                    onClick={() =>
                      scheduleQueueAndPersist(
                        applyCommonFilters(convertingJobs, 'converting'),
                        'Converting',
                        'Manual reschedule',
                        false,
                        false
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 font-black cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{t('planning.btn.rescheduleAll', 'RESCHEDULE ALL')}</span>
                  </button>
                  <button
                    onClick={() =>
                      scheduleQueueAndPersist(
                        applyCommonFilters(convertingJobs, 'converting'),
                        'Converting',
                        'Recalc cascade',
                        false,
                        true
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-300 font-bold cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t('planning.btn.smartOptimize', 'SMART OPTIMIZE')}</span>
                  </button>
                  <button
                    onClick={handleFindGaps}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border font-bold cursor-pointer ${
                      isDarkMode
                        ? 'border-slate-700 bg-[#0D1322] text-slate-300 hover:bg-slate-800'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{t('planning.btn.findGaps', 'FIND GAPS')}</span>
                  </button>
                  <button
                    onClick={() => handleExportExcel('converting')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t('common.exportExcel', 'EXPORT')}</span>
                  </button>
                </>
              )}
            </div>

            {/* Row 2: FILTERS */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 w-16">
                {t('common.status', 'FILTERS')}
              </span>

              {(activeTab === 'printing' || activeTab === 'converting') && (
                <select
                  value={filterMachine}
                  onChange={(e) => setFilterMachine(e.target.value)}
                  className={`rounded-lg border px-3 py-1.5 font-semibold min-w-[150px] ${inputBg}`}
                >
                  <option value="All Machines">{t('common.allMachines', 'All Machines')}</option>
                  {convertingMachines.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="text"
                placeholder="Client..."
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                className={`rounded-lg border px-2.5 py-1.5 w-32 ${inputBg}`}
              />
              <input
                type="text"
                placeholder="PO Number..."
                value={poFilter}
                onChange={(e) => setPoFilter(e.target.value)}
                className={`rounded-lg border px-2.5 py-1.5 w-32 ${inputBg}`}
              />
              <input
                type="text"
                placeholder="Bag Description..."
                value={descFilter}
                onChange={(e) => setDescFilter(e.target.value)}
                className={`rounded-lg border px-2.5 py-1.5 w-36 ${inputBg}`}
              />
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className={`rounded-lg border px-2.5 py-1.5 font-mono ${inputBg}`}
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className={`rounded-lg border px-2.5 py-1.5 font-mono ${inputBg}`}
              />

              {activeTab === 'unscheduled' && (
                <>
                  <select
                    value={bagTypeFilter}
                    onChange={(e) =>
                      setBagTypeFilter(e.target.value as 'All Types' | 'Immediate' | 'Scheduled')
                    }
                    className={`rounded-lg border px-2.5 py-1.5 font-semibold ${inputBg}`}
                  >
                    <option value="All Types">All Types</option>
                    <option value="Immediate">Immediate</option>
                    <option value="Scheduled">Scheduled</option>
                  </select>

                  <select
                    value={sortField}
                    onChange={(e) => setSortField(e.target.value as typeof sortField)}
                    className={`rounded-lg border px-2.5 py-1.5 font-semibold ${inputBg}`}
                  >
                    <option value="deadline">⇅ Deadline</option>
                    <option value="orderDate">⇅ Job Order Date</option>
                    <option value="deliveryDate">⇅ Delivery Date</option>
                    <option value="qty">⇅ Qty (bags)</option>
                    <option value="customer">⇅ Customer</option>
                  </select>

                  <button
                    onClick={() => setSortAsc((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg border font-bold cursor-pointer ${inputBg}`}
                    title="Toggle sort direction"
                  >
                    {sortAsc ? '↑' : '↓'}
                  </button>
                </>
              )}

              <button
                onClick={handleClearFilters}
                className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${inputBg}`}
              >
                CLEAR
              </button>
            </div>
          </div>
        )}

        {/* ALL POS TOOLBAR */}
        {activeTab === 'all' && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                placeholder="Search PO#, ERP code, description..."
                value={allPoSearch}
                onChange={(e) => setAllPoSearch(e.target.value)}
                className={`rounded-lg border px-3 py-1.5 w-60 ${inputBg}`}
              />
              <select
                value={allPoStatusFilter}
                onChange={(e) => setAllPoStatusFilter(e.target.value)}
                className={`rounded-lg border px-3 py-1.5 font-semibold ${inputBg}`}
              >
                <option value="All Statuses">All Statuses</option>
                <option value="Unscheduled">Unscheduled</option>
                <option value="Printing">Printing</option>
                <option value="Converting">Converting</option>
                <option value="Completed">Completed</option>
              </select>
              <select
                value={allPoTypeFilter}
                onChange={(e) => setAllPoTypeFilter(e.target.value)}
                className={`rounded-lg border px-3 py-1.5 font-semibold ${inputBg}`}
              >
                <option value="All Jobs">All Jobs</option>
                <option value="Printed Only">Printed Only</option>
                <option value="Plain Only">Plain Only</option>
                <option value="High Risk Only">High Risk Only</option>
              </select>
              <span className="text-slate-400 font-mono">{filteredAllPos.length} jobs</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => showToast('Refreshed All POs snapshot.')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${inputBg}`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>REFRESH</span>
              </button>
              <button
                onClick={() => handleExportExcel('all')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>EXPORT</span>
              </button>
            </div>
          </div>
        )}

        {/* DYNAMIC COLUMNS ▾ DROPDOWN BAR */}
        {activeColumnTab && (
          <div className="flex justify-end relative">
            <button
              onClick={() => setShowColumnsDropdown((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                isDarkMode
                  ? 'bg-[#0D1322] border-slate-700 text-slate-300 hover:border-slate-500'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>COLUMNS ▾</span>
            </button>

            {showColumnsDropdown && (
              <div
                className={`absolute right-0 top-10 w-64 rounded-xl border p-3 shadow-2xl z-40 ${
                  isDarkMode ? 'bg-[#0D1322] border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <div className="grid grid-cols-2 gap-2 mb-2.5">
                  <button
                    onClick={() => setAllCols(activeColumnTab, true)}
                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      isDarkMode ? 'border-slate-700 bg-slate-800/70 hover:bg-slate-700' : 'border-slate-300 bg-slate-50'
                    }`}
                  >
                    SELECT ALL
                  </button>
                  <button
                    onClick={() => setAllCols(activeColumnTab, false)}
                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      isDarkMode ? 'border-slate-700 bg-slate-800/70 hover:bg-slate-700' : 'border-slate-300 bg-slate-50'
                    }`}
                  >
                    UNSELECT ALL
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto space-y-1 pr-1">
                  {TAB_COLUMNS[activeColumnTab].map((col) => (
                    <label
                      key={col.id}
                      className="flex items-center gap-2.5 px-2 py-1 rounded hover:bg-slate-800/40 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={isColVisible(activeColumnTab, col.id)}
                        onChange={() => toggleCol(activeColumnTab, col.id)}
                        className="accent-sky-500"
                      />
                      <span>{col.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 1: UNSCHEDULED                                               */}
        {/* ================================================================ */}
        {activeTab === 'unscheduled' && (
          <div className={`rounded-xl border overflow-x-auto ${tableCardBg}`}>
            <table className="w-full text-xs text-left whitespace-nowrap">
              <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  {isColVisible('unscheduled', 'select') && (
                    <th className="px-3 py-3 w-8">
                      <input
                        type="checkbox"
                        checked={
                          filteredUnscheduled.length > 0 &&
                          selectedUnscheduledIds.length === filteredUnscheduled.length
                        }
                        onChange={(e) =>
                          setSelectedUnscheduledIds(
                            e.target.checked ? filteredUnscheduled.map((j) => j.id) : []
                          )
                        }
                        className="accent-sky-500 cursor-pointer"
                      />
                    </th>
                  )}
                  {isColVisible('unscheduled', 'customer') && <th className="px-3 py-3">CUSTOMER</th>}
                  {isColVisible('unscheduled', 'orderNo') && <th className="px-3 py-3">ORDER NO.</th>}
                  {isColVisible('unscheduled', 'bagDescription') && <th className="px-3 py-3">BAG DESCRIPTION</th>}
                  {isColVisible('unscheduled', 'qtyBags') && <th className="px-3 py-3 text-right">QTY (BAGS)</th>}
                  {isColVisible('unscheduled', 'onHand') && <th className="px-3 py-3 text-right">ON HAND</th>}
                  {isColVisible('unscheduled', 'jobOrderDate') && <th className="px-3 py-3">JOB ORDER DATE</th>}
                  {isColVisible('unscheduled', 'deliveryType') && <th className="px-3 py-3">DELIVERY TYPE</th>}
                  {isColVisible('unscheduled', 'deliveryDate') && <th className="px-3 py-3">DELIVERY DATE</th>}
                  {isColVisible('unscheduled', 'deadline') && <th className="px-3 py-3">DEADLINE</th>}
                  {isColVisible('unscheduled', 'cylinder') && <th className="px-3 py-3 text-right">CYLINDER</th>}
                  {isColVisible('unscheduled', 'bagType') && <th className="px-3 py-3">BAG TYPE</th>}
                  {isColVisible('unscheduled', 'handColor') && <th className="px-3 py-3">HAND COLOR</th>}
                  {isColVisible('unscheduled', 'mrpPaperReady') && <th className="px-3 py-3 text-center">MRP PAPER READY</th>}
                  {isColVisible('unscheduled', 'mrpCartonReady') && <th className="px-3 py-3 text-center">MRP CARTON READY</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredUnscheduled.length === 0 ? (
                  <tr>
                    <td colSpan={15} className="py-12 text-center text-slate-500">
                      No unscheduled orders. Create a new Job Order or clear filters.
                    </td>
                  </tr>
                ) : (
                  filteredUnscheduled.map((j) => (
                    <tr key={j.id} className={rowHover}>
                      {isColVisible('unscheduled', 'select') && (
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={selectedUnscheduledIds.includes(j.id)}
                            onChange={(e) =>
                              setSelectedUnscheduledIds((prev) =>
                                e.target.checked ? [...prev, j.id] : prev.filter((x) => x !== j.id)
                              )
                            }
                            className="accent-sky-500 cursor-pointer"
                          />
                        </td>
                      )}
                      {isColVisible('unscheduled', 'customer') && <td className="px-3 py-2.5 font-medium">{j.customer}</td>}
                      {isColVisible('unscheduled', 'orderNo') && (
                        <td
                          onClick={() => setSelectedJobDetailsId(j.id)}
                          className="px-3 py-2.5 font-mono font-bold text-sky-400 cursor-pointer hover:underline"
                        >
                          {j.id}
                        </td>
                      )}
                      {isColVisible('unscheduled', 'bagDescription') && <td className="px-3 py-2.5">{j.bagDescription}</td>}
                      {isColVisible('unscheduled', 'qtyBags') && (
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {(j.qtyBags || 0).toLocaleString()}
                        </td>
                      )}
                      {isColVisible('unscheduled', 'onHand') && (
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-400">
                          {j.onHand ? j.onHand.toLocaleString() : '—'}
                        </td>
                      )}
                      {isColVisible('unscheduled', 'jobOrderDate') && (
                        <td className="px-3 py-2.5 text-slate-400">{formatShortDate(j.jobOrderDate)}</td>
                      )}
                      {isColVisible('unscheduled', 'deliveryType') && (
                        <td className="px-3 py-2.5">{j.deliveryType === 'Direct' ? 'Immediate' : j.deliveryType}</td>
                      )}
                      {isColVisible('unscheduled', 'deliveryDate') && (
                        <td className="px-3 py-2.5 text-slate-300">{formatShortDate(j.deliveryDate)}</td>
                      )}
                      {isColVisible('unscheduled', 'deadline') && (
                        <td className="px-3 py-2.5 font-mono font-bold text-rose-400">
                          {formatShortDate(j.deadline)}
                        </td>
                      )}
                      {isColVisible('unscheduled', 'cylinder') && (
                        <td className="px-3 py-2.5 text-right font-mono">{j.cylinder || '—'}</td>
                      )}
                      {isColVisible('unscheduled', 'bagType') && <td className="px-3 py-2.5">{j.bagType}</td>}
                      {isColVisible('unscheduled', 'handColor') && <td className="px-3 py-2.5">{j.handColor || '—'}</td>}
                      {isColVisible('unscheduled', 'mrpPaperReady') && (
                        <td className="px-3 py-2.5 text-center">
                          <span className={j.mrpPaperReady ? 'text-emerald-400 font-bold' : 'text-amber-400'}>
                            {j.mrpPaperReady ? translateStatus('Ready') : translateStatus('Pending')}
                          </span>
                        </td>
                      )}
                      {isColVisible('unscheduled', 'mrpCartonReady') && (
                        <td className="px-3 py-2.5 text-center">
                          <span className={j.mrpCartonReady ? 'text-emerald-400 font-bold' : 'text-amber-400'}>
                            {j.mrpCartonReady ? translateStatus('Ready') : translateStatus('Pending')}
                          </span>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: PRINTING POS                                              */}
        {/* ================================================================ */}
        {activeTab === 'printing' && (
          <div className={`rounded-xl border overflow-x-auto ${tableCardBg}`}>
            <table className="w-full text-xs text-left whitespace-nowrap">
              <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  {isColVisible('printing', 'eye') && <th className="px-2.5 py-3 text-center">👁</th>}
                  {isColVisible('printing', 'pri') && <th className="px-2.5 py-3">PRI.</th>}
                  {isColVisible('printing', 'orderNo') && <th className="px-3 py-3">ORDER NO.</th>}
                  {isColVisible('printing', 'status') && <th className="px-3 py-3">STATUS</th>}
                  {isColVisible('printing', 'machine') && <th className="px-3 py-3">MACHINE</th>}
                  {isColVisible('printing', 'customer') && <th className="px-3 py-3">CUSTOMER</th>}
                  {isColVisible('printing', 'bagDescription') && <th className="px-3 py-3">BAG DESCRIPTION</th>}
                  {isColVisible('printing', 'qtyBags') && <th className="px-3 py-3 text-right">QTY BAGS</th>}
                  {isColVisible('printing', 'qtyPlus10') && <th className="px-3 py-3 text-right">QTY+10%</th>}
                  {isColVisible('printing', 'colors') && <th className="px-3 py-3 text-right">COLORS</th>}
                  {isColVisible('printing', 'cylinder') && <th className="px-3 py-3 text-right">CYLINDER</th>}
                  {isColVisible('printing', 'meters') && <th className="px-3 py-3 text-right">METERS</th>}
                  {isColVisible('printing', 'produced') && <th className="px-3 py-3 text-right">PRODUCED</th>}
                  {isColVisible('printing', 'remaining') && <th className="px-3 py-3 text-right">REMAINING</th>}
                  {isColVisible('printing', 'boundel') && <th className="px-3 py-3 text-right">BOUNDEL</th>}
                  {isColVisible('printing', 'paperW') && <th className="px-3 py-3 text-right">PAPER W.</th>}
                  {isColVisible('printing', 'plannedStart') && <th className="px-3 py-3">PLANNED START</th>}
                  {isColVisible('printing', 'plannedEnd') && <th className="px-3 py-3">PLANNED END</th>}
                  {isColVisible('printing', 'convertingStart') && <th className="px-3 py-3">CONVERTING START</th>}
                  {isColVisible('printing', 'hours') && <th className="px-3 py-3 text-right">HOURS</th>}
                  {isColVisible('printing', 'speedMpm') && <th className="px-3 py-3 text-right">SPEED (M/MIN)</th>}
                  {isColVisible('printing', 'paperColor') && <th className="px-3 py-3">PAPER COLOR</th>}
                  {isColVisible('printing', 'materialComment') && <th className="px-3 py-3">MATERIAL COMMENT</th>}
                  {isColVisible('printing', 'materialErpCode') && <th className="px-3 py-3">MATERIAL ERP CODE</th>}
                  {isColVisible('printing', 'gsm') && <th className="px-3 py-3 text-right">GM/M²</th>}
                  {isColVisible('printing', 'weightKg') && <th className="px-3 py-3 text-right">WEIGHT (KG)</th>}
                  {isColVisible('printing', 'prodComment') && <th className="px-3 py-3">PROD. COMMENT</th>}
                  {isColVisible('printing', 'comment') && <th className="px-3 py-3">COMMENT</th>}
                  {isColVisible('printing', 'csComment') && <th className="px-3 py-3">CS COMMENT</th>}
                  {isColVisible('printing', 'hc') && <th className="px-3 py-3">HC</th>}
                  {isColVisible('printing', 'art') && <th className="px-2.5 py-3 text-center">🎨</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {groupedPrinting.length === 0 ? (
                  <tr>
                    <td colSpan={31} className="py-12 text-center text-slate-500">
                      No scheduled Printing POs match current filters. Schedule orders from UNSCHEDULED first.
                    </td>
                  </tr>
                ) : (
                  groupedPrinting.map(([machineName, mJobs]) => {
                    const mDef = printingMachines.find(
                      (m) => m.name.toLowerCase() === machineName.toLowerCase()
                    );
                    const totalM = mJobs.reduce((s, j) => s + j._meters, 0);
                    const remM = mJobs.reduce(
                      (s, j) => s + Math.max(0, j._meters - (j.printProducedMeters || 0)),
                      0
                    );
                    const totalT = mJobs.reduce((s, j) => s + j._weightKg, 0) / 1000;
                    const remT = mJobs.reduce((s, j) => {
                      const ratio = j._meters > 0 ? Math.max(0, j._meters - (j.printProducedMeters || 0)) / j._meters : 1;
                      return s + j._weightKg * ratio;
                    }, 0) / 1000;
                    const remHrs = mJobs.reduce((s, j) => s + computePrintingHours(j, mDef).hours, 0);
                    const remDays = remHrs / Math.max(1, planningConfig.runHoursPerDay || 24);

                    return (
                      <React.Fragment key={machineName}>
                        <tr className="bg-[#0F172A] border-y border-slate-700/80 font-mono text-[11px] font-bold">
                          <td colSpan={31} className="px-3 py-2">
                            <div className="flex flex-wrap items-center gap-4">
                              <span className="text-slate-200 uppercase">⚙ {machineName}</span>
                              <span className="text-slate-400">| {mJobs.length} ORDERS</span>
                              <span className="text-slate-300">| TOTAL: {totalM.toLocaleString()} M</span>
                              <span className="text-amber-400">| REMAINING: {remM.toLocaleString()} M</span>
                              <span className="text-slate-300">| TOTAL WEIGHT: {totalT.toFixed(1)} T</span>
                              <span className="text-amber-400">| REMAINING WEIGHT: {remT.toFixed(1)} T</span>
                              <span className="text-slate-400">| ⏱ {remDays.toFixed(1)} REMAINING DAYS</span>
                            </div>
                          </td>
                        </tr>
                        {mJobs.map((j, idx) => {
                          const { speedMpm, hours } = computePrintingHours(j, mDef);
                          const remMeters = Math.max(0, j._meters - (j.printProducedMeters || 0));
                          return (
                            <tr key={j.id} className={rowHover}>
                              {isColVisible('printing', 'eye') && (
                                <td className="px-2.5 py-2.5 text-center">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(j.isTabExceptionVisible)}
                                    onChange={() => handleToggleEye(j)}
                                    className="accent-amber-500 cursor-pointer"
                                  />
                                </td>
                              )}
                              {isColVisible('printing', 'pri') && (
                                <td className="px-2.5 py-2.5">
                                  <div className="flex items-center gap-1">
                                    <GripVertical className="w-3 h-3 text-slate-600" />
                                    <button
                                      onClick={() => handleBumpPriority(j, mJobs, -1, 'Printing')}
                                      className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <span className="font-mono font-bold w-4 text-center">{idx + 1}</span>
                                    <button
                                      onClick={() => handleBumpPriority(j, mJobs, 1, 'Printing')}
                                      className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                    <button
                                      onClick={() => handleToggleLock(j)}
                                      className={`p-0.5 rounded cursor-pointer ${
                                        j.isLocked ? 'text-amber-400' : 'text-slate-500 hover:text-slate-300'
                                      }`}
                                      title="Lock anchor position"
                                    >
                                      {j.isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                                    </button>
                                  </div>
                                </td>
                              )}
                              {isColVisible('printing', 'orderNo') && (
                                <td
                                  onClick={() => setSelectedJobDetailsId(j.id)}
                                  className="px-3 py-2.5 font-mono font-bold text-sky-400 cursor-pointer hover:underline"
                                >
                                  {j.id}
                                </td>
                              )}
                              {isColVisible('printing', 'status') && (
                                <td className="px-3 py-2.5">
                                  <span
                                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${statusBadgeCls(
                                      j.productionStatus
                                    )}`}
                                  >
                                    {translateStatus(
                                      j.productionStatus === 'In Progress'
                                        ? 'InProgress'
                                        : j.productionStatus === 'Not Started'
                                        ? 'Planned'
                                        : j.productionStatus
                                    )}
                                  </span>
                                </td>
                              )}
                              {isColVisible('printing', 'machine') && <td className="px-3 py-2.5">{j._printMachine}</td>}
                              {isColVisible('printing', 'customer') && <td className="px-3 py-2.5">{j.customer}</td>}
                              {isColVisible('printing', 'bagDescription') && <td className="px-3 py-2.5">{j.bagDescription}</td>}
                              {isColVisible('printing', 'qtyBags') && (
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                  {j.qtyBags.toLocaleString()}
                                </td>
                              )}
                              {isColVisible('printing', 'qtyPlus10') && (
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                  {Math.round(j.qtyBags * (planningConfig.printingWaste || 1.1)).toLocaleString()}
                                </td>
                              )}
                              {isColVisible('printing', 'colors') && (
                                <td className="px-3 py-2.5 text-right font-mono">{j._colors}</td>
                              )}
                              {isColVisible('printing', 'cylinder') && (
                                <td className="px-3 py-2.5 text-right font-mono">{j.cylinder}</td>
                              )}
                              {isColVisible('printing', 'meters') && (
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                  {j._meters.toLocaleString()}
                                </td>
                              )}
                              {isColVisible('printing', 'produced') && (
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                                  {(j.printProducedMeters || 0).toLocaleString()}
                                </td>
                              )}
                              {isColVisible('printing', 'remaining') && (
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                  {remMeters.toLocaleString()}
                                </td>
                              )}
                              {isColVisible('printing', 'boundel') && (
                                <td className="px-3 py-2.5 text-right font-mono">{j._boundel}</td>
                              )}
                              {isColVisible('printing', 'paperW') && (
                                <td className="px-3 py-2.5 text-right font-mono">{j._paperWidthCm}</td>
                              )}
                              {isColVisible('printing', 'plannedStart') && (
                                <td className="px-3 py-2.5 font-mono text-slate-300">
                                  {formatPlanDateTime(j.printPlannedStart)}
                                </td>
                              )}
                              {isColVisible('printing', 'plannedEnd') && (
                                <td className="px-3 py-2.5 font-mono text-slate-300">
                                  {formatPlanDateTime(j.printPlannedEnd)}
                                </td>
                              )}
                              {isColVisible('printing', 'convertingStart') && (
                                <td className="px-3 py-2.5 font-mono text-cyan-400">
                                  {formatPlanDateTime(j.convPlannedStart)}
                                </td>
                              )}
                              {isColVisible('printing', 'hours') && (
                                <td className="px-3 py-2.5 text-right font-mono">{hours}h</td>
                              )}
                              {isColVisible('printing', 'speedMpm') && (
                                <td className="px-3 py-2.5 text-right font-mono">{speedMpm}</td>
                              )}
                              {isColVisible('printing', 'paperColor') && (
                                <td className="px-3 py-2.5">{j._paperColor}</td>
                              )}
                              {isColVisible('printing', 'materialComment') && (
                                <td className="px-3 py-2.5 text-slate-400">{j.materialComment || '—'}</td>
                              )}
                              {isColVisible('printing', 'materialErpCode') && (
                                <td className="px-3 py-2.5 font-mono">{j._erpCode}</td>
                              )}
                              {isColVisible('printing', 'gsm') && (
                                <td className="px-3 py-2.5 text-right font-mono">{j._gsm}</td>
                              )}
                              {isColVisible('printing', 'weightKg') && (
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                  {j._weightKg.toLocaleString()}
                                </td>
                              )}
                              {isColVisible('printing', 'prodComment') && (
                                <td className="px-3 py-2.5 text-slate-400">{j.prodComment || '—'}</td>
                              )}
                              {isColVisible('printing', 'comment') && (
                                <td className="px-3 py-2.5 text-slate-400">{j.comment || '—'}</td>
                              )}
                              {isColVisible('printing', 'csComment') && (
                                <td className="px-3 py-2.5 text-slate-400">{j._csComment}</td>
                              )}
                              {isColVisible('printing', 'hc') && <td className="px-3 py-2.5">{j.handColor || '—'}</td>}
                              {isColVisible('printing', 'art') && (
                                <td className="px-2.5 py-2.5 text-center">
                                  <Palette className="w-3.5 h-3.5 inline text-indigo-400" />
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: PRINTING PLAN ANALYSIS                                    */}
        {/* ================================================================ */}
        {activeTab === 'printing_analysis' && (
          <PrintingPlanAnalysisTab
            isDarkMode={isDarkMode}
            jobs={jobs}
            onOpenJobDetails={(id) => setSelectedJobDetailsId(id)}
          />
        )}

        {/* ================================================================ */}
        {/* TAB 4: CONVERTING POS                                            */}
        {/* ================================================================ */}
        {activeTab === 'converting' && (
          <div className={`rounded-xl border overflow-x-auto ${tableCardBg}`}>
            <table className="w-full text-xs text-left whitespace-nowrap">
              <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  {isColVisible('converting', 'eye') && <th className="px-2.5 py-3 text-center">👁</th>}
                  {isColVisible('converting', 'pri') && <th className="px-2.5 py-3">PRI.</th>}
                  {isColVisible('converting', 'orderNo') && <th className="px-3 py-3">ORDER NO.</th>}
                  {isColVisible('converting', 'status') && <th className="px-3 py-3">STATUS</th>}
                  {isColVisible('converting', 'machine') && <th className="px-3 py-3">MACHINE</th>}
                  {isColVisible('converting', 'customer') && <th className="px-3 py-3">CUSTOMER</th>}
                  {isColVisible('converting', 'bagDescription') && <th className="px-3 py-3">BAG DESCRIPTION</th>}
                  {isColVisible('converting', 'orderQty') && <th className="px-3 py-3 text-right">ORDER QTY</th>}
                  {isColVisible('converting', 'printStatus') && <th className="px-3 py-3 text-center">PRINT STATUS</th>}
                  {isColVisible('converting', 'produced') && <th className="px-3 py-3 text-right">PRODUCED</th>}
                  {isColVisible('converting', 'remaining') && <th className="px-3 py-3 text-right">REMAINING</th>}
                  {isColVisible('converting', 'pctDone') && <th className="px-3 py-3 text-right">% DONE</th>}
                  {isColVisible('converting', 'plannedStart') && <th className="px-3 py-3">PLANNED START</th>}
                  {isColVisible('converting', 'plannedEnd') && <th className="px-3 py-3">PLANNED END</th>}
                  {isColVisible('converting', 'hours') && <th className="px-3 py-3 text-right">HOURS</th>}
                  {isColVisible('converting', 'onHand') && <th className="px-3 py-3 text-right">ON HAND</th>}
                  {isColVisible('converting', 'actualStart') && <th className="px-3 py-3">ACTUAL START</th>}
                  {isColVisible('converting', 'w') && <th className="px-2.5 py-3 text-right">W</th>}
                  {isColVisible('converting', 'g') && <th className="px-2.5 py-3 text-right">G</th>}
                  {isColVisible('converting', 'l') && <th className="px-2.5 py-3 text-right">L</th>}
                  {isColVisible('converting', 'jobDate') && <th className="px-3 py-3">JOB DATE</th>}
                  {isColVisible('converting', 'expectedDelivery') && <th className="px-3 py-3">EXPECTED DELIVERY</th>}
                  {isColVisible('converting', 'deadline') && <th className="px-3 py-3">DEADLINE</th>}
                  {isColVisible('converting', 'shipDate') && <th className="px-3 py-3">SHIP DATE</th>}
                  {isColVisible('converting', 'handColor') && <th className="px-3 py-3">HAND COLOR</th>}
                  {isColVisible('converting', 'patchColor') && <th className="px-3 py-3">PATCH COLOR</th>}
                  {isColVisible('converting', 'cartonDims') && <th className="px-3 py-3">CARTON DIMS</th>}
                  {isColVisible('converting', 'bagsPerPack') && <th className="px-3 py-3 text-right">BAGS/PACK</th>}
                  {isColVisible('converting', 'prodComment') && <th className="px-3 py-3">PROD. COMMENT</th>}
                  {isColVisible('converting', 'comment') && <th className="px-3 py-3">COMMENT</th>}
                  {isColVisible('converting', 'csComment') && <th className="px-3 py-3">CS COMMENT</th>}
                  {isColVisible('converting', 'art') && <th className="px-2.5 py-3 text-center">🎨</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {groupedConverting.length === 0 ? (
                  <tr>
                    <td colSpan={32} className="py-12 text-center text-slate-500">
                      No scheduled Converting POs match current filters.
                    </td>
                  </tr>
                ) : (
                  groupedConverting.map(([machineName, mJobs]) => {
                    const mDef = convertingMachines.find(
                      (m) => m.name.toLowerCase() === machineName.toLowerCase()
                    );
                    const totalPcs = mJobs.reduce((s, j) => s + j.qtyBags, 0);
                    const remPcs = mJobs.reduce((s, j) => s + Math.max(0, j.qtyBags - j.producedQty), 0);
                    const totalT = mJobs.reduce((s, j) => s + j._weightKg, 0) / 1000;
                    const remT = mJobs.reduce((s, j) => {
                      const ratio = j.qtyBags > 0 ? Math.max(0, j.qtyBags - j.producedQty) / j.qtyBags : 1;
                      return s + j._weightKg * ratio;
                    }, 0) / 1000;
                    const remHrs = mJobs.reduce((s, j) => s + computeConvertingHours(j, mDef).hours, 0);
                    const remDays = remHrs / Math.max(1, planningConfig.runHoursPerDay || 24);
                    const speedRate = mDef?.speedPcsHour || 7500;

                    return (
                      <React.Fragment key={machineName}>
                        <tr className="bg-[#0F172A] border-y border-slate-700/80 font-mono text-[11px] font-bold">
                          <td colSpan={32} className="px-3 py-2">
                            <div className="flex flex-wrap items-center gap-4">
                              <span className="text-slate-200 uppercase">⚙ {machineName}</span>
                              <span className="text-slate-400">| {mJobs.length} ORDERS</span>
                              <span className="text-slate-300">| TOTAL: {totalPcs.toLocaleString()} PCS</span>
                              <span className="text-amber-400">| REMAINING: {remPcs.toLocaleString()} PCS</span>
                              <span className="text-slate-300">| TOTAL WEIGHT: {totalT.toFixed(1)} T</span>
                              <span className="text-amber-400">| REMAINING WEIGHT: {remT.toFixed(1)} T</span>
                              <span className="text-slate-400">| ⏱ {remDays.toFixed(1)} REMAINING DAYS</span>
                              <span className="text-rose-400">| ⚡ {speedRate.toLocaleString()}/HR</span>
                            </div>
                          </td>
                        </tr>
                        {mJobs.map((j, idx) => {
                          const { hours } = computeConvertingHours(j, mDef);
                          const remaining = Math.max(0, j.qtyBags - j.producedQty);
                          const isGap = gapHighlightIds.includes(j.id);
                          return (
                            <tr
                              key={j.id}
                              className={`${rowHover} ${isGap ? 'bg-amber-500/10' : ''}`}
                            >
                              {isColVisible('converting', 'eye') && (
                                <td className="px-2.5 py-2.5 text-center">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(j.isTabExceptionVisible)}
                                    onChange={() => handleToggleEye(j)}
                                    className="accent-amber-500 cursor-pointer"
                                  />
                                </td>
                              )}
                              {isColVisible('converting', 'pri') && (
                                <td className="px-2.5 py-2.5">
                                  <div className="flex items-center gap-1">
                                    <GripVertical className="w-3 h-3 text-slate-600" />
                                    <button
                                      onClick={() => handleBumpPriority(j, mJobs, -1, 'Converting')}
                                      className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <span className="font-mono font-bold w-4 text-center">{idx + 1}</span>
                                    <button
                                      onClick={() => handleBumpPriority(j, mJobs, 1, 'Converting')}
                                      className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                    <button
                                      onClick={() => handleToggleLock(j)}
                                      className={`p-0.5 rounded cursor-pointer ${
                                        j.isLocked ? 'text-amber-400' : 'text-slate-500 hover:text-slate-300'
                                      }`}
                                    >
                                      {j.isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                                    </button>
                                  </div>
                                </td>
                              )}
                              {isColVisible('converting', 'orderNo') && (
                                <td
                                  onClick={() => setSelectedJobDetailsId(j.id)}
                                  className="px-3 py-2.5 font-mono font-bold text-sky-400 cursor-pointer hover:underline"
                                >
                                  {j.id}
                                </td>
                              )}
                              {isColVisible('converting', 'status') && (
                                <td className="px-3 py-2.5">
                                  <span
                                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${statusBadgeCls(
                                      j.productionStatus
                                    )}`}
                                  >
                                    {translateStatus(
                                      j.productionStatus === 'In Progress'
                                        ? 'InProgress'
                                        : j.productionStatus === 'Not Started'
                                        ? 'Planned'
                                        : j.productionStatus
                                    )}
                                  </span>
                                </td>
                              )}
                              {isColVisible('converting', 'machine') && <td className="px-3 py-2.5">{j._convMachine}</td>}
                              {isColVisible('converting', 'customer') && <td className="px-3 py-2.5">{j.customer}</td>}
                              {isColVisible('converting', 'bagDescription') && <td className="px-3 py-2.5">{j.bagDescription}</td>}
                              {isColVisible('converting', 'orderQty') && (
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                  {formatNumber(j.qtyBags, 0)}
                                </td>
                              )}
                              {isColVisible('converting', 'printStatus') && (
                                <td className="px-3 py-2.5 text-center">
                                  <span
                                    className={`px-2 py-0.5 rounded border text-[10px] font-bold ${printBadgeCls(
                                      j.printStatus
                                    )}`}
                                  >
                                    {j.printStatus === 'Pending' ? translateStatus('Pending') : translateStatus(j.printStatus)}
                                  </span>
                                </td>
                              )}
                              {isColVisible('converting', 'produced') && (
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-emerald-400">
                                  {j.producedQty.toLocaleString()}
                                </td>
                              )}
                              {isColVisible('converting', 'remaining') && (
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                  {remaining.toLocaleString()}
                                </td>
                              )}
                              {isColVisible('converting', 'pctDone') && (
                                <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                                  {j.progressPercent || 0}%
                                </td>
                              )}
                              {isColVisible('converting', 'plannedStart') && (
                                <td className="px-3 py-2.5 font-mono text-slate-300">
                                  {formatPlanDateTime(j.convPlannedStart)}
                                </td>
                              )}
                              {isColVisible('converting', 'plannedEnd') && (
                                <td className="px-3 py-2.5 font-mono text-slate-300">
                                  {formatPlanDateTime(j.convPlannedEnd)}
                                </td>
                              )}
                              {isColVisible('converting', 'hours') && (
                                <td className="px-3 py-2.5 text-right font-mono">{hours}h</td>
                              )}
                              {isColVisible('converting', 'onHand') && (
                                <td className="px-3 py-2.5 text-right font-mono">{j.onHand || 0}</td>
                              )}
                              {isColVisible('converting', 'actualStart') && (
                                <td className="px-3 py-2.5 font-mono text-slate-400">
                                  {formatPlanDateTime(j.convActualStart)}
                                </td>
                              )}
                              {isColVisible('converting', 'w') && (
                                <td className="px-2.5 py-2.5 text-right font-mono">{j._widthCm}</td>
                              )}
                              {isColVisible('converting', 'g') && (
                                <td className="px-2.5 py-2.5 text-right font-mono">{j._gussetCm}</td>
                              )}
                              {isColVisible('converting', 'l') && (
                                <td className="px-2.5 py-2.5 text-right font-mono">{j._lengthCm}</td>
                              )}
                              {isColVisible('converting', 'jobDate') && (
                                <td className="px-3 py-2.5 text-slate-400">{formatShortDate(j.jobOrderDate)}</td>
                              )}
                              {isColVisible('converting', 'expectedDelivery') && (
                                <td className="px-3 py-2.5 text-slate-300">{formatShortDate(j.deliveryDate)}</td>
                              )}
                              {isColVisible('converting', 'deadline') && (
                                <td className="px-3 py-2.5 font-mono text-rose-400">
                                  {formatShortDate(j.deadline)}
                                </td>
                              )}
                              {isColVisible('converting', 'shipDate') && (
                                <td className="px-3 py-2.5 font-mono text-slate-400">
                                  {formatShortDate(j.shipDate)}
                                </td>
                              )}
                              {isColVisible('converting', 'handColor') && (
                                <td className="px-3 py-2.5">{j.handColor || '—'}</td>
                              )}
                              {isColVisible('converting', 'patchColor') && (
                                <td className="px-3 py-2.5">{j._patchColor}</td>
                              )}
                              {isColVisible('converting', 'cartonDims') && (
                                <td className="px-3 py-2.5 font-mono">
                                  {j.cartonWidth}×{j.cartonLength}×{j.cartonHeight}
                                </td>
                              )}
                              {isColVisible('converting', 'bagsPerPack') && (
                                <td className="px-3 py-2.5 text-right font-mono">{j._bagsPerPack}</td>
                              )}
                              {isColVisible('converting', 'prodComment') && (
                                <td className="px-3 py-2.5 text-slate-400">{j.prodComment || '—'}</td>
                              )}
                              {isColVisible('converting', 'comment') && (
                                <td className="px-3 py-2.5 text-slate-400">{j.comment || '—'}</td>
                              )}
                              {isColVisible('converting', 'csComment') && (
                                <td className="px-3 py-2.5 text-slate-400">{j._csComment}</td>
                              )}
                              {isColVisible('converting', 'art') && (
                                <td className="px-2.5 py-2.5 text-center">
                                  <Palette className="w-3.5 h-3.5 inline text-indigo-400" />
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 5: ALL POS (Dual Stage Table)                                */}
        {/* ================================================================ */}
        {activeTab === 'all' && (
          <div className={`rounded-xl border overflow-x-auto ${tableCardBg}`}>
            <table className="w-full text-xs text-left whitespace-nowrap">
              <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  {isColVisible('all', 'jobNo') && <th className="px-3 py-3">ORDER NO.</th>}
                  {isColVisible('all', 'customer') && <th className="px-3 py-3">CUSTOMER</th>}
                  {isColVisible('all', 'description') && <th className="px-3 py-3">BAG DESCRIPTION</th>}
                  {isColVisible('all', 'qty') && <th className="px-3 py-3 text-right">QTY</th>}
                  {isColVisible('all', 'converting') && (
                    <th className="px-3 py-3 bg-emerald-950/30 text-emerald-300">CONVERTING</th>
                  )}
                  {isColVisible('all', 'convPlanStart') && (
                    <th className="px-3 py-3 bg-emerald-950/20 text-emerald-300">CONV. PLAN START</th>
                  )}
                  {isColVisible('all', 'convPlanEnd') && (
                    <th className="px-3 py-3 bg-emerald-950/20 text-emerald-300">CONV. PLAN END</th>
                  )}
                  {isColVisible('all', 'convActualStart') && (
                    <th className="px-3 py-3 bg-emerald-950/20 text-emerald-300">CONV. ACTUAL START</th>
                  )}
                  {isColVisible('all', 'convActualEnd') && (
                    <th className="px-3 py-3 bg-emerald-950/20 text-emerald-300">CONV. ACTUAL END</th>
                  )}
                  {isColVisible('all', 'convProduced') && (
                    <th className="px-3 py-3 text-right bg-emerald-950/20 text-emerald-300">CONV. PRODUCED</th>
                  )}
                  {isColVisible('all', 'printing') && (
                    <th className="px-3 py-3 bg-indigo-950/40 text-indigo-300">PRINTING</th>
                  )}
                  {isColVisible('all', 'printPlanStart') && (
                    <th className="px-3 py-3 bg-indigo-950/20 text-indigo-300">PRINT PLAN START</th>
                  )}
                  {isColVisible('all', 'printPlanEnd') && (
                    <th className="px-3 py-3 bg-indigo-950/20 text-indigo-300">PRINT PLAN END</th>
                  )}
                  {isColVisible('all', 'printActualStart') && (
                    <th className="px-3 py-3 bg-indigo-950/20 text-indigo-300">PRINT ACTUAL START</th>
                  )}
                  {isColVisible('all', 'printActualEnd') && (
                    <th className="px-3 py-3 bg-indigo-950/20 text-indigo-300">PRINT ACTUAL END</th>
                  )}
                  {isColVisible('all', 'printProduced') && (
                    <th className="px-3 py-3 text-right bg-indigo-950/20 text-indigo-300">PRINT PRODUCED</th>
                  )}
                  {isColVisible('all', 'shipDate') && <th className="px-3 py-3">SHIP DATE</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredAllPos.length === 0 ? (
                  <tr>
                    <td colSpan={17} className="py-12 text-center text-slate-500">
                      No production orders match your search criteria.
                    </td>
                  </tr>
                ) : (
                  filteredAllPos.map((j) => {
                    const orig = rawJobs.find((r) => r.id === j.id) || j;
                    return (
                      <tr key={j.id} className={rowHover}>
                        {isColVisible('all', 'jobNo') && (
                          <td
                            onClick={() => setSelectedJobDetailsId(j.id)}
                            className="px-3 py-2.5 font-mono font-bold text-sky-400 cursor-pointer hover:underline"
                          >
                            {j.id}
                          </td>
                        )}
                        {isColVisible('all', 'customer') && <td className="px-3 py-2.5">{j.customer}</td>}
                        {isColVisible('all', 'description') && <td className="px-3 py-2.5">{j.bagDescription}</td>}
                        {isColVisible('all', 'qty') && (
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {j.qtyBags.toLocaleString()}
                          </td>
                        )}
                        {isColVisible('all', 'converting') && (
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">{j._convMachine}</span>
                              <select
                                value={j.status}
                                onChange={(e) =>
                                  updatePlanningJob({
                                    ...orig,
                                    status: e.target.value as PlanningJob['status'],
                                    productionStatus:
                                      e.target.value === 'Completed' ? 'Completed' : orig.productionStatus,
                                  })
                                }
                                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${inputBg}`}
                              >
                                <option value="Unscheduled">Unscheduled</option>
                                <option value="Printing">Printing</option>
                                <option value="Converting">Converting</option>
                                <option value="Completed">Completed</option>
                              </select>
                            </div>
                          </td>
                        )}
                        {isColVisible('all', 'convPlanStart') && (
                          <td className="px-3 py-2.5 font-mono text-slate-300">
                            {formatPlanDateTime(j.convPlannedStart)}
                          </td>
                        )}
                        {isColVisible('all', 'convPlanEnd') && (
                          <td className="px-3 py-2.5 font-mono text-slate-300">
                            {formatPlanDateTime(j.convPlannedEnd)}
                          </td>
                        )}
                        {isColVisible('all', 'convActualStart') && (
                          <td className="px-3 py-2.5 font-mono text-slate-400">
                            {formatPlanDateTime(j.convActualStart)}
                          </td>
                        )}
                        {isColVisible('all', 'convActualEnd') && (
                          <td className="px-3 py-2.5 font-mono text-slate-400">
                            {formatPlanDateTime(j.convActualEnd)}
                          </td>
                        )}
                        {isColVisible('all', 'convProduced') && (
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-400 tabular-nums">
                            {j.producedQty.toLocaleString()}
                          </td>
                        )}
                        {isColVisible('all', 'printing') && (
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">{j._printMachine}</span>
                              <select
                                value={j.printStatus}
                                onChange={(e) =>
                                  updatePlanningJob({
                                    ...orig,
                                    printStatus: e.target.value as PlanningJob['printStatus'],
                                  })
                                }
                                className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${inputBg}`}
                              >
                                <option value="In House">In House</option>
                                <option value="Pending">Pending</option>
                                <option value="OUT">OUT</option>
                              </select>
                            </div>
                          </td>
                        )}
                        {isColVisible('all', 'printPlanStart') && (
                          <td className="px-3 py-2.5 font-mono text-slate-300">
                            {formatPlanDateTime(j.printPlannedStart)}
                          </td>
                        )}
                        {isColVisible('all', 'printPlanEnd') && (
                          <td className="px-3 py-2.5 font-mono text-slate-300">
                            {formatPlanDateTime(j.printPlannedEnd)}
                          </td>
                        )}
                        {isColVisible('all', 'printActualStart') && (
                          <td className="px-3 py-2.5 font-mono text-slate-400">
                            {formatPlanDateTime(j.printActualStart)}
                          </td>
                        )}
                        {isColVisible('all', 'printActualEnd') && (
                          <td className="px-3 py-2.5 font-mono text-slate-400">
                            {formatPlanDateTime(j.printActualEnd)}
                          </td>
                        )}
                        {isColVisible('all', 'printProduced') && (
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-indigo-400 tabular-nums">
                            {(j.printProducedMeters || 0).toLocaleString()} m
                          </td>
                        )}
                        {isColVisible('all', 'shipDate') && (
                          <td className="px-3 py-2.5 font-mono text-slate-400">
                            {formatShortDate(j.shipDate)}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 6: PRODUCTION SUMMARY                                        */}
        {/* ================================================================ */}
        {activeTab === 'summary' && (
          <ProductionSummaryTab
            isDarkMode={isDarkMode}
            jobs={jobs}
            machines={allMachineDefinitions}
            config={planningConfig}
          />
        )}

        {/* ================================================================ */}
        {/* TAB 7: SALES DIGEST                                              */}
        {/* ================================================================ */}
        {activeTab === 'digest' && (
          <SalesDigestTab
            isDarkMode={isDarkMode}
            logs={scheduleShiftLogs}
            machines={allMachineDefinitions}
            onToggleWatchlist={toggleShiftLogWatchlist}
            onOpenJobDetails={(id) => setSelectedJobDetailsId(id)}
          />
        )}

        {/* ================================================================ */}
        {/* TAB 8: ADMIN                                                     */}
        {/* ================================================================ */}
        {activeTab === 'admin' && (
          <PlanningAdminTab
            isDarkMode={isDarkMode}
            config={planningConfig}
            jobs={rawJobs}
            csOrders={csOrders}
            machines={allMachineDefinitions}
            onSaveConfig={savePlanningConfig}
            onUpsertMachine={upsertMachineSpecs}
            onCreateMachine={createCustomMachine}
            onDeleteCustomMachine={deleteCustomMachine}
            onToast={showToast}
          />
        )}
      </main>

      {/* MODALS */}
      <WhatIfModal
        isOpen={isWhatIfOpen}
        isDarkMode={isDarkMode}
        config={planningConfig}
        jobs={rawJobs}
        machines={allMachineDefinitions}
        onClose={() => setIsWhatIfOpen(false)}
        onApplyConfig={async (cfg) => {
          await savePlanningConfig(cfg);
          showToast('What-If simulation parameters applied to Admin Config.');
        }}
      />

      <ImportChecklistModal
        isOpen={isImportChecklistOpen}
        isDarkMode={isDarkMode}
        existingOrderIds={new Set([...rawJobs.map((j) => j.id), ...csOrders.map((c) => c.id)])}
        onClose={() => setIsImportChecklistOpen(false)}
        onImportOrder={createCSOrder}
        onToast={showToast}
      />

      <CreatePlanningJobModal
        isOpen={isCreateJobOpen}
        onClose={() => setIsCreateJobOpen(false)}
        onSaveJob={async (newJob) => {
          try {
            await createPlanningJob(newJob);
            setFilterMachine('All Machines');
            setClientFilter('');
            setPoFilter('');
            setDescFilter('');
            setFromDate('');
            setToDate('');
            setBagTypeFilter('All Types');
            setActiveTab(
              newJob.status === 'Printing'
                ? 'printing'
                : newJob.status === 'Converting'
                ? 'converting'
                : 'unscheduled'
            );
            showToast(`Job Order #${newJob.id} created in ${newJob.status}.`);
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to create Job Order.');
          }
        }}
      />

      <CreateWarehouseItemModal
        isOpen={isCreateStockOpen}
        onClose={() => setIsCreateStockOpen(false)}
        onSaveItem={async (newItem: WarehouseStockItem) => {
          await createStockItem(newItem);
          showToast(`Stock item ${newItem.itemCode} added.`);
        }}
      />

      {isProductivityModalOpen && (
        <ProductivityImportModal
          jobs={rawJobs}
          onClose={() => setIsProductivityModalOpen(false)}
          onUpdateJobProductivity={async (updatedList) => {
            const byId = new Map(rawJobs.map((r) => [r.id, r]));
            const changed = updatedList.filter((u) => JSON.stringify(byId.get(u.id)) !== JSON.stringify(u));
            if (changed.length > 0) await bulkUpdatePlanningJobs(changed);
          }}
          onAddShiftLog={handleAddShiftLog}
        />
      )}

      {isCartonOptimizerOpen && (
        <CartonOptimizerModal
          jobs={rawJobs}
          stockItems={stockItems}
          selectedJobId={selectedJobDetailsId || undefined}
          onClose={() => setIsCartonOptimizerOpen(false)}
          onApplyCartonSpecs={handleApplyCartonSpecs}
        />
      )}

      {isMaterialReservationOpen && (
        <MaterialReservationModal
          jobs={rawJobs}
          stockItems={stockItems}
          onClose={() => setIsMaterialReservationOpen(false)}
          onUpdateReservation={handleUpdateReservation}
          isSqlSyncEnabled={isSqlSyncEnabled}
          onToggleAutoSqlSync={() => setIsSqlSyncEnabled((v) => !v)}
        />
      )}

      {activeDetailJob && (
        <JobOrderDetailsModal
          job={activeDetailJob}
          onClose={() => setSelectedJobDetailsId(null)}
          onUpdateJob={async (updated) => {
            await updatePlanningJob(updated);
            showToast(`Updated Job Order #${updated.id}.`);
          }}
          onOpenCartonOptimizer={(id) => {
            setSelectedJobDetailsId(id);
            setIsCartonOptimizerOpen(true);
          }}
          onOpenMaterialReservation={() => {
            setIsMaterialReservationOpen(true);
          }}
          onOpen17StageLifecycle={(id) => setLifecycleOrderId(id)}
          onNavigateToWarehouse={onNavigateToWarehouse}
        />
      )}

      <Order17StageTimelineModal
        salesOrderId={lifecycleOrderId}
        onClose={() => setLifecycleOrderId(null)}
        onNavigateModule={(sys, tab) => {
          if (sys === 'cs_system') onNavigateToCS();
          else if (sys === 'mrp_materials' && onNavigateToMRP) onNavigateToMRP();
          else if (sys === 'warehouse_system' && onNavigateToWarehouse) onNavigateToWarehouse(tab);
          else if (sys === 'quality_system' && onNavigateToQuality) onNavigateToQuality();
        }}
      />

      {isConfirmClearOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl space-y-4 ${
              isDarkMode ? 'bg-[#0D1322] border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <h3 className="text-sm font-black text-rose-400 uppercase tracking-wider">
              Confirm Clear All Data
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              This will delete all active CS orders, Planning jobs, warehouse stock, containers, and shift logs from Firestore. Machine definitions and Admin config stay intact.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setIsConfirmClearOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                disabled={isClearingData}
                onClick={async () => {
                  setIsClearingData(true);
                  try {
                    await clearAllData();
                    setIsConfirmClearOpen(false);
                    showToast('All production and order records cleared.');
                  } finally {
                    setIsClearingData(false);
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {isClearingData ? 'Clearing...' : 'Clear All'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
