import React, { useState, useEffect, useMemo } from 'react';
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
  RefreshCw,
  BookmarkCheck,
  Copy,
} from 'lucide-react';
import { CSOrder, CSOrderBomLine, CSRequest } from '../../types';
import { exportToCsv } from '../../utils/exportCsv';
import { formatAuditTimestamp, actorFromUser } from '../../utils/auditDiff';
import { PackTecLogo } from '../common/PackTecLogo';
import { OrderAuditHistoryPanel } from '../common/OrderAuditHistoryPanel';
import { UserManagementModal } from '../modals/UserManagementModal';
import {
  CSRequestModal,
  formatRequestTimestamp,
  generateRandomRequestId,
} from '../cs/CSRequestModal';
import { useErpData } from '../../contexts/ErpDataContext';
import { useAuth } from '../../contexts/AuthContext';
import { normalizeCartonDims } from '../../utils/mrpWarehouseParser';
import {
  COUNTRIES_LIST,
  getCitiesForCountry,
  getLocationsForCity,
  generateRandomJobOrderId,
  sanitizeNumericInput,
  sanitizeLettersOnlyInput,
} from '../../data/countryLocations';

interface CSSystemViewProps {
  onBackToDashboard: () => void;
  onNavigateToPlanning: () => void;
  onNavigateToMRP?: () => void;
  initialOrderId?: string | null;
  onConsumeInitialOrderId?: () => void;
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
  onNavigateToMRP,
  initialOrderId,
  onConsumeInitialOrderId,
}) => {
  const {
    csOrders: orders,
    planningJobs,
    teamMembers,
    warehouseReels,
    warehouseStock,
    warehouseConsumables,
    mrpMaterials,
    createCSOrder,
    updateCSOrder,
    csRequests,
    createCSRequest,
    updateCSRequest,
  } = useErpData();
  const { user, permissions } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);
  const [activeTopTab, setActiveTopTab] = useState<'orders' | 'requests'>('orders');
  const [kpiFilter, setKpiFilter] = useState<string | null>(null);

  // Requests interface state & modal state
  const [requestStatusFilter, setRequestStatusFilter] = useState<'All' | 'Pending' | 'Answered' | 'Rejected'>('All');
  const [requestSearch, setRequestSearch] = useState('');
  const [requestSort, setRequestSort] = useState<'newest' | 'oldest' | 'answered_latest' | 'answered_earliest'>('newest');
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [requestModalMode, setRequestModalMode] = useState<'new' | 'edit'>('new');
  const [activeRequestDraft, setActiveRequestDraft] = useState<CSRequest>(() => ({
    id: generateRandomRequestId(),
    submittedBy: '',
    submittedAt: '',
    createdAtMs: Date.now(),
    status: 'Pending',
    bagType: '',
    width: 0,
    gast: 0,
    length: 0,
    sealing: 0,
    cylinder: 0,
    paperWidth: 0,
    paperQuality: 'Virgin',
    bagsQuantity: 0,
    gsm: 0,
    paperColor: '',
    paperBrand: '',
    handType: '',
    csComment: '',
    orderConfirmed: false,
    confirmedOrderId: '',
    decisionComment: '',
  }));

  // View Mode: 'list' or 'order_form'
  const [viewMode, setViewMode] = useState<'list' | 'order_form'>('list');
  const [orderFormMode, setOrderFormMode] = useState<'new' | 'edit'>('new');
  const [activeOrderTab, setActiveOrderTab] = useState<OrderTab>('order_info');

  // MRP subtab & BOM state
  const [mrpSubTab, setMrpSubTab] = useState<'Status (legacy)' | 'BOM'>('Status (legacy)');
  const [bomPickerCategory, setBomPickerCategory] = useState<'Paper' | 'Patch' | 'Handle' | 'Carton' | null>(null);
  const [bomPickerSearch, setBomPickerSearch] = useState('');
  const [bomPickerQuality, setBomPickerQuality] = useState<'All' | 'Virgin' | 'Recycled'>('All');
  const [bomRowQtyMap, setBomRowQtyMap] = useState<Record<string, string>>({});
  const [bomShowCustomSection, setBomShowCustomSection] = useState(false);
  const [bomCustomName, setBomCustomName] = useState('');
  const [bomCustomQty, setBomCustomQty] = useState('');
  const [bomCustomUnit, setBomCustomUnit] = useState('kg');
  const [bomManualModalOpen, setBomManualModalOpen] = useState(false);
  const [bomManualCategory, setBomManualCategory] = useState<CSOrderBomLine['category']>('Manual');
  const [bomManualName, setBomManualName] = useState('');
  const [bomManualQty, setBomManualQty] = useState('');
  const [bomManualUnit, setBomManualUnit] = useState('pcs');
  const [bomManualNotes, setBomManualNotes] = useState('');
  const [cartonAutoDismissed, setCartonAutoDismissed] = useState(false);

  // Live allocated quantities by MRP Material ID / SKU across open orders
  const allocatedByMaterial = useMemo(() => {
    const byId = new Map<string, number>();
    const bySku = new Map<string, number>();
    const pjMap = new Map(planningJobs.map((j) => [j.id, j]));
    for (const o of orders) {
      if (o.isCancelled) continue;
      const pj = pjMap.get(o.id);
      if (pj && (pj.status === 'Completed' || pj.productionStatus === 'Completed')) continue;
      const isAllocated = Boolean(
        o.mrp || o.bomStatus === 'Saved' || o.paperMaterialStatus === 'Available In Stock'
      );
      if (!isAllocated) continue;
      for (const line of o.bomLines || []) {
        const qty = Number(line.qty) || 0;
        if (qty <= 0) continue;
        if (line.stockId) {
          byId.set(line.stockId, (byId.get(line.stockId) || 0) + qty);
        }
        if (line.itemCode) {
          const codeKey = line.itemCode.trim().toLowerCase();
          bySku.set(codeKey, (bySku.get(codeKey) || 0) + qty);
        }
      }
    }
    return { byId, bySku };
  }, [orders, planningJobs]);

  const getMaterialAllocated = (matId: string, sku: string): number => {
    const byIdVal = allocatedByMaterial.byId.get(matId);
    if (byIdVal !== undefined) return byIdVal;
    return allocatedByMaterial.bySku.get((sku || '').trim().toLowerCase()) || 0;
  };

  const isCartonDimMatch = (
    orderDimRaw: string,
    material: { dimensions?: string; cartonW?: number; cartonL?: number; cartonH?: number; description: string; sku: string }
  ): boolean => {
    const orderDim = (orderDimRaw || '').trim();
    if (!orderDim) return false;
    const orderParsed = normalizeCartonDims(orderDim);
    if (orderParsed.w && orderParsed.l && orderParsed.h) {
      const matParsed =
        material.cartonW && material.cartonL && material.cartonH
          ? { w: material.cartonW, l: material.cartonL, h: material.cartonH }
          : normalizeCartonDims(material.dimensions || material.description);
      if (matParsed.w && matParsed.l && matParsed.h) {
        if (
          Math.abs(matParsed.w - orderParsed.w) < 0.05 &&
          Math.abs(matParsed.l - orderParsed.l) < 0.05 &&
          Math.abs(matParsed.h - orderParsed.h) < 0.05
        ) {
          return true;
        }
        const a = [orderParsed.w, orderParsed.l, orderParsed.h].sort((x, y) => x - y);
        const b = [matParsed.w, matParsed.l, matParsed.h].sort((x, y) => x - y);
        if (
          Math.abs(a[0] - b[0]) < 0.05 &&
          Math.abs(a[1] - b[1]) < 0.05 &&
          Math.abs(a[2] - b[2]) < 0.05
        ) {
          return true;
        }
      }
    }
    const normDim = orderDim.toLowerCase().replace(/\s+/g, '').replace(/cm$/i, '').replace(/[x*]/g, 'x');
    return `${material.dimensions || ''} ${material.description} ${material.sku}`
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/×/g, 'x')
      .replace(/[*]/g, 'x')
      .includes(normDim);
  };

  const todayIso = new Date().toISOString().split('T')[0];
  const todayDisplay = new Date().toLocaleDateString('en-GB');
  const activeActorName = user?.name || user?.username || user?.email || 'CS Agent';
  const activeActorRole =
    user?.csRole && user.csRole !== 'None (Planning Only)'
      ? user.csRole
      : user?.planningRole || user?.role || 'csagent';

  // Default clean order template matching Pack-tec specs (random Job Order ID, manual Client Code)
  const buildEmptyOrder = (idOverride?: string, clientCodeOverride?: string): CSOrder => ({
    id: idOverride || generateRandomJobOrderId(orders.map((o) => o.id)),
    date: todayIso,
    client: '',
    clientName: '',
    clientCode: clientCodeOverride ?? '',
    country: 'Egypt',
    city: 'Cairo',
    location: '',
    brand: '',
    brandName: '',
    preparedBy: activeActorName,
    createdBy: activeActorName,
    createdByRole: String(activeActorRole).toLowerCase().replace(/\s+/g, ''),
    createdAtDisplay: '',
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
    orderStatus: '',
    orderStatusDetails: '',
    repeatOrder: '',
    newDesign: '',
    modifiedDesign: '',
    plate: '',
    printingCoverage: '',
    pantones: ['', '', '', '', '', '', '', ''],
    mainDesignFile: '',
    additionalDesignFile: '',
    needsDesign: true,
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
    requiresCsApproval: true,
    requiresArtworkApproval: true,
    requiresMrpApproval: true,
    csRevised: false,
    markAsRevised: false,
    revisedBy: '',
    reviseDate: '',
    csApprovedAt: '',
    artwork: false,
    artWorkApprovalDate: '',
    artworkApprovedBy: '',
    artworkApprovedAt: '',
    plateArrived: false,
    plateArrivalDate: '',
    plateComment: '',
    mrp: false,
    mrpSubTab: 'Status (legacy)',
    bomStatus: 'Draft',
    bomLines: [],
    mrpApprovalDate: '',
    mrpApprovedBy: '',
    mrpApprovedAt: '',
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
    isDraft: false,
    isCancelled: false,
    timelineEvents: [],
    auditTrail: [],
  });

  const resolveDesignStatus = (
    order: Partial<CSOrder>
  ): CSOrder['designStatus'] => {
    return order.plateArrived ? 'Repeat Arrived' : 'New Awaiting';
  };

  const [currentOrder, setCurrentOrder] = useState<CSOrder>(() => buildEmptyOrder());
  const [isUserManagementOpen, setIsUserManagementOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [typeWarnings, setTypeWarnings] = useState<Record<string, string>>({});
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [customSalesPersonMode, setCustomSalesPersonMode] = useState(false);
  const [customCountryMode, setCustomCountryMode] = useState(false);
  const [customCityMode, setCustomCityMode] = useState(false);
  const [customLocationMode, setCustomLocationMode] = useState(false);

  // Build Company Sales Team options from active Sales users, existing orders, and Pack-tec Sales Reps
  const salesTeamOptions = React.useMemo(() => {
    const names = new Map<string, string>();
    const addSalesOption = (rawName?: string, roleLabel?: string) => {
      const clean = (rawName || '').trim();
      if (!clean) return;
      if (!names.has(clean)) {
        names.set(clean, roleLabel ? `${clean} (${roleLabel})` : clean);
      }
    };

    teamMembers
      .filter(
        (m) =>
          m.status === 'Active' &&
          (m.planningRole === 'Sales Rep' ||
            m.planningRole === 'Sales Manager' ||
            (m.department || '').toLowerCase().includes('sales'))
      )
      .forEach((m) => addSalesOption(m.name, m.planningRole));

    if (
      user?.name &&
      (user.planningRole === 'Sales Rep' ||
        user.planningRole === 'Sales Manager' ||
        (user.department || '').toLowerCase().includes('sales'))
    ) {
      addSalesOption(user.name, user.planningRole);
    }

    ['Amal Ezzat', 'Hassan Maher', 'Ahmed Naguib'].forEach((rep) => addSalesOption(rep, 'Sales Rep'));
    orders.forEach((o) => {
      if (o.salesPerson?.trim()) addSalesOption(o.salesPerson.trim());
    });

    return Array.from(names.entries()).map(([value, label]) => ({ value, label }));
  }, [teamMembers, orders, user]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3500);
  };

  const triggerTypeWarning = (field: string, msg: string) => {
    setTypeWarnings((prev) => ({ ...prev, [field]: msg }));
    setTimeout(() => {
      setTypeWarnings((prev) => {
        if (prev[field] !== msg) return prev;
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
    }, 2400);
  };

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
  };

  const toFiniteNumber = (cleaned: string): number | undefined => {
    if (!cleaned || cleaned === '.') return undefined;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : undefined;
  };

  const handleNumericInput = (
    field: string,
    raw: string,
    applyValue: (cleaned: string) => void,
    allowDecimal = true
  ) => {
    const disallowed = allowDecimal ? /[^0-9.]/ : /[^0-9]/;
    if (disallowed.test(raw)) {
      triggerTypeWarning(field, allowDecimal ? 'Numbers only (letters not allowed)' : 'Whole numbers only');
    }
    const cleaned = sanitizeNumericInput(raw, allowDecimal);
    clearFieldError(field);
    applyValue(cleaned);
  };

  const handleLettersInput = (
    field: string,
    raw: string,
    applyValue: (cleaned: string) => void
  ) => {
    if (/[0-9\u0660-\u0669\u06F0-\u06F9]/.test(raw)) {
      triggerTypeWarning(field, 'Letters only (numbers not allowed)');
    }
    const cleaned = sanitizeLettersOnlyInput(raw);
    clearFieldError(field);
    applyValue(cleaned);
  };

  const handleIdInput = (raw: string) => {
    if (/[^a-zA-Z0-9_-]/.test(raw)) {
      triggerTypeWarning('id', 'Allowed: letters, numbers, - and _');
    }
    const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '');
    clearFieldError('id');
    setCurrentOrder((prev) => ({ ...prev, id: cleaned }));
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

  // Open Blank "New Order" Screen with unique random Job Order ID and manual Client Code
  const handleOpenNewOrder = () => {
    const freshId = generateRandomJobOrderId(orders.map((o) => o.id));
    setCurrentOrder(buildEmptyOrder(freshId, ''));
    setOrderFormMode('new');
    setActiveOrderTab('order_info');
    setMrpSubTab('Status (legacy)');
    setCartonAutoDismissed(false);
    setFieldErrors({});
    setTypeWarnings({});
    setCustomSalesPersonMode(false);
    setCustomCountryMode(false);
    setCustomCityMode(false);
    setCustomLocationMode(false);
    setViewMode('order_form');
  };

  // Duplicate current order into a brand-new order with fresh random Job Order ID
  const handleDuplicateOrder = () => {
    const freshId = generateRandomJobOrderId(orders.map((o) => o.id));
    setCurrentOrder({
      ...currentOrder,
      id: freshId,
      date: todayIso,
      csEntryDate: todayDisplay,
      preparedBy: activeActorName,
      createdBy: activeActorName,
      creatorUid: user?.uid || '',
      createdByRole: String(activeActorRole).toLowerCase().replace(/\s+/g, ''),
      createdAtDisplay: '',
      isDraft: false,
      isCancelled: false,
      csRevised: false,
      markAsRevised: false,
      revisedBy: '',
      reviseDate: '',
      csApprovedAt: '',
      artwork: false,
      artWorkApproved: false,
      artWorkApprovalDate: '',
      artworkApprovedBy: '',
      artworkApprovedAt: '',
      mrp: false,
      mrpApprovalDate: '',
      mrpApprovedBy: '',
      mrpApprovedAt: '',
      bomStatus: 'Draft',
      plateArrived: false,
      plateArrivalDate: '',
      plateComment: '',
      needsDesign:
        !currentOrder.mainDesignFile &&
        !currentOrder.additionalDesignFile &&
        currentOrder.printedOrPlain !== 'Plain',
      designStatus: resolveDesignStatus({ ...currentOrder, plateArrived: false }),
      timelineEvents: [],
      auditTrail: [],
    });
    setOrderFormMode('new');
    setActiveOrderTab('order_info');
    setMrpSubTab('Status (legacy)');
    setCartonAutoDismissed(false);
    setFieldErrors({});
    setTypeWarnings({});
    showToast(`Duplicated specs into New Order #${freshId}. Review details and save.`);
  };

  // Open Printable Spec Sheet preview & trigger print
  const handleOpenPrintSpecSheet = () => {
    setShowPrintModal(true);
    setTimeout(() => {
      window.print();
    }, 180);
  };

  // Open "Edit Order" Screen from table row
  const handleOpenEditOrder = (order: CSOrder) => {
    const resolvedCountry = order.country || 'Egypt';
    const isPresetCountry = COUNTRIES_LIST.includes(resolvedCountry);
    const cities = isPresetCountry ? getCitiesForCountry(resolvedCountry) : [];
    const resolvedCity = order.city || (cities[0] || '');
    const isPresetCity = cities.includes(resolvedCity);
    const locations = isPresetCountry && isPresetCity ? getLocationsForCity(resolvedCountry, resolvedCity) : [];
    const resolvedLoc = order.location || '';
    const isPresetLoc = !resolvedLoc || locations.includes(resolvedLoc);

    const displayClient =
      order.isDraft && !order.clientName && order.client === 'Draft — Pending Client'
        ? ''
        : order.client;
    const displayBrand =
      order.isDraft && !order.brandName && order.brand === 'Pending Brand'
        ? ''
        : order.brandName || order.brand;

    const inferredOrderStatus: CSOrder['orderStatus'] =
      order.orderStatus ||
      (order.repeatOrder?.toLowerCase().includes('yes') ||
      order.designStatus?.startsWith('Repeat')
        ? 'Repeat Order'
        : order.newDesign?.toLowerCase().includes('yes') ||
          order.designStatus?.startsWith('New')
        ? 'New Order'
        : '');

    setCurrentOrder({
      ...buildEmptyOrder(order.id, order.clientCode || ''),
      ...order,
      client: displayClient,
      clientName: order.clientName ?? displayClient,
      brandName: displayBrand,
      brand: displayBrand,
      clientCode: order.clientCode || '',
      country: resolvedCountry,
      city: resolvedCity,
      location: resolvedLoc,
      date: order.date || todayIso,
      csEntryDate: order.csEntryDate || todayDisplay,
      preparedBy: order.preparedBy || activeActorName,
      orderStatus: inferredOrderStatus,
      orderStatusDetails: order.orderStatusDetails || '',
      bomStatus: order.bomStatus || 'Draft',
      bomLines: order.bomLines || [],
      needsDesign:
        order.needsDesign !== undefined
          ? Boolean(order.needsDesign)
          : !order.mainDesignFile && !order.additionalDesignFile && order.printedOrPlain !== 'Plain',
      designStatus: resolveDesignStatus({ ...order, orderStatus: inferredOrderStatus }),
      requiresCsApproval: order.requiresCsApproval !== undefined ? order.requiresCsApproval : true,
      requiresArtworkApproval:
        order.requiresArtworkApproval !== undefined ? order.requiresArtworkApproval : true,
      requiresMrpApproval: order.requiresMrpApproval !== undefined ? order.requiresMrpApproval : true,
    });
    setMrpSubTab(order.mrpSubTab === 'BOM' || order.mrpSubTab === 'Draft' ? 'BOM' : 'Status (legacy)');
    setCartonAutoDismissed(Boolean(order.bomLines && order.bomLines.length > 0));
    setCustomSalesPersonMode(false);
    setCustomCountryMode(!isPresetCountry && !!resolvedCountry);
    setCustomCityMode(!isPresetCity && !!resolvedCity);
    setCustomLocationMode(!isPresetLoc && !!resolvedLoc);
    setFieldErrors({});
    setTypeWarnings({});
    setOrderFormMode('edit');
    setActiveOrderTab('order_info');
    setViewMode('order_form');
  };

  useEffect(() => {
    if (!initialOrderId) return;
    const match = orders.find((o) => o.id === initialOrderId);
    if (match) {
      setActiveTopTab('orders');
      handleOpenEditOrder(match);
      onConsumeInitialOrderId?.();
    }
  }, [initialOrderId, orders]);

  // Validate all required fields & types before finalizing order
  const validateCompleteOrder = (): { valid: boolean; errors: Record<string, string>; firstTab: OrderTab } => {
    const errs: Record<string, string> = {};
    let firstTab: OrderTab | null = null;
    const mark = (tab: OrderTab, key: string, msg: string) => {
      if (!errs[key]) errs[key] = msg;
      if (!firstTab) firstTab = tab;
    };

    // Tab 1: Order Info
    if (!currentOrder.jobType) mark('order_info', 'jobType', 'Job Type is required');
    if (!currentOrder.printedOrPlain) mark('order_info', 'printedOrPlain', 'Printed / Plain is required');
    if (!currentOrder.id || !/^[a-zA-Z0-9_-]+$/.test(currentOrder.id)) {
      mark('order_info', 'id', 'Valid Job Order No. is required');
    } else if (orderFormMode === 'new' && orders.some((o) => o.id.toLowerCase() === currentOrder.id.toLowerCase())) {
      mark('order_info', 'id', 'Job Order No. already exists — click Random');
    }
    if (!currentOrder.date) mark('order_info', 'date', 'Job Order Date is required');
    if (!currentOrder.deliveryType) mark('order_info', 'deliveryType', 'Delivery Type is required');
    if (!currentOrder.deliveryDate) mark('order_info', 'deliveryDate', 'Delivery Date is required');
    if (!currentOrder.preparedBy?.trim()) {
      mark('order_info', 'preparedBy', 'Prepared By is required');
    }

    // Tab 2: Client
    const resolvedClient = (currentOrder.client || currentOrder.clientName || '').trim();
    if (!resolvedClient || resolvedClient === 'Draft — Pending Client') {
      mark('client', 'client', 'Client Name (letters) is required');
    } else if (/[0-9]/.test(resolvedClient)) {
      mark('client', 'client', 'Client Name must contain letters only');
    }
    if (!currentOrder.clientCode?.trim()) mark('client', 'clientCode', 'Client Code is required');
    if (!currentOrder.country?.trim()) mark('client', 'country', 'Country is required');
    if (!currentOrder.city?.trim()) mark('client', 'city', 'City is required');
    if (!currentOrder.location?.trim()) mark('client', 'location', 'Location is required');
    const resolvedBrand = (currentOrder.brandName || currentOrder.brand || '').trim();
    if (!resolvedBrand || resolvedBrand === 'Pending Brand') {
      mark('client', 'brandName', 'Brand Name is required');
    }

    // Tab 3: Bag Specs
    if (!currentOrder.bagType) mark('bag_specs', 'bagType', 'Bag Type is required');
    if (!Number(currentOrder.width) || Number(currentOrder.width) <= 0) {
      mark('bag_specs', 'width', 'Valid Width (cm) is required');
    }
    if (!Number(currentOrder.gast) || Number(currentOrder.gast) <= 0) {
      mark('bag_specs', 'gast', 'Valid Gast (cm) is required');
    }
    if (!Number(currentOrder.length) || Number(currentOrder.length) <= 0) {
      mark('bag_specs', 'length', 'Valid Length (cm) is required');
    }
    if (currentOrder.sealing === undefined || currentOrder.sealing === null || Number(currentOrder.sealing) < 0) {
      mark('bag_specs', 'sealing', 'Valid Sealing (cm) is required');
    }
    if (!currentOrder.bagDescription?.trim()) mark('bag_specs', 'bagDescription', 'Bag Description is required');
    if (!currentOrder.paperType?.trim()) mark('bag_specs', 'paperType', 'Paper Type is required');
    const qty = Number(currentOrder.bagsQuantity || currentOrder.orderQty || 0);
    if (!qty || qty <= 0) mark('bag_specs', 'bagsQuantity', 'Bags Quantity (numbers only) is required');
    if (!Number(currentOrder.gmm2) || Number(currentOrder.gmm2) <= 0) {
      mark('bag_specs', 'gmm2', 'Valid GM/M² is required');
    }
    if (!currentOrder.paperColor) mark('bag_specs', 'paperColor', 'Paper Color is required');
    if (!currentOrder.handType) mark('bag_specs', 'handType', 'Hand Type is required');
    if (currentOrder.handType !== 'Without' && !currentOrder.handColor?.trim()) {
      mark('bag_specs', 'handColor', 'Hand Color (letters) is required');
    }

    // Tab 4: Print & Design
    if (currentOrder.printedOrPlain !== 'Plain' && !currentOrder.numberOfColors) {
      mark('print_design', 'numberOfColors', 'Number of Colors is required for printed orders');
    }

    // Tab 5: Packaging
    if (!currentOrder.packagingType) mark('packaging', 'packagingType', 'Packaging Type is required');
    if (!Number(currentOrder.bagsPerPack) || Number(currentOrder.bagsPerPack) <= 0) {
      mark('packaging', 'bagsPerPack', 'Bags per Pack (number) is required');
    }
    if (!Number(currentOrder.cartonWidth) || Number(currentOrder.cartonWidth) <= 0) {
      mark('packaging', 'cartonWidth', 'Carton Width (cm) required');
    }
    if (!Number(currentOrder.cartonLength) || Number(currentOrder.cartonLength) <= 0) {
      mark('packaging', 'cartonLength', 'Carton Length (cm) required');
    }
    if (!Number(currentOrder.cartonHeight) || Number(currentOrder.cartonHeight) <= 0) {
      mark('packaging', 'cartonHeight', 'Carton Height (cm) required');
    }
    if (!currentOrder.printCartonBoxes) mark('packaging', 'printCartonBoxes', 'Print Carton Boxes is required');
    if (!currentOrder.pallets) mark('packaging', 'pallets', 'Pallets type is required');

    return {
      valid: Object.keys(errs).length === 0,
      errors: errs,
      firstTab: firstTab || 'order_info',
    };
  };

  // Save partial progress (Draft) right from any tab without losing entered fields
  const handleSaveDraft = async (exitAfter = false) => {
    if (isSaving) return;
    const validId = currentOrder.id?.trim() && /^[a-zA-Z0-9_-]+$/.test(currentOrder.id.trim());
    if (!validId) {
      setFieldErrors({ id: 'Valid Job Order No. is required' });
      setActiveOrderTab('order_info');
      showToast('Please enter or generate a valid Job Order No. first.');
      return;
    }
    setIsSaving(true);
    try {
      const resolvedClient = (currentOrder.client || currentOrder.clientName || '').trim();
      const resolvedBrand = (currentOrder.brandName || currentOrder.brand || '').trim();
      const draftToSave: CSOrder = {
        ...currentOrder,
        isDraft: true,
        client: resolvedClient || 'Draft — Pending Client',
        clientName: resolvedClient,
        brand: resolvedBrand || resolvedClient || 'Pending Brand',
        brandName: resolvedBrand,
        designStatus: resolveDesignStatus(currentOrder),
        needsDesign: isOrderNeedDesign(currentOrder),
        artwork: isOrderArtworkApproved(currentOrder),
        csRevised: !!currentOrder.markAsRevised || currentOrder.csRevised,
        auditTrail: currentOrder.auditTrail || [],
        timelineEvents: [
          ...(currentOrder.timelineEvents || []),
          {
            id: `time-${Date.now()}`,
            step: 'Draft Progress Saved (Customer Service)',
            timestamp: new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString(),
            user: activeActorName,
            status: 'in_progress',
          },
        ],
      };

      if (orderFormMode === 'new') {
        await createCSOrder(draftToSave);
        setOrderFormMode('edit');
      } else {
        await updateCSOrder(draftToSave);
      }

      setCurrentOrder((prev) => ({
        ...prev,
        isDraft: true,
        timelineEvents: draftToSave.timelineEvents,
      }));
      showToast(`Draft #${draftToSave.id} saved! You can continue now or finish it anytime.`);
      if (exitAfter) setViewMode('list');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save draft');
    } finally {
      setIsSaving(false);
    }
  };

  // Cancel order (discard new unsaved or mark saved order as cancelled)
  const handleConfirmCancelOrder = async () => {
    if (orderFormMode === 'new') {
      setShowCancelModal(false);
      setViewMode('list');
      showToast('New order cancelled and discarded.');
      return;
    }
    setIsSaving(true);
    try {
      const cancelledOrder: CSOrder = {
        ...currentOrder,
        isCancelled: true,
        client: (currentOrder.client || currentOrder.clientName || 'Draft — Pending Client').trim(),
        brand: (currentOrder.brandName || currentOrder.brand || 'Pending Brand').trim(),
        timelineEvents: [
          ...(currentOrder.timelineEvents || []),
          {
            id: `time-${Date.now()}`,
            step: 'Order Cancelled by Customer Service',
            timestamp: new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString(),
            user: activeActorName,
            status: 'completed',
          },
        ],
      };
      await updateCSOrder(cancelledOrder);
      setShowCancelModal(false);
      setViewMode('list');
      showToast(`Order #${currentOrder.id} marked as Cancelled.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to cancel order');
    } finally {
      setIsSaving(false);
    }
  };

  // Complete & Save finalized order from form
  const handleSaveOrder = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSaving) return;

    const { valid, errors, firstTab } = validateCompleteOrder();
    if (!valid) {
      setFieldErrors(errors);
      setActiveOrderTab(firstTab);
      const count = Object.keys(errors).length;
      showToast(`Please complete ${count} required/valid field${count > 1 ? 's' : ''} (highlighted in red). You can also use "Save Draft" to save partial progress.`);
      return;
    }

    setFieldErrors({});
    setIsSaving(true);
    const actor = actorFromUser(user);
    const ts = formatAuditTimestamp();
    const resolvedClient = (currentOrder.client || currentOrder.clientName || '').trim();
    const orderToSave: CSOrder = {
      ...currentOrder,
      isDraft: false,
      client: resolvedClient,
      clientName: resolvedClient,
      brand: (currentOrder.brandName || currentOrder.brand || resolvedClient).trim(),
      preparedBy: currentOrder.preparedBy || activeActorName,
      createdBy:
        orderFormMode === 'new'
          ? activeActorName
          : currentOrder.createdBy || currentOrder.preparedBy || activeActorName,
      creatorUid:
        orderFormMode === 'new'
          ? user?.uid || ''
          : currentOrder.creatorUid || user?.uid || '',
      createdByRole:
        orderFormMode === 'new'
          ? actor.role || 'csagent'
          : currentOrder.createdByRole || actor.role || 'csagent',
      createdAtDisplay:
        orderFormMode === 'new'
          ? currentOrder.createdAtDisplay || ts.usDisplay
          : currentOrder.createdAtDisplay || currentOrder.csEntryDate || ts.usDisplay,
      csRevised: !!currentOrder.markAsRevised || currentOrder.csRevised,
      needsDesign: isOrderNeedDesign(currentOrder),
      artwork: isOrderArtworkApproved(currentOrder),
      mrp: currentOrder.mrp,
      designStatus: resolveDesignStatus(currentOrder),
      auditTrail: currentOrder.auditTrail || [],
      timelineEvents: [
        ...(currentOrder.timelineEvents || []),
        {
          id: `time-${Date.now()}`,
          step: orderFormMode === 'new' ? 'Order Created & Registered' : 'Order Updated & Saved',
          timestamp: ts.usDisplay,
          user: `${activeActorName} (${actor.role || 'user'})`,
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
        showToast(`Order #${orderToSave.id} updated & synced successfully!`);
      }
      setViewMode('list');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save order to database');
    } finally {
      setIsSaving(false);
    }
  };

  // Single-source-of-truth workflow readiness helpers
  const hasOrderDesignFile = (o: CSOrder): boolean =>
    Boolean((o.mainDesignFile || '').trim() || (o.additionalDesignFile || '').trim());

  const isOrderCsRevised = (o: CSOrder): boolean => Boolean(o.csRevised || o.markAsRevised);

  const isOrderNeedDesign = (o: CSOrder): boolean =>
    o.needsDesign !== undefined
      ? Boolean(o.needsDesign)
      : !hasOrderDesignFile(o) && o.printedOrPlain !== 'Plain';

  const isOrderAwaitingPlate = (o: CSOrder): boolean => !Boolean(o.plateArrived);

  const isOrderPendingArtwork = (o: CSOrder): boolean =>
    isOrderNeedDesign(o) || isOrderAwaitingPlate(o);

  const isOrderArtworkApproved = (o: CSOrder): boolean => !isOrderPendingArtwork(o);

  const isOrderDone = (o: CSOrder): boolean =>
    !o.isCancelled &&
    !o.isDraft &&
    isOrderCsRevised(o) &&
    isOrderArtworkApproved(o) &&
    Boolean(o.mrp);

  // Filter orders
  const filteredOrders = orders.filter((o) => {
    if (!showCancelled && o.isCancelled) return false;
    if (fromDate && o.date && o.date < fromDate) return false;
    if (toDate && o.date && o.date > toDate) return false;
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

    if (kpiFilter === 'total' || kpiFilter === null) return true;
    if (kpiFilter === 'pending_cs') return !isOrderCsRevised(o);
    if (kpiFilter === 'pending_art') return isOrderPendingArtwork(o);
    if (kpiFilter === 'need_design') return isOrderNeedDesign(o);
    if (kpiFilter === 'awaiting_plate') return isOrderAwaitingPlate(o);
    if (kpiFilter === 'pending_mrp') return !o.mrp;
    if (kpiFilter === 'revised_cs') return isOrderCsRevised(o);
    if (kpiFilter === 'artwork_approved') return isOrderArtworkApproved(o);
    if (kpiFilter === 'done') return isOrderDone(o);

    return true;
  });

  const displayedOrders = filteredOrders;

  // CS Requests filtering, sorting & status counts
  const pendingRequestsCount = csRequests.filter((r) => r.status === 'Pending').length;
  const answeredRequestsCount = csRequests.filter((r) => r.status === 'Answered').length;
  const rejectedRequestsCount = csRequests.filter((r) => r.status === 'Rejected').length;

  const filteredRequests = csRequests
    .filter((r) => {
      if (requestStatusFilter !== 'All' && r.status !== requestStatusFilter) return false;
      if (requestSearch.trim()) {
        const q = requestSearch.toLowerCase();
        const specStr = `${r.bagType} ${r.width}x${r.gast}x${r.length} ${r.paperQuality} ${r.paperColor} ${r.handType}`.toLowerCase();
        const match =
          r.id.toLowerCase().includes(q) ||
          (r.submittedBy || '').toLowerCase().includes(q) ||
          specStr.includes(q) ||
          (r.csComment || '').toLowerCase().includes(q) ||
          (r.confirmedOrderId || '').toLowerCase().includes(q) ||
          (r.decisionComment || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (requestSort === 'oldest') return (a.createdAtMs || 0) - (b.createdAtMs || 0);
      if (requestSort === 'answered_latest') {
        const aTime = a.answeredAtMs || 0;
        const bTime = b.answeredAtMs || 0;
        if (bTime !== aTime) return bTime - aTime;
        return (b.createdAtMs || 0) - (a.createdAtMs || 0);
      }
      if (requestSort === 'answered_earliest') {
        const aTime = a.answeredAtMs || Number.MAX_SAFE_INTEGER;
        const bTime = b.answeredAtMs || Number.MAX_SAFE_INTEGER;
        if (aTime !== bTime) return aTime - bTime;
        return (a.createdAtMs || 0) - (b.createdAtMs || 0);
      }
      return (b.createdAtMs || 0) - (a.createdAtMs || 0);
    });

  const handleOpenNewRequest = () => {
    const now = new Date();
    setActiveRequestDraft({
      id: generateRandomRequestId(csRequests.map((r) => r.id)),
      submittedBy: activeActorName,
      submittedByUid: user?.uid || '',
      submittedAt: formatRequestTimestamp(now),
      createdAtMs: now.getTime(),
      status: 'Pending',
      bagType: '',
      width: 0,
      gast: 0,
      length: 0,
      sealing: 0,
      cylinder: 0,
      paperWidth: 0,
      paperQuality: 'Virgin',
      bagsQuantity: 0,
      gsm: 0,
      paperColor: '',
      paperBrand: '',
      handType: '',
      csComment: '',
      orderConfirmed: false,
      confirmedOrderId: '',
      decisionComment: '',
    });
    setRequestModalMode('new');
    setRequestModalOpen(true);
  };

  const handleOpenEditRequest = (req: CSRequest) => {
    setActiveRequestDraft({ ...req });
    setRequestModalMode('edit');
    setRequestModalOpen(true);
  };

  // Dynamic KPI counts across active (or cancelled-inclusive when checked) orders
  const kpiBaseOrders = orders.filter((o) => showCancelled || !o.isCancelled);
  const totalOrdersCount = kpiBaseOrders.length;
  const pendingCsCount = kpiBaseOrders.filter((o) => !isOrderCsRevised(o)).length;
  const needDesignCount = kpiBaseOrders.filter(isOrderNeedDesign).length;
  const awaitingPlateCount = kpiBaseOrders.filter(isOrderAwaitingPlate).length;
  const pendingArtCount = kpiBaseOrders.filter(isOrderPendingArtwork).length;
  const pendingMrpCount = kpiBaseOrders.filter((o) => !o.mrp).length;
  const revisedCsCount = kpiBaseOrders.filter(isOrderCsRevised).length;
  const artworkApprovedCount = kpiBaseOrders.filter(isOrderArtworkApproved).length;
  const doneOrdersCount = kpiBaseOrders.filter(isOrderDone).length;

  const handleExport = () => {
    const data = displayedOrders.map((o) => ({
      'Job Order': o.id,
      'Date': o.date,
      'Client': o.client,
      'Prepared By': o.preparedBy,
      'Brand': o.brand,
      'Bag Description': o.bagDescription,
      'CS Revised': isOrderCsRevised(o) ? 'Yes' : 'No',
      'Need Design': isOrderNeedDesign(o) ? 'Yes' : 'No',
      'Awaiting Plate': isOrderAwaitingPlate(o) ? 'Yes' : 'No',
      'Artwork': isOrderArtworkApproved(o) ? 'Yes' : 'No',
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

            {permissions.canAccessMRPMaterials && (
              <button
                onClick={() =>
                  onNavigateToMRP
                    ? onNavigateToMRP()
                    : showToast('Viewing MRP Raw Materials Matrix...')
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-medium transition-colors cursor-pointer"
              >
                <Boxes className="w-3.5 h-3.5 text-slate-500" />
                <span>MRP Materials</span>
              </button>
            )}

            {permissions.canAccessPlanningSystem && (
              <button
                onClick={onNavigateToPlanning}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 rounded-lg text-xs font-bold transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Planning System</span>
              </button>
            )}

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

            {permissions.canManageUsers ? (
              <button
                onClick={() => setIsUserManagementOpen(true)}
                className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-800 font-mono transition-colors cursor-pointer"
              >
                <span>{user?.initials || 'IT'}</span>
                <span className="bg-[#2E7D32] text-white text-[10px] px-1.5 py-0.2 rounded font-sans font-bold">
                  ADMIN
                </span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700">
                <span>{user?.name || 'CS'}</span>
                <span className="bg-slate-700 text-white text-[10px] px-1.5 py-0.2 rounded font-bold">
                  {permissions.roleLabel}
                </span>
              </div>
            )}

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
          {/* Subheader bar: ← Back to List, Status Badges, Cancel, Save Draft, Save Order */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer group"
            >
              <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:-translate-x-1 transition-transform" />
              <span>Back to List</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1 text-xs font-bold rounded-full ${
                  orderFormMode === 'edit'
                    ? 'bg-amber-50 border border-amber-200 text-amber-700'
                    : 'bg-blue-50 border border-blue-200 text-blue-700'
                }`}
              >
                {orderFormMode === 'edit' ? 'Editing' : 'New'}
              </span>

              <span className="px-3 py-1 bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg font-mono">
                #{currentOrder.id}
              </span>

              {currentOrder.isDraft && (
                <span className="px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-700 text-[11px] font-bold rounded-lg">
                  Draft
                </span>
              )}

              {currentOrder.isCancelled && (
                <span className="px-2.5 py-1 bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold rounded-lg">
                  Cancelled
                </span>
              )}

              <button
                type="button"
                onClick={handleOpenPrintSpecSheet}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5 text-slate-700" />
                <span>Print</span>
              </button>

              <button
                type="button"
                onClick={handleDuplicateOrder}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5 text-slate-700" />
                <span>Duplicate</span>
              </button>

              {!currentOrder.isCancelled && (
                <button
                  type="button"
                  onClick={() => setShowCancelModal(true)}
                  className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Cancel Order</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleOpenNewOrder}
                className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 text-slate-600" />
                <span>New</span>
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveDraft(false)}
                className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold shadow-2xs transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>{isSaving ? 'Saving...' : 'Save Progress'}</span>
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveOrder()}
                className="px-4 py-1.5 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Order</span>
              </button>
            </div>
          </div>

          {/* Sub-navigation Pill Bar matching Screenshots 083320 to 083536 */}
          <div className="bg-white p-1.5 rounded-2xl border border-slate-200/90 shadow-2xs overflow-x-auto">
            <div
              role="tablist"
              aria-label="Order Form Sections"
              className="flex items-center gap-1 min-w-max"
            >
              {[
                { id: 'order_info', label: 'Order Info', icon: FileText, keys: ['jobType', 'printedOrPlain', 'id', 'date', 'deliveryType', 'deliveryDate', 'preparedBy'] },
                { id: 'client', label: 'Client', icon: Building2, keys: ['client', 'clientCode', 'country', 'city', 'location', 'brandName'] },
                { id: 'bag_specs', label: 'Bag Specs', icon: ShoppingBag, keys: ['bagType', 'width', 'gast', 'length', 'sealing', 'bagDescription', 'paperType', 'bagsQuantity', 'gmm2', 'paperColor', 'handType', 'handColor'] },
                { id: 'print_design', label: 'Print & Design', icon: Palette, keys: ['numberOfColors', 'printingCoverage'] },
                { id: 'packaging', label: 'Packaging', icon: Package, keys: ['packagingType', 'bagsPerPack', 'cartonWidth', 'cartonLength', 'cartonHeight', 'printCartonBoxes', 'pallets'] },
                { id: 'comments', label: 'Comments', icon: MessageSquare, keys: [] },
                { id: 'approvals', label: 'Approvals', icon: ShieldCheck, keys: [] },
                { id: 'mrp', label: 'MRP', icon: Briefcase, keys: [] },
                { id: 'timeline', label: 'Timeline', icon: History, keys: [] },
                { id: 'audit', label: 'Audit', icon: ClipboardList, keys: [] },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeOrderTab === tab.id;
                const hasErr = tab.keys.some((k) => Boolean(fieldErrors[k]));
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveOrderTab(tab.id as OrderTab)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#2E7D32] text-white shadow-xs'
                        : hasErr
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isActive ? 'text-white' : hasErr ? 'text-rose-500' : 'text-slate-400'}`} />
                    <span>{tab.label}</span>
                    {hasErr && !isActive && (
                      <span className="w-2 h-2 rounded-full bg-rose-500" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab 1: Order Information (Screenshot 083320) */}
          {activeOrderTab === 'order_info' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150">
              <div className="flex items-center justify-between gap-2.5 pb-6 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <FileText className="w-5 h-5 text-[#2E7D32]" />
                  <h2 className="text-base font-bold text-slate-900">Order Information</h2>
                </div>
                <span className="text-[11px] font-medium text-slate-400">
                  Fields marked <span className="text-rose-500 font-bold">*</span> are required for final submission
                </span>
              </div>

              <form onSubmit={handleSaveOrder} className="pt-6 space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Job Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.jobType || ''}
                      onChange={(e) => {
                        clearFieldError('jobType');
                        setCurrentOrder({ ...currentOrder, jobType: e.target.value, bagType: currentOrder.bagType || e.target.value });
                      }}
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs text-slate-800 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20 ${
                        fieldErrors.jobType ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    >
                      <option value="">— Select —</option>
                      <option value="Twist Bag">Twist Bag</option>
                      <option value="Flat Bag">Flat Bag</option>
                      <option value="Thermal Sacks">Thermal Sacks</option>
                      <option value="SOS Sacks">SOS Sacks</option>
                      <option value="V-Bottom">V-Bottom</option>
                      <option value="Flour Sack">Flour Sack</option>
                    </select>
                    {fieldErrors.jobType && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.jobType}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Printed / Plain <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.printedOrPlain || ''}
                      onChange={(e) => {
                        clearFieldError('printedOrPlain');
                        const nextVal = e.target.value as 'Printed' | 'Plain' | '';
                        const hasFile = Boolean(
                          (currentOrder.mainDesignFile || '').trim() ||
                            (currentOrder.additionalDesignFile || '').trim()
                        );
                        setCurrentOrder({
                          ...currentOrder,
                          printedOrPlain: nextVal as 'Printed' | 'Plain',
                          needsDesign: nextVal === 'Plain' ? false : !hasFile,
                        });
                      }}
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs text-slate-800 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20 ${
                        fieldErrors.printedOrPlain ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    >
                      <option value="">— Select —</option>
                      <option value="Printed">Printed</option>
                      <option value="Plain">Plain</option>
                    </select>
                    {fieldErrors.printedOrPlain && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.printedOrPlain}</p>}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Job Order No. <span className="text-rose-500">*</span>
                      </label>
                      {orderFormMode === 'new' && (
                        <button
                          type="button"
                          onClick={() => {
                            clearFieldError('id');
                            setCurrentOrder({
                              ...currentOrder,
                              id: generateRandomJobOrderId(orders.map((o) => o.id)),
                            });
                          }}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2E7D32] hover:text-[#256828] cursor-pointer"
                          title="Generate Random Job Order No."
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Random</span>
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      readOnly={orderFormMode === 'edit'}
                      value={currentOrder.id}
                      onChange={(e) => handleIdInput(e.target.value)}
                      placeholder="Auto-generated random ID"
                      className={`w-full px-3 py-2 border rounded-xl text-xs font-mono font-bold ${
                        orderFormMode === 'edit'
                          ? 'bg-slate-100 text-slate-600 cursor-not-allowed border-slate-200'
                          : 'bg-slate-50 text-slate-800 focus:bg-white'
                      } ${fieldErrors.id ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'}`}
                    />
                    {(fieldErrors.id || typeWarnings.id) && (
                      <p className={`mt-1 text-[10px] font-semibold ${fieldErrors.id ? 'text-rose-600' : 'text-amber-600'}`}>
                        {fieldErrors.id || typeWarnings.id}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Job Order Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={currentOrder.date || todayIso}
                      onChange={(e) => {
                        clearFieldError('date');
                        setCurrentOrder({ ...currentOrder, date: e.target.value });
                      }}
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs text-slate-800 font-mono focus:bg-white ${
                        fieldErrors.date ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    />
                    {fieldErrors.date && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.date}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Delivery Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.deliveryType || ''}
                      onChange={(e) => {
                        clearFieldError('deliveryType');
                        setCurrentOrder({
                          ...currentOrder,
                          deliveryType: e.target.value as any,
                        });
                      }}
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs text-slate-800 font-medium focus:bg-white ${
                        fieldErrors.deliveryType ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    >
                      <option value="">— Select —</option>
                      <option value="Direct">Direct</option>
                      <option value="Scheduled">Scheduled</option>
                      <option value="Export">Export</option>
                    </select>
                    {fieldErrors.deliveryType && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.deliveryType}</p>}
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
                      onChange={(e) => {
                        clearFieldError('deliveryDate');
                        setCurrentOrder({ ...currentOrder, deliveryDate: e.target.value });
                      }}
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs text-slate-800 font-mono focus:bg-white ${
                        fieldErrors.deliveryDate ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    />
                    {fieldErrors.deliveryDate && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.deliveryDate}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      PI <span className="text-[10px] font-normal text-slate-400">(Letters & Numbers)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Proforma Invoice"
                      value={currentOrder.pi || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, pi: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      PO <span className="text-[10px] font-normal text-slate-400">(Letters & Numbers)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="Purchase Order"
                      value={currentOrder.po || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, po: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      ERP Code <span className="text-[10px] font-normal text-slate-400">(Letters & Numbers)</span>
                    </label>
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
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCustomSalesPersonMode((prev) => !prev)}
                          className="text-[10px] font-bold text-slate-500 hover:text-slate-800 px-1.5 py-0.5 bg-slate-100 rounded cursor-pointer"
                        >
                          {customSalesPersonMode ? 'List' : 'Manual'}
                        </button>
                        {permissions.canManageUsers && (
                          <button
                            type="button"
                            onClick={() => setIsUserManagementOpen(true)}
                            className="text-blue-500 hover:text-blue-700 p-0.5 rounded cursor-pointer"
                            title="Configure Sales Team"
                          >
                            <Settings className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {!customSalesPersonMode ? (
                      <select
                        value={
                          salesTeamOptions.some((o) => o.value === currentOrder.salesPerson)
                            ? currentOrder.salesPerson
                            : ''
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '__CUSTOM__') {
                            setCustomSalesPersonMode(true);
                            setCurrentOrder({ ...currentOrder, salesPerson: '' });
                            return;
                          }
                          setCurrentOrder({ ...currentOrder, salesPerson: val });
                        }}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-medium focus:bg-white"
                      >
                        <option value="">— Select Sales Rep —</option>
                        {salesTeamOptions.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                        {currentOrder.salesPerson &&
                          !salesTeamOptions.some((opt) => opt.value === currentOrder.salesPerson) && (
                            <option value={currentOrder.salesPerson}>{currentOrder.salesPerson}</option>
                          )}
                        <option value="__CUSTOM__">Other Sales Rep (Enter Manually)...</option>
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={currentOrder.salesPerson || ''}
                        onChange={(e) => setCurrentOrder({ ...currentOrder, salesPerson: e.target.value })}
                        placeholder="Enter sales rep name"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 font-medium focus:bg-white"
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Prepared By <span className="text-rose-500">*</span> <span className="text-[10px] font-normal text-slate-400">(Account)</span>
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={currentOrder.preparedBy || activeActorName}
                      className={`w-full px-3 py-2 bg-slate-100 border rounded-xl text-xs text-slate-700 font-semibold cursor-not-allowed ${
                        fieldErrors.preparedBy ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    />
                    {fieldErrors.preparedBy && (
                      <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.preparedBy}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">CS Entry Date</label>
                    <input
                      type="text"
                      readOnly
                      value={currentOrder.csEntryDate || todayDisplay}
                      className="w-full px-3 py-2 bg-slate-100 border border-slate-200 rounded-xl text-xs text-slate-600 font-mono cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {!currentOrder.isCancelled && (
                      <button
                        type="button"
                        onClick={() => setShowCancelModal(true)}
                        className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel Order</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSaveDraft(false)}
                      className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      <span>Save Progress</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveOrderTab('client')}
                      className="px-4 py-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Next: Client Info →
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="px-5 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Complete & Save</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          {/* Tab 2: Client Information (Screenshot 083332) */}
          {activeOrderTab === 'client' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-6">
              <div className="flex items-center justify-between gap-2.5 pb-6 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-5 h-5 text-[#2E7D32]" />
                  <h2 className="text-base font-bold text-slate-900">Client Information</h2>
                </div>
                <span className="text-[11px] font-medium text-slate-400">
                  Manual Client Code &amp; Country → City → Location (List or Manual Entry)
                </span>
              </div>

              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Client Name <span className="text-rose-500">*</span> <span className="text-[10px] font-normal text-slate-400">(Letters only)</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.client || ''}
                      onChange={(e) =>
                        handleLettersInput('client', e.target.value, (v) =>
                          setCurrentOrder((prev) => ({ ...prev, client: v, clientName: v }))
                        )
                      }
                      placeholder="e.g., اي زد لادارة وتطوير المشروعات الدوائية"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-bold text-slate-900 focus:bg-white ${
                        fieldErrors.client ? 'border-rose-400 ring-2 ring-rose-500/15' : typeWarnings.client ? 'border-amber-400' : 'border-slate-200'
                      }`}
                    />
                    {(fieldErrors.client || typeWarnings.client) && (
                      <p className={`mt-1 text-[10px] font-semibold ${fieldErrors.client ? 'text-rose-600' : 'text-amber-600'}`}>
                        {fieldErrors.client || typeWarnings.client}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Client Code <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.clientCode || ''}
                      onChange={(e) => {
                        clearFieldError('clientCode');
                        setCurrentOrder({ ...currentOrder, clientCode: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '') });
                      }}
                      placeholder="Enter Client Code (e.g. 3404)"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-mono font-bold focus:bg-white ${
                        fieldErrors.clientCode ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    />
                    {fieldErrors.clientCode && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.clientCode}</p>}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Country <span className="text-rose-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          clearFieldError('country');
                          if (!customCountryMode) {
                            setCustomCountryMode(true);
                            setCustomCityMode(true);
                            setCustomLocationMode(true);
                            setCurrentOrder({ ...currentOrder, country: '', city: '', location: '' });
                          } else {
                            setCustomCountryMode(false);
                            setCustomCityMode(false);
                            setCustomLocationMode(false);
                            setCurrentOrder({ ...currentOrder, country: 'Egypt', city: 'Cairo', location: '' });
                          }
                        }}
                        className="text-[10px] font-bold text-[#2E7D32] hover:underline cursor-pointer"
                      >
                        {customCountryMode ? 'Use List' : 'Enter Manually'}
                      </button>
                    </div>
                    {!customCountryMode ? (
                      <select
                        value={COUNTRIES_LIST.includes(currentOrder.country || '') ? currentOrder.country : ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          clearFieldError('country');
                          clearFieldError('city');
                          clearFieldError('location');
                          if (val === '__CUSTOM__') {
                            setCustomCountryMode(true);
                            setCustomCityMode(true);
                            setCustomLocationMode(true);
                            setCurrentOrder({ ...currentOrder, country: '', city: '', location: '' });
                            return;
                          }
                          const cities = getCitiesForCountry(val);
                          const defaultCity = cities[0] || '';
                          setCustomCountryMode(false);
                          setCustomCityMode(false);
                          setCustomLocationMode(false);
                          setCurrentOrder({
                            ...currentOrder,
                            country: val,
                            city: defaultCity,
                            location: '',
                          });
                        }}
                        className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-medium focus:bg-white ${
                          fieldErrors.country ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                        }`}
                      >
                        <option value="">— Select Country —</option>
                        {COUNTRIES_LIST.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                        <option value="__CUSTOM__">Other Country (Enter Manually)...</option>
                      </select>
                    ) : (
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={currentOrder.country || ''}
                          onChange={(e) => {
                            clearFieldError('country');
                            setCurrentOrder((prev) => ({ ...prev, country: e.target.value }));
                          }}
                          placeholder="Type country name..."
                          className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                            fieldErrors.country ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setCustomCountryMode(false);
                            setCustomCityMode(false);
                            setCustomLocationMode(false);
                            setCurrentOrder({ ...currentOrder, country: 'Egypt', city: 'Cairo', location: '' });
                          }}
                          className="px-2 py-1 text-[10px] font-bold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                        >
                          List
                        </button>
                      </div>
                    )}
                    {fieldErrors.country && (
                      <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.country}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        City <span className="text-rose-500">*</span>
                      </label>
                      {!customCountryMode && getCitiesForCountry(currentOrder.country || '').length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            clearFieldError('city');
                            if (!customCityMode) {
                              setCustomCityMode(true);
                              setCustomLocationMode(true);
                              setCurrentOrder({ ...currentOrder, city: '', location: '' });
                            } else {
                              setCustomCityMode(false);
                              setCustomLocationMode(false);
                              const firstCity = getCitiesForCountry(currentOrder.country || '')[0] || '';
                              setCurrentOrder({ ...currentOrder, city: firstCity, location: '' });
                            }
                          }}
                          className="text-[10px] font-bold text-[#2E7D32] hover:underline cursor-pointer"
                        >
                          {customCityMode ? 'Use List' : 'Enter Manually'}
                        </button>
                      )}
                    </div>
                    {!customCountryMode && !customCityMode && getCitiesForCountry(currentOrder.country || '').length > 0 ? (
                      <select
                        value={
                          getCitiesForCountry(currentOrder.country || '').includes(currentOrder.city || '')
                            ? currentOrder.city
                            : ''
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          clearFieldError('city');
                          clearFieldError('location');
                          if (val === '__CUSTOM__') {
                            setCustomCityMode(true);
                            setCustomLocationMode(true);
                            setCurrentOrder({ ...currentOrder, city: '', location: '' });
                            return;
                          }
                          setCustomCityMode(false);
                          setCustomLocationMode(false);
                          setCurrentOrder({ ...currentOrder, city: val, location: '' });
                        }}
                        className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-medium focus:bg-white ${
                          fieldErrors.city ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                        }`}
                      >
                        <option value="">— Select City —</option>
                        {getCitiesForCountry(currentOrder.country || '').map((cityName) => (
                          <option key={cityName} value={cityName}>{cityName}</option>
                        ))}
                        <option value="__CUSTOM__">Other City (Enter Manually)...</option>
                      </select>
                    ) : (
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={currentOrder.city || ''}
                          onChange={(e) => {
                            clearFieldError('city');
                            setCurrentOrder((prev) => ({ ...prev, city: e.target.value }));
                          }}
                          placeholder="Type city name..."
                          className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                            fieldErrors.city ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                          }`}
                        />
                        {!customCountryMode && getCitiesForCountry(currentOrder.country || '').length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCustomCityMode(false);
                              setCustomLocationMode(false);
                              const firstCity = getCitiesForCountry(currentOrder.country || '')[0] || '';
                              setCurrentOrder({ ...currentOrder, city: firstCity, location: '' });
                            }}
                            className="px-2 py-1 text-[10px] font-bold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                          >
                            List
                          </button>
                        )}
                      </div>
                    )}
                    {fieldErrors.city && (
                      <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.city}</p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-slate-700">
                        Location <span className="text-rose-500">*</span>
                      </label>
                      {!customCountryMode &&
                        !customCityMode &&
                        getLocationsForCity(currentOrder.country || '', currentOrder.city || '').length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              clearFieldError('location');
                              if (!customLocationMode) {
                                setCustomLocationMode(true);
                                setCurrentOrder({ ...currentOrder, location: '' });
                              } else {
                                setCustomLocationMode(false);
                                setCurrentOrder({ ...currentOrder, location: '' });
                              }
                            }}
                            className="text-[10px] font-bold text-[#2E7D32] hover:underline cursor-pointer"
                          >
                            {customLocationMode ? 'Use List' : 'Enter Manually'}
                          </button>
                        )}
                    </div>
                    {!customCountryMode &&
                    !customCityMode &&
                    !customLocationMode &&
                    getLocationsForCity(currentOrder.country || '', currentOrder.city || '').length > 0 ? (
                      <select
                        value={
                          getLocationsForCity(currentOrder.country || '', currentOrder.city || '').includes(
                            currentOrder.location || ''
                          )
                            ? currentOrder.location
                            : ''
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          clearFieldError('location');
                          if (val === '__CUSTOM__') {
                            setCustomLocationMode(true);
                            setCurrentOrder({ ...currentOrder, location: '' });
                            return;
                          }
                          setCurrentOrder({ ...currentOrder, location: val });
                        }}
                        className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-medium focus:bg-white ${
                          fieldErrors.location ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                        }`}
                      >
                        <option value="">— Select Location in {currentOrder.city} —</option>
                        {getLocationsForCity(currentOrder.country || '', currentOrder.city || '').map((loc) => (
                          <option key={loc} value={loc}>{loc}</option>
                        ))}
                        <option value="__CUSTOM__">Other Location / Address (Enter Manually)...</option>
                      </select>
                    ) : (
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={currentOrder.location || ''}
                          onChange={(e) => {
                            clearFieldError('location');
                            setCurrentOrder({ ...currentOrder, location: e.target.value });
                          }}
                          placeholder="Area, Industrial Zone, Plot..."
                          className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                            fieldErrors.location ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                          }`}
                        />
                        {!customCountryMode &&
                          !customCityMode &&
                          getLocationsForCity(currentOrder.country || '', currentOrder.city || '').length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setCustomLocationMode(false);
                                setCurrentOrder({ ...currentOrder, location: '' });
                              }}
                              className="px-2 py-1 text-[10px] font-bold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                            >
                              List
                            </button>
                          )}
                      </div>
                    )}
                    {fieldErrors.location && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.location}</p>}
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Brand Name <span className="text-rose-500">*</span> <span className="text-[10px] font-normal text-slate-400">(Letters & Numbers)</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.brandName || currentOrder.brand || ''}
                      onChange={(e) => {
                        clearFieldError('brandName');
                        setCurrentOrder({ ...currentOrder, brandName: e.target.value, brand: e.target.value });
                      }}
                      placeholder="e.g., El Ezaby / 7Days"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-bold text-slate-900 focus:bg-white ${
                        fieldErrors.brandName ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    />
                    {fieldErrors.brandName && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.brandName}</p>}
                  </div>
                </div>
              </div>

              <div className="pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {!currentOrder.isCancelled && (
                    <button
                      type="button"
                      onClick={() => setShowCancelModal(true)}
                      className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel Order</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveOrderTab('order_info')}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    ← Previous
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSaveDraft(false)}
                    className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>Save Progress</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveOrderTab('bag_specs')}
                    className="px-4 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Next: Bag Specs →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Bag Specifications (Screenshot 083347) */}
          {activeOrderTab === 'bag_specs' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-6">
              <div className="flex items-center justify-between gap-2.5 pb-6 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <ShoppingBag className="w-5 h-5 text-[#2E7D32]" />
                  <h2 className="text-base font-bold text-slate-900">Bag Specifications</h2>
                </div>
                <span className="text-[11px] font-medium text-slate-400">
                  Numeric dimension fields accept numbers only
                </span>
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
                      onChange={(e) => {
                        clearFieldError('bagType');
                        setCurrentOrder({ ...currentOrder, bagType: e.target.value });
                      }}
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                        fieldErrors.bagType ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    >
                      <option value="">— Select —</option>
                      <option value="Twist Bag">Twist Bag</option>
                      <option value="Flat Bag">Flat Bag</option>
                      <option value="SOS Bag">SOS Bag</option>
                      <option value="Thermal Roll">Thermal Roll</option>
                      <option value="V-Bottom">V-Bottom</option>
                      <option value="Flour Sack">Flour Sack</option>
                    </select>
                    {fieldErrors.bagType && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.bagType}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Width (cm) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={currentOrder.width ?? ''}
                      onChange={(e) =>
                        handleNumericInput('width', e.target.value, (cleaned) =>
                          setCurrentOrder((prev) => ({
                            ...prev,
                            width: toFiniteNumber(cleaned),
                          }))
                        )
                      }
                      placeholder="e.g. 18"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-mono font-bold focus:bg-white ${
                        fieldErrors.width ? 'border-rose-400 ring-2 ring-rose-500/15' : typeWarnings.width ? 'border-amber-400' : 'border-slate-200'
                      }`}
                    />
                    {(fieldErrors.width || typeWarnings.width) && (
                      <p className={`mt-1 text-[10px] font-semibold ${fieldErrors.width ? 'text-rose-600' : 'text-amber-600'}`}>
                        {fieldErrors.width || typeWarnings.width}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Gast (cm) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={currentOrder.gast ?? ''}
                      onChange={(e) =>
                        handleNumericInput('gast', e.target.value, (cleaned) =>
                          setCurrentOrder((prev) => ({
                            ...prev,
                            gast: toFiniteNumber(cleaned),
                          }))
                        )
                      }
                      placeholder="e.g. 8"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-mono font-bold focus:bg-white ${
                        fieldErrors.gast ? 'border-rose-400 ring-2 ring-rose-500/15' : typeWarnings.gast ? 'border-amber-400' : 'border-slate-200'
                      }`}
                    />
                    {(fieldErrors.gast || typeWarnings.gast) && (
                      <p className={`mt-1 text-[10px] font-semibold ${fieldErrors.gast ? 'text-rose-600' : 'text-amber-600'}`}>
                        {fieldErrors.gast || typeWarnings.gast}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Length (cm) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={currentOrder.length ?? ''}
                      onChange={(e) =>
                        handleNumericInput('length', e.target.value, (cleaned) =>
                          setCurrentOrder((prev) => ({
                            ...prev,
                            length: toFiniteNumber(cleaned),
                          }))
                        )
                      }
                      placeholder="e.g. 23"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-mono font-bold focus:bg-white ${
                        fieldErrors.length ? 'border-rose-400 ring-2 ring-rose-500/15' : typeWarnings.length ? 'border-amber-400' : 'border-slate-200'
                      }`}
                    />
                    {(fieldErrors.length || typeWarnings.length) && (
                      <p className={`mt-1 text-[10px] font-semibold ${fieldErrors.length ? 'text-rose-600' : 'text-amber-600'}`}>
                        {fieldErrors.length || typeWarnings.length}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Sealing (cm) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={currentOrder.sealing ?? 2}
                      onChange={(e) =>
                        handleNumericInput('sealing', e.target.value, (cleaned) =>
                          setCurrentOrder((prev) => ({
                            ...prev,
                            sealing: toFiniteNumber(cleaned),
                          }))
                        )
                      }
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-mono focus:bg-white ${
                        fieldErrors.sealing ? 'border-rose-400 ring-2 ring-rose-500/15' : typeWarnings.sealing ? 'border-amber-400' : 'border-slate-200'
                      }`}
                    />
                    {(fieldErrors.sealing || typeWarnings.sealing) && (
                      <p className={`mt-1 text-[10px] font-semibold ${fieldErrors.sealing ? 'text-rose-600' : 'text-amber-600'}`}>
                        {fieldErrors.sealing || typeWarnings.sealing}
                      </p>
                    )}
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
                      inputMode="decimal"
                      value={currentOrder.cylinder || ''}
                      onChange={(e) =>
                        handleNumericInput('cylinder', e.target.value, (cleaned) =>
                          setCurrentOrder((prev) => ({ ...prev, cylinder: cleaned }))
                        )
                      }
                      placeholder="25"
                      className="w-full px-3 py-2 bg-emerald-50/70 border border-emerald-300 rounded-xl text-xs font-mono font-bold text-emerald-800"
                    />
                    {typeWarnings.cylinder && <p className="mt-1 text-[10px] font-semibold text-amber-600">{typeWarnings.cylinder}</p>}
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
                      inputMode="decimal"
                      value={currentOrder.paperWidth || ''}
                      onChange={(e) =>
                        handleNumericInput('paperWidth', e.target.value, (cleaned) =>
                          setCurrentOrder((prev) => ({ ...prev, paperWidth: cleaned }))
                        )
                      }
                      placeholder="54"
                      className="w-full px-3 py-2 bg-emerald-50/70 border border-emerald-300 rounded-xl text-xs font-mono font-bold text-emerald-800"
                    />
                    {typeWarnings.paperWidth && <p className="mt-1 text-[10px] font-semibold text-amber-600">{typeWarnings.paperWidth}</p>}
                  </div>

                  <div className="sm:col-span-5">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Bag Description <span className="text-rose-500">*</span> <span className="text-[10px] font-normal text-slate-400">(Letters & Numbers)</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.bagDescription || ''}
                      onChange={(e) => {
                        clearFieldError('bagDescription');
                        setCurrentOrder({ ...currentOrder, bagDescription: e.target.value });
                      }}
                      placeholder="e.g. Twist,Bag, Brand,18*8*23"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-semibold focus:bg-white ${
                        fieldErrors.bagDescription ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    />
                    {fieldErrors.bagDescription && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.bagDescription}</p>}
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Paper Type <span className="text-rose-500">*</span> <span className="text-[10px] font-normal text-slate-400">(Letters & Numbers)</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.paperType || ''}
                      onChange={(e) => {
                        clearFieldError('paperType');
                        setCurrentOrder({ ...currentOrder, paperType: e.target.value });
                      }}
                      placeholder="e.g. White Kraft 80 GSM"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                        fieldErrors.paperType ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    />
                    {fieldErrors.paperType && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.paperType}</p>}
                  </div>
                </div>

                {/* Row 3: Bags Quantity, GM/M2, Paper Color, Paper Brand, Hand Type */}
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Bags Quantity <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={currentOrder.bagsQuantity || currentOrder.orderQty || ''}
                      onChange={(e) =>
                        handleNumericInput(
                          'bagsQuantity',
                          e.target.value,
                          (cleaned) =>
                            setCurrentOrder((prev) => ({
                              ...prev,
                              bagsQuantity: cleaned ? Number(cleaned) : undefined,
                              orderQty: cleaned ? Number(cleaned) : undefined,
                            })),
                          false
                        )
                      }
                      placeholder="e.g. 40000"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-mono font-bold text-blue-600 focus:bg-white ${
                        fieldErrors.bagsQuantity ? 'border-rose-400 ring-2 ring-rose-500/15' : typeWarnings.bagsQuantity ? 'border-amber-400' : 'border-slate-200'
                      }`}
                    />
                    {(fieldErrors.bagsQuantity || typeWarnings.bagsQuantity) && (
                      <p className={`mt-1 text-[10px] font-semibold ${fieldErrors.bagsQuantity ? 'text-rose-600' : 'text-amber-600'}`}>
                        {fieldErrors.bagsQuantity || typeWarnings.bagsQuantity}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      GM/M² <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={currentOrder.gmm2 ?? ''}
                      onChange={(e) =>
                        handleNumericInput(
                          'gmm2',
                          e.target.value,
                          (cleaned) =>
                            setCurrentOrder((prev) => ({
                              ...prev,
                              gmm2: cleaned ? Number(cleaned) : undefined,
                            })),
                          false
                        )
                      }
                      placeholder="e.g. 80"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-mono focus:bg-white ${
                        fieldErrors.gmm2 ? 'border-rose-400 ring-2 ring-rose-500/15' : typeWarnings.gmm2 ? 'border-amber-400' : 'border-slate-200'
                      }`}
                    />
                    {(fieldErrors.gmm2 || typeWarnings.gmm2) && (
                      <p className={`mt-1 text-[10px] font-semibold ${fieldErrors.gmm2 ? 'text-rose-600' : 'text-amber-600'}`}>
                        {fieldErrors.gmm2 || typeWarnings.gmm2}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Paper Color <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.paperColor || ''}
                      onChange={(e) => {
                        clearFieldError('paperColor');
                        setCurrentOrder({ ...currentOrder, paperColor: e.target.value });
                      }}
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                        fieldErrors.paperColor ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    >
                      <option value="">— Select —</option>
                      <option value="White">White Kraft</option>
                      <option value="Brown">Brown Kraft</option>
                      <option value="WTK">WTK Top White</option>
                    </select>
                    {fieldErrors.paperColor && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.paperColor}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Paper Brand <span className="text-[10px] font-normal text-slate-400">(Letters)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Billerud, Mondi"
                      value={currentOrder.paperBrand || ''}
                      onChange={(e) =>
                        handleLettersInput('paperBrand', e.target.value, (v) =>
                          setCurrentOrder((prev) => ({ ...prev, paperBrand: v }))
                        )
                      }
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                        typeWarnings.paperBrand ? 'border-amber-400' : 'border-slate-200'
                      }`}
                    />
                    {typeWarnings.paperBrand && <p className="mt-1 text-[10px] font-semibold text-amber-600">{typeWarnings.paperBrand}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Hand Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.handType || ''}
                      onChange={(e) => {
                        clearFieldError('handType');
                        setCurrentOrder({ ...currentOrder, handType: e.target.value });
                      }}
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                        fieldErrors.handType ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    >
                      <option value="">— Select —</option>
                      <option value="Twist">Twisted Paper Handle</option>
                      <option value="Flat">Flat Folded Handle</option>
                      <option value="Without">Without Handle</option>
                      <option value="Banana">Banana Handle</option>
                    </select>
                    {fieldErrors.handType && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.handType}</p>}
                  </div>
                </div>

                {/* Row 4: Hand Color, Patch Color, Thumb Hole */}
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Hand Color <span className="text-rose-500">*</span> <span className="text-[10px] font-normal text-slate-400">(Letters)</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.handColor || ''}
                      onChange={(e) =>
                        handleLettersInput('handColor', e.target.value, (v) =>
                          setCurrentOrder((prev) => ({ ...prev, handColor: v }))
                        )
                      }
                      placeholder="e.g., White, Black"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                        fieldErrors.handColor ? 'border-rose-400 ring-2 ring-rose-500/15' : typeWarnings.handColor ? 'border-amber-400' : 'border-slate-200'
                      }`}
                    />
                    {(fieldErrors.handColor || typeWarnings.handColor) && (
                      <p className={`mt-1 text-[10px] font-semibold ${fieldErrors.handColor ? 'text-rose-600' : 'text-amber-600'}`}>
                        {fieldErrors.handColor || typeWarnings.handColor}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Patch Color <span className="text-[10px] font-normal text-slate-400">(Letters)</span>
                    </label>
                    <input
                      type="text"
                      value={currentOrder.patchColor || ''}
                      onChange={(e) =>
                        handleLettersInput('patchColor', e.target.value, (v) =>
                          setCurrentOrder((prev) => ({ ...prev, patchColor: v }))
                        )
                      }
                      placeholder="e.g., White"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                        typeWarnings.patchColor ? 'border-amber-400' : 'border-slate-200'
                      }`}
                    />
                    {typeWarnings.patchColor && <p className="mt-1 text-[10px] font-semibold text-amber-600">{typeWarnings.patchColor}</p>}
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

              <div className="pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {!currentOrder.isCancelled && (
                    <button
                      type="button"
                      onClick={() => setShowCancelModal(true)}
                      className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel Order</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveOrderTab('client')}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    ← Previous
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSaveDraft(false)}
                    className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>Save Progress</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveOrderTab('print_design')}
                    className="px-4 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Next: Print & Design →
                  </button>
                </div>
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
                      Number of Colors {currentOrder.printedOrPlain !== 'Plain' && <span className="text-rose-500">*</span>}
                    </label>
                    <select
                      value={currentOrder.numberOfColors || ''}
                      onChange={(e) => {
                        clearFieldError('numberOfColors');
                        setCurrentOrder({ ...currentOrder, numberOfColors: e.target.value });
                      }}
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                        fieldErrors.numberOfColors ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    >
                      <option value="">— Select —</option>
                      <option value="0">0 (Plain)</option>
                      <option value="1">1 Color</option>
                      <option value="2">2 Colors</option>
                      <option value="3">3 Colors</option>
                      <option value="4">4 Colors</option>
                      <option value="5">5 Colors</option>
                      <option value="6">6 Colors</option>
                      <option value="7">7 Colors</option>
                      <option value="8">8 Colors</option>
                    </select>
                    {fieldErrors.numberOfColors && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.numberOfColors}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">FSC/MIX</label>
                    <select
                      value={currentOrder.fscMix || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, fscMix: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white"
                    >
                      <option value="">— Select —</option>
                      <option value="FSC">FSC</option>
                      <option value="MIX">MIX</option>
                      <option value="No">No</option>
                      {currentOrder.fscMix &&
                        !['FSC', 'MIX', 'No'].includes(currentOrder.fscMix) && (
                          <option value={currentOrder.fscMix}>{currentOrder.fscMix}</option>
                        )}
                    </select>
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
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Order Status</label>
                    <select
                      value={currentOrder.orderStatus || ''}
                      onChange={(e) => {
                        const val = e.target.value as 'New Order' | 'Repeat Order' | '';
                        const nextDesignStatus = resolveDesignStatus({
                          ...currentOrder,
                          orderStatus: val,
                          repeatOrder: val === 'Repeat Order' ? 'Yes' : val === 'New Order' ? 'No' : '',
                        });
                        setCurrentOrder({
                          ...currentOrder,
                          orderStatus: val,
                          repeatOrder: val === 'Repeat Order' ? 'Yes' : val === 'New Order' ? 'No' : '',
                          newDesign: val === 'New Order' ? 'Yes' : val === 'Repeat Order' ? 'No' : '',
                          designStatus: nextDesignStatus,
                        });
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:bg-white"
                    >
                      <option value="">— Select Order Status —</option>
                      <option value="New Order">New Order</option>
                      <option value="Repeat Order">Repeat Order</option>
                    </select>
                  </div>

                  <div>
                    {(currentOrder.orderStatus === 'New Order' ||
                      currentOrder.orderStatus === 'Repeat Order' ||
                      Boolean(currentOrder.orderStatusDetails)) ? (
                      <>
                        <label className="block text-xs font-bold text-[#2E7D32] mb-1.5">
                          More Details ({currentOrder.orderStatus || 'Order Status'})
                        </label>
                        <input
                          type="text"
                          value={currentOrder.orderStatusDetails || ''}
                          onChange={(e) =>
                            setCurrentOrder({ ...currentOrder, orderStatusDetails: e.target.value })
                          }
                          placeholder={`Enter details for ${currentOrder.orderStatus || 'this order'}...`}
                          className="w-full px-3 py-2 bg-emerald-50/40 border border-emerald-300 rounded-xl text-xs text-slate-800 focus:bg-white"
                        />
                      </>
                    ) : (
                      <div className="h-full flex items-end pb-2 text-[11px] text-slate-400 italic">
                        Select New or Repeat Order to add details
                      </div>
                    )}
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
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Printing Coverage <span className="text-[10px] font-normal text-slate-400">(Numbers %)</span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={currentOrder.printingCoverage || ''}
                        onChange={(e) =>
                          handleNumericInput('printingCoverage', e.target.value, (cleaned) => {
                            const capped = cleaned && Number(cleaned) > 100 ? '100' : cleaned;
                            setCurrentOrder((prev) => ({ ...prev, printingCoverage: capped }));
                          })
                        }
                        placeholder="0 - 100"
                        className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-mono focus:bg-white pr-7 ${
                          typeWarnings.printingCoverage ? 'border-amber-400' : 'border-slate-200'
                        }`}
                      />
                      <span className="text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold">%</span>
                    </div>
                    {typeWarnings.printingCoverage && <p className="mt-1 text-[10px] font-semibold text-amber-600">{typeWarnings.printingCoverage}</p>}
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-[#2E7D32]" />
                    <h3 className="text-xs font-bold text-slate-900">Artwork Designs</h3>
                  </div>

                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      isOrderNeedDesign(currentOrder)
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {isOrderNeedDesign(currentOrder) ? 'Need Design' : 'Design Ready'}
                  </span>
                </div>

                {/* Needs Design? checkbox synced with uploaded design files */}
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isOrderNeedDesign(currentOrder)}
                    onChange={(e) =>
                      setCurrentOrder({
                        ...currentOrder,
                        needsDesign: e.target.checked,
                      })
                    }
                    className="mt-0.5 w-4 h-4 text-rose-600 rounded border-slate-300"
                  />
                  <div>
                    <div className="text-xs font-bold text-slate-800">Needs Design?</div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Checked automatically when no design file is uploaded. Uploading a design file below unchecks this automatically, or toggle manually.
                    </p>
                  </div>
                </label>

                <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 flex flex-col items-center justify-center gap-2 text-center">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <FileText className="w-4 h-4 text-slate-400" />
                    <span>Main Design</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-500 font-mono">
                      {currentOrder.mainDesignFile || 'No file chosen'}
                    </span>
                    {currentOrder.mainDesignFile && (
                      <button
                        type="button"
                        onClick={() =>
                          setCurrentOrder({
                            ...currentOrder,
                            mainDesignFile: '',
                            needsDesign:
                              !(currentOrder.additionalDesignFile || '').trim() &&
                              currentOrder.printedOrPlain !== 'Plain',
                          })
                        }
                        title="Remove Main Design file"
                        className="p-0.5 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <label className="mt-1 px-3 py-1 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer shadow-2xs">
                    <span>Upload File</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setCurrentOrder({
                            ...currentOrder,
                            mainDesignFile: file.name,
                            needsDesign: false,
                          });
                        }
                      }}
                    />
                  </label>
                </div>

                <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 flex flex-col items-center justify-center gap-2 text-center">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <FileText className="w-4 h-4 text-slate-400" />
                    <span>Additional Design</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-500 font-mono">
                      {currentOrder.additionalDesignFile || 'No file chosen'}
                    </span>
                    {currentOrder.additionalDesignFile && (
                      <button
                        type="button"
                        onClick={() =>
                          setCurrentOrder({
                            ...currentOrder,
                            additionalDesignFile: '',
                            needsDesign:
                              !(currentOrder.mainDesignFile || '').trim() &&
                              currentOrder.printedOrPlain !== 'Plain',
                          })
                        }
                        title="Remove Additional Design file"
                        className="p-0.5 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <label className="mt-1 px-3 py-1 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer shadow-2xs">
                    <span>Upload File</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setCurrentOrder({
                            ...currentOrder,
                            additionalDesignFile: file.name,
                            needsDesign: false,
                          });
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {!currentOrder.isCancelled && (
                    <button
                      type="button"
                      onClick={() => setShowCancelModal(true)}
                      className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel Order</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveOrderTab('bag_specs')}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    ← Previous
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSaveDraft(false)}
                    className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>Save Progress</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveOrderTab('packaging')}
                    className="px-4 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Next: Packaging →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Tab 5: Packaging Details (Screenshot 083417) */}
          {activeOrderTab === 'packaging' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-6">
              <div className="flex items-center justify-between gap-2.5 pb-6 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <Package className="w-5 h-5 text-[#2E7D32]" />
                  <h2 className="text-base font-bold text-slate-900">Packaging Details</h2>
                </div>
                <span className="text-[11px] font-medium text-slate-400">
                  Pack & Carton dimensions require numeric values
                </span>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Packaging Type <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.packagingType || ''}
                      onChange={(e) => {
                        clearFieldError('packagingType');
                        setCurrentOrder({ ...currentOrder, packagingType: e.target.value });
                      }}
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                        fieldErrors.packagingType ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    >
                      <option value="">— Select —</option>
                      <option value="Carton Box">Carton Box</option>
                      <option value="Paper Wrapping">Paper Wrapping</option>
                      <option value="Poly Wrap">Poly Wrap</option>
                      <option value="Bale">Bale</option>
                    </select>
                    {fieldErrors.packagingType && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.packagingType}</p>}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Bags per Pack <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={currentOrder.bagsPerPack || ''}
                      onChange={(e) =>
                        handleNumericInput(
                          'bagsPerPack',
                          e.target.value,
                          (cleaned) => setCurrentOrder((prev) => ({ ...prev, bagsPerPack: cleaned })),
                          false
                        )
                      }
                      placeholder="e.g. 250"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-mono focus:bg-white ${
                        fieldErrors.bagsPerPack ? 'border-rose-400 ring-2 ring-rose-500/15' : typeWarnings.bagsPerPack ? 'border-amber-400' : 'border-slate-200'
                      }`}
                    />
                    {(fieldErrors.bagsPerPack || typeWarnings.bagsPerPack) && (
                      <p className={`mt-1 text-[10px] font-semibold ${fieldErrors.bagsPerPack ? 'text-rose-600' : 'text-amber-600'}`}>
                        {fieldErrors.bagsPerPack || typeWarnings.bagsPerPack}
                      </p>
                    )}
                  </div>

                  {/* Requirement 4: Carton Dimensions divided into three separate fields */}
                  <div className="sm:col-span-3 grid grid-cols-3 gap-2 bg-slate-50/80 p-2.5 rounded-xl border border-slate-200">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 mb-1">
                        Carton Width (cm) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={
                          currentOrder.cartonWidth ??
                          (currentOrder.cartonDimension ? currentOrder.cartonDimension.split('x')[0]?.replace(/[^0-9.]/g, '') || '' : '')
                        }
                        onChange={(e) =>
                          handleNumericInput('cartonWidth', e.target.value, (cleaned) => {
                            const w = toFiniteNumber(cleaned);
                            const l = currentOrder.cartonLength || 0;
                            const h = currentOrder.cartonHeight || 0;
                            setCurrentOrder((prev) => ({
                              ...prev,
                              cartonWidth: w,
                              cartonDimension: w && l && h ? `${w}x${l}x${h} cm` : prev.cartonDimension,
                            }));
                          })
                        }
                        placeholder="Width"
                        className={`w-full px-2.5 py-1.5 bg-white border rounded-lg text-xs font-mono font-bold ${
                          fieldErrors.cartonWidth ? 'border-rose-400' : typeWarnings.cartonWidth ? 'border-amber-400' : 'border-slate-200'
                        }`}
                      />
                      {(fieldErrors.cartonWidth || typeWarnings.cartonWidth) && (
                        <p className={`mt-0.5 text-[9px] font-semibold ${fieldErrors.cartonWidth ? 'text-rose-600' : 'text-amber-600'}`}>
                          {fieldErrors.cartonWidth || typeWarnings.cartonWidth}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 mb-1">
                        Carton Length (cm) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={
                          currentOrder.cartonLength ??
                          (currentOrder.cartonDimension ? currentOrder.cartonDimension.split('x')[1]?.replace(/[^0-9.]/g, '') || '' : '')
                        }
                        onChange={(e) =>
                          handleNumericInput('cartonLength', e.target.value, (cleaned) => {
                            const l = toFiniteNumber(cleaned);
                            const w = currentOrder.cartonWidth || 0;
                            const h = currentOrder.cartonHeight || 0;
                            setCurrentOrder((prev) => ({
                              ...prev,
                              cartonLength: l,
                              cartonDimension: w && l && h ? `${w}x${l}x${h} cm` : prev.cartonDimension,
                            }));
                          })
                        }
                        placeholder="Length"
                        className={`w-full px-2.5 py-1.5 bg-white border rounded-lg text-xs font-mono font-bold ${
                          fieldErrors.cartonLength ? 'border-rose-400' : typeWarnings.cartonLength ? 'border-amber-400' : 'border-slate-200'
                        }`}
                      />
                      {(fieldErrors.cartonLength || typeWarnings.cartonLength) && (
                        <p className={`mt-0.5 text-[9px] font-semibold ${fieldErrors.cartonLength ? 'text-rose-600' : 'text-amber-600'}`}>
                          {fieldErrors.cartonLength || typeWarnings.cartonLength}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 mb-1">
                        Carton Height (cm) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={
                          currentOrder.cartonHeight ??
                          (currentOrder.cartonDimension ? currentOrder.cartonDimension.split('x')[2]?.replace(/[^0-9.]/g, '') || '' : '')
                        }
                        onChange={(e) =>
                          handleNumericInput('cartonHeight', e.target.value, (cleaned) => {
                            const h = toFiniteNumber(cleaned);
                            const w = currentOrder.cartonWidth || 0;
                            const l = currentOrder.cartonLength || 0;
                            setCurrentOrder((prev) => ({
                              ...prev,
                              cartonHeight: h,
                              cartonDimension: w && l && h ? `${w}x${l}x${h} cm` : prev.cartonDimension,
                            }));
                          })
                        }
                        placeholder="Height"
                        className={`w-full px-2.5 py-1.5 bg-white border rounded-lg text-xs font-mono font-bold ${
                          fieldErrors.cartonHeight ? 'border-rose-400' : typeWarnings.cartonHeight ? 'border-amber-400' : 'border-slate-200'
                        }`}
                      />
                      {(fieldErrors.cartonHeight || typeWarnings.cartonHeight) && (
                        <p className={`mt-0.5 text-[9px] font-semibold ${fieldErrors.cartonHeight ? 'text-rose-600' : 'text-amber-600'}`}>
                          {fieldErrors.cartonHeight || typeWarnings.cartonHeight}
                        </p>
                      )}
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
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      2nd Level Bags/Pack <span className="text-[10px] font-normal text-slate-400">(Numbers)</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={currentOrder.secondLevelBagsPerPack || ''}
                      onChange={(e) =>
                        handleNumericInput(
                          'secondLevelBagsPerPack',
                          e.target.value,
                          (cleaned) => setCurrentOrder((prev) => ({ ...prev, secondLevelBagsPerPack: cleaned })),
                          false
                        )
                      }
                      placeholder="e.g. 1000"
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs font-mono focus:bg-white ${
                        typeWarnings.secondLevelBagsPerPack ? 'border-amber-400' : 'border-slate-200'
                      }`}
                    />
                    {typeWarnings.secondLevelBagsPerPack && (
                      <p className="mt-1 text-[10px] font-semibold text-amber-600">{typeWarnings.secondLevelBagsPerPack}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Print Carton Boxes <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={currentOrder.printCartonBoxes || ''}
                      onChange={(e) => {
                        clearFieldError('printCartonBoxes');
                        setCurrentOrder({ ...currentOrder, printCartonBoxes: e.target.value });
                      }}
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                        fieldErrors.printCartonBoxes ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    >
                      <option value="">— Select —</option>
                      <option value="Printed Pack-tec">Printed Pack-tec</option>
                      <option value="Plain Brown">Plain Brown</option>
                      <option value="Custom Client Print">Custom Client Print</option>
                    </select>
                    {fieldErrors.printCartonBoxes && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.printCartonBoxes}</p>}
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
                      onChange={(e) => {
                        clearFieldError('pallets');
                        setCurrentOrder({ ...currentOrder, pallets: e.target.value });
                      }}
                      className={`w-full px-3 py-2 bg-slate-50 border rounded-xl text-xs focus:bg-white ${
                        fieldErrors.pallets ? 'border-rose-400 ring-2 ring-rose-500/15' : 'border-slate-200'
                      }`}
                    >
                      <option value="">— Select —</option>
                      <option value="Standard 120x100">Standard 120x100</option>
                      <option value="Euro Pallet 120x80">Euro Pallet 120x80</option>
                      <option value="Heat Treated ISPM-15">Heat Treated ISPM-15</option>
                    </select>
                    {fieldErrors.pallets && <p className="mt-1 text-[10px] font-semibold text-rose-600">{fieldErrors.pallets}</p>}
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
                  <span className="text-[11px] text-slate-400 font-mono">
                    {currentOrder.labelDesignFile || 'No file chosen'}
                  </span>
                  <label className="mt-1 px-3 py-1 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer shadow-2xs">
                    <span>Upload File</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) setCurrentOrder({ ...currentOrder, labelDesignFile: file.name });
                      }}
                    />
                  </label>
                </div>

                <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 flex flex-col items-center justify-center gap-2 text-center">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <FileText className="w-4 h-4 text-slate-400" />
                    <span>Carton Design</span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {currentOrder.cartonDesignFile || 'No file chosen'}
                  </span>
                  <label className="mt-1 px-3 py-1 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer shadow-2xs">
                    <span>Upload File</span>
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) setCurrentOrder({ ...currentOrder, cartonDesignFile: file.name });
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {!currentOrder.isCancelled && (
                    <button
                      type="button"
                      onClick={() => setShowCancelModal(true)}
                      className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel Order</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveOrderTab('print_design')}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    ← Previous
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSaveDraft(false)}
                    className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>Save Progress</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveOrderTab('comments')}
                    className="px-4 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Next: Comments →
                  </button>
                </div>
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

              <div className="pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {!currentOrder.isCancelled && (
                    <button
                      type="button"
                      onClick={() => setShowCancelModal(true)}
                      className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel Order</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveOrderTab('packaging')}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    ← Previous
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSaveDraft(false)}
                    className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>Save Progress</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveOrderTab('approvals')}
                    className="px-4 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Next: Approvals →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Tab 7: Approvals (CS Revision + ArtWork + Plate Status) */}
          {activeOrderTab === 'approvals' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* Card 1: CS Revision with Blue Left Accent */}
              <div className="bg-white rounded-2xl border border-slate-200/90 border-l-4 border-l-blue-500 shadow-xs p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-600" />
                    <h3 className="text-sm font-bold text-slate-900">CS Revision</h3>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      currentOrder.csRevised || currentOrder.markAsRevised
                        ? 'bg-emerald-100 text-emerald-800'
                        : currentOrder.requiresCsApproval === false
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {currentOrder.csRevised || currentOrder.markAsRevised
                      ? 'Approved / Revised'
                      : currentOrder.requiresCsApproval === false
                      ? 'Not Required'
                      : 'Needs CS Approval (Unchecked)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!currentOrder.markAsRevised || currentOrder.csRevised}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const ts = formatAuditTimestamp();
                        setCurrentOrder({
                          ...currentOrder,
                          markAsRevised: checked,
                          csRevised: checked,
                          revisedBy: checked ? activeActorName : '',
                          reviseDate: checked ? todayIso : '',
                          csApprovedAt: checked ? ts.usDisplay : '',
                          timelineEvents: checked
                            ? [
                                ...(currentOrder.timelineEvents || []),
                                {
                                  id: `time-cs-${Date.now()}`,
                                  step: 'CS Revision Approved',
                                  timestamp: ts.usDisplay,
                                  user: `${activeActorName} (${activeActorRole})`,
                                  status: 'completed',
                                },
                              ]
                            : currentOrder.timelineEvents,
                        });
                      }}
                      className="w-4 h-4 text-[#2E7D32] rounded"
                    />
                    <span>Mark as Revised</span>
                  </label>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Revised By
                    </label>
                    <input
                      type="text"
                      value={currentOrder.revisedBy || ''}
                      onChange={(e) =>
                        setCurrentOrder((prev) => ({ ...prev, revisedBy: e.target.value }))
                      }
                      placeholder="Auto-filled when checked"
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
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Palette className="w-4 h-4 text-purple-600" />
                    <h3 className="text-sm font-bold text-slate-900">ArtWork Approval</h3>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      currentOrder.artwork
                        ? 'bg-emerald-100 text-emerald-800'
                        : currentOrder.requiresArtworkApproval === false
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {currentOrder.artwork
                      ? 'Approved'
                      : currentOrder.requiresArtworkApproval === false
                      ? 'Not Required'
                      : 'Needs ArtWork Approval (Unchecked)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentOrder.artwork}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const ts = formatAuditTimestamp();
                        setCurrentOrder({
                          ...currentOrder,
                          artwork: checked,
                          artWorkApproved: checked,
                          artworkApprovedBy: checked ? activeActorName : '',
                          artWorkApprovalDate: checked ? todayIso : '',
                          artworkApprovedAt: checked ? ts.usDisplay : '',
                          timelineEvents: checked
                            ? [
                                ...(currentOrder.timelineEvents || []),
                                {
                                  id: `time-art-${Date.now()}`,
                                  step: 'ArtWork Approved',
                                  timestamp: ts.usDisplay,
                                  user: `${activeActorName} (${activeActorRole})`,
                                  status: 'completed',
                                },
                              ]
                            : currentOrder.timelineEvents,
                        });
                      }}
                      className="w-4 h-4 text-purple-600 rounded"
                    />
                    <span>Approve ArtWork</span>
                  </label>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Approved By</label>
                    <input
                      type="text"
                      value={currentOrder.artworkApprovedBy || ''}
                      onChange={(e) => setCurrentOrder({ ...currentOrder, artworkApprovedBy: e.target.value })}
                      placeholder="Auto-filled when checked"
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-amber-600" />
                    <h3 className="text-sm font-bold text-slate-900">Plate Status</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-500">Design / Plate:</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        resolveDesignStatus(currentOrder).endsWith('Arrived')
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {resolveDesignStatus(currentOrder)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(currentOrder.plateArrived)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const ts = formatAuditTimestamp();
                        const nextDesignStatus = resolveDesignStatus({
                          ...currentOrder,
                          plateArrived: checked,
                        });
                        setCurrentOrder({
                          ...currentOrder,
                          plateArrived: checked,
                          plateArrivalDate: checked ? currentOrder.plateArrivalDate || todayIso : '',
                          designStatus: nextDesignStatus,
                          timelineEvents: checked
                            ? [
                                ...(currentOrder.timelineEvents || []),
                                {
                                  id: `time-plate-${Date.now()}`,
                                  step: `Plate Arrived (${nextDesignStatus})`,
                                  timestamp: ts.usDisplay,
                                  user: `${activeActorName} (${activeActorRole})`,
                                  status: 'completed',
                                },
                              ]
                            : currentOrder.timelineEvents,
                        });
                      }}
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

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {!currentOrder.isCancelled && (
                      <button
                        type="button"
                        onClick={() => setShowCancelModal(true)}
                        className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancel Order</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveOrderTab('comments')}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      ← Previous
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSaveDraft(false)}
                      className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      <span>Save Progress</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveOrderTab('mrp')}
                      className="px-4 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                    >
                      Next: MRP →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 8: Material Requirements Planning (MRP) (Screenshot 083503) */}
          {activeOrderTab === 'mrp' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-6">
              <div className="flex items-center justify-between gap-2.5 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <Briefcase className="w-5 h-5 text-[#2E7D32]" />
                  <h2 className="text-base font-bold text-slate-900">Material Requirements Planning (MRP)</h2>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    currentOrder.mrp
                      ? 'bg-emerald-100 text-emerald-800'
                      : currentOrder.requiresMrpApproval === false
                      ? 'bg-slate-100 text-slate-600'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {currentOrder.mrp
                    ? 'MRP Approved'
                    : currentOrder.requiresMrpApproval === false
                    ? 'Not Required'
                    : 'Needs MRP Approval (Unchecked)'}
                </span>
              </div>

              {/* Subtabs: Status (legacy) and BOM (with Draft/Saved badge) + Save BOM button */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
                <div
                  role="tablist"
                  aria-label="MRP Subtabs"
                  className="flex items-center gap-6 text-xs font-bold"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mrpSubTab === 'Status (legacy)'}
                    onClick={() => {
                      setMrpSubTab('Status (legacy)');
                      setCurrentOrder((prev) => ({ ...prev, mrpSubTab: 'Status (legacy)' }));
                    }}
                    className={`pb-2.5 transition-colors cursor-pointer ${
                      mrpSubTab === 'Status (legacy)'
                        ? 'text-[#2E7D32] border-b-2 border-[#2E7D32]'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    Status (legacy)
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={mrpSubTab === 'BOM'}
                    onClick={() => {
                      setMrpSubTab('BOM');
                      setCurrentOrder((prev) => ({ ...prev, mrpSubTab: 'BOM' }));
                    }}
                    className={`pb-2.5 inline-flex items-center gap-2 transition-colors cursor-pointer ${
                      mrpSubTab === 'BOM'
                        ? 'text-[#2E7D32] border-b-2 border-[#2E7D32]'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <span>BOM</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        currentOrder.bomStatus === 'Saved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {currentOrder.bomStatus === 'Saved' ? 'Saved' : 'Draft'}
                    </span>
                  </button>
                </div>

                {mrpSubTab === 'BOM' && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={async () => {
                      const qtyBags = Number(currentOrder.bagsQuantity || currentOrder.orderQty || 0);
                      const bagsPerPack = Number(currentOrder.bagsPerPack || 0);
                      const linkedCartonDim = (
                        currentOrder.cartonDimensionsLinked ||
                        currentOrder.cartonDimension ||
                        (currentOrder.cartonWidth && currentOrder.cartonLength && currentOrder.cartonHeight
                          ? `${currentOrder.cartonWidth}x${currentOrder.cartonLength}x${currentOrder.cartonHeight} cm`
                          : '')
                      ).trim();
                      const existingLines = currentOrder.bomLines || [];
                      const hasCartonLine = existingLines.some((l) => l.category === 'Carton');
                      let finalLines = [...existingLines];
                      if (!hasCartonLine && !cartonAutoDismissed && linkedCartonDim) {
                        const normDim = linkedCartonDim.toLowerCase().replace(/\s+/g, '').replace(/cm$/i, '');
                        const matchedMrpCarton = mrpMaterials.find(
                          (m) => m.type === 'CARTON' && isCartonDimMatch(linkedCartonDim, m)
                        );
                        const matchedStock = warehouseStock.find(
                          (s) =>
                            s.category === 'Cartons' &&
                            `${s.description} ${s.itemCode}`.toLowerCase().replace(/\s+/g, '').includes(normDim)
                        );
                        const matchedCons = warehouseConsumables.find(
                          (c) =>
                            c.category === 'Carton Boxes' &&
                            c.name.toLowerCase().replace(/\s+/g, '').includes(normDim)
                        );
                        const autoQty = qtyBags > 0 && bagsPerPack > 0 ? Math.ceil(qtyBags / bagsPerPack) : 0;
                        finalLines.push({
                          id: `bom-carton-${Date.now()}`,
                          category: 'Carton',
                          itemName: matchedMrpCarton
                            ? matchedMrpCarton.description
                            : matchedStock
                            ? matchedStock.description
                            : matchedCons
                            ? matchedCons.name
                            : `Carton ${linkedCartonDim}`,
                          stockId: matchedMrpCarton?.id || matchedStock?.id || matchedCons?.id,
                          itemCode: matchedMrpCarton?.sku || matchedStock?.itemCode,
                          qty: autoQty,
                          unit: 'pcs',
                          matchStatus: matchedMrpCarton || matchedStock || matchedCons ? 'Matched' : 'New',
                          notes: matchedMrpCarton
                            ? `Auto-matched: ${linkedCartonDim.replace(/\s*cm$/i, '')}`
                            : matchedStock
                            ? `In Stock: ${matchedStock.availableStock} ${matchedStock.unit}`
                            : matchedCons
                            ? `In Stock: ${matchedCons.currentStock} ${matchedCons.unit}`
                            : `No match for ${linkedCartonDim} — new carton`,
                        });
                      }

                      const ts = formatAuditTimestamp();
                      const updatedOrder: CSOrder = {
                        ...currentOrder,
                        mrpSubTab: 'BOM',
                        bomStatus: 'Saved',
                        bomLines: finalLines,
                        timelineEvents: [
                          ...(currentOrder.timelineEvents || []),
                          {
                            id: `time-bom-${Date.now()}`,
                            step: `BOM Saved (${finalLines.length} material line${finalLines.length === 1 ? '' : 's'})`,
                            timestamp: ts.usDisplay,
                            user: `${activeActorName} (${activeActorRole})`,
                            status: 'completed',
                          },
                        ],
                      };
                      setCurrentOrder(updatedOrder);

                      setIsSaving(true);
                      try {
                        const resolvedClient = (updatedOrder.client || updatedOrder.clientName || '').trim();
                        const resolvedBrand = (updatedOrder.brandName || updatedOrder.brand || '').trim();
                        if (orderFormMode === 'new') {
                          const draftPayload: CSOrder = {
                            ...updatedOrder,
                            isDraft: true,
                            client: resolvedClient || 'Draft — Pending Client',
                            brand: resolvedBrand || resolvedClient || 'Pending Brand',
                            designStatus: resolveDesignStatus(updatedOrder),
                          };
                          await createCSOrder(draftPayload);
                          setOrderFormMode('edit');
                        } else {
                          await updateCSOrder({
                            ...updatedOrder,
                            designStatus: resolveDesignStatus(updatedOrder),
                          });
                        }
                        showToast(`BOM saved for Order #${updatedOrder.id}!`);
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'BOM updated locally; save order to sync.');
                      } finally {
                        setIsSaving(false);
                      }
                    }}
                    className="mb-2 px-3.5 py-1.5 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save BOM</span>
                  </button>
                )}
              </div>

              {/* Sub-tab 1: Status (legacy) */}
              {mrpSubTab === 'Status (legacy)' && (
                <div className="space-y-4 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={currentOrder.mrp}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const ts = formatAuditTimestamp();
                          setCurrentOrder({
                            ...currentOrder,
                            mrp: checked,
                            mrpApprovedBy: checked ? activeActorName : '',
                            mrpApprovalDate: checked ? todayIso : '',
                            mrpApprovedAt: checked ? ts.usDisplay : '',
                            timelineEvents: checked
                              ? [
                                  ...(currentOrder.timelineEvents || []),
                                  {
                                    id: `time-mrp-${Date.now()}`,
                                    step: 'MRP Approved',
                                    timestamp: ts.usDisplay,
                                    user: `${activeActorName} (${activeActorRole})`,
                                    status: 'completed',
                                  },
                                ]
                              : currentOrder.timelineEvents,
                          });
                        }}
                        className="w-4 h-4 text-[#2E7D32] rounded"
                      />
                      <span>Approve MRP</span>
                    </label>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Approved By</label>
                      <input
                        type="text"
                        value={currentOrder.mrpApprovedBy || ''}
                        onChange={(e) => setCurrentOrder({ ...currentOrder, mrpApprovedBy: e.target.value })}
                        placeholder="Auto-filled when checked"
                        className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>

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
              )}

              {/* Sub-tab 2: BOM (Bill of Materials) matching Screenshot 093126 */}
              {mrpSubTab === 'BOM' && (() => {
                const qtyBags = Number(currentOrder.bagsQuantity || currentOrder.orderQty || 0);
                const gsmVal = Number(currentOrder.gmm2 || 80);
                const wVal = Number(currentOrder.width || 0);
                const gVal = Number(currentOrder.gast || 0);
                const lVal = Number(currentOrder.length || 0);
                const sealVal = Number(currentOrder.sealing ?? 2);
                const paperWidthCm =
                  Number(currentOrder.paperWidth || 0) || (wVal > 0 && gVal > 0 ? 2 * wVal + 2 * gVal + 2 : 55);
                const cylinderCm = Number(currentOrder.cylinder || 0) || (lVal > 0 ? lVal + sealVal : 0);
                const requiredPaperKg =
                  qtyBags > 0 && paperWidthCm > 0 && cylinderCm > 0
                    ? Number(((qtyBags * (cylinderCm / 100) * (paperWidthCm / 100) * gsmVal) / 1000).toFixed(1))
                    : qtyBags > 0
                    ? Number(((qtyBags * gsmVal * 0.00028) / 1000 * 1000).toFixed(1))
                    : 0;
                const paperColorLabel = currentOrder.paperColor || 'White';

                const linkedCartonDim = (
                  currentOrder.cartonDimensionsLinked ||
                  currentOrder.cartonDimension ||
                  (currentOrder.cartonWidth && currentOrder.cartonLength && currentOrder.cartonHeight
                    ? `${currentOrder.cartonWidth}x${currentOrder.cartonLength}x${currentOrder.cartonHeight} cm`
                    : '')
                ).trim();
                const bagsPerPackVal = Number(currentOrder.bagsPerPack || 0);
                const requiredCartons =
                  qtyBags > 0 && bagsPerPackVal > 0 ? Math.ceil(qtyBags / bagsPerPackVal) : 0;

                const allLines = currentOrder.bomLines || [];
                const paperLines = allLines.filter((l) => l.category === 'Paper');
                const patchLines = allLines.filter((l) => l.category === 'Patch');
                const handleLines = allLines.filter((l) => l.category === 'Handle');
                const savedCartonLines = allLines.filter((l) => l.category === 'Carton');
                const manualLines = allLines.filter((l) => l.category === 'Manual');

                // Auto-preview Carton line if none saved yet & dimension exists & not dismissed
                const normDim = linkedCartonDim.toLowerCase().replace(/\s+/g, '').replace(/cm$/i, '');
                const matchedMrpCarton = linkedCartonDim
                  ? mrpMaterials.find((m) => m.type === 'CARTON' && isCartonDimMatch(linkedCartonDim, m))
                  : undefined;
                const matchedCartonStock = normDim
                  ? warehouseStock.find(
                      (s) =>
                        s.category === 'Cartons' &&
                        `${s.description} ${s.itemCode}`.toLowerCase().replace(/\s+/g, '').includes(normDim)
                    )
                  : undefined;
                const matchedCartonCons = normDim
                  ? warehouseConsumables.find(
                      (c) =>
                        c.category === 'Carton Boxes' &&
                        c.name.toLowerCase().replace(/\s+/g, '').includes(normDim)
                    )
                  : undefined;

                const effectiveCartonLines: CSOrderBomLine[] =
                  savedCartonLines.length > 0
                    ? savedCartonLines
                    : !cartonAutoDismissed && linkedCartonDim
                    ? [
                        {
                          id: 'auto-carton-preview',
                          category: 'Carton',
                          itemName: matchedMrpCarton
                            ? matchedMrpCarton.description
                            : matchedCartonStock
                            ? matchedCartonStock.description
                            : matchedCartonCons
                            ? matchedCartonCons.name
                            : `Carton ${linkedCartonDim}`,
                          stockId: matchedMrpCarton?.id || matchedCartonStock?.id || matchedCartonCons?.id,
                          itemCode: matchedMrpCarton?.sku || matchedCartonStock?.itemCode,
                          qty: requiredCartons,
                          unit: 'pcs',
                          matchStatus: matchedMrpCarton || matchedCartonStock || matchedCartonCons ? 'Matched' : 'New',
                          notes: matchedMrpCarton
                            ? `Auto-matched: ${linkedCartonDim.replace(/\s*cm$/i, '')}`
                            : matchedCartonStock
                            ? `In Stock: ${matchedCartonStock.availableStock} ${matchedCartonStock.unit}`
                            : matchedCartonCons
                            ? `In Stock: ${matchedCartonCons.currentStock} ${matchedCartonCons.unit}`
                            : `No match for ${linkedCartonDim} — new carton`,
                        },
                      ]
                    : [];

                const updateBomLines = (nextLines: CSOrderBomLine[]) => {
                  setCurrentOrder((prev) => ({
                    ...prev,
                    bomStatus: 'Draft',
                    bomLines: nextLines,
                  }));
                };

                const removeBomLine = (lineId: string) => {
                  if (lineId === 'auto-carton-preview') {
                    setCartonAutoDismissed(true);
                    return;
                  }
                  const filtered = allLines.filter((l) => l.id !== lineId);
                  if (!filtered.some((l) => l.category === 'Carton')) {
                    setCartonAutoDismissed(true);
                  }
                  updateBomLines(filtered);
                };

                const updateBomLineQty = (line: CSOrderBomLine, rawQty: string) => {
                  const n = Number(rawQty.replace(/[^0-9.]/g, '')) || 0;
                  if (line.id === 'auto-carton-preview') {
                    const materialized: CSOrderBomLine = {
                      ...line,
                      id: `bom-carton-${Date.now()}`,
                      qty: n,
                    };
                    updateBomLines([...allLines, materialized]);
                    return;
                  }
                  updateBomLines(allLines.map((l) => (l.id === line.id ? { ...l, qty: n } : l)));
                };

                const openPicker = (cat: 'Paper' | 'Patch' | 'Handle' | 'Carton') => {
                  setBomPickerCategory(cat);
                  setBomPickerSearch('');
                  setBomPickerQuality('All');
                  setBomRowQtyMap({});
                  setBomShowCustomSection(false);
                  setBomCustomName('');
                  setBomCustomQty(
                    cat === 'Paper'
                      ? String(requiredPaperKg || '')
                      : cat === 'Carton'
                      ? String(requiredCartons || '')
                      : String(qtyBags || '')
                  );
                  setBomCustomUnit(cat === 'Paper' ? 'kg' : 'pcs');
                };

                const renderBomLineRow = (line: CSOrderBomLine) => (
                  <div
                    key={line.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {line.matchStatus === 'New' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold italic text-amber-700">
                          <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] not-italic font-extrabold uppercase">
                            NEW
                          </span>
                          <span>NEW: {line.itemName}</span>
                        </span>
                      ) : (
                        <div className="flex items-center gap-2 min-w-0 text-xs text-slate-800">
                          {line.itemCode && (
                            <span className="font-mono font-bold text-slate-800 shrink-0">
                              {line.itemCode} —
                            </span>
                          )}
                          <span className="font-semibold text-slate-800 truncate">{line.itemName}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={line.qty || ''}
                          onChange={(e) => updateBomLineQty(line, e.target.value)}
                          className="w-20 px-2.5 py-1.5 text-center bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold focus:outline-none focus:border-[#2E7D32]"
                        />
                        <span className="text-xs text-slate-600 font-medium">{line.unit}</span>
                      </div>

                      {line.notes && (
                        <span
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium max-w-[210px] truncate ${
                            line.notes.startsWith('Auto-matched')
                              ? 'bg-slate-50 border-slate-200 text-slate-600'
                              : line.matchStatus === 'Matched'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-slate-50 border-slate-200 text-slate-600'
                          }`}
                          title={line.notes}
                        >
                          {line.notes}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => removeBomLine(line.id)}
                        title="Remove line"
                        className="w-6 h-6 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-500 flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );

                return (
                  <div className="space-y-3.5 pt-2">
                    {/* 1. Paper */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <FileText className="w-4 h-4 text-slate-400" />
                          <span className="text-xs font-bold text-slate-900">Paper</span>
                          <span className="text-xs text-slate-500">
                            Required: <strong className="text-slate-700">{gsmVal} GSM</strong> ·{' '}
                            <strong className="text-slate-700">{paperWidthCm} cm</strong> ·{' '}
                            <strong className="text-slate-700">{paperColorLabel}</strong> ·{' '}
                            <strong className="text-slate-800">
                              {requiredPaperKg.toLocaleString('en-US', { maximumFractionDigits: 1 })} kg
                            </strong>
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openPicker('Paper')}
                          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
                        >
                          + Pick Paper
                        </button>
                      </div>
                      {paperLines.length === 0 ? (
                        <div className="px-3.5 py-2.5 bg-white border border-slate-200/80 rounded-xl text-xs text-slate-500">
                          No paper selected yet. Click <strong className="text-slate-700">+ Pick Paper</strong> to choose from available stock.
                        </div>
                      ) : (
                        <div className="space-y-2">{paperLines.map(renderBomLineRow)}</div>
                      )}
                    </div>

                    {/* 2. Patch */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Tag className="w-4 h-4 text-slate-500" />
                          <span className="text-xs font-bold text-slate-900">Patch</span>
                          <span className="text-xs text-slate-500">
                            {currentOrder.patchColor ? `Color: ${currentOrder.patchColor}` : 'To be configured'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openPicker('Patch')}
                          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
                        >
                          + Pick Patch
                        </button>
                      </div>
                      {patchLines.length === 0 ? (
                        <div className="px-3.5 py-2.5 bg-white border border-slate-200/80 rounded-xl text-xs text-slate-500">
                          No patch selected yet. Click <strong className="text-slate-700">+ Pick Patch</strong> to configure patch material.
                        </div>
                      ) : (
                        <div className="space-y-2">{patchLines.map(renderBomLineRow)}</div>
                      )}
                    </div>

                    {/* 3. Handle / Cord */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Sparkles className="w-4 h-4 text-sky-600" />
                          <span className="text-xs font-bold text-slate-900">Handle / Cord</span>
                          <span className="text-xs text-slate-500">
                            {currentOrder.handType
                              ? `${currentOrder.handType}${currentOrder.handColor ? ` · ${currentOrder.handColor}` : ''}`
                              : 'To be configured'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openPicker('Handle')}
                          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
                        >
                          + Pick Handle
                        </button>
                      </div>
                      {handleLines.length === 0 ? (
                        <div className="px-3.5 py-2.5 bg-white border border-slate-200/80 rounded-xl text-xs text-slate-500">
                          No handle / cord selected yet. Click <strong className="text-slate-700">+ Pick Handle</strong> to choose from stock.
                        </div>
                      ) : (
                        <div className="space-y-2">{handleLines.map(renderBomLineRow)}</div>
                      )}
                    </div>

                    {/* 4. Carton */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Package className="w-4 h-4 text-amber-600" />
                          <span className="text-xs font-bold text-slate-900">Carton</span>
                          <span className="text-xs text-slate-500">
                            {linkedCartonDim || 'Pending dimensions'}
                            {bagsPerPackVal > 0 ? ` · ${bagsPerPackVal} bags/carton` : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openPicker('Carton')}
                          className="px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
                        >
                          + Pick Carton
                        </button>
                      </div>
                      {effectiveCartonLines.length === 0 ? (
                        <div className="px-3.5 py-2.5 bg-white border border-slate-200/80 rounded-xl text-xs text-slate-500">
                          No carton selected yet. Enter carton dimensions in Packaging or click <strong className="text-slate-700">+ Pick Carton</strong>.
                        </div>
                      ) : (
                        <div className="space-y-2">{effectiveCartonLines.map(renderBomLineRow)}</div>
                      )}
                    </div>

                    {/* Custom / Manual Lines */}
                    {manualLines.length > 0 && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 space-y-2">
                        <div className="text-xs font-bold text-slate-800">Additional / Manual Lines</div>
                        <div className="space-y-2">{manualLines.map(renderBomLineRow)}</div>
                      </div>
                    )}

                    {/* Bottom + Add manual line button */}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setBomManualCategory('Manual');
                          setBomManualName('');
                          setBomManualQty('');
                          setBomManualUnit('pcs');
                          setBomManualNotes('');
                          setBomManualModalOpen(true);
                        }}
                        className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add manual line</span>
                      </button>
                    </div>
                  </div>
                );
              })()}

              <div className="pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {!currentOrder.isCancelled && (
                    <button
                      type="button"
                      onClick={() => setShowCancelModal(true)}
                      className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Cancel Order</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveOrderTab('approvals')}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    ← Previous
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSaveDraft(false)}
                    className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>Save Progress</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => handleSaveOrder()}
                    className="px-5 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Complete & Save Order</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Tab 9: Order Workflow & Timeline */}
          {activeOrderTab === 'timeline' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-6">
              <div className="flex items-center justify-between gap-2.5 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <History className="w-5 h-5 text-[#2E7D32]" />
                  <h2 className="text-base font-bold text-slate-900">Order Workflow &amp; Timeline</h2>
                </div>
                <span className="text-[11px] font-medium text-slate-500">
                  Creation, Pending Approvals &amp; Completion Tracking
                </span>
              </div>

              {/* Structured Workflow Stages */}
              <div className="space-y-3">
                {[
                  {
                    step: '1. Order Created',
                    status: orderFormMode === 'new' && !currentOrder.createdAtDisplay ? 'in_progress' : 'done',
                    statusLabel:
                      orderFormMode === 'new' && !currentOrder.createdAtDisplay
                        ? 'Creating Now'
                        : 'Done',
                    actor: `${currentOrder.createdBy || currentOrder.preparedBy || activeActorName}${
                      currentOrder.createdByRole ? ` (${currentOrder.createdByRole})` : ''
                    }`,
                    when:
                      currentOrder.createdAtDisplay ||
                      `${currentOrder.date || todayIso} · ${currentOrder.csEntryDate || todayDisplay}`,
                    detail: `Order #${currentOrder.id} · Sales Rep: ${currentOrder.salesPerson || 'Unassigned'}`,
                  },
                  {
                    step: '2. CS Approval / Revision',
                    status:
                      currentOrder.requiresCsApproval === false
                        ? 'skipped'
                        : currentOrder.csRevised || currentOrder.markAsRevised
                        ? 'done'
                        : 'pending',
                    statusLabel:
                      currentOrder.requiresCsApproval === false
                        ? 'Not Required'
                        : currentOrder.csRevised || currentOrder.markAsRevised
                        ? 'Done'
                        : 'Pending',
                    actor:
                      currentOrder.csRevised || currentOrder.markAsRevised
                        ? currentOrder.revisedBy || currentOrder.preparedBy || 'Customer Service'
                        : 'Awaiting Customer Service Review',
                    when:
                      currentOrder.csRevised || currentOrder.markAsRevised
                        ? currentOrder.csApprovedAt || currentOrder.reviseDate || 'Approved'
                        : 'Pending Approval',
                    detail:
                      currentOrder.csRevised || currentOrder.markAsRevised
                        ? 'CS specs verified and marked as revised'
                        : 'Needs CS approval checkmark before moving forward',
                  },
                  {
                    step: '3. ArtWork Approval',
                    status:
                      currentOrder.requiresArtworkApproval === false
                        ? 'skipped'
                        : currentOrder.artwork
                        ? 'done'
                        : 'pending',
                    statusLabel:
                      currentOrder.requiresArtworkApproval === false
                        ? 'Not Required'
                        : currentOrder.artwork
                        ? 'Done'
                        : 'Pending',
                    actor: currentOrder.artwork
                      ? currentOrder.artworkApprovedBy || 'ArtWork Team'
                      : 'Awaiting ArtWork Approval',
                    when: currentOrder.artwork
                      ? currentOrder.artworkApprovedAt || currentOrder.artWorkApprovalDate || 'Approved'
                      : 'Pending Approval',
                    detail: currentOrder.artwork
                      ? 'Artwork & print colors approved'
                      : 'Needs ArtWork approval checkmark',
                  },
                  {
                    step: '4. MRP Approval',
                    status:
                      currentOrder.requiresMrpApproval === false
                        ? 'skipped'
                        : currentOrder.mrp
                        ? 'done'
                        : 'pending',
                    statusLabel:
                      currentOrder.requiresMrpApproval === false
                        ? 'Not Required'
                        : currentOrder.mrp
                        ? 'Done'
                        : 'Pending',
                    actor: currentOrder.mrp
                      ? currentOrder.mrpApprovedBy || 'Planning / MRP'
                      : 'Awaiting MRP Material Approval',
                    when: currentOrder.mrp
                      ? currentOrder.mrpApprovedAt || currentOrder.mrpApprovalDate || 'Approved'
                      : 'Pending Approval',
                    detail: currentOrder.mrp
                      ? 'Raw materials & cartons confirmed ready'
                      : 'Needs MRP approval checkmark',
                  },
                ].map((stage, idx) => (
                  <div
                    key={idx}
                    className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      stage.status === 'done'
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : stage.status === 'pending'
                        ? 'bg-amber-50/40 border-amber-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                          stage.status === 'done'
                            ? 'bg-[#2E7D32] text-white'
                            : stage.status === 'pending'
                            ? 'bg-amber-500 text-white'
                            : 'bg-slate-300 text-slate-700'
                        }`}
                      >
                        {stage.status === 'done' ? '✓' : stage.status === 'pending' ? '!' : '—'}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-extrabold text-slate-900">{stage.step}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              stage.status === 'done'
                                ? 'bg-emerald-100 text-emerald-800'
                                : stage.status === 'pending'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {stage.statusLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">{stage.detail}</div>
                      </div>
                    </div>

                    <div className="sm:text-right pl-10 sm:pl-0">
                      <div className="text-xs font-bold text-slate-800">{stage.actor}</div>
                      <div className="text-[11px] font-mono text-slate-500">{stage.when}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Chronological Activity Log */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <h3 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                  Chronological Activity Events
                </h3>
                {!currentOrder.timelineEvents || currentOrder.timelineEvents.length === 0 ? (
                  <div className="py-8 text-center text-slate-400 italic font-medium text-xs bg-slate-50 rounded-xl border border-slate-200/70">
                    No activity events saved yet — events are logged automatically on creation, approvals, and edits.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {currentOrder.timelineEvents.map((evt, idx) => (
                      <div key={evt.id || idx} className="flex items-start gap-3">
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
            </div>
          )}

          {/* Tab 10: Audit (Screenshot 083536) */}
          {activeOrderTab === 'audit' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6 sm:p-8 animate-in fade-in duration-150 space-y-6">
              <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
                <ClipboardList className="w-5 h-5 text-[#2E7D32]" />
                <h2 className="text-base font-bold text-slate-900">Forensic Audit — Every Change</h2>
              </div>

              <OrderAuditHistoryPanel
                csTrail={currentOrder.auditTrail}
                jobTrail={planningJobs.find((j) => j.id === currentOrder.id)?.auditTrail}
                csOrder={currentOrder}
              />
            </div>
          )}
        </main>
      )}

      {/* VIEW MODE 2: MAIN LIVE ORDERS LIST (Matching Screenshot 083557) */}
      {viewMode === 'list' && (
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-5">
          {/* Subheader bar: Orders vs Requests pill toggle (no Done tab in top bar) */}
          <div className="flex items-center justify-end">
            <div
              role="tablist"
              aria-label="CS View Switch"
              className="inline-flex items-center p-1 bg-white border border-slate-200 rounded-full shadow-2xs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTopTab === 'orders'}
                onClick={() => {
                  setActiveTopTab('orders');
                  setKpiFilter(null);
                }}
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
                type="button"
                role="tab"
                aria-selected={activeTopTab === 'requests'}
                onClick={() => {
                  setActiveTopTab('requests');
                  setKpiFilter(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-full transition-all cursor-pointer ${
                  activeTopTab === 'requests'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
                <span>Requests</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-extrabold leading-none flex items-center justify-center ${
                    pendingRequestsCount > 0
                      ? 'bg-rose-500 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {pendingRequestsCount}
                </span>
              </button>
            </div>
          </div>

          {activeTopTab === 'orders' ? (
            <>
          {/* Filter and Action Bar matching Screenshot */}
          <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
            {/* Search Input */}
            <div className="relative min-w-[200px] flex-1 max-w-xs">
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
              type="button"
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
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-800 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export Excel</span>
            </button>

            {/* + New Order Button (Green) */}
            <button
              type="button"
              onClick={handleOpenNewOrder}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Order</span>
            </button>

            {/* ? New Request Button */}
            <button
              type="button"
              onClick={handleOpenNewRequest}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-slate-600" />
              <span>New Request</span>
            </button>
          </div>

          {/* Status KPI Cards */}
          {/* Row 1: 6 Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {/* 1. Total Orders */}
            <div
              onClick={() => {
                setActiveTopTab('orders');
                setKpiFilter(null);
              }}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                (kpiFilter === 'total' || kpiFilter === null) && activeTopTab === 'orders'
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
              onClick={() => {
                setActiveTopTab('orders');
                setKpiFilter(kpiFilter === 'pending_cs' ? null : 'pending_cs');
              }}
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

            {/* 3. Pending ArtWork (Need Design ∪ Awaiting Plate) */}
            <div
              onClick={() => {
                setActiveTopTab('orders');
                setKpiFilter(kpiFilter === 'pending_art' ? null : 'pending_art');
              }}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                kpiFilter === 'pending_art'
                  ? 'bg-purple-50/40 border-purple-500 ring-2 ring-purple-500/25 shadow-xs'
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
              onClick={() => {
                setActiveTopTab('orders');
                setKpiFilter(kpiFilter === 'need_design' ? null : 'need_design');
              }}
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
              onClick={() => {
                setActiveTopTab('orders');
                setKpiFilter(kpiFilter === 'awaiting_plate' ? null : 'awaiting_plate');
              }}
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
              onClick={() => {
                setActiveTopTab('orders');
                setKpiFilter(kpiFilter === 'pending_mrp' ? null : 'pending_mrp');
              }}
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

          {/* Row 2: 3 Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {/* 7. Revised CS */}
            <div
              onClick={() => {
                setActiveTopTab('orders');
                setKpiFilter(kpiFilter === 'revised_cs' ? null : 'revised_cs');
              }}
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
              onClick={() => {
                setActiveTopTab('orders');
                setKpiFilter(kpiFilter === 'artwork_approved' ? null : 'artwork_approved');
              }}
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

            {/* 9. Done (All Approved) */}
            <div
              onClick={() => {
                setActiveTopTab('orders');
                setKpiFilter(kpiFilter === 'done' ? null : 'done');
              }}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                kpiFilter === 'done'
                  ? 'bg-emerald-50/50 border-[#2E7D32] ring-2 ring-[#2E7D32]/25 shadow-xs'
                  : 'bg-white border-slate-200/90 hover:border-slate-300'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-100/70 border border-emerald-200 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-[#2E7D32]" />
              </div>
              <div>
                <div className="text-2xl font-black font-mono text-slate-900 leading-none">
                  {doneOrdersCount}
                </div>
                <div className="text-[11px] font-bold text-slate-600 mt-1">Done (All Approved)</div>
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
                  {displayedOrders.length === 0 ? (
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
                    displayedOrders.map((o) => (
                    <tr
                      key={o.id}
                      className="hover:bg-slate-50/90 transition-colors group cursor-pointer"
                      onClick={() => handleOpenEditOrder(o)}
                    >
                      {/* JOB ORDER */}
                      <td className="py-3.5 px-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{o.id}</span>
                          {o.isDraft && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 text-[9px] font-sans font-bold uppercase">
                              Draft
                            </span>
                          )}
                          {o.isCancelled && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200 text-[9px] font-sans font-bold uppercase">
                              Cancelled
                            </span>
                          )}
                        </div>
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
                        {isOrderCsRevised(o) ? (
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
                        {isOrderArtworkApproved(o) ? (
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
            </>
          ) : (
            /* REQUESTS TAB INTERFACE */
            <div className="space-y-4">
              {/* Requests Filter & Sort Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  {/* Status Filter */}
                  <select
                    value={requestStatusFilter}
                    onChange={(e) =>
                      setRequestStatusFilter(e.target.value as 'All' | 'Pending' | 'Answered' | 'Rejected')
                    }
                    className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/30 cursor-pointer"
                  >
                    <option value="All">All statuses</option>
                    <option value="Pending">Pending ({pendingRequestsCount})</option>
                    <option value="Answered">Answered ({answeredRequestsCount})</option>
                    <option value="Rejected">Rejected ({rejectedRequestsCount})</option>
                  </select>

                  {/* Search Input */}
                  <div className="relative min-w-[220px] flex-1 max-w-xs">
                    <input
                      type="text"
                      value={requestSearch}
                      onChange={(e) => setRequestSearch(e.target.value)}
                      placeholder="Search ID, agent, spec, size, order..."
                      className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/30"
                    />
                  </div>

                  {/* Sort Select */}
                  <select
                    value={requestSort}
                    onChange={(e) =>
                      setRequestSort(
                        e.target.value as 'newest' | 'oldest' | 'answered_latest' | 'answered_earliest'
                      )
                    }
                    className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/30 cursor-pointer"
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="answered_latest">Answered (latest)</option>
                    <option value="answered_earliest">Answered (earliest)</option>
                  </select>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleOpenNewRequest}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Request</span>
                  </button>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Live</span>
                  </div>
                </div>
              </div>

              {/* Requests Table */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        <th className="py-3 px-3.5">REQUEST ID</th>
                        <th className="py-3 px-3.5">DATE</th>
                        <th className="py-3 px-3.5">SUBMITTED BY</th>
                        <th className="py-3 px-3.5">BAG SPEC</th>
                        <th className="py-3 px-3.5">QTY</th>
                        <th className="py-3 px-3.5">CS COMMENT</th>
                        <th className="py-3 px-3.5">ORDER</th>
                        <th className="py-3 px-3.5">STATUS</th>
                        <th className="py-3 px-3.5">DECISION</th>
                        <th className="py-3 px-3.5 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium">
                      {filteredRequests.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-12 px-4 text-center text-slate-400">
                            <div className="max-w-sm mx-auto space-y-2">
                              <HelpCircle className="w-8 h-8 mx-auto text-slate-300" />
                              <p className="text-sm font-bold text-slate-600">
                                {csRequests.length === 0
                                  ? 'No CS Requests submitted yet'
                                  : 'No matching requests found'}
                              </p>
                              <p className="text-xs text-slate-400">
                                {csRequests.length === 0
                                  ? 'Click "New Request" to inquire with Planning about materials, specs, or stuffing.'
                                  : 'Try clearing the status filter or search query.'}
                              </p>
                              {csRequests.length === 0 && (
                                <button
                                  type="button"
                                  onClick={handleOpenNewRequest}
                                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>New Request</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredRequests.map((req) => (
                          <tr
                            key={req.id}
                            onClick={() => handleOpenEditRequest(req)}
                            className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                          >
                            <td className="py-3.5 px-3.5 font-mono font-bold text-slate-800 whitespace-nowrap">
                              {req.id}
                            </td>
                            <td className="py-3.5 px-3.5 text-slate-700 whitespace-nowrap">
                              {req.submittedAt}
                            </td>
                            <td className="py-3.5 px-3.5 text-slate-800 whitespace-nowrap">
                              {req.submittedBy}
                            </td>
                            <td className="py-3.5 px-3.5 text-slate-800 min-w-[150px]">
                              <div className="leading-snug">
                                <div>
                                  {req.bagType} · {req.width}×{req.gast}×{req.length} cm ·
                                </div>
                                <div className="text-slate-700">{req.paperQuality}</div>
                              </div>
                            </td>
                            <td className="py-3.5 px-3.5 font-mono text-slate-800 whitespace-nowrap">
                              {(Number(req.bagsQuantity) || 0).toLocaleString()}
                            </td>
                            <td className="py-3.5 px-3.5 text-slate-600 max-w-[220px] whitespace-pre-wrap break-words">
                              {req.csComment?.trim() ? req.csComment : '—'}
                            </td>
                            <td className="py-3.5 px-3.5 text-slate-500 whitespace-nowrap font-mono">
                              {req.confirmedOrderId?.trim() ? (
                                <span className="font-bold text-emerald-700">
                                  {req.confirmedOrderId}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-3.5 px-3.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  req.status === 'Answered'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : req.status === 'Rejected'
                                    ? 'bg-rose-50 text-rose-600 border border-rose-200'
                                    : 'bg-blue-50 text-blue-600 border border-blue-200'
                                }`}
                              >
                                {req.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-3.5 text-slate-600 max-w-[200px] whitespace-pre-wrap break-words">
                              {req.decisionComment?.trim()
                                ? req.decisionComment
                                : req.advisorySummary?.trim()
                                ? req.advisorySummary
                                : '—'}
                            </td>
                            <td className="py-3.5 px-3.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenEditRequest(req);
                                }}
                                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                              >
                                Open
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      )}

      {/* Cancel Order Confirmation Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {orderFormMode === 'new' ? 'Cancel New Order?' : `Cancel Order #${currentOrder.id}?`}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  {orderFormMode === 'new'
                    ? 'You can discard this new order, or save your partial progress as a Draft to finish later.'
                    : 'Marking this order as Cancelled will move it out of active orders (visible under "Show Cancelled").'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={async () => {
                  setShowCancelModal(false);
                  await handleSaveDraft(true);
                }}
                className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold cursor-pointer"
              >
                Save Draft & Exit
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmCancelOrder}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                {orderFormMode === 'new' ? 'Discard Order' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Sales Order Spec Sheet Modal (Matches Spec Sheet Screenshots) */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Toolbar (hidden during print) */}
            <div className="no-print px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4 text-[#2E7D32]" />
                <span className="text-xs font-bold text-slate-900">
                  Sales Order Spec Sheet — #{currentOrder.id}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-1.5 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Printable Spec Sheet Body */}
            <div className="overflow-y-auto p-6 sm:p-8 bg-white">
              <div id="cs-order-spec-sheet" className="text-slate-900 space-y-5 text-xs">
                {/* Header */}
                <div className="flex items-center justify-between gap-4 pb-4 border-b-2 border-slate-900">
                  <PackTecLogo size="md" />
                  <h1 className="text-lg sm:text-xl font-extrabold tracking-wide text-slate-900 uppercase text-center">
                    SALES ORDER SPEC SHEET
                  </h1>
                  <div className="text-right font-mono text-xs leading-relaxed">
                    <div>
                      <span className="font-bold">Order:</span> {currentOrder.id || '-'}
                    </div>
                    <div>
                      <span className="font-bold">Date:</span> {currentOrder.date || todayIso}
                    </div>
                  </div>
                </div>

                {/* 1. Header / General Info */}
                <section className="space-y-2.5">
                  <h2 className="text-xs font-extrabold text-slate-900 border-b border-slate-300 pb-1">
                    1. Header / General Info
                  </h2>
                  <div className="grid grid-cols-2 gap-x-8 gap-y-2.5">
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Printed / Plain:</div>
                      <div className="font-bold">{currentOrder.printedOrPlain || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Job Order No.:</div>
                      <div className="font-bold font-mono">{currentOrder.id || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Job Order Date:</div>
                      <div className="font-bold font-mono">{currentOrder.date || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Delivery Type:</div>
                      <div className="font-bold">{currentOrder.deliveryType || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">PI / PO:</div>
                      <div className="font-bold font-mono">
                        {currentOrder.pi || '-'} / {currentOrder.po || '-'}
                      </div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">ERP Code:</div>
                      <div className="font-bold font-mono">{currentOrder.erpCode || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Sales Person:</div>
                      <div className="font-bold">{currentOrder.salesPerson || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Prepared By:</div>
                      <div className="font-bold">{currentOrder.preparedBy || '-'}</div>
                    </div>
                  </div>
                </section>

                {/* 2. Client Information */}
                <section className="space-y-2.5">
                  <h2 className="text-xs font-extrabold text-slate-900 border-b border-slate-300 pb-1">
                    2. Client Information
                  </h2>
                  <div className="grid grid-cols-2 gap-x-8 gap-y-2.5">
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Client Name:</div>
                      <div className="font-bold">{currentOrder.client || currentOrder.clientName || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Client Code:</div>
                      <div className="font-bold font-mono">{currentOrder.clientCode || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Country:</div>
                      <div className="font-bold">{currentOrder.country || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">City / Location:</div>
                      <div className="font-bold">
                        {currentOrder.city || '-'}
                        {currentOrder.location ? ` · ${currentOrder.location}` : ''}
                      </div>
                    </div>
                  </div>
                </section>

                {/* 3. Bag Specifications */}
                <section className="space-y-2.5">
                  <h2 className="text-xs font-extrabold text-slate-900 border-b border-slate-300 pb-1">
                    3. Bag Specifications
                  </h2>
                  <div className="grid grid-cols-2 gap-x-8 gap-y-2.5">
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Bag Type:</div>
                      <div className="font-bold">{currentOrder.bagType || currentOrder.jobType || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Cylinder / Sealing:</div>
                      <div className="font-bold font-mono">
                        {currentOrder.cylinder || '-'} / {currentOrder.sealing ?? '-'}
                      </div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Paper Width (cm):</div>
                      <div className="font-bold font-mono">{currentOrder.paperWidth || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Paper Type / Brand:</div>
                      <div className="font-bold">
                        {currentOrder.paperType || '-'} / {currentOrder.paperBrand || '-'}
                      </div>
                    </div>
                    <div className="col-span-2 border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Bag Description:</div>
                      <div className="font-bold font-mono">{currentOrder.bagDescription || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Bags Quantity:</div>
                      <div className="font-bold font-mono">
                        {currentOrder.bagsQuantity || currentOrder.orderQty || '-'}
                      </div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">GM/M² / Color:</div>
                      <div className="font-bold">
                        {currentOrder.gmm2 || '-'} / {currentOrder.paperColor || '-'}
                      </div>
                    </div>
                    <div className="col-span-2 border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Handle Type / Color / Patch:</div>
                      <div className="font-bold">
                        {currentOrder.handType || '-'} / {currentOrder.handColor || '-'} /{' '}
                        {currentOrder.patchColor || '-'}
                      </div>
                    </div>
                  </div>
                </section>

                {/* 4. Print & Design Options */}
                <section className="space-y-2.5">
                  <h2 className="text-xs font-extrabold text-slate-900 border-b border-slate-300 pb-1">
                    4. Print &amp; Design Options
                  </h2>
                  <div className="grid grid-cols-2 gap-x-8 gap-y-2.5">
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Number of Colors:</div>
                      <div className="font-bold font-mono">{currentOrder.numberOfColors || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">FSC/MIX:</div>
                      <div className="font-bold">{currentOrder.fscMix || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Internal Print:</div>
                      <div className="font-bold">{currentOrder.internalPrint || 'No'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Order Status:</div>
                      <div className="font-bold">
                        {currentOrder.orderStatus || (currentOrder.repeatOrder === 'Yes' ? 'Repeat Order' : '-')}
                        {currentOrder.orderStatusDetails ? ` — ${currentOrder.orderStatusDetails}` : ''}
                      </div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Printing Coverage:</div>
                      <div className="font-bold font-mono">
                        {currentOrder.printingCoverage ? `${currentOrder.printingCoverage}%` : '-'}
                      </div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Pantone Colors:</div>
                      <div className="font-bold font-mono">
                        {(currentOrder.pantones || []).filter(Boolean).join(', ') || '-'}
                      </div>
                    </div>
                  </div>
                </section>

                {/* 5. Packaging Logistics */}
                <section className="space-y-2.5">
                  <h2 className="text-xs font-extrabold text-slate-900 border-b border-slate-300 pb-1">
                    5. Packaging Logistics
                  </h2>
                  <div className="grid grid-cols-2 gap-x-8 gap-y-2.5">
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Packaging Type:</div>
                      <div className="font-bold">{currentOrder.packagingType || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Bags per Pack:</div>
                      <div className="font-bold font-mono">{currentOrder.bagsPerPack || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Carton Dimension:</div>
                      <div className="font-bold font-mono">
                        {currentOrder.cartonDimension ||
                          (currentOrder.cartonWidth
                            ? `${currentOrder.cartonWidth}x${currentOrder.cartonLength || 0}x${currentOrder.cartonHeight || 0} cm`
                            : '-')}
                      </div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">2nd Level Packing:</div>
                      <div className="font-bold">{currentOrder.secondLevelPacking || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">2nd Level Bags/Pack:</div>
                      <div className="font-bold font-mono">{currentOrder.secondLevelBagsPerPack || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Print Carton Boxes:</div>
                      <div className="font-bold">{currentOrder.printCartonBoxes || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Carton Boxes Packing:</div>
                      <div className="font-bold">{currentOrder.cartonBoxesPacking || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Pallets:</div>
                      <div className="font-bold">{currentOrder.pallets || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Pallet Dimension (CM):</div>
                      <div className="font-bold font-mono">{currentOrder.palletDimension || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Label Dimensions:</div>
                      <div className="font-bold font-mono">{currentOrder.labelDimensions || '-'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Label Position:</div>
                      <div className="font-bold">{currentOrder.labelPosition || '-'}</div>
                    </div>
                  </div>
                </section>

                {/* 6. Attachments */}
                <section className="space-y-2.5">
                  <h2 className="text-xs font-extrabold text-slate-900 border-b border-slate-300 pb-1">
                    6. Attachments
                  </h2>
                  <div className="grid grid-cols-2 gap-x-8 gap-y-2.5">
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Design Included:</div>
                      <div className="font-bold">{currentOrder.mainDesignFile ? 'Yes' : 'No'}</div>
                    </div>
                    <div className="border-b border-dashed border-slate-300 pb-1">
                      <div className="text-[10px] text-slate-500">Label Included:</div>
                      <div className="font-bold">{currentOrder.labelDesignFile ? 'Yes' : 'No'}</div>
                    </div>
                  </div>
                </section>

                {/* 7. Comments */}
                <section className="space-y-2">
                  <h2 className="text-xs font-extrabold text-slate-900 border-b border-slate-300 pb-1">
                    7. Comments
                  </h2>
                  <div className="min-h-[60px] p-3 border border-slate-300 rounded text-xs whitespace-pre-wrap">
                    {currentOrder.comment || currentOrder.notes || '-'}
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BOM Stock Picker Modal — Pick Paper / Carton / Patch / Handle from MRP Materials */}
      {bomPickerCategory && (() => {
        const q = bomPickerSearch.trim().toLowerCase();
        const qtyBags = Number(currentOrder.bagsQuantity || currentOrder.orderQty || 0);
        const gsmVal = Number(currentOrder.gmm2 || 80);
        const wVal = Number(currentOrder.width || 0);
        const gVal = Number(currentOrder.gast || 0);
        const lVal = Number(currentOrder.length || 0);
        const sealVal = Number(currentOrder.sealing ?? 2);
        const paperWidthCm =
          Number(currentOrder.paperWidth || 0) || (wVal > 0 && gVal > 0 ? 2 * wVal + 2 * gVal + 2 : 55);
        const cylinderCm = Number(currentOrder.cylinder || 0) || (lVal > 0 ? lVal + sealVal : 0);
        const requiredPaperKg =
          qtyBags > 0 && paperWidthCm > 0 && cylinderCm > 0
            ? Number(((qtyBags * (cylinderCm / 100) * (paperWidthCm / 100) * gsmVal) / 1000).toFixed(1))
            : qtyBags > 0
            ? Number(((qtyBags * gsmVal * 0.00028)).toFixed(1))
            : 0;
        const paperColorLabel = (currentOrder.paperColor || 'White').trim();
        const linkedCartonDim = (
          currentOrder.cartonDimensionsLinked ||
          currentOrder.cartonDimension ||
          (currentOrder.cartonWidth && currentOrder.cartonLength && currentOrder.cartonHeight
            ? `${currentOrder.cartonWidth}x${currentOrder.cartonLength}x${currentOrder.cartonHeight} cm`
            : '')
        ).trim();
        const bagsPerPackVal = Number(currentOrder.bagsPerPack || 0);
        const requiredCartons =
          qtyBags > 0 && bagsPerPackVal > 0 ? Math.ceil(qtyBags / bagsPerPackVal) : 0;

        const addLineToOrder = (line: CSOrderBomLine, replaceCategory = false) => {
          setCurrentOrder((prev) => ({
            ...prev,
            bomStatus: 'Draft',
            bomLines: replaceCategory
              ? [...(prev.bomLines || []).filter((l) => l.category !== line.category), line]
              : [...(prev.bomLines || []), line],
          }));
          setBomPickerCategory(null);
        };

        const fmtIntOrDec = (n: number, decimals = 1) =>
          Number.isFinite(n)
            ? n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: decimals })
            : '0';

        // Build rows for Paper Picker
        if (bomPickerCategory === 'Paper') {
          const allPapers = mrpMaterials.filter((m) => m.type === 'PAPER');
          const qualityFiltered =
            bomPickerQuality === 'All'
              ? allPapers
              : allPapers.filter((m) => (m.quality || 'Virgin') === bomPickerQuality);

          const specMatches = qualityFiltered.filter((m) => {
            const gsmOk = !gsmVal || m.gsm === gsmVal;
            const colorOk =
              !paperColorLabel ||
              !m.color ||
              m.color.toLowerCase() === paperColorLabel.toLowerCase();
            return gsmOk && colorOk;
          });

          const baseList = q
            ? qualityFiltered.filter(
                (m) =>
                  m.sku.toLowerCase().includes(q) ||
                  m.description.toLowerCase().includes(q) ||
                  String(m.gsm || '').includes(q) ||
                  String(m.widthCm || '').includes(q)
              )
            : specMatches.length > 0
            ? specMatches
            : qualityFiltered;

          const sortedPapers = [...baseList].sort((a, b) => a.sku.localeCompare(b.sku));

          return (
            <div
              onClick={() => setBomPickerCategory(null)}
              className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-2xl border border-slate-200 max-w-5xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col"
              >
                {/* Header */}
                <div className="space-y-1">
                  <h3 className="text-base font-extrabold text-slate-900">Pick Paper Material</h3>
                  <p className="text-xs text-slate-500">
                    Spec: <strong className="text-slate-700">{gsmVal} GSM · {paperWidthCm} cm · {paperColorLabel}</strong>
                    {' · '}
                    Total required:{' '}
                    <strong className="text-slate-700">{fmtIntOrDec(requiredPaperKg, 1)} kg</strong>
                  </p>
                </div>

                {/* Quality filter + Search */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      QUALITY:
                    </span>
                    {(['All', 'Virgin', 'Recycled'] as const).map((qual) => (
                      <button
                        key={qual}
                        type="button"
                        onClick={() => setBomPickerQuality(qual)}
                        className={`px-3 py-1 rounded-full border text-xs font-bold cursor-pointer transition-colors ${
                          bomPickerQuality === qual
                            ? 'bg-[#389e3c] border-[#389e3c] text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {qual}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    value={bomPickerSearch}
                    onChange={(e) => setBomPickerSearch(e.target.value)}
                    placeholder="Search ERP / description..."
                    className="w-64 max-w-full px-3.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#2E7D32]"
                  />
                </div>

                {/* Table */}
                <div className="flex-1 overflow-auto border-t border-slate-100">
                  {sortedPapers.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      No matching paper materials found in MRP Materials. Try changing quality/search or add a custom line below.
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-white border-b border-slate-200 z-10">
                        <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          <th className="py-2.5 pr-3">ERP CODE</th>
                          <th className="py-2.5 px-3">DESCRIPTION</th>
                          <th className="py-2.5 px-3 text-right">GSM</th>
                          <th className="py-2.5 px-3 text-right">WIDTH (CM)</th>
                          <th className="py-2.5 px-3">QUALITY</th>
                          <th className="py-2.5 px-3 text-right">ON HAND (KG)</th>
                          <th className="py-2.5 px-3 text-right">ALLOCATED</th>
                          <th className="py-2.5 px-3 text-right">FREE</th>
                          <th className="py-2.5 px-3 text-right">SUGGESTED (KG)</th>
                          <th className="py-2.5 pl-3 text-right"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sortedPapers.map((m) => {
                          const alloc = getMaterialAllocated(m.id, m.sku);
                          const free = Number(((m.onHand || 0) - alloc).toFixed(1));
                          const defaultSuggested =
                            paperWidthCm > 0 && m.widthCm && m.widthCm > 0 && requiredPaperKg > 0
                              ? Number(((requiredPaperKg * m.widthCm) / paperWidthCm).toFixed(1))
                              : requiredPaperKg;
                          const rowVal =
                            bomRowQtyMap[m.id] !== undefined
                              ? bomRowQtyMap[m.id]
                              : String(defaultSuggested || 0);
                          const qualLabel = m.quality || 'Virgin';

                          return (
                            <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="py-3 pr-3 font-mono font-semibold text-slate-700 whitespace-nowrap">
                                {m.sku}
                              </td>
                              <td className="py-3 px-3 text-slate-800 font-medium max-w-[260px]">
                                {m.description}
                              </td>
                              <td className="py-3 px-3 text-right font-semibold text-slate-700">
                                {m.gsm ?? '—'}
                              </td>
                              <td className="py-3 px-3 text-right font-semibold text-slate-700">
                                {m.widthCm ?? '—'}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    qualLabel === 'Recycled'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-sky-50 text-sky-700'
                                  }`}
                                >
                                  {qualLabel}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                                {fmtIntOrDec(m.onHand || 0, 1)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-bold text-amber-600">
                                {fmtIntOrDec(alloc, 1)}
                              </td>
                              <td
                                className={`py-3 px-3 text-right font-mono font-bold ${
                                  free < 0
                                    ? 'text-rose-600'
                                    : free > 0
                                    ? 'text-emerald-700'
                                    : 'text-rose-600'
                                }`}
                              >
                                {fmtIntOrDec(free, 1)}
                              </td>
                              <td className="py-3 px-3 text-right">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={rowVal}
                                  onChange={(e) =>
                                    setBomRowQtyMap((prev) => ({
                                      ...prev,
                                      [m.id]: e.target.value.replace(/[^0-9.]/g, ''),
                                    }))
                                  }
                                  className="w-24 px-2.5 py-1.5 text-center bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#2E7D32]"
                                />
                              </td>
                              <td className="py-3 pl-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const chosenQty = Number(rowVal) || defaultSuggested || 0;
                                    addLineToOrder({
                                      id: `bom-paper-${Date.now()}`,
                                      category: 'Paper',
                                      itemName: m.description,
                                      stockId: m.id,
                                      itemCode: m.sku,
                                      qty: chosenQty,
                                      unit: m.unit || 'kg',
                                      matchStatus: 'Matched',
                                      notes: `In Stock: ${fmtIntOrDec(m.onHand || 0, 1)} ${m.unit || 'kg'}`,
                                    });
                                  }}
                                  className="px-4 py-1.5 bg-[#389e3c] hover:bg-[#2E7D32] text-white rounded-xl text-xs font-bold cursor-pointer shadow-2xs"
                                >
                                  Select
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Optional custom paper line + Footer Close */}
                {bomShowCustomSection && (
                  <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                    <input
                      type="text"
                      value={bomCustomName}
                      onChange={(e) => setBomCustomName(e.target.value)}
                      placeholder={`e.g. ${gsmVal} GSM ${paperColorLabel}`}
                      className="sm:col-span-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={bomCustomQty}
                      onChange={(e) => setBomCustomQty(e.target.value.replace(/[^0-9.]/g, ''))}
                      placeholder="Qty (kg)"
                      className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addLineToOrder({
                          id: `bom-paper-${Date.now()}`,
                          category: 'Paper',
                          itemName:
                            bomCustomName.trim() || `${gsmVal} GSM ${paperColorLabel} Paper`,
                          qty: Number(bomCustomQty) || requiredPaperKg || 0,
                          unit: 'kg',
                          matchStatus: 'New',
                          notes: 'New paper specification',
                        })
                      }
                      className="px-3 py-1.5 bg-[#2E7D32] text-white rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Add Custom Paper
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setBomShowCustomSection((v) => !v)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {bomShowCustomSection ? 'Hide custom paper' : '+ Add custom / new paper'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBomPickerCategory(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          );
        }

        // Build rows for Carton Picker
        if (bomPickerCategory === 'Carton') {
          const allCartons = mrpMaterials.filter((m) => m.type === 'CARTON');
          const filteredCartons = q
            ? allCartons.filter(
                (m) =>
                  m.sku.toLowerCase().includes(q) ||
                  m.description.toLowerCase().includes(q) ||
                  (m.dimensions || '').toLowerCase().includes(q)
              )
            : allCartons;

          const sortedCartons = [...filteredCartons].sort((a, b) => {
            const aMatch = linkedCartonDim ? isCartonDimMatch(linkedCartonDim, a) : false;
            const bMatch = linkedCartonDim ? isCartonDimMatch(linkedCartonDim, b) : false;
            if (aMatch !== bMatch) return aMatch ? -1 : 1;
            const aStock = (a.onHand || 0) > 0 ? 1 : 0;
            const bStock = (b.onHand || 0) > 0 ? 1 : 0;
            if (aStock !== bStock) return bStock - aStock;
            return a.sku.localeCompare(b.sku);
          });

          return (
            <div
              onClick={() => setBomPickerCategory(null)}
              className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-2xl border border-slate-200 max-w-5xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col"
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="text-base font-extrabold text-slate-900">Pick Carton</h3>
                    <p className="text-xs text-slate-500">
                      Order dimensions:{' '}
                      <strong className="text-slate-700">{linkedCartonDim || '—'}</strong> · Required:{' '}
                      <strong className="text-slate-700">{requiredCartons} pcs</strong>
                      {linkedCartonDim && (
                        <>
                          {' | '}
                          <span className="font-bold text-[#2E7D32]">
                            ✓ Auto-matched highlighted
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <input
                    type="text"
                    value={bomPickerSearch}
                    onChange={(e) => setBomPickerSearch(e.target.value)}
                    placeholder="Search ERP / description..."
                    className="w-64 max-w-full px-3.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#2E7D32]"
                  />
                </div>

                {/* Table */}
                <div className="flex-1 overflow-auto border-t border-slate-100">
                  {sortedCartons.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      No matching cartons found in MRP Materials.
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-white border-b border-slate-200 z-10">
                        <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          <th className="py-2.5 w-8"></th>
                          <th className="py-2.5 px-3">ERP CODE</th>
                          <th className="py-2.5 px-3">DESCRIPTION</th>
                          <th className="py-2.5 px-3 text-right">ON HAND (PCS)</th>
                          <th className="py-2.5 px-3 text-right">ALLOCATED</th>
                          <th className="py-2.5 px-3 text-right">FREE</th>
                          <th className="py-2.5 px-3 text-right">QTY TO USE</th>
                          <th className="py-2.5 pl-3 text-right"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sortedCartons.map((m) => {
                          const isAutoMatch = linkedCartonDim
                            ? isCartonDimMatch(linkedCartonDim, m)
                            : false;
                          const alloc = getMaterialAllocated(m.id, m.sku);
                          const free = Math.round((m.onHand || 0) - alloc);
                          const rowVal =
                            bomRowQtyMap[m.id] !== undefined
                              ? bomRowQtyMap[m.id]
                              : String(requiredCartons || 0);

                          return (
                            <tr
                              key={m.id}
                              className={`transition-colors ${
                                isAutoMatch ? 'bg-emerald-50/70' : 'hover:bg-slate-50/70'
                              }`}
                            >
                              <td className="py-3 pl-2 text-center">
                                {isAutoMatch && <Check className="w-3.5 h-3.5 text-[#2E7D32] mx-auto" />}
                              </td>
                              <td className="py-3 px-3 font-mono font-semibold text-slate-700 whitespace-nowrap">
                                {m.sku}
                              </td>
                              <td className="py-3 px-3 text-slate-800 font-medium">
                                {m.description}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                                {fmtIntOrDec(m.onHand || 0, 0)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-bold text-amber-600">
                                {fmtIntOrDec(alloc, 0)}
                              </td>
                              <td
                                className={`py-3 px-3 text-right font-mono font-bold ${
                                  free <= 0 ? 'text-rose-600' : 'text-emerald-700'
                                }`}
                              >
                                {fmtIntOrDec(free, 0)}
                              </td>
                              <td className="py-3 px-3 text-right">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={rowVal}
                                  onChange={(e) =>
                                    setBomRowQtyMap((prev) => ({
                                      ...prev,
                                      [m.id]: e.target.value.replace(/[^0-9.]/g, ''),
                                    }))
                                  }
                                  className="w-20 px-2.5 py-1.5 text-center bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#2E7D32]"
                                />
                              </td>
                              <td className="py-3 pl-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const chosenQty = Number(rowVal) || requiredCartons || 0;
                                    addLineToOrder(
                                      {
                                        id: `bom-carton-${Date.now()}`,
                                        category: 'Carton',
                                        itemName: m.description,
                                        stockId: m.id,
                                        itemCode: m.sku,
                                        qty: chosenQty,
                                        unit: m.unit || 'pcs',
                                        matchStatus: 'Matched',
                                        notes: isAutoMatch
                                          ? `Auto-matched: ${linkedCartonDim.replace(/\s*cm$/i, '')}`
                                          : `In Stock: ${fmtIntOrDec(m.onHand || 0, 0)} ${m.unit || 'pcs'}`,
                                      },
                                      true
                                    );
                                  }}
                                  className="px-4 py-1.5 bg-[#389e3c] hover:bg-[#2E7D32] text-white rounded-xl text-xs font-bold cursor-pointer shadow-2xs"
                                >
                                  Select
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>

                {/* Optional custom carton + Footer Close */}
                {bomShowCustomSection && (
                  <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                    <input
                      type="text"
                      value={bomCustomName}
                      onChange={(e) => setBomCustomName(e.target.value)}
                      placeholder={`Carton ${linkedCartonDim || '40x30x20'}`}
                      className="sm:col-span-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={bomCustomQty}
                      onChange={(e) => setBomCustomQty(e.target.value.replace(/[^0-9.]/g, ''))}
                      placeholder="Qty (pcs)"
                      className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        addLineToOrder(
                          {
                            id: `bom-carton-${Date.now()}`,
                            category: 'Carton',
                            itemName:
                              bomCustomName.trim() || `Carton ${linkedCartonDim || 'New'}`,
                            qty: Number(bomCustomQty) || requiredCartons || 0,
                            unit: 'pcs',
                            matchStatus: 'New',
                            notes: 'New carton specification',
                          },
                          true
                        )
                      }
                      className="px-3 py-1.5 bg-[#2E7D32] text-white rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Add Custom Carton
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setBomShowCustomSection((v) => !v)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {bomShowCustomSection ? 'Hide custom carton' : '+ Add custom / new carton'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBomPickerCategory(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          );
        }

        // Patch / Handle Picker (from MRP Materials WH 12 + fallback warehouse)
        type Candidate = {
          id: string;
          name: string;
          code: string;
          onHand: number;
          alloc: number;
          free: number;
          unit: string;
        };
        const candidates: Candidate[] = [];
        if (bomPickerCategory === 'Handle') {
          mrpMaterials
            .filter((m) => m.type === 'HANDLE')
            .forEach((m) => {
              const alloc = getMaterialAllocated(m.id, m.sku);
              candidates.push({
                id: m.id,
                name: m.description,
                code: m.sku,
                onHand: m.onHand || 0,
                alloc,
                free: (m.onHand || 0) - alloc,
                unit: m.unit || 'kg',
              });
            });
          warehouseConsumables
            .filter((c) => c.category === 'Twisted Cord' || c.category === 'Flat Handle Tape')
            .forEach((c) => {
              candidates.push({
                id: c.id,
                name: c.name,
                code: c.category,
                onHand: c.currentStock,
                alloc: 0,
                free: c.currentStock,
                unit: c.unit,
              });
            });
        } else if (bomPickerCategory === 'Patch') {
          mrpMaterials
            .filter((m) => m.type === 'PATCH' || m.type === 'ADHESIVE' || m.type === 'PAPER')
            .forEach((m) => {
              const alloc = getMaterialAllocated(m.id, m.sku);
              candidates.push({
                id: m.id,
                name: m.description,
                code: m.sku,
                onHand: m.onHand || 0,
                alloc,
                free: (m.onHand || 0) - alloc,
                unit: m.unit || 'kg',
              });
            });
        }

        const filtered = q
          ? candidates.filter(
              (c) =>
                c.name.toLowerCase().includes(q) ||
                c.code.toLowerCase().includes(q)
            )
          : candidates;

        return (
          <div
            onClick={() => setBomPickerCategory(null)}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Pick {bomPickerCategory} Material
                  </h3>
                  <p className="text-xs text-slate-500">
                    {bomPickerCategory === 'Handle'
                      ? `${currentOrder.handType || 'Handle'} ${currentOrder.handColor || ''}`.trim()
                      : `Patch ${currentOrder.patchColor || ''}`.trim()}
                  </p>
                </div>
                <input
                  type="text"
                  value={bomPickerSearch}
                  onChange={(e) => setBomPickerSearch(e.target.value)}
                  placeholder="Search ERP / description..."
                  className="w-64 max-w-full px-3.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#2E7D32]"
                />
              </div>

              <div className="flex-1 overflow-auto border-t border-slate-100">
                {filtered.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    No matching stock found for {bomPickerCategory}. Add a custom line below.
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-white border-b border-slate-200 z-10">
                      <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        <th className="py-2.5 pr-3">ERP CODE</th>
                        <th className="py-2.5 px-3">DESCRIPTION</th>
                        <th className="py-2.5 px-3 text-right">ON HAND</th>
                        <th className="py-2.5 px-3 text-right">ALLOCATED</th>
                        <th className="py-2.5 px-3 text-right">FREE</th>
                        <th className="py-2.5 px-3 text-right">QTY TO USE</th>
                        <th className="py-2.5 pl-3 text-right"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filtered.map((c) => {
                        const rowVal =
                          bomRowQtyMap[c.id] !== undefined ? bomRowQtyMap[c.id] : bomCustomQty || '0';
                        return (
                          <tr key={c.id} className="hover:bg-slate-50/70">
                            <td className="py-3 pr-3 font-mono font-semibold text-slate-700 whitespace-nowrap">
                              {c.code}
                            </td>
                            <td className="py-3 px-3 text-slate-800 font-medium">{c.name}</td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                              {fmtIntOrDec(c.onHand, 1)} {c.unit}
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-bold text-amber-600">
                              {fmtIntOrDec(c.alloc, 1)}
                            </td>
                            <td
                              className={`py-3 px-3 text-right font-mono font-bold ${
                                c.free <= 0 ? 'text-rose-600' : 'text-emerald-700'
                              }`}
                            >
                              {fmtIntOrDec(c.free, 1)}
                            </td>
                            <td className="py-3 px-3 text-right">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={rowVal}
                                onChange={(e) =>
                                  setBomRowQtyMap((prev) => ({
                                    ...prev,
                                    [c.id]: e.target.value.replace(/[^0-9.]/g, ''),
                                  }))
                                }
                                className="w-20 px-2.5 py-1.5 text-center bg-white border border-slate-200 rounded-xl text-xs font-semibold"
                              />
                            </td>
                            <td className="py-3 pl-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  addLineToOrder({
                                    id: `bom-${bomPickerCategory.toLowerCase()}-${Date.now()}`,
                                    category: bomPickerCategory,
                                    itemName: c.name,
                                    stockId: c.id,
                                    itemCode: c.code,
                                    qty: Number(rowVal) || 0,
                                    unit: c.unit || bomCustomUnit,
                                    matchStatus: 'Matched',
                                    notes: `In Stock: ${fmtIntOrDec(c.onHand, 1)} ${c.unit}`,
                                  })
                                }
                                className="px-4 py-1.5 bg-[#389e3c] hover:bg-[#2E7D32] text-white rounded-xl text-xs font-bold cursor-pointer"
                              >
                                Select
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {bomShowCustomSection && (
                <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                  <input
                    type="text"
                    value={bomCustomName}
                    onChange={(e) => setBomCustomName(e.target.value)}
                    placeholder={
                      bomPickerCategory === 'Patch'
                        ? `Patch ${currentOrder.patchColor || 'White'}`
                        : `${currentOrder.handType || 'Twist'} ${currentOrder.handColor || ''}`.trim()
                    }
                    className="sm:col-span-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={bomCustomQty}
                    onChange={(e) => setBomCustomQty(e.target.value.replace(/[^0-9.]/g, ''))}
                    placeholder="Qty"
                    className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const fallbackName =
                        bomCustomName.trim() ||
                        (bomPickerCategory === 'Patch'
                          ? `Patch (${currentOrder.patchColor || 'Standard'})`
                          : `${currentOrder.handType || 'Twist'} Handle (${currentOrder.handColor || 'Standard'})`);
                      addLineToOrder({
                        id: `bom-${bomPickerCategory.toLowerCase()}-${Date.now()}`,
                        category: bomPickerCategory,
                        itemName: fallbackName,
                        qty: Number(bomCustomQty) || 0,
                        unit: bomCustomUnit,
                        matchStatus: 'New',
                        notes: `New ${bomPickerCategory.toLowerCase()} specification`,
                      });
                    }}
                    className="px-3 py-1.5 bg-[#2E7D32] text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Add Custom {bomPickerCategory}
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBomShowCustomSection((v) => !v)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  {bomShowCustomSection
                    ? `Hide custom ${bomPickerCategory.toLowerCase()}`
                    : `+ Add custom / new ${bomPickerCategory.toLowerCase()}`}
                </button>
                <button
                  type="button"
                  onClick={() => setBomPickerCategory(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Add Manual BOM Line Modal */}
      {bomManualModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">Add Manual BOM Line</h3>
              <button
                type="button"
                onClick={() => setBomManualModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                <select
                  value={bomManualCategory}
                  onChange={(e) => setBomManualCategory(e.target.value as CSOrderBomLine['category'])}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                >
                  <option value="Manual">Manual / Other</option>
                  <option value="Paper">Paper</option>
                  <option value="Patch">Patch</option>
                  <option value="Handle">Handle / Cord</option>
                  <option value="Carton">Carton</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Material / Item Name *</label>
                <input
                  type="text"
                  value={bomManualName}
                  onChange={(e) => setBomManualName(e.target.value)}
                  placeholder="e.g., Water-Based Glue / Stretch Film / Ink"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Quantity</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={bomManualQty}
                    onChange={(e) => setBomManualQty(e.target.value.replace(/[^0-9.]/g, ''))}
                    placeholder="e.g., 50"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Unit</label>
                  <select
                    value={bomManualUnit}
                    onChange={(e) => setBomManualUnit(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  >
                    <option value="pcs">pcs</option>
                    <option value="kg">kg</option>
                    <option value="rolls">rolls</option>
                    <option value="liters">liters</option>
                    <option value="boxes">boxes</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Notes / Stock Status</label>
                <input
                  type="text"
                  value={bomManualNotes}
                  onChange={(e) => setBomManualNotes(e.target.value)}
                  placeholder="Optional procurement note"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBomManualModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!bomManualName.trim()}
                onClick={() => {
                  const newLine: CSOrderBomLine = {
                    id: `bom-manual-${Date.now()}`,
                    category: bomManualCategory,
                    itemName: bomManualName.trim(),
                    qty: Number(bomManualQty) || 0,
                    unit: bomManualUnit,
                    matchStatus: 'Manual',
                    notes: bomManualNotes.trim() || 'Manual BOM line',
                  };
                  setCurrentOrder((prev) => ({
                    ...prev,
                    bomStatus: 'Draft',
                    bomLines: [...(prev.bomLines || []), newLine],
                  }));
                  setBomManualModalOpen(false);
                }}
                className="px-4 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Add Line
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CS New / Edit Request Modal */}
      <CSRequestModal
        isOpen={requestModalOpen}
        mode={requestModalMode}
        initialRequest={activeRequestDraft}
        actorName={activeActorName}
        actorUid={user?.uid}
        warehouseReels={warehouseReels}
        onClose={() => setRequestModalOpen(false)}
        onCreate={createCSRequest}
        onUpdate={updateCSRequest}
        onToast={showToast}
      />

      {/* User Management & RBAC Modal */}
      {isUserManagementOpen && (
        <UserManagementModal onClose={() => setIsUserManagementOpen(false)} />
      )}
    </div>
  );
};
