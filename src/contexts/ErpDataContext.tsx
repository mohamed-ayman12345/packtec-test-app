import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { useAuth } from './AuthContext';
import {
  BagType,
  CSOrder,
  CSRequest,
  ExportContainer,
  HandleType,
  MRPMaterialItem,
  MRPPurchaseOrder,
  MRPUploadLog,
  Machine,
  Order,
  OrderStatus,
  PlanningConfig,
  PlanningJob,
  ProductionPhase,
  ScheduleShiftLog,
  WarehouseStockItem,
} from '../types';
import {
  MACHINE_DEFINITIONS,
  MachineDefinition,
  formatCapacityLabel,
  normalizeMachineCategory,
} from '../constants/factoryConfig';
import {
  actorFromUser,
  buildCSOrderCreationSnapshotEntries,
  buildSingleAuditEntry,
  computeFieldDiffAuditEntries,
  formatAuditTimestamp,
} from '../utils/auditDiff';

export interface PaperReelStock {
  id: string;
  paperType: string;
  gsm: number;
  widthCm: number;
  weightKg: number;
  location: string;
  status: 'In Stock' | 'Allocated' | 'Reserved' | 'Low Stock';
  supplier: string;
  receivedDate: string;
}

export interface FinishedGoodsPallet {
  id: string;
  jobOrder: string;
  customer: string;
  bagDescription: string;
  cartonCount: number;
  bagsPerCarton: number;
  totalBags: number;
  weightKg: number;
  location: string;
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

export interface TeamMember {
  id: string;
  authUid?: string;
  username?: string;
  name: string;
  email: string;
  planningRole: 'Sales Manager' | 'Sales Rep' | 'Manager' | 'Viewer' | 'Plant Planner' | 'Admin';
  csRole: 'None (Planning Only)' | 'Viewer' | 'ArtWork' | 'CS Agent' | 'Admin' | 'Manager';
  status: 'Active' | 'Inactive';
  department: string;
}

export interface ContainerLoadPlanRecord {
  id: string;
  containerName: string;
  totalCartons: number;
  totalWeightKg: number;
  volumeUtilizationPct: number;
  cogStatus: string;
  totalCostUsd: number;
}

export interface CustomMachineRecord {
  id: string;
  name: string;
  type: Machine['type'];
  category?: 'Converting' | 'Printing';
  dailyCapacityPcs: number;
  capacityLabel: string;
  speedPcsHour?: number;
  speedMpm?: number;
  minBagWidth?: number;
  maxBagWidth?: number;
  minGusset?: number;
  maxGusset?: number;
  minLength?: number;
  maxLength?: number;
  minGsm?: number;
  maxGsm?: number;
  maxColors?: number;
  onlinePrint?: boolean;
  notes?: string;
}

export const DEFAULT_PLANNING_CONFIG: PlanningConfig = {
  id: 'global',
  productionEfficiency: 90,
  downtimeOverhead: 1.1,
  printingOverlap: false,
  qtyCascadeFromCs: false,
  qtyCascadeFromConverting: true,
  transferBufferHours: 3,
  convertingBatchHours: 72,
  safetyBufferHours: 2,
  runHoursPerDay: 24,
  workStartHour: 8,
  shiftStartTime: '08:00',
  offDay: 5,
  defaultLeadDays: 60,
  thermalWaste: 1.05,
  printingWaste: 1.10,
  schedulingMode: 'coupled',
  convertingStrategy: 'FIXED_SIZE',
  printingStrategy: 'CONVERTING_PRIORITY',
  loadBalanceThresholdHours: 12,
  sizeToleranceCm: 0.5,
  changeoverWidthThresholdCm: 1,
  changeoverGastThresholdCm: 1,
  maxSchedulerIterations: 20,
  printingTabFrom: '',
  printingTabTo: '',
  convertingTabFrom: '',
  convertingTabTo: '',
  publicHolidays: [],
  plannedMaintenance: [],
  customerLeadTimes: [],
};

function matchesMachineName(jobMachine: string | undefined, machineName: string): boolean {
  if (!jobMachine) return false;
  const norm = (val: string) =>
    val
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/(high-speed|super-line|line)$/i, '');
  return norm(jobMachine) === norm(machineName);
}

function sanitizeId(raw: string, prefix: string): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120);
  return cleaned || `${prefix}-${Date.now()}`;
}

function stripUndefined<T extends Record<string, any>>(obj: T): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'number' && !Number.isFinite(v)) continue;
    if (Array.isArray(v)) {
      out[k] = v
        .filter(
          (item) =>
            item !== undefined &&
            item !== null &&
            !(typeof item === 'number' && !Number.isFinite(item))
        )
        .map((item) =>
          item && typeof item === 'object' && !('toDate' in item)
            ? stripUndefined(item)
            : item
        );
    } else if (v && typeof v === 'object' && !('toDate' in v) && !('_methodName' in v)) {
      out[k] = stripUndefined(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function mapJobToOrder(job: PlanningJob, csOrder?: CSOrder): Order {
  const qty = Number(job.qtyBags) || 0;
  const produced = Number(job.producedQty) || 0;
  const remaining = Math.max(0, qty - produced);
  const gsm = Number(csOrder?.gmm2) || 80;
  const totalWeightTon = Number(((qty * gsm * 0.00028) / 1000).toFixed(2));
  const remainingWeightTon = Number(((remaining * gsm * 0.00028) / 1000).toFixed(2));
  const cbm = Number((totalWeightTon * 2.4).toFixed(1));

  let status: OrderStatus = 'Not In Plan';
  if (job.status === 'Completed' || job.productionStatus === 'Completed' || job.productionStatus === 'Over Production') {
    status = 'Completed';
  } else if (job.status === 'Printing' || job.status === 'Converting') {
    status = job.productionStatus === 'In Progress' ? 'In Production' : 'In Plan';
  } else if (!job.mrpPaperReady) {
    status = 'Waiting Materials';
  } else if (!job.mrpCartonReady) {
    status = 'Waiting Cartons';
  } else if (csOrder && !csOrder.mrp) {
    status = 'MRP Not Approved';
  } else {
    status = 'Ready to Run';
  }

  let phase: ProductionPhase = 'Waiting';
  if (job.status === 'Completed') phase = 'Completed';
  else if (job.status === 'Printing') phase = 'Printing';
  else if (job.status === 'Converting') phase = 'Converting';

  const todayStr = new Date().toISOString().split('T')[0];
  const isLate = Boolean(job.deadline && job.deadline < todayStr && status !== 'Completed');
  const descLower = (job.bagDescription || '').toLowerCase();
  let handleType: HandleType = 'Twist';
  if (descLower.includes('flat')) handleType = 'Flat';
  else if (descLower.includes('thermal')) handleType = 'Thermal';
  else if (descLower.includes('sos')) handleType = 'SOS';
  else if (descLower.includes('without') || descLower.includes('flour')) handleType = 'Without';

  const paperColorRaw = (csOrder?.paperColor || '').toLowerCase();
  const paperColor: 'White' | 'Brown' | 'Wtk' = paperColorRaw.includes('brown')
    ? 'Brown'
    : paperColorRaw.includes('wtk')
    ? 'Wtk'
    : 'White';

  return {
    id: job.id,
    customer: job.customer,
    productDescription: job.bagDescription,
    bagType: (job.bagType || 'Bag') as BagType,
    handleType,
    isPrinted: csOrder ? csOrder.printedOrPlain !== 'Plain' : job.printStatus !== 'Pending',
    orderQty: qty,
    producedQty: produced,
    remainingQty: remaining,
    totalWeightTon,
    remainingWeightTon,
    cbm,
    orderDate: job.jobOrderDate || todayStr,
    expectedDelivery: job.deliveryDate || todayStr,
    deadline: job.deadline || job.deliveryDate || todayStr,
    isLate,
    isRisk: Boolean(job.isHighRisk),
    poPi: job.poNumber || csOrder?.po || csOrder?.pi || `JO: ${job.id}`,
    erpId: csOrder?.erpCode,
    status,
    phase,
    machine: job.convertingMachine || job.machine,
    salesRep: csOrder?.salesPerson || csOrder?.preparedBy || 'Sales Team',
    paperColor,
    gsm,
    paperWidth: Number(csOrder?.paperWidth) || 80,
    boundel: 1,
    adjustedPaperWidth: Number(csOrder?.paperWidth) || 80,
    inStockPallets: job.onHand || 0,
    allocatedPallets: job.cartonsReserved || 0,
  };
}

interface ErpDataContextValue {
  isLoading: boolean;
  csOrders: CSOrder[];
  planningJobs: PlanningJob[];
  warehouseStock: WarehouseStockItem[];
  warehouseReels: PaperReelStock[];
  finishedGoods: FinishedGoodsPallet[];
  warehouseConsumables: PackagingConsumable[];
  exportContainers: ExportContainer[];
  containerPlans: ContainerLoadPlanRecord[];
  teamMembers: TeamMember[];
  customMachines: CustomMachineRecord[];
  allMachineDefinitions: MachineDefinition[];
  planningConfig: PlanningConfig;
  scheduleShiftLogs: ScheduleShiftLog[];
  csRequests: CSRequest[];
  mrpMaterials: MRPMaterialItem[];
  mrpPurchaseOrders: MRPPurchaseOrder[];
  mrpUploadLogs: MRPUploadLog[];

  // Derived real-time datasets
  orders: Order[];
  machines: Machine[];
  overviewKpis: {
    openOrders: number;
    salesOrdersCount: number;
    dueIn7Days: number;
    lateDeliveries: number;
    riskOfDelay: number;
    productionPhases: { printing: number; converting: number; waiting: number };
    totalPcs: string;
    totalWeightTon: string;
  };
  salesKpis: {
    activeOrders: number;
    printedJobs: {
      count: number;
      weightTon: string;
      percent: number;
      breakdown: {
        flat: { orders: number; ton: number };
        twist: { orders: number; ton: number };
        thermal: { orders: number; ton: number };
        sos: { orders: number; ton: number };
      };
    };
    plainJobs: {
      count: number;
      weightTon: string;
      percent: number;
      breakdown: {
        flat: { orders: number; ton: number };
        twist: { orders: number; ton: number };
        thermal: { orders: number; ton: number };
        sos: { orders: number; ton: number };
      };
    };
  };
  bagTypeAnalysis: Array<{ bagType: string; totalPcs: string; totalWeight: string; count: number }>;
  customerVolume: Array<{ name: string; pcs: string; weight: string; rawWeight: number }>;
  salesRepOrders: Array<{ name: string; orders: number; ton: number; rawTons: number }>;
  customerSalesSummary: Array<{
    customer: string;
    totalOrders: number;
    readyToRun: number;
    waitingMaterials: number;
    waitingCartons: number;
    mrpNotApproved: number;
  }>;
  backlogSummaryItems: Array<{ customer: string; ordersCount: number; pcs: number; tons: number; cbm: number }>;
  requiredMaterialsSummary: {
    totalBacklog: number;
    totalWeightTon: string;
    ready: { count: number; weightTon: number; breakdown: any };
    notApproved: { count: number; weightTon: number; breakdown: any };
    waitingMaterials: { count: number; weightTon: number; breakdown: any };
    waitingCarton: { count: number; weightTon: number; breakdown: any };
    byBagType: {
      flat: { ord: number; ton: number };
      twist: { ord: number; ton: number };
      thermal: { ord: number; ton: number };
      sos: { ord: number; ton: number };
    };
    paperColors: Array<{ name: string; tons: number; percentage: number; color: string }>;
    paperDetails: Array<{ color: string; gsm: number; weight: string }>;
  };
  completedOrders: Array<{
    customer: string;
    orderNumber: string;
    poPi: string;
    productDescription: string;
    orderQty: string;
    totalProduced: string;
    remainingQty: string;
    totalWeightTon: number;
    deadline: string;
  }>;
  capacityItems: Array<{
    name: string;
    type: string;
    loadedPct: number;
    loadedLabel: string;
    availableLabel: string;
    totalCap: string;
  }>;
  expectedDeliveries: Array<{
    customer: string;
    order: string;
    product: string;
    qty: string;
    date: string;
  }>;

  // CRUD operations
  createCSOrder: (order: CSOrder) => Promise<void>;
  updateCSOrder: (order: CSOrder) => Promise<void>;
  deleteCSOrder: (orderId: string) => Promise<void>;
  createPlanningJob: (job: PlanningJob) => Promise<void>;
  updatePlanningJob: (job: PlanningJob) => Promise<void>;
  bulkUpdatePlanningJobs: (jobs: PlanningJob[]) => Promise<void>;
  createStockItem: (item: WarehouseStockItem) => Promise<void>;
  updateStockItem: (item: WarehouseStockItem) => Promise<void>;
  createReel: (reel: PaperReelStock) => Promise<void>;
  updateReel: (reel: PaperReelStock) => Promise<void>;
  createFinishedPallet: (pallet: FinishedGoodsPallet) => Promise<void>;
  updateFinishedPallet: (pallet: FinishedGoodsPallet) => Promise<void>;
  createConsumable: (item: PackagingConsumable) => Promise<void>;
  updateConsumable: (item: PackagingConsumable) => Promise<void>;
  createExportContainer: (container: ExportContainer) => Promise<void>;
  updateExportContainer: (container: ExportContainer) => Promise<void>;
  deleteExportContainer: (containerId: string) => Promise<void>;
  saveContainerPlan: (plan: ContainerLoadPlanRecord) => Promise<void>;
  createTeamMember: (member: TeamMember) => Promise<void>;
  updateTeamMember: (member: TeamMember) => Promise<void>;
  deleteTeamMember: (memberId: string) => Promise<void>;
  createCustomMachine: (
    machine: Omit<CustomMachineRecord, 'id' | 'capacityLabel'> & {
      id?: string;
      capacityLabel?: string;
    }
  ) => Promise<void>;
  upsertMachineSpecs: (machine: MachineDefinition) => Promise<void>;
  deleteCustomMachine: (machineId: string) => Promise<void>;
  savePlanningConfig: (config: PlanningConfig) => Promise<void>;
  addScheduleShiftLogs: (logs: Omit<ScheduleShiftLog, 'id'>[]) => Promise<void>;
  toggleShiftLogWatchlist: (logId: string, isWatchlist: boolean) => Promise<void>;
  createCSRequest: (req: CSRequest) => Promise<void>;
  updateCSRequest: (req: CSRequest) => Promise<void>;
  deleteCSRequest: (requestId: string) => Promise<void>;
  upsertMRPMaterial: (item: MRPMaterialItem) => Promise<void>;
  bulkUpsertMRPMaterials: (items: MRPMaterialItem[]) => Promise<number>;
  deleteMRPMaterial: (materialId: string) => Promise<void>;
  initMRPSnapshots: (mode?: 'missing' | 'all') => Promise<number>;
  createMRPPO: (po: MRPPurchaseOrder) => Promise<void>;
  updateMRPPO: (po: MRPPurchaseOrder) => Promise<void>;
  deleteMRPPO: (poId: string) => Promise<void>;
  upsertMRPUploadLog: (log: MRPUploadLog) => Promise<void>;
  clearAllData: () => Promise<void>;
}

const ErpDataContext = createContext<ErpDataContextValue | null>(null);

function formatCompact(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(Math.round(num));
}

export const ErpDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, user, realIsAdmin, isAuthReady } = useAuth();
  const [isLoading, setIsLoading] = useState(true);

  const [csOrders, setCsOrders] = useState<CSOrder[]>([]);
  const [planningJobs, setPlanningJobs] = useState<PlanningJob[]>([]);
  const [warehouseStock, setWarehouseStock] = useState<WarehouseStockItem[]>([]);
  const [warehouseReels, setWarehouseReels] = useState<PaperReelStock[]>([]);
  const [finishedGoods, setFinishedGoods] = useState<FinishedGoodsPallet[]>([]);
  const [warehouseConsumables, setWarehouseConsumables] = useState<PackagingConsumable[]>([]);
  const [exportContainers, setExportContainers] = useState<ExportContainer[]>([]);
  const [containerPlans, setContainerPlans] = useState<ContainerLoadPlanRecord[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [customMachines, setCustomMachines] = useState<CustomMachineRecord[]>([]);
  const [planningConfigDocs, setPlanningConfigDocs] = useState<PlanningConfig[]>([]);
  const [scheduleShiftLogs, setScheduleShiftLogs] = useState<ScheduleShiftLog[]>([]);
  const [csRequests, setCsRequests] = useState<CSRequest[]>([]);
  const [mrpMaterials, setMrpMaterials] = useState<MRPMaterialItem[]>([]);
  const [mrpPurchaseOrders, setMrpPurchaseOrders] = useState<MRPPurchaseOrder[]>([]);
  const [mrpUploadLogs, setMrpUploadLogs] = useState<MRPUploadLog[]>([]);

  const isBootstrapAdmin = Boolean(
    firebaseUser?.emailVerified &&
      firebaseUser?.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  );
  const canManageTeamMembers = isBootstrapAdmin || realIsAdmin;

  useEffect(() => {
    if (!isAuthReady) return;
    if (!firebaseUser || firebaseUser.isAnonymous) {
      setCsOrders([]);
      setPlanningJobs([]);
      setWarehouseStock([]);
      setWarehouseReels([]);
      setFinishedGoods([]);
      setWarehouseConsumables([]);
      setExportContainers([]);
      setContainerPlans([]);
      setTeamMembers([]);
      setCustomMachines([]);
      setPlanningConfigDocs([]);
      setScheduleShiftLogs([]);
      setCsRequests([]);
      setMrpMaterials([]);
      setMrpPurchaseOrders([]);
      setMrpUploadLogs([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const backfilledCollections = new Set<string>();

    const buildQuery = (colName: string) => {
      const colRef = collection(db, colName);
      if (colName === 'teamMembers') {
        return isBootstrapAdmin
          ? colRef
          : query(colRef, where('ownerUid', '==', firebaseUser.uid));
      }
      return isBootstrapAdmin ? colRef : query(colRef, where('orgId', '==', 'packtec'));
    };

    const unsubscribers: Array<() => void> = [];

    const subscribeCollection = <T extends Record<string, any>>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      const unsub = onSnapshot(
        buildQuery(colName),
        (snapshot) => {
          const rows = snapshot.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
          setter(rows);
          setIsLoading(false);

          // Ensure existing legacy records are tagged with orgId: 'packtec' so all department users can read them
          if (isBootstrapAdmin && colName !== 'teamMembers' && !backfilledCollections.has(colName)) {
            backfilledCollections.add(colName);
            const missingOrgDocs = snapshot.docs.filter((d) => d.data().orgId !== 'packtec');
            if (missingOrgDocs.length > 0) {
              const batch = writeBatch(db);
              missingOrgDocs.slice(0, 400).forEach((d) => {
                batch.update(d.ref, { orgId: 'packtec', updatedAt: serverTimestamp() });
              });
              batch.commit().catch(() => {
                // Ignore if rule forbids partial update on terminal states
              });
            }
          }
        },
        (error) => {
          setIsLoading(false);
          if (colName === 'teamMembers' && !isBootstrapAdmin) return;
          handleFirestoreError(error, OperationType.LIST, colName);
        }
      );
      unsubscribers.push(unsub);
    };

    subscribeCollection<CSOrder>('csOrders', setCsOrders);
    subscribeCollection<PlanningJob>('planningJobs', setPlanningJobs);
    subscribeCollection<WarehouseStockItem>('warehouseStock', setWarehouseStock);
    subscribeCollection<PaperReelStock>('warehouseReels', setWarehouseReels);
    subscribeCollection<FinishedGoodsPallet>('finishedGoods', setFinishedGoods);
    subscribeCollection<PackagingConsumable>('warehouseConsumables', setWarehouseConsumables);
    subscribeCollection<ExportContainer>('exportContainers', setExportContainers);
    subscribeCollection<ContainerLoadPlanRecord>('containerPlans', setContainerPlans);
    if (canManageTeamMembers) {
      subscribeCollection<TeamMember>('teamMembers', setTeamMembers);
    } else {
      setTeamMembers([]);
    }
    subscribeCollection<CustomMachineRecord>('customMachines', setCustomMachines);
    subscribeCollection<PlanningConfig>('planningConfig', setPlanningConfigDocs);
    subscribeCollection<ScheduleShiftLog>('scheduleShiftLogs', setScheduleShiftLogs);
    subscribeCollection<CSRequest>('csRequests', setCsRequests);
    subscribeCollection<MRPMaterialItem>('mrpMaterials', setMrpMaterials);
    subscribeCollection<MRPPurchaseOrder>('mrpPurchaseOrders', setMrpPurchaseOrders);
    subscribeCollection<MRPUploadLog>('mrpUploadLogs', setMrpUploadLogs);

    return () => {
      unsubscribers.forEach((u) => u());
    };
  }, [firebaseUser, isAuthReady, isBootstrapAdmin, canManageTeamMembers]);

  const requireUid = () => {
    if (!firebaseUser) throw new Error('You must be signed in to perform this action.');
    return firebaseUser.uid;
  };

  const nonNegFinite = (val: unknown): number | undefined => {
    if (val === undefined || val === null || val === '') return undefined;
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  };

  const ALLOWED_CS_ORDER_KEYS = new Set([
    'id', 'ownerUid', 'orgId', 'date', 'client', 'preparedBy', 'brand', 'bagDescription',
    'csRevised', 'artwork', 'mrp', 'designStatus', 'isDraft', 'isCancelled', 'orderQty', 'notes',
    'jobType', 'printedOrPlain', 'deliveryType', 'deliveryDate', 'pi', 'po', 'erpCode',
    'salesPerson', 'csEntryDate', 'clientName', 'clientCode', 'country', 'city',
    'location', 'brandName', 'bagType', 'width', 'gast', 'length', 'sealing',
    'cylinder', 'paperWidth', 'paperType', 'bagsQuantity', 'gmm2', 'paperColor',
    'paperBrand', 'handType', 'handColor', 'patchColor', 'thumbHole',
    'numberOfColors', 'fscMix', 'internalPrint', 'orderStatus', 'orderStatusDetails', 'repeatOrder', 'newDesign',
    'modifiedDesign', 'plate', 'printingCoverage', 'pantones', 'mainDesignFile',
    'additionalDesignFile', 'needsDesign', 'packagingType', 'bagsPerPack', 'cartonDimension',
    'cartonWidth', 'cartonLength', 'cartonHeight', 'cartonTolerance',
    'secondLevelPacking', 'secondLevelBagsPerPack', 'printCartonBoxes',
    'cartonBoxesPacking', 'pallets', 'palletDimension', 'labelDimensions',
    'labelPosition', 'labelDesignFile', 'cartonDesignFile', 'printStatus',
    'isExternalPrinting', 'productionStatus', 'progressPercent', 'comment',
    'requiresCsApproval', 'requiresArtworkApproval', 'requiresMrpApproval',
    'createdBy', 'creatorUid', 'createdByRole', 'createdAtDisplay',
    'markAsRevised', 'revisedBy', 'reviseDate', 'csApprovedAt', 'artWorkApproved',
    'artWorkApprovalDate', 'artworkApprovedBy', 'artworkApprovedAt', 'plateArrived', 'plateArrivalDate', 'plateComment',
    'mrpSubTab', 'bomStatus', 'bomLines', 'mrpApprovalDate', 'mrpApprovedBy', 'mrpApprovedAt', 'paperMaterialSpecs', 'paperMaterialStatus',
    'paperAvailableDate', 'paperComment', 'cartonDimensionsLinked',
    'palletDimensionsLinked', 'cartonBoxStatus', 'cartonAvailableDate',
    'cartonComment', 'timelineEvents', 'auditTrail',
  ]);

  const sanitizeCSOrderForFirestore = (
    order: CSOrder,
    id: string,
    uid: string,
    isDraft: boolean,
    actorName: string,
    auditTrail: any[]
  ) => {
    const validDeliveryType: 'Direct' | 'Scheduled' | 'Export' =
      order.deliveryType === 'Direct' || order.deliveryType === 'Scheduled' || order.deliveryType === 'Export'
        ? order.deliveryType
        : 'Scheduled';
    const validDesignStatus: CSOrder['designStatus'] =
      order.designStatus === 'New Awaiting' ||
      order.designStatus === 'New Arrived' ||
      order.designStatus === 'Repeat Arrived' ||
      order.designStatus === 'Repeat Awaiting'
        ? order.designStatus
        : 'New Awaiting';

    const rawClient = String(order.client || order.clientName || '').trim();
    const rawBrand = String(order.brand || order.brandName || rawClient || '').trim();
    const rawBagDesc = String(
      order.bagDescription || `${order.handType || 'Twist'},Bag,${rawBrand || 'Pending'}`
    ).trim();

    const whitelisted: Record<string, any> = {};
    for (const [key, val] of Object.entries(order)) {
      if (ALLOWED_CS_ORDER_KEYS.has(key)) {
        whitelisted[key] = val;
      }
    }

    const sanitizedTimeline = Array.isArray(order.timelineEvents)
      ? order.timelineEvents
          .filter((evt) => evt && typeof evt === 'object')
          .slice(-100)
          .map((evt) => ({
            id: String(evt.id || `time-${Date.now()}`).slice(0, 80),
            step: String(evt.step || '').slice(0, 200),
            timestamp: String(evt.timestamp || '').slice(0, 60),
            user: String(evt.user || '').slice(0, 120),
            status:
              evt.status === 'completed' || evt.status === 'in_progress' || evt.status === 'pending'
                ? evt.status
                : 'completed',
          }))
      : undefined;

    const sanitizedBomLines = Array.isArray(order.bomLines)
      ? order.bomLines
          .filter((line) => line && typeof line === 'object')
          .slice(0, 50)
          .map((line) => ({
            id: String(line.id || `bom-${Date.now()}`).slice(0, 80),
            category:
              line.category === 'Paper' ||
              line.category === 'Patch' ||
              line.category === 'Handle' ||
              line.category === 'Carton' ||
              line.category === 'Manual'
                ? line.category
                : 'Manual',
            itemName: String(line.itemName || '').slice(0, 200),
            stockId: line.stockId ? String(line.stockId).slice(0, 80) : undefined,
            itemCode: line.itemCode ? String(line.itemCode).slice(0, 80) : undefined,
            qty: Number.isFinite(Number(line.qty)) && Number(line.qty) >= 0 ? Number(line.qty) : 0,
            unit: String(line.unit || 'pcs').slice(0, 30),
            matchStatus:
              line.matchStatus === 'Matched' ||
              line.matchStatus === 'Partial' ||
              line.matchStatus === 'New' ||
              line.matchStatus === 'Manual'
                ? line.matchStatus
                : 'Manual',
            notes: line.notes ? String(line.notes).slice(0, 200) : undefined,
          }))
      : undefined;

    return stripUndefined({
      ...whitelisted,
      id,
      ownerUid: uid,
      orgId: 'packtec',
      isDraft,
      isCancelled: Boolean(order.isCancelled),
      csRevised: Boolean(order.csRevised),
      artwork: Boolean(order.artwork),
      mrp: Boolean(order.mrp),
      needsDesign: order.needsDesign !== undefined ? Boolean(order.needsDesign) : undefined,
      designStatus: validDesignStatus,
      deliveryType: validDeliveryType,
      deliveryDate: order.deliveryDate ? String(order.deliveryDate).slice(0, 40) : undefined,
      date: String(order.date || new Date().toISOString().split('T')[0]).slice(0, 40),
      client: (rawClient || (isDraft ? 'Draft — Pending Client' : 'Client')).slice(0, 200),
      preparedBy: String(order.preparedBy || actorName || 'CS').slice(0, 120),
      brand: (rawBrand || (isDraft ? 'Pending Brand' : 'Brand')).slice(0, 150),
      bagDescription: rawBagDesc.slice(0, 400),
      notes: order.notes !== undefined && order.notes !== null ? String(order.notes).slice(0, 1000) : undefined,
      comment: order.comment !== undefined && order.comment !== null ? String(order.comment).slice(0, 1000) : undefined,
      orderQty: nonNegFinite(order.orderQty ?? order.bagsQuantity),
      cartonWidth: nonNegFinite(order.cartonWidth),
      cartonLength: nonNegFinite(order.cartonLength),
      cartonHeight: nonNegFinite(order.cartonHeight),
      cartonTolerance: nonNegFinite(order.cartonTolerance),
      pantones: Array.isArray(order.pantones)
        ? order.pantones.slice(0, 12).map((p) => String(p ?? '').slice(0, 60))
        : undefined,
      bomStatus: order.bomStatus === 'Saved' ? 'Saved' : order.bomStatus === 'Draft' ? 'Draft' : undefined,
      bomLines: sanitizedBomLines,
      timelineEvents: sanitizedTimeline,
      auditTrail: auditTrail.slice(-200),
    });
  };

  // --- CRUD Mutations ---
  const resolveDefaultConvertingMachine = (order: CSOrder): string => {
    const jt = (order.jobType || order.bagType || '').toLowerCase();
    const ht = (order.handType || '').toLowerCase();
    if (jt.includes('flat') || ht === 'flat') return 'Flat1';
    if (jt.includes('thermal')) return 'Thermal1';
    if (jt.includes('flour')) return 'Flour1';
    if (jt.includes('v-bottom') || jt.includes('vbottom')) return 'Vbottom1';
    if (jt.includes('sos')) return 'Grant';
    if (ht === 'banana') return 'Banana1';
    return 'Twist1';
  };

  const buildPlanningJobFromCSOrder = (
    order: CSOrder,
    cleanOrder: any,
    uid: string,
    id: string,
    initialAudit: any[],
    existingJob?: PlanningJob
  ) => {
    const deliveryDate = String(
      order.deliveryDate ||
        existingJob?.deliveryDate ||
        new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0]
    ).slice(0, 40);
    const rawQty = Number(order.bagsQuantity || order.orderQty || existingJob?.qtyBags || 0);
    const qtyBags = Number.isFinite(rawQty) && rawQty >= 0 ? rawQty : 0;
    const rawBagsPerPack = Number(order.bagsPerPack ?? existingJob?.bagsPerPack);
    const bagsPerPack = Number.isFinite(rawBagsPerPack) && rawBagsPerPack > 0 ? rawBagsPerPack : 500;
    const cartonsNeeded = Math.max(0, Math.ceil(qtyBags / Math.max(1, bagsPerPack)));
    const bagTypeNorm = (order.jobType?.includes('Flour')
      ? 'Flour'
      : order.jobType?.includes('SOS')
      ? 'Sos'
      : order.jobType?.includes('Thermal')
      ? 'Thermal'
      : order.jobType?.includes('V-Bottom')
      ? 'V bottom'
      : 'Bag') as BagType;

    const validDeliveryType: 'Direct' | 'Scheduled' | 'Export' =
      order.deliveryType === 'Direct' || order.deliveryType === 'Scheduled' || order.deliveryType === 'Export'
        ? order.deliveryType
        : 'Scheduled';

    const widthCm = nonNegFinite(order.width);
    const gussetCm = nonNegFinite(order.gast);
    const lengthCm = nonNegFinite(order.length);
    const gsm = nonNegFinite(order.gmm2);
    const paperWidthCm = nonNegFinite(order.paperWidth);
    const colorsCount =
      order.printedOrPlain === 'Plain'
        ? 0
        : nonNegFinite(order.numberOfColors);

    const cylNum = (lengthCm || 28) + (nonNegFinite(order.sealing) ?? 2);
    const cylResolved = Number(order.cylinder) || (Number.isFinite(cylNum) ? cylNum : 30);
    const meters = Math.max(0, Math.round((qtyBags * Math.max(15, cylResolved)) / 100));
    const pwResolved = paperWidthCm || Math.round(((widthCm || 22) + (gussetCm || 10)) * 2 + 2);
    const weightKg = Math.max(0, Math.round((meters * (pwResolved / 100) * (gsm || 80)) / 1000));

    const cw = nonNegFinite(order.cartonWidth) || existingJob?.cartonWidth || 40;
    const cl = nonNegFinite(order.cartonLength) || existingJob?.cartonLength || 50;
    const ch = nonNegFinite(order.cartonHeight) || existingJob?.cartonHeight || 35;
    const ctol = nonNegFinite(order.cartonTolerance) ?? existingJob?.cartonTolerance ?? 1.5;
    const defaultMachine = existingJob?.convertingMachine || existingJob?.machine || resolveDefaultConvertingMachine(order);

    return stripUndefined({
      id,
      ownerUid: uid,
      orgId: 'packtec',
      poNumber: String(order.po || order.pi || existingJob?.poNumber || `PO-${id}`).slice(0, 100),
      customer: String(cleanOrder.client || existingJob?.customer || 'Customer').slice(0, 200),
      bagDescription: String(cleanOrder.bagDescription || existingJob?.bagDescription || 'Bag').slice(0, 400),
      qtyBags,
      onHand: existingJob?.onHand ?? 0,
      producedQty: existingJob?.producedQty ?? 0,
      scrapQty: existingJob?.scrapQty ?? 0,
      progressPercent: existingJob?.progressPercent ?? 0,
      jobOrderDate: String(cleanOrder.date || existingJob?.jobOrderDate || new Date().toISOString().split('T')[0]).slice(0, 40),
      deliveryType: validDeliveryType,
      deliveryDate,
      deadline: deliveryDate,
      cylinder: String(order.cylinder || (Number.isFinite(cylNum) ? cylNum : 30)).slice(0, 40),
      bagType: String(bagTypeNorm).slice(0, 40),
      handColor: String(order.handColor || existingJob?.handColor || 'White').slice(0, 60),
      mrpPaperReady: Boolean(order.mrp) || order.paperMaterialStatus === 'Available In Stock',
      mrpCartonReady: Boolean(order.mrp) || order.cartonBoxStatus === 'Ready in warehouse',
      machine: String(defaultMachine).slice(0, 80),
      convertingMachine: String(defaultMachine).slice(0, 80),
      status: existingJob?.status || 'Unscheduled',
      productionStatus: existingJob?.productionStatus || 'Not Started',
      printStatus: order.printedOrPlain === 'Plain' ? 'Pending' : order.internalPrint === 'No' ? 'OUT' : 'In House',
      isExternalPrinting: order.printedOrPlain !== 'Plain' && order.internalPrint === 'No',
      cartonWidth: cw,
      cartonLength: cl,
      cartonHeight: ch,
      cartonTolerance: ctol,
      cartonsNeeded,
      cartonsReserved: existingJob?.cartonsReserved ?? 0,
      cartonStockAvailable: existingJob?.cartonStockAvailable ?? 0,
      paperStockAvailable: existingJob?.paperStockAvailable ?? 0,
      paperStockReserved: existingJob?.paperStockReserved ?? 0,
      materialReservationStatus: existingJob?.materialReservationStatus || 'Not Reserved',
      isHighRisk: existingJob?.isHighRisk ?? false,
      widthCm,
      gussetCm,
      lengthCm,
      gsm,
      paperWidthCm,
      paperColor: order.paperColor ? String(order.paperColor).slice(0, 40) : undefined,
      colorsCount,
      bagsPerPack,
      patchColor: order.patchColor ? String(order.patchColor).slice(0, 40) : undefined,
      meters,
      weightKg,
      csComment: order.comment ? String(order.comment).slice(0, 300) : undefined,
      erpCode: order.erpCode ? String(order.erpCode).slice(0, 80) : undefined,
      auditTrail: initialAudit.slice(-200),
    });
  };

  const createCSOrder = async (order: CSOrder) => {
    const uid = requireUid();
    const id = sanitizeId(order.id, 'ORD');
    if (csOrders.some((o) => o.id === id)) {
      await updateCSOrder({ ...order, id });
      return;
    }

    const csRef = doc(db, 'csOrders', id);
    try {
      const existingServerCs = await getDoc(csRef);
      if (existingServerCs.exists()) {
        await updateCSOrder({ ...order, id });
        return;
      }
    } catch {
      // Proceed with create if lookup fails due to transient cache/rules
    }

    const actor = actorFromUser(user);
    const ts = formatAuditTimestamp();
    const isDraft = Boolean(order.isDraft);
    const enrichedOrder: CSOrder = {
      ...order,
      createdBy: order.createdBy || actor.name,
      creatorUid: order.creatorUid || uid,
      createdByRole: order.createdByRole || actor.role || 'csagent',
      createdAtDisplay: order.createdAtDisplay || ts.usDisplay,
      requiresCsApproval: order.requiresCsApproval !== undefined ? order.requiresCsApproval : true,
      requiresArtworkApproval:
        order.requiresArtworkApproval !== undefined ? order.requiresArtworkApproval : true,
      requiresMrpApproval: order.requiresMrpApproval !== undefined ? order.requiresMrpApproval : true,
    };

    const initialAudit =
      enrichedOrder.auditTrail && enrichedOrder.auditTrail.length > 0
        ? enrichedOrder.auditTrail.slice(-200)
        : buildCSOrderCreationSnapshotEntries(enrichedOrder as any, actor);

    const cleanOrder = sanitizeCSOrderForFirestore(
      enrichedOrder,
      id,
      uid,
      isDraft,
      actor.name || 'CS',
      initialAudit
    );

    try {
      const batch = writeBatch(db);
      batch.set(csRef, {
        ...cleanOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (!isDraft && !order.isCancelled) {
        const jobRef = doc(db, 'planningJobs', id);
        let existingJobData: PlanningJob | undefined;
        let jobExistsOnServer = false;
        try {
          const jobSnap = await getDoc(jobRef);
          jobExistsOnServer = jobSnap.exists();
          if (jobExistsOnServer) {
            existingJobData = jobSnap.data() as PlanningJob;
          }
        } catch {
          jobExistsOnServer = planningJobs.some((j) => j.id === id);
        }

        const cleanJob = buildPlanningJobFromCSOrder(order, cleanOrder, uid, id, initialAudit, existingJobData);
        if (jobExistsOnServer) {
          const jobUpdate = { ...cleanJob };
          delete jobUpdate.id;
          delete jobUpdate.ownerUid;
          delete jobUpdate.createdAt;
          batch.update(jobRef, {
            ...jobUpdate,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(jobRef, {
            ...cleanJob,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `csOrders/${id}`);
    }
  };

  const updateCSOrder = async (order: CSOrder) => {
    const uid = requireUid();
    const id = sanitizeId(order.id, 'ORD');
    const actor = actorFromUser(user);
    const csRef = doc(db, 'csOrders', id);
    const jobRef = doc(db, 'planningJobs', id);

    let existingServerCsData: Record<string, any> | undefined;
    let csExistsOnServer = csOrders.some((o) => o.id === id);
    try {
      const csSnap = await getDoc(csRef);
      csExistsOnServer = csSnap.exists();
      if (csExistsOnServer) {
        existingServerCsData = csSnap.data();
      }
    } catch {
      // Fallback to local snapshot state
    }

    const existing = (existingServerCsData as CSOrder | undefined) || csOrders.find((o) => o.id === id);
    const diffs = computeFieldDiffAuditEntries(existing as any, order as any, actor);
    const baseTrail = existing?.auditTrail || order.auditTrail || [];
    const combinedTrail = [...baseTrail, ...diffs];
    let mergedTrail = combinedTrail;
    if (combinedTrail.length > 200) {
      const createEntries = combinedTrail.filter(
        (e) => e.actionType === 'create' || e.eventGroupId?.startsWith('GRP-CREATE')
      );
      const nonCreateEntries = combinedTrail.filter(
        (e) => e.actionType !== 'create' && !e.eventGroupId?.startsWith('GRP-CREATE')
      );
      const keptCreate = createEntries.slice(0, 80);
      const keptEdits = nonCreateEntries.slice(-(200 - keptCreate.length));
      mergedTrail = [...keptCreate, ...keptEdits];
    }
    const isDraft = Boolean(order.isDraft);
    const ownerUid = existing?.ownerUid || uid;

    const cleanFull = sanitizeCSOrderForFirestore(
      order,
      id,
      ownerUid,
      isDraft,
      actor.name || 'CS',
      mergedTrail
    );

    const cleanForUpdate = { ...cleanFull };
    delete cleanForUpdate.id;
    delete cleanForUpdate.ownerUid;
    delete cleanForUpdate.createdAt;
    delete cleanForUpdate.updatedAt;

    let currentOpPath = `csOrders/${id}`;
    try {
      const batch = writeBatch(db);
      if (csExistsOnServer) {
        batch.update(csRef, {
          ...cleanForUpdate,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(csRef, {
          ...cleanFull,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Always keep Planning / Manufacturing / Dashboard synced when order is active (non-draft)
      if (!isDraft && !order.isCancelled) {
        let existingJobData = planningJobs.find((j) => j.id === id);
        let jobExistsOnServer = Boolean(existingJobData);
        try {
          const jobSnap = await getDoc(jobRef);
          jobExistsOnServer = jobSnap.exists();
          if (jobExistsOnServer) {
            existingJobData = jobSnap.data() as PlanningJob;
          }
        } catch {
          // Use local state fallback
        }

        const isCompletedLocked =
          jobExistsOnServer && existingJobData?.status === 'Completed' && !isBootstrapAdmin && !realIsAdmin;

        if (!isCompletedLocked) {
          currentOpPath = `planningJobs/${id}`;
          const cleanJob = buildPlanningJobFromCSOrder(
            order,
            cleanFull,
            jobExistsOnServer ? existingJobData?.ownerUid || ownerUid : uid,
            id,
            mergedTrail,
            existingJobData
          );
          if (jobExistsOnServer) {
            const jobUpdate = { ...cleanJob };
            delete jobUpdate.id;
            delete jobUpdate.ownerUid;
            delete jobUpdate.createdAt;
            delete jobUpdate.updatedAt;
            batch.update(jobRef, {
              ...jobUpdate,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(jobRef, {
              ...cleanJob,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, currentOpPath);
    }
  };

  const deleteCSOrder = async (orderId: string) => {
    requireUid();
    const id = sanitizeId(orderId, 'ORD');
    try {
      await deleteDoc(doc(db, 'csOrders', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `csOrders/${id}`);
    }
  };

  const sanitizeCSRequestForFirestore = (req: CSRequest, id: string, ownerUid: string) =>
    stripUndefined({
      id,
      ownerUid,
      orgId: 'packtec',
      submittedBy: String(req.submittedBy || 'CS Agent').slice(0, 120),
      submittedByUid: req.submittedByUid ? String(req.submittedByUid).slice(0, 128) : ownerUid,
      submittedAt: String(req.submittedAt || '').slice(0, 60),
      createdAtMs: Number.isFinite(Number(req.createdAtMs)) ? Math.max(0, Number(req.createdAtMs)) : Date.now(),
      answeredAt: req.answeredAt ? String(req.answeredAt).slice(0, 60) : undefined,
      answeredAtMs:
        req.answeredAtMs !== undefined && Number.isFinite(Number(req.answeredAtMs))
          ? Math.max(0, Number(req.answeredAtMs))
          : undefined,
      answeredBy: req.answeredBy ? String(req.answeredBy).slice(0, 120) : undefined,
      status: req.status === 'Answered' || req.status === 'Rejected' ? req.status : 'Pending',
      bagType: String(req.bagType || 'SOS').slice(0, 60),
      width: Math.max(0, Number(req.width) || 0),
      gast: Math.max(0, Number(req.gast) || 0),
      length: Math.max(0, Number(req.length) || 0),
      sealing: Math.max(0, Number(req.sealing) || 0),
      cylinder: Math.max(0, Number(req.cylinder) || 0),
      paperWidth: Math.max(0, Number(req.paperWidth) || 0),
      paperQuality: String(req.paperQuality || 'Virgin').slice(0, 60),
      bagsQuantity: Math.max(0, Number(req.bagsQuantity) || 0),
      gsm: Math.max(0, Number(req.gsm) || 0),
      paperColor: String(req.paperColor || 'Brown').slice(0, 60),
      paperBrand: req.paperBrand ? String(req.paperBrand).slice(0, 120) : undefined,
      handType: String(req.handType || 'Without').slice(0, 60),
      csComment: req.csComment !== undefined ? String(req.csComment).slice(0, 1000) : undefined,
      orderConfirmed: Boolean(req.orderConfirmed),
      confirmedOrderId: req.confirmedOrderId ? String(req.confirmedOrderId).slice(0, 80) : undefined,
      computedAt: req.computedAt ? String(req.computedAt).slice(0, 60) : undefined,
      advisoryPaperKg:
        req.advisoryPaperKg !== undefined && Number.isFinite(Number(req.advisoryPaperKg))
          ? Math.max(0, Number(req.advisoryPaperKg))
          : undefined,
      advisorySummary: req.advisorySummary ? String(req.advisorySummary).slice(0, 1000) : undefined,
      stuffingComputed: req.stuffingComputed !== undefined ? Boolean(req.stuffingComputed) : undefined,
      stuffingBagsPerCarton:
        req.stuffingBagsPerCarton !== undefined && Number.isFinite(Number(req.stuffingBagsPerCarton))
          ? Math.max(0, Number(req.stuffingBagsPerCarton))
          : undefined,
      stuffingCartonsNeeded:
        req.stuffingCartonsNeeded !== undefined && Number.isFinite(Number(req.stuffingCartonsNeeded))
          ? Math.max(0, Number(req.stuffingCartonsNeeded))
          : undefined,
      stuffingTotalWeightKg:
        req.stuffingTotalWeightKg !== undefined && Number.isFinite(Number(req.stuffingTotalWeightKg))
          ? Math.max(0, Number(req.stuffingTotalWeightKg))
          : undefined,
      stuffingPalletsNeeded:
        req.stuffingPalletsNeeded !== undefined && Number.isFinite(Number(req.stuffingPalletsNeeded))
          ? Math.max(0, Number(req.stuffingPalletsNeeded))
          : undefined,
      stuffingContainer20Pct:
        req.stuffingContainer20Pct !== undefined && Number.isFinite(Number(req.stuffingContainer20Pct))
          ? Math.max(0, Number(req.stuffingContainer20Pct))
          : undefined,
      stuffingContainer40Pct:
        req.stuffingContainer40Pct !== undefined && Number.isFinite(Number(req.stuffingContainer40Pct))
          ? Math.max(0, Number(req.stuffingContainer40Pct))
          : undefined,
      decisionComment: req.decisionComment !== undefined ? String(req.decisionComment).slice(0, 1000) : undefined,
    });

  const createCSRequest = async (req: CSRequest) => {
    const uid = requireUid();
    const id = sanitizeId(req.id, 'MRM');
    const clean = sanitizeCSRequestForFirestore(req, id, uid);
    try {
      await setDoc(doc(db, 'csRequests', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `csRequests/${id}`);
    }
  };

  const updateCSRequest = async (req: CSRequest) => {
    const uid = requireUid();
    const id = sanitizeId(req.id, 'MRM');
    const existing = csRequests.find((r) => r.id === id);
    const ownerUid = existing?.ownerUid || req.ownerUid || uid;
    const clean = sanitizeCSRequestForFirestore(req, id, ownerUid);
    const updatePayload = { ...clean };
    delete updatePayload.id;
    delete updatePayload.ownerUid;
    delete updatePayload.submittedBy;
    delete updatePayload.submittedByUid;
    delete updatePayload.submittedAt;
    delete updatePayload.createdAtMs;
    try {
      await updateDoc(doc(db, 'csRequests', id), {
        ...updatePayload,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `csRequests/${id}`);
    }
  };

  const deleteCSRequest = async (requestId: string) => {
    requireUid();
    const id = sanitizeId(requestId, 'MRM');
    try {
      await deleteDoc(doc(db, 'csRequests', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `csRequests/${id}`);
    }
  };

  const ALLOWED_PLANNING_JOB_KEYS = new Set([
    'id', 'ownerUid', 'orgId', 'poNumber', 'customer', 'bagDescription', 'qtyBags',
    'onHand', 'producedQty', 'scrapQty', 'progressPercent', 'jobOrderDate',
    'deliveryType', 'deliveryDate', 'deadline', 'cylinder', 'bagType',
    'handColor', 'mrpPaperReady', 'mrpCartonReady', 'machine',
    'convertingMachine', 'slittingMachine', 'status', 'productionStatus',
    'printStatus', 'isExternalPrinting', 'cartonWidth', 'cartonLength',
    'cartonHeight', 'cartonTolerance', 'cartonsNeeded', 'cartonsReserved',
    'cartonStockAvailable', 'paperStockAvailable', 'paperStockReserved',
    'materialReservationStatus', 'isHighRisk', 'riskReason', 'daysRemaining',
    'shiftLogs', 'priority', 'isLocked', 'isTabExceptionVisible',
    'printMachine', 'printPlannedStart', 'printPlannedEnd', 'printActualStart',
    'printActualEnd', 'printProducedMeters', 'printHours', 'printSpeedMpm',
    'convPlannedStart', 'convPlannedEnd', 'convActualStart', 'convActualEnd',
    'convHours', 'widthCm', 'gussetCm', 'lengthCm', 'gsm', 'paperWidthCm',
    'paperColor', 'boundel', 'colorsCount', 'meters', 'weightKg', 'bagsPerPack',
    'patchColor', 'shipDate', 'materialComment', 'materialErpCode', 'prodComment',
    'comment', 'csComment', 'erpCode', 'auditTrail',
  ]);

  const pickAllowedPlanningJobFields = (job: Record<string, any>) => {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(job)) {
      if (ALLOWED_PLANNING_JOB_KEYS.has(k)) out[k] = v;
    }
    return out;
  };

  const createPlanningJob = async (job: PlanningJob) => {
    const uid = requireUid();
    const id = sanitizeId(job.id, 'JOB');
    const actor = actorFromUser(user);
    const initialAudit =
      job.auditTrail && job.auditTrail.length > 0
        ? job.auditTrail.slice(-200)
        : [buildSingleAuditEntry(actor, 'Order Created (Planning)', '—', `${id} · ${job.customer}`)];
    const clean = stripUndefined({
      ...pickAllowedPlanningJobFields(job),
      id,
      ownerUid: uid,
      orgId: 'packtec',
      auditTrail: initialAudit,
    });
    try {
      await setDoc(doc(db, 'planningJobs', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `planningJobs/${id}`);
    }
  };

  const updatePlanningJob = async (job: PlanningJob) => {
    requireUid();
    const id = sanitizeId(job.id, 'JOB');
    const actor = actorFromUser(user);
    const existing = planningJobs.find((j) => j.id === id);
    const diffs = computeFieldDiffAuditEntries(existing as any, job as any, actor);
    const baseTrail = existing?.auditTrail || job.auditTrail || [];
    const mergedTrail = [...baseTrail, ...diffs].slice(-200);

    const clean = stripUndefined({
      ...pickAllowedPlanningJobFields(job),
      orgId: 'packtec',
      auditTrail: mergedTrail,
    });
    delete clean.id;
    delete clean.ownerUid;
    delete clean.createdAt;
    delete clean.updatedAt;
    try {
      await updateDoc(doc(db, 'planningJobs', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `planningJobs/${id}`);
    }
  };

  const bulkUpdatePlanningJobs = async (updatedJobs: PlanningJob[]) => {
    requireUid();
    const actor = actorFromUser(user);
    try {
      const batch = writeBatch(db);
      for (const job of updatedJobs) {
        const id = sanitizeId(job.id, 'JOB');
        const existing = planningJobs.find((j) => j.id === id);
        const diffs = computeFieldDiffAuditEntries(existing as any, job as any, actor);
        const baseTrail = existing?.auditTrail || job.auditTrail || [];
        const mergedTrail = [...baseTrail, ...diffs].slice(-200);

        const clean = stripUndefined({
          ...pickAllowedPlanningJobFields(job),
          orgId: 'packtec',
          auditTrail: mergedTrail,
        });
        delete clean.id;
        delete clean.ownerUid;
        delete clean.createdAt;
        delete clean.updatedAt;
        batch.update(doc(db, 'planningJobs', id), {
          ...clean,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'planningJobs');
    }
  };

  const createStockItem = async (item: WarehouseStockItem) => {
    const uid = requireUid();
    const id = sanitizeId(item.id, 'WH');
    const clean = stripUndefined({ ...item, id, ownerUid: uid, orgId: 'packtec' });
    try {
      await setDoc(doc(db, 'warehouseStock', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `warehouseStock/${id}`);
    }
  };

  const updateStockItem = async (item: WarehouseStockItem) => {
    requireUid();
    const id = sanitizeId(item.id, 'WH');
    const clean = stripUndefined({ ...item, orgId: 'packtec' });
    delete clean.id;
    delete clean.ownerUid;
    delete clean.createdAt;
    try {
      await updateDoc(doc(db, 'warehouseStock', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `warehouseStock/${id}`);
    }
  };

  const createReel = async (reel: PaperReelStock) => {
    const uid = requireUid();
    const id = sanitizeId(reel.id, 'RL');
    const clean = stripUndefined({ ...reel, id, ownerUid: uid, orgId: 'packtec' });
    try {
      await setDoc(doc(db, 'warehouseReels', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `warehouseReels/${id}`);
    }
  };

  const updateReel = async (reel: PaperReelStock) => {
    requireUid();
    const id = sanitizeId(reel.id, 'RL');
    const clean = stripUndefined({ ...reel, orgId: 'packtec' });
    delete clean.id;
    delete clean.ownerUid;
    delete clean.createdAt;
    try {
      await updateDoc(doc(db, 'warehouseReels', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `warehouseReels/${id}`);
    }
  };

  const createFinishedPallet = async (pallet: FinishedGoodsPallet) => {
    const uid = requireUid();
    const id = sanitizeId(pallet.id, 'PL');
    const clean = stripUndefined({ ...pallet, id, ownerUid: uid, orgId: 'packtec' });
    try {
      await setDoc(doc(db, 'finishedGoods', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `finishedGoods/${id}`);
    }
  };

  const updateFinishedPallet = async (pallet: FinishedGoodsPallet) => {
    requireUid();
    const id = sanitizeId(pallet.id, 'PL');
    const clean = stripUndefined({ ...pallet, orgId: 'packtec' });
    delete clean.id;
    delete clean.ownerUid;
    delete clean.createdAt;
    try {
      await updateDoc(doc(db, 'finishedGoods', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `finishedGoods/${id}`);
    }
  };

  const createConsumable = async (item: PackagingConsumable) => {
    const uid = requireUid();
    const id = sanitizeId(item.id, 'CS');
    const clean = stripUndefined({ ...item, id, ownerUid: uid, orgId: 'packtec' });
    try {
      await setDoc(doc(db, 'warehouseConsumables', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `warehouseConsumables/${id}`);
    }
  };

  const updateConsumable = async (item: PackagingConsumable) => {
    requireUid();
    const id = sanitizeId(item.id, 'CS');
    const clean = stripUndefined({ ...item, orgId: 'packtec' });
    delete clean.id;
    delete clean.ownerUid;
    delete clean.createdAt;
    try {
      await updateDoc(doc(db, 'warehouseConsumables', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `warehouseConsumables/${id}`);
    }
  };

  const createExportContainer = async (container: ExportContainer) => {
    const uid = requireUid();
    const id = sanitizeId(container.id, 'CNT');
    const clean = stripUndefined({ ...container, id, ownerUid: uid, orgId: 'packtec' });
    try {
      await setDoc(doc(db, 'exportContainers', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `exportContainers/${id}`);
    }
  };

  const updateExportContainer = async (container: ExportContainer) => {
    requireUid();
    const id = sanitizeId(container.id, 'CNT');
    const clean = stripUndefined({ ...container, orgId: 'packtec' });
    delete clean.id;
    delete clean.ownerUid;
    delete clean.createdAt;
    try {
      await updateDoc(doc(db, 'exportContainers', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `exportContainers/${id}`);
    }
  };

  const deleteExportContainer = async (containerId: string) => {
    requireUid();
    const id = sanitizeId(containerId, 'CNT');
    try {
      await deleteDoc(doc(db, 'exportContainers', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `exportContainers/${id}`);
    }
  };

  const saveContainerPlan = async (plan: ContainerLoadPlanRecord) => {
    const uid = requireUid();
    const id = sanitizeId(plan.id, 'PLAN');
    const clean = stripUndefined({ ...plan, id, ownerUid: uid, orgId: 'packtec' });
    try {
      await setDoc(doc(db, 'containerPlans', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `containerPlans/${id}`);
    }
  };

  const createTeamMember = async (member: TeamMember) => {
    const uid = requireUid();
    const id = sanitizeId(member.id, 'USR');
    const clean = stripUndefined({ ...member, id, ownerUid: uid, orgId: 'packtec' });
    try {
      await setDoc(doc(db, 'teamMembers', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `teamMembers/${id}`);
    }
  };

  const updateTeamMember = async (member: TeamMember) => {
    requireUid();
    const id = sanitizeId(member.id, 'USR');
    const clean = stripUndefined({ ...member, orgId: 'packtec' });
    delete clean.id;
    delete clean.ownerUid;
    delete clean.createdAt;
    try {
      await updateDoc(doc(db, 'teamMembers', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `teamMembers/${id}`);
    }
  };

  const deleteTeamMember = async (memberId: string) => {
    requireUid();
    const id = sanitizeId(memberId, 'USR');
    try {
      await deleteDoc(doc(db, 'teamMembers', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `teamMembers/${id}`);
    }
  };

  const createCustomMachine = async (
    machine: Omit<CustomMachineRecord, 'id' | 'capacityLabel'> & {
      id?: string;
      capacityLabel?: string;
    }
  ) => {
    const uid = requireUid();
    const trimmedName = (machine.name || '').trim().slice(0, 80);
    if (!trimmedName) {
      throw new Error('Machine name is required.');
    }
    const dailyCap = Math.max(1, Math.round(Number(machine.dailyCapacityPcs) || 500000));
    const capacityLabel = (machine.capacityLabel || formatCapacityLabel(dailyCap)).slice(0, 30);
    const id = sanitizeId(machine.id || `m-custom-${trimmedName}-${Date.now()}`, 'MCH');
    const clean = stripUndefined({
      id,
      ownerUid: uid,
      orgId: 'packtec',
      name: trimmedName,
      type: machine.type,
      category: machine.category || (machine.type === 'Printing' ? 'Printing' : 'Converting'),
      dailyCapacityPcs: dailyCap,
      capacityLabel,
      speedPcsHour: machine.speedPcsHour !== undefined ? Math.max(0, Number(machine.speedPcsHour)) : undefined,
      speedMpm: machine.speedMpm !== undefined ? Math.max(0, Number(machine.speedMpm)) : undefined,
      minBagWidth: machine.minBagWidth !== undefined ? Math.max(0, Number(machine.minBagWidth)) : undefined,
      maxBagWidth: machine.maxBagWidth !== undefined ? Math.max(0, Number(machine.maxBagWidth)) : undefined,
      minGusset: machine.minGusset !== undefined ? Math.max(0, Number(machine.minGusset)) : undefined,
      maxGusset: machine.maxGusset !== undefined ? Math.max(0, Number(machine.maxGusset)) : undefined,
      minLength: machine.minLength !== undefined ? Math.max(0, Number(machine.minLength)) : undefined,
      maxLength: machine.maxLength !== undefined ? Math.max(0, Number(machine.maxLength)) : undefined,
      minGsm: machine.minGsm !== undefined ? Math.max(0, Number(machine.minGsm)) : undefined,
      maxGsm: machine.maxGsm !== undefined ? Math.max(0, Number(machine.maxGsm)) : undefined,
      maxColors: machine.maxColors !== undefined ? Math.max(0, Number(machine.maxColors)) : undefined,
      onlinePrint: machine.onlinePrint,
      notes: machine.notes?.trim() ? machine.notes.trim().slice(0, 300) : undefined,
    });
    try {
      await setDoc(doc(db, 'customMachines', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `customMachines/${id}`);
    }
  };

  const upsertMachineSpecs = async (machine: MachineDefinition) => {
    const uid = requireUid();
    const existingCustom = customMachines.find(
      (cm) => cm.id === machine.id || cm.name.toLowerCase() === machine.name.toLowerCase()
    );
    const id = sanitizeId(existingCustom?.id || machine.id, 'MCH');
    const dailyCap = Math.max(1, Math.round(Number(machine.dailyCapacityPcs) || 500000));
    const capacityLabel = formatCapacityLabel(dailyCap).slice(0, 30);
    const payload = stripUndefined({
      orgId: 'packtec',
      name: machine.name.trim().slice(0, 80),
      type: machine.type,
      category: machine.category || (machine.type === 'Printing' ? 'Printing' : 'Converting'),
      dailyCapacityPcs: dailyCap,
      capacityLabel,
      speedPcsHour: machine.speedPcsHour !== undefined ? Math.max(0, Number(machine.speedPcsHour)) : undefined,
      speedMpm: machine.speedMpm !== undefined ? Math.max(0, Number(machine.speedMpm)) : undefined,
      minBagWidth: machine.minBagWidth !== undefined ? Math.max(0, Number(machine.minBagWidth)) : undefined,
      maxBagWidth: machine.maxBagWidth !== undefined ? Math.max(0, Number(machine.maxBagWidth)) : undefined,
      minGusset: machine.minGusset !== undefined ? Math.max(0, Number(machine.minGusset)) : undefined,
      maxGusset: machine.maxGusset !== undefined ? Math.max(0, Number(machine.maxGusset)) : undefined,
      minLength: machine.minLength !== undefined ? Math.max(0, Number(machine.minLength)) : undefined,
      maxLength: machine.maxLength !== undefined ? Math.max(0, Number(machine.maxLength)) : undefined,
      minGsm: machine.minGsm !== undefined ? Math.max(0, Number(machine.minGsm)) : undefined,
      maxGsm: machine.maxGsm !== undefined ? Math.max(0, Number(machine.maxGsm)) : undefined,
      maxColors: machine.maxColors !== undefined ? Math.max(0, Number(machine.maxColors)) : undefined,
      onlinePrint: machine.onlinePrint,
      notes: machine.notes?.trim() ? machine.notes.trim().slice(0, 300) : undefined,
    });
    try {
      if (existingCustom) {
        await updateDoc(doc(db, 'customMachines', id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'customMachines', id), {
          id,
          ownerUid: uid,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `customMachines/${id}`);
    }
  };

  const deleteCustomMachine = async (machineId: string) => {
    requireUid();
    const id = sanitizeId(machineId, 'MCH');
    try {
      await deleteDoc(doc(db, 'customMachines', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `customMachines/${id}`);
    }
  };

  const planningConfig = useMemo<PlanningConfig>(() => {
    const docMatch = planningConfigDocs.find((c) => c.id === 'global') || planningConfigDocs[0];
    if (!docMatch) return DEFAULT_PLANNING_CONFIG;
    return {
      ...DEFAULT_PLANNING_CONFIG,
      ...docMatch,
      publicHolidays: Array.isArray(docMatch.publicHolidays) ? docMatch.publicHolidays : [],
      plannedMaintenance: Array.isArray(docMatch.plannedMaintenance) ? docMatch.plannedMaintenance : [],
      customerLeadTimes: Array.isArray(docMatch.customerLeadTimes) ? docMatch.customerLeadTimes : [],
    };
  }, [planningConfigDocs]);

  const savePlanningConfig = async (cfg: PlanningConfig) => {
    const uid = requireUid();
    const id = sanitizeId(cfg.id || 'global', 'CFG');
    const existingDoc = planningConfigDocs.find((c) => c.id === id);
    const clean = stripUndefined({
      ...cfg,
      id,
      orgId: 'packtec',
    });
    delete clean.ownerUid;
    delete clean.createdAt;
    try {
      if (existingDoc) {
        delete clean.id;
        await updateDoc(doc(db, 'planningConfig', id), {
          ...clean,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'planningConfig', id), {
          ...clean,
          id,
          ownerUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `planningConfig/${id}`);
    }
  };

  const addScheduleShiftLogs = async (logs: Omit<ScheduleShiftLog, 'id'>[]) => {
    if (logs.length === 0) return;
    const uid = requireUid();
    try {
      const batch = writeBatch(db);
      logs.slice(0, 50).forEach((entry, idx) => {
        const id = sanitizeId(`SHF-${Date.now()}-${idx}-${entry.jobId}`, 'SHF');
        const clean = stripUndefined({
          ...entry,
          id,
          ownerUid: uid,
          orgId: 'packtec',
        });
        batch.set(doc(db, 'scheduleShiftLogs', id), {
          ...clean,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'scheduleShiftLogs');
    }
  };

  const toggleShiftLogWatchlist = async (logId: string, isWatchlist: boolean) => {
    requireUid();
    const id = sanitizeId(logId, 'SHF');
    try {
      await updateDoc(doc(db, 'scheduleShiftLogs', id), {
        isWatchlist,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `scheduleShiftLogs/${id}`);
    }
  };

  // --- MRP Materials, Purchase Orders & Upload Logs CRUD ---
  const sanitizeMRPMaterialPayload = (item: MRPMaterialItem, id: string, ownerUid: string) => {
    const validType =
      item.type === 'PAPER' ||
      item.type === 'CARTON' ||
      item.type === 'ADHESIVE' ||
      item.type === 'PATCH' ||
      item.type === 'HANDLE'
        ? item.type
        : 'OTHER';
    const validQuality =
      item.quality === 'Virgin' || item.quality === 'Recycled' ? item.quality : undefined;
    const validSource =
      item.source === 'ERP Upload' || item.source === 'Manual' ? item.source : undefined;

    return stripUndefined({
      id,
      ownerUid,
      orgId: 'packtec',
      sku: String(item.sku || id).trim().slice(0, 80) || id,
      description: String(item.description || item.sku || 'Material').trim().slice(0, 400) || 'Material',
      type: validType,
      unit: String(item.unit || 'kg').trim().slice(0, 30) || 'kg',
      onHand: Math.max(0, Number(item.onHand) || 0),
      onHandWh11: Math.max(0, Number(item.onHandWh11) || 0),
      onHandWh12: Math.max(0, Number(item.onHandWh12) || 0),
      onHandWh33: Math.max(0, Number(item.onHandWh33) || 0),
      snapshotQty: nonNegFinite(item.snapshotQty),
      snapshotTaQty: nonNegFinite(item.snapshotTaQty),
      snapshotUpdatedAt: item.snapshotUpdatedAt ? String(item.snapshotUpdatedAt).slice(0, 40) : undefined,
      gsm: nonNegFinite(item.gsm),
      widthCm: nonNegFinite(item.widthCm),
      color: item.color ? String(item.color).slice(0, 40) : undefined,
      quality: validQuality,
      paperSubTypes: Array.isArray(item.paperSubTypes)
        ? item.paperSubTypes.slice(0, 10).map((s) => String(s).slice(0, 40))
        : undefined,
      dimensions: item.dimensions ? String(item.dimensions).slice(0, 80) : undefined,
      cartonW: nonNegFinite(item.cartonW),
      cartonL: nonNegFinite(item.cartonL),
      cartonH: nonNegFinite(item.cartonH),
      warehouseCodes: Array.isArray(item.warehouseCodes)
        ? item.warehouseCodes.slice(0, 10).map((s) => String(s).slice(0, 20))
        : undefined,
      sheetDate: item.sheetDate ? String(item.sheetDate).slice(0, 40) : undefined,
      source: validSource,
    });
  };

  const upsertMRPMaterial = async (item: MRPMaterialItem) => {
    const uid = requireUid();
    const id = sanitizeId(item.id || item.sku, 'MAT');
    const existing = mrpMaterials.find((m) => m.id === id);
    const clean = sanitizeMRPMaterialPayload(item, id, existing?.ownerUid || uid);
    try {
      if (existing) {
        const updatePayload = { ...clean };
        delete updatePayload.id;
        delete updatePayload.ownerUid;
        await updateDoc(doc(db, 'mrpMaterials', id), {
          ...updatePayload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'mrpMaterials', id), {
          ...clean,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `mrpMaterials/${id}`);
    }
  };

  const bulkUpsertMRPMaterials = async (items: MRPMaterialItem[]): Promise<number> => {
    if (items.length === 0) return 0;
    const uid = requireUid();
    const existingById = new Map(mrpMaterials.map((m) => [m.id, m]));
    const CHUNK_SIZE = 400;
    let totalCommitted = 0;

    try {
      for (let i = 0; i < items.length; i += CHUNK_SIZE) {
        const chunk = items.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const item of chunk) {
          const id = sanitizeId(item.id || item.sku, 'MAT');
          const existing = existingById.get(id);
          const ref = doc(db, 'mrpMaterials', id);
          const clean = sanitizeMRPMaterialPayload(item, id, existing?.ownerUid || uid);
          if (existing) {
            const updatePayload = { ...clean };
            delete updatePayload.id;
            delete updatePayload.ownerUid;
            batch.update(ref, {
              ...updatePayload,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(ref, {
              ...clean,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          totalCommitted++;
        }
        await batch.commit();
      }
      return totalCommitted;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'mrpMaterials');
      return totalCommitted;
    }
  };

  const deleteMRPMaterial = async (materialId: string) => {
    requireUid();
    const id = sanitizeId(materialId, 'MAT');
    try {
      await deleteDoc(doc(db, 'mrpMaterials', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `mrpMaterials/${id}`);
    }
  };

  const initMRPSnapshots = async (mode: 'missing' | 'all' = 'missing'): Promise<number> => {
    requireUid();
    const targets =
      mode === 'all'
        ? mrpMaterials
        : mrpMaterials.filter((m) => m.snapshotQty === undefined || m.snapshotQty === null);
    if (targets.length === 0) return 0;

    const todayIso = new Date().toISOString().split('T')[0];
    const CHUNK_SIZE = 400;
    let updatedCount = 0;

    try {
      for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
        const chunk = targets.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);
        for (const m of chunk) {
          batch.update(doc(db, 'mrpMaterials', m.id), {
            snapshotQty: Math.max(0, Number(m.onHand) || 0),
            snapshotTaQty: Math.max(0, Number(m.onHandWh33) || 0),
            snapshotUpdatedAt: todayIso,
            updatedAt: serverTimestamp(),
          });
          updatedCount++;
        }
        await batch.commit();
      }
      return updatedCount;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'mrpMaterials');
      return updatedCount;
    }
  };

  const sanitizeMRPPOPayload = (po: MRPPurchaseOrder, id: string, ownerUid: string) =>
    stripUndefined({
      id,
      ownerUid,
      orgId: 'packtec',
      poNumber: String(po.poNumber || id).trim().slice(0, 80) || id,
      kind: po.kind === 'Carton' ? 'Carton' : 'Paper',
      origin: po.origin === 'Foreign' ? 'Foreign' : 'Local',
      supplier: po.supplier ? String(po.supplier).slice(0, 150) : undefined,
      materialId: po.materialId ? String(po.materialId).slice(0, 128) : undefined,
      sku: po.sku ? String(po.sku).slice(0, 80) : undefined,
      description: po.description ? String(po.description).slice(0, 300) : undefined,
      gsm: nonNegFinite(po.gsm),
      widthCm: nonNegFinite(po.widthCm),
      color: po.color ? String(po.color).slice(0, 40) : undefined,
      quality: po.quality === 'Virgin' || po.quality === 'Recycled' ? po.quality : undefined,
      paperSubType: po.paperSubType ? String(po.paperSubType).slice(0, 60) : undefined,
      tempAllowance: po.tempAllowance !== undefined ? Boolean(po.tempAllowance) : undefined,
      dimensions: po.dimensions ? String(po.dimensions).slice(0, 80) : undefined,
      quantity: Math.max(0, Number(po.quantity) || 0),
      receivedQuantity: nonNegFinite(po.receivedQuantity),
      unit: po.unit === 'pcs' ? 'pcs' : 'kg',
      expectedDate: String(po.expectedDate || new Date().toISOString().split('T')[0]).slice(0, 40),
      status:
        po.status === 'Partial' || po.status === 'Received' || po.status === 'Cancelled'
          ? po.status
          : 'Open',
      notes: po.notes ? String(po.notes).slice(0, 500) : undefined,
      createdBy: po.createdBy ? String(po.createdBy).slice(0, 120) : undefined,
    });

  const createMRPPO = async (po: MRPPurchaseOrder) => {
    const uid = requireUid();
    const id = sanitizeId(po.id, 'PO');
    const clean = sanitizeMRPPOPayload(po, id, uid);
    try {
      await setDoc(doc(db, 'mrpPurchaseOrders', id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `mrpPurchaseOrders/${id}`);
    }
  };

  const updateMRPPO = async (po: MRPPurchaseOrder) => {
    const uid = requireUid();
    const id = sanitizeId(po.id, 'PO');
    const existing = mrpPurchaseOrders.find((p) => p.id === id);
    const clean = sanitizeMRPPOPayload(po, id, existing?.ownerUid || po.ownerUid || uid);
    const updatePayload = { ...clean };
    delete updatePayload.id;
    delete updatePayload.ownerUid;
    delete updatePayload.createdBy;
    try {
      await updateDoc(doc(db, 'mrpPurchaseOrders', id), {
        ...updatePayload,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `mrpPurchaseOrders/${id}`);
    }
  };

  const deleteMRPPO = async (poId: string) => {
    requireUid();
    const id = sanitizeId(poId, 'PO');
    try {
      await deleteDoc(doc(db, 'mrpPurchaseOrders', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `mrpPurchaseOrders/${id}`);
    }
  };

  const upsertMRPUploadLog = async (log: MRPUploadLog) => {
    const uid = requireUid();
    const id = sanitizeId(log.id, 'UPL');
    const existing = mrpUploadLogs.find((l) => l.id === id);
    const clean = stripUndefined({
      id,
      ownerUid: existing?.ownerUid || uid,
      orgId: 'packtec',
      warehouseCode:
        log.warehouseCode === '11' ||
        log.warehouseCode === '12' ||
        log.warehouseCode === '33' ||
        log.warehouseCode === 'mixed'
          ? log.warehouseCode
          : '11',
      warehouseName: String(log.warehouseName || 'Warehouse').slice(0, 150),
      sheetDate: String(log.sheetDate || '').slice(0, 40),
      fileName: String(log.fileName || 'sheet.xlsx').slice(0, 200),
      itemCount: Math.max(0, Number(log.itemCount) || 0),
      totalQty: Math.max(0, Number(log.totalQty) || 0),
      uploadedBy: String(log.uploadedBy || 'ERP User').slice(0, 120),
      uploadedAtDisplay: String(log.uploadedAtDisplay || '').slice(0, 60),
    });

    try {
      if (existing) {
        const updatePayload = { ...clean };
        delete updatePayload.id;
        delete updatePayload.ownerUid;
        await updateDoc(doc(db, 'mrpUploadLogs', id), {
          ...updatePayload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'mrpUploadLogs', id), {
          ...clean,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `mrpUploadLogs/${id}`);
    }
  };

  const clearAllData = async () => {
    requireUid();
    try {
      const refsToDelete = [
        ...csOrders.map((o) => doc(db, 'csOrders', o.id)),
        ...planningJobs.map((j) => doc(db, 'planningJobs', j.id)),
        ...warehouseStock.map((s) => doc(db, 'warehouseStock', s.id)),
        ...warehouseReels.map((r) => doc(db, 'warehouseReels', r.id)),
        ...finishedGoods.map((p) => doc(db, 'finishedGoods', p.id)),
        ...warehouseConsumables.map((c) => doc(db, 'warehouseConsumables', c.id)),
        ...exportContainers.map((e) => doc(db, 'exportContainers', e.id)),
        ...containerPlans.map((p) => doc(db, 'containerPlans', p.id)),
        ...scheduleShiftLogs.map((l) => doc(db, 'scheduleShiftLogs', l.id)),
        ...csRequests.map((r) => doc(db, 'csRequests', r.id)),
        ...mrpMaterials.map((m) => doc(db, 'mrpMaterials', m.id)),
        ...mrpPurchaseOrders.map((p) => doc(db, 'mrpPurchaseOrders', p.id)),
        ...mrpUploadLogs.map((l) => doc(db, 'mrpUploadLogs', l.id)),
      ];
      const CHUNK_SIZE = 400;
      for (let i = 0; i < refsToDelete.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        refsToDelete.slice(i, i + CHUNK_SIZE).forEach((ref) => batch.delete(ref));
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'erp_collections');
    }
  };

  const allMachineDefinitions = useMemo<MachineDefinition[]>(() => {
    const customByName = new Map(
      customMachines.map((cm) => [cm.name.toLowerCase(), cm])
    );
    const merged: MachineDefinition[] = MACHINE_DEFINITIONS.map((def) => {
      const override = customByName.get(def.name.toLowerCase());
      if (!override) return def;
      return {
        ...def,
        type: override.type || def.type,
        category: override.category || def.category,
        dailyCapacityPcs: override.dailyCapacityPcs || def.dailyCapacityPcs,
        capacityLabel: override.capacityLabel || formatCapacityLabel(override.dailyCapacityPcs || def.dailyCapacityPcs),
        speedPcsHour: override.speedPcsHour ?? def.speedPcsHour,
        speedMpm: override.speedMpm ?? def.speedMpm,
        minBagWidth: override.minBagWidth ?? def.minBagWidth,
        maxBagWidth: override.maxBagWidth ?? def.maxBagWidth,
        minGusset: override.minGusset ?? def.minGusset,
        maxGusset: override.maxGusset ?? def.maxGusset,
        minLength: override.minLength ?? def.minLength,
        maxLength: override.maxLength ?? def.maxLength,
        minGsm: override.minGsm ?? def.minGsm,
        maxGsm: override.maxGsm ?? def.maxGsm,
        maxColors: override.maxColors ?? def.maxColors,
        onlinePrint: override.onlinePrint ?? def.onlinePrint,
        notes: override.notes ?? def.notes,
        isCustom: true,
      };
    });
    const existingNames = new Set(merged.map((m) => m.name.toLowerCase()));
    for (const cm of customMachines) {
      if (!existingNames.has(cm.name.toLowerCase())) {
        merged.push({
          id: cm.id,
          name: cm.name,
          type: cm.type,
          category: cm.category || (cm.type === 'Printing' ? 'Printing' : 'Converting'),
          dailyCapacityPcs: cm.dailyCapacityPcs,
          capacityLabel: cm.capacityLabel || formatCapacityLabel(cm.dailyCapacityPcs),
          speedPcsHour: cm.speedPcsHour || 7500,
          speedMpm: cm.speedMpm,
          minBagWidth: cm.minBagWidth,
          maxBagWidth: cm.maxBagWidth || 35,
          minGusset: cm.minGusset,
          maxGusset: cm.maxGusset,
          minLength: cm.minLength,
          maxLength: cm.maxLength,
          minGsm: cm.minGsm,
          maxGsm: cm.maxGsm,
          maxColors: cm.maxColors,
          onlinePrint: cm.onlinePrint,
          notes: cm.notes,
          isCustom: true,
        });
        existingNames.add(cm.name.toLowerCase());
      }
    }
    return merged;
  }, [customMachines]);

  // --- Real-time Derived Analytics (100% live from Firestore, 0 fake numbers) ---
  const derived = useMemo(() => {
    const csMap = new Map(csOrders.map((c) => [c.id, c]));
    const activeJobs = planningJobs.filter((j) => !csMap.get(j.id)?.isCancelled);
    const orders: Order[] = activeJobs.map((j) => mapJobToOrder(j, csMap.get(j.id)));

    const openOrdersList = orders.filter((o) => o.status !== 'Completed');
    const today = new Date();
    const in7Days = new Date(today.getTime() + 7 * 86400000).toISOString().split('T')[0];

    const totalPcsNum = openOrdersList.reduce((sum, o) => sum + o.orderQty, 0);
    const totalTonsNum = openOrdersList.reduce((sum, o) => sum + o.totalWeightTon, 0);

    const overviewKpis = {
      openOrders: openOrdersList.length,
      salesOrdersCount: csOrders.filter((c) => !c.isCancelled).length || openOrdersList.length,
      dueIn7Days: openOrdersList.filter((o) => o.deadline <= in7Days).length,
      lateDeliveries: openOrdersList.filter((o) => o.isLate).length,
      riskOfDelay: openOrdersList.filter((o) => o.isRisk).length,
      productionPhases: {
        printing: openOrdersList.filter((o) => o.phase === 'Printing').length,
        converting: openOrdersList.filter((o) => o.phase === 'Converting').length,
        waiting: openOrdersList.filter((o) => o.phase === 'Waiting').length,
      },
      totalPcs: formatCompact(totalPcsNum),
      totalWeightTon: formatCompact(totalTonsNum),
    };

    const printedList = openOrdersList.filter((o) => o.isPrinted);
    const plainList = openOrdersList.filter((o) => !o.isPrinted);
    const printedTon = printedList.reduce((s, o) => s + o.totalWeightTon, 0);
    const plainTon = plainList.reduce((s, o) => s + o.totalWeightTon, 0);
    const totalCount = openOrdersList.length || 1;

    const breakdownFor = (list: Order[]) => ({
      flat: {
        orders: list.filter((o) => o.handleType === 'Flat').length,
        ton: Number(list.filter((o) => o.handleType === 'Flat').reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)),
      },
      twist: {
        orders: list.filter((o) => o.handleType === 'Twist').length,
        ton: Number(list.filter((o) => o.handleType === 'Twist').reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)),
      },
      thermal: {
        orders: list.filter((o) => o.handleType === 'Thermal').length,
        ton: Number(list.filter((o) => o.handleType === 'Thermal').reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)),
      },
      sos: {
        orders: list.filter((o) => o.handleType === 'SOS' || o.handleType === 'Without').length,
        ton: Number(list.filter((o) => o.handleType === 'SOS' || o.handleType === 'Without').reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)),
      },
    });

    const salesKpis = {
      activeOrders: openOrdersList.length,
      printedJobs: {
        count: printedList.length,
        weightTon: formatCompact(printedTon),
        percent: openOrdersList.length ? Math.round((printedList.length / totalCount) * 100) : 0,
        breakdown: breakdownFor(printedList),
      },
      plainJobs: {
        count: plainList.length,
        weightTon: formatCompact(plainTon),
        percent: openOrdersList.length ? Math.round((plainList.length / totalCount) * 100) : 0,
        breakdown: breakdownFor(plainList),
      },
    };

    const bagTypeMap = new Map<string, { pcs: number; tons: number; count: number }>();
    for (const o of openOrdersList) {
      const prev = bagTypeMap.get(o.bagType) || { pcs: 0, tons: 0, count: 0 };
      prev.pcs += o.orderQty;
      prev.tons += o.totalWeightTon;
      prev.count += 1;
      bagTypeMap.set(o.bagType, prev);
    }
    const bagTypeAnalysis = Array.from(bagTypeMap.entries()).map(([bagType, v]) => ({
      bagType,
      totalPcs: formatCompact(v.pcs),
      totalWeight: `${v.tons.toFixed(1)} t`,
      count: v.count,
    }));

    const custMap = new Map<string, { pcs: number; tons: number; cbm: number; count: number; ready: number; waitMat: number; waitCtn: number; noMrp: number }>();
    for (const o of openOrdersList) {
      const prev = custMap.get(o.customer) || { pcs: 0, tons: 0, cbm: 0, count: 0, ready: 0, waitMat: 0, waitCtn: 0, noMrp: 0 };
      prev.pcs += o.orderQty;
      prev.tons += o.totalWeightTon;
      prev.cbm += o.cbm;
      prev.count += 1;
      if (o.status === 'Ready to Run' || o.status === 'In Plan' || o.status === 'In Production') prev.ready += 1;
      if (o.status === 'Waiting Materials') prev.waitMat += 1;
      if (o.status === 'Waiting Cartons') prev.waitCtn += 1;
      if (o.status === 'MRP Not Approved') prev.noMrp += 1;
      custMap.set(o.customer, prev);
    }

    const customerVolume = Array.from(custMap.entries())
      .map(([name, v]) => ({
        name,
        pcs: formatCompact(v.pcs),
        weight: `${v.tons.toFixed(1)} Tons`,
        rawWeight: Number(v.tons.toFixed(1)),
      }))
      .sort((a, b) => b.rawWeight - a.rawWeight);

    const customerSalesSummary = Array.from(custMap.entries())
      .map(([customer, v]) => ({
        customer,
        totalOrders: v.count,
        readyToRun: v.ready,
        waitingMaterials: v.waitMat,
        waitingCartons: v.waitCtn,
        mrpNotApproved: v.noMrp,
      }))
      .sort((a, b) => b.totalOrders - a.totalOrders);

    const backlogSummaryItems = Array.from(custMap.entries())
      .map(([customer, v]) => ({
        customer,
        ordersCount: v.count,
        pcs: v.pcs,
        tons: Number(v.tons.toFixed(1)),
        cbm: Number(v.cbm.toFixed(1)),
      }))
      .sort((a, b) => b.pcs - a.pcs);

    const repMap = new Map<string, { orders: number; tons: number }>();
    for (const o of openOrdersList) {
      const prev = repMap.get(o.salesRep) || { orders: 0, tons: 0 };
      prev.orders += 1;
      prev.tons += o.totalWeightTon;
      repMap.set(o.salesRep, prev);
    }
    const salesRepOrders = Array.from(repMap.entries())
      .map(([name, v]) => ({
        name,
        orders: v.orders,
        ton: Number(v.tons.toFixed(2)),
        rawTons: Number(v.tons.toFixed(2)),
      }))
      .sort((a, b) => b.rawTons - a.rawTons);

    // Machines utilization dynamically derived from real jobs (Converting fleet for ERP Dashboard)
    const machines: Machine[] = allMachineDefinitions
      .filter((def) => def.category !== 'Printing')
      .map((def) => {
        const machineJobs = openOrdersList.filter((o) =>
          matchesMachineName(o.machine, def.name)
        );
        const loadedPcsNum = machineJobs.reduce((s, o) => s + o.remainingQty, 0);
        const loadedWeight = machineJobs.reduce((s, o) => s + o.remainingWeightTon, 0);
        const uniqueSizes = new Set(machineJobs.map((o) => o.productDescription)).size;
        const pct = def.dailyCapacityPcs > 0
          ? Math.min(200, Math.round((loadedPcsNum / def.dailyCapacityPcs) * 100))
          : 0;
        const stDays = def.dailyCapacityPcs > 0 ? Math.ceil(loadedPcsNum / def.dailyCapacityPcs) : 0;

        return {
          id: def.id,
          name: def.name,
          type: def.type,
          ordersCount: machineJobs.length,
          pcs: `${formatCompact(loadedPcsNum)} Pcs`,
          weight: `${loadedWeight.toFixed(1)}t`,
          stDays,
          actDays: stDays,
          uniqueSizes,
          capacityUtilization: pct,
          loadedPcs: formatCompact(loadedPcsNum),
          capacityPcs: def.capacityLabel,
        };
      });

    const capacityItems = machines.map((m) => ({
      name: m.name,
      type: normalizeMachineCategory(m.type),
      loadedPct: m.capacityUtilization,
      loadedLabel: `${m.loadedPcs} | ${m.capacityUtilization}%`,
      availableLabel: m.capacityUtilization < 100 ? `${m.capacityPcs} | ${Math.max(0, 100 - m.capacityUtilization)}%` : '',
      totalCap: m.capacityPcs,
    }));

    const readyOrders = openOrdersList.filter((o) => o.status === 'Ready to Run' || o.status === 'In Plan' || o.status === 'In Production');
    const notAppOrders = openOrdersList.filter((o) => o.status === 'MRP Not Approved');
    const waitMatOrders = openOrdersList.filter((o) => o.status === 'Waiting Materials');
    const waitCtnOrders = openOrdersList.filter((o) => o.status === 'Waiting Cartons');

    const matBreakdown = (list: Order[]) => ({
      flat: { ord: list.filter((o) => o.handleType === 'Flat').length, ton: Number(list.filter((o) => o.handleType === 'Flat').reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)) },
      twist: { ord: list.filter((o) => o.handleType === 'Twist').length, ton: Number(list.filter((o) => o.handleType === 'Twist').reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)) },
      thermal: { ord: list.filter((o) => o.handleType === 'Thermal').length, ton: Number(list.filter((o) => o.handleType === 'Thermal').reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)) },
      sos: { ord: list.filter((o) => o.handleType === 'SOS' || o.handleType === 'Without').length, ton: Number(list.filter((o) => o.handleType === 'SOS' || o.handleType === 'Without').reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)) },
    });

    const whiteTons = openOrdersList.filter((o) => o.paperColor === 'White').reduce((s, o) => s + o.totalWeightTon, 0);
    const brownTons = openOrdersList.filter((o) => o.paperColor === 'Brown').reduce((s, o) => s + o.totalWeightTon, 0);
    const wtkTons = openOrdersList.filter((o) => o.paperColor === 'Wtk').reduce((s, o) => s + o.totalWeightTon, 0);
    const totalPaperTons = whiteTons + brownTons + wtkTons || 1;

    const gsmMap = new Map<string, { color: string; gsm: number; tons: number }>();
    for (const o of openOrdersList) {
      const key = `${o.paperColor}-${o.gsm}`;
      const prev = gsmMap.get(key) || { color: o.paperColor, gsm: o.gsm, tons: 0 };
      prev.tons += o.totalWeightTon;
      gsmMap.set(key, prev);
    }

    const requiredMaterialsSummary = {
      totalBacklog: openOrdersList.length,
      totalWeightTon: formatCompact(totalTonsNum),
      ready: {
        count: readyOrders.length,
        weightTon: Number(readyOrders.reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)),
        breakdown: matBreakdown(readyOrders),
      },
      notApproved: {
        count: notAppOrders.length,
        weightTon: Number(notAppOrders.reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)),
        breakdown: matBreakdown(notAppOrders),
      },
      waitingMaterials: {
        count: waitMatOrders.length,
        weightTon: Number(waitMatOrders.reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)),
        breakdown: matBreakdown(waitMatOrders),
      },
      waitingCarton: {
        count: waitCtnOrders.length,
        weightTon: Number(waitCtnOrders.reduce((s, o) => s + o.totalWeightTon, 0).toFixed(1)),
        breakdown: matBreakdown(waitCtnOrders),
      },
      byBagType: matBreakdown(openOrdersList),
      paperColors: [
        { name: 'White', tons: Number(whiteTons.toFixed(1)), percentage: openOrdersList.length ? Math.round((whiteTons / totalPaperTons) * 100) : 0, color: '#2563EB' },
        { name: 'Brown', tons: Number(brownTons.toFixed(1)), percentage: openOrdersList.length ? Math.round((brownTons / totalPaperTons) * 100) : 0, color: '#F59E0B' },
        { name: 'Wtk', tons: Number(wtkTons.toFixed(1)), percentage: openOrdersList.length ? Math.round((wtkTons / totalPaperTons) * 100) : 0, color: '#10B981' },
      ],
      paperDetails: Array.from(gsmMap.values()).map((g) => ({
        color: g.color,
        gsm: g.gsm,
        weight: `${g.tons.toFixed(1)} t`,
      })),
    };

    const completedOrders = orders
      .filter((o) => o.status === 'Completed')
      .map((o) => ({
        customer: o.customer,
        orderNumber: o.id,
        poPi: o.poPi,
        productDescription: o.productDescription,
        orderQty: formatCompact(o.orderQty),
        totalProduced: formatCompact(o.producedQty),
        remainingQty: formatCompact(o.remainingQty),
        totalWeightTon: o.totalWeightTon,
        deadline: o.deadline,
      }));

    const expectedDeliveries = openOrdersList
      .slice()
      .sort((a, b) => a.deadline.localeCompare(b.deadline))
      .slice(0, 15)
      .map((o) => ({
        customer: o.customer,
        order: o.id,
        product: o.productDescription,
        qty: formatCompact(o.orderQty),
        date: o.deadline,
      }));

    return {
      orders,
      machines,
      overviewKpis,
      salesKpis,
      bagTypeAnalysis,
      customerVolume,
      salesRepOrders,
      customerSalesSummary,
      backlogSummaryItems,
      requiredMaterialsSummary,
      completedOrders,
      capacityItems,
      expectedDeliveries,
    };
  }, [csOrders, planningJobs, allMachineDefinitions]);

  return (
    <ErpDataContext.Provider
      value={{
        isLoading,
        csOrders,
        planningJobs,
        warehouseStock,
        warehouseReels,
        finishedGoods,
        warehouseConsumables,
        exportContainers,
        containerPlans,
        teamMembers,
        customMachines,
        allMachineDefinitions,
        planningConfig,
        scheduleShiftLogs,
        csRequests,
        mrpMaterials,
        mrpPurchaseOrders,
        mrpUploadLogs,
        ...derived,
        createCSOrder,
        updateCSOrder,
        deleteCSOrder,
        createPlanningJob,
        updatePlanningJob,
        bulkUpdatePlanningJobs,
        createStockItem,
        updateStockItem,
        createReel,
        updateReel,
        createFinishedPallet,
        updateFinishedPallet,
        createConsumable,
        updateConsumable,
        createExportContainer,
        updateExportContainer,
        deleteExportContainer,
        saveContainerPlan,
        createTeamMember,
        updateTeamMember,
        deleteTeamMember,
        createCustomMachine,
        upsertMachineSpecs,
        deleteCustomMachine,
        savePlanningConfig,
        addScheduleShiftLogs,
        toggleShiftLogWatchlist,
        createCSRequest,
        updateCSRequest,
        deleteCSRequest,
        upsertMRPMaterial,
        bulkUpsertMRPMaterials,
        deleteMRPMaterial,
        initMRPSnapshots,
        createMRPPO,
        updateMRPPO,
        deleteMRPPO,
        upsertMRPUploadLog,
        clearAllData,
      }}
    >
      {children}
    </ErpDataContext.Provider>
  );
};

export function useErpData(): ErpDataContextValue {
  const ctx = useContext(ErpDataContext);
  if (!ctx) {
    throw new Error('useErpData must be used inside ErpDataProvider');
  }
  return ctx;
}
