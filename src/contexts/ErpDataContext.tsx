import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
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
  ExportContainer,
  HandleType,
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
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      out[k] = v.map((item) =>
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
  clearAllData: () => Promise<void>;
}

const ErpDataContext = createContext<ErpDataContextValue | null>(null);

function formatCompact(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(Math.round(num));
}

export const ErpDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { firebaseUser, isAuthReady } = useAuth();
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

  const isBootstrapAdmin = Boolean(
    firebaseUser?.emailVerified &&
      firebaseUser?.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  );

  useEffect(() => {
    if (!isAuthReady) return;
    if (!firebaseUser || !firebaseUser.emailVerified) {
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
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const uid = firebaseUser.uid;

    const buildQuery = (colName: string) => {
      const colRef = collection(db, colName);
      return isBootstrapAdmin ? colRef : query(colRef, where('ownerUid', '==', uid));
    };

    const unsubscribers: Array<() => void> = [];

    const subscribeCollection = <T,>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      const unsub = onSnapshot(
        buildQuery(colName),
        (snapshot) => {
          const rows = snapshot.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
          setter(rows);
          setIsLoading(false);
        },
        (error) => {
          setIsLoading(false);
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
    subscribeCollection<TeamMember>('teamMembers', setTeamMembers);
    subscribeCollection<CustomMachineRecord>('customMachines', setCustomMachines);
    subscribeCollection<PlanningConfig>('planningConfig', setPlanningConfigDocs);
    subscribeCollection<ScheduleShiftLog>('scheduleShiftLogs', setScheduleShiftLogs);

    return () => {
      unsubscribers.forEach((u) => u());
    };
  }, [firebaseUser, isAuthReady, isBootstrapAdmin]);

  const requireUid = () => {
    if (!firebaseUser) throw new Error('You must be signed in to perform this action.');
    return firebaseUser.uid;
  };

  // --- CRUD Mutations ---
  const createCSOrder = async (order: CSOrder) => {
    const uid = requireUid();
    const id = sanitizeId(order.id, 'ORD');
    const cleanOrder = stripUndefined({
      ...order,
      id,
      ownerUid: uid,
      csRevised: Boolean(order.csRevised),
      artwork: Boolean(order.artwork),
      mrp: Boolean(order.mrp),
      designStatus: order.designStatus || 'New Awaiting',
      date: order.date || new Date().toISOString().split('T')[0],
      client: order.client || order.clientName || 'Client',
      preparedBy: order.preparedBy || firebaseUser?.displayName || 'CS',
      brand: order.brand || order.brandName || order.client || 'Brand',
      bagDescription: order.bagDescription || `${order.handType || 'Twist'},Bag,${order.brand || order.client}`,
    });

    const deliveryDate = order.deliveryDate || new Date(Date.now() + 14 * 86400000).toISOString().split('T')[0];
    const qtyBags = Number(order.bagsQuantity || order.orderQty || 0);
    const bagsPerPack = Number(order.bagsPerPack) || 500;
    const cartonsNeeded = Math.ceil(qtyBags / Math.max(1, bagsPerPack));
    const bagTypeNorm = (order.jobType?.includes('Flour')
      ? 'Flour'
      : order.jobType?.includes('SOS')
      ? 'Sos'
      : order.jobType?.includes('Thermal')
      ? 'Thermal'
      : order.jobType?.includes('V-Bottom')
      ? 'V bottom'
      : 'Bag') as BagType;

    const cleanJob = stripUndefined({
      id,
      ownerUid: uid,
      poNumber: order.po || order.pi || `PO-${id}`,
      customer: cleanOrder.client,
      bagDescription: cleanOrder.bagDescription,
      qtyBags,
      onHand: 0,
      producedQty: 0,
      scrapQty: 0,
      progressPercent: 0,
      jobOrderDate: new Date().toISOString().split('T')[0],
      deliveryType: (order.deliveryType as 'Direct' | 'Scheduled' | 'Export') || 'Scheduled',
      deliveryDate,
      deadline: deliveryDate,
      cylinder: String(order.cylinder || (Number(order.length) || 28) + (Number(order.sealing) || 2)),
      bagType: bagTypeNorm,
      handColor: order.handColor || 'White',
      mrpPaperReady: Boolean(order.mrp),
      mrpCartonReady: Boolean(order.mrp),
      machine: 'Twist1',
      convertingMachine: 'Twist1',
      status: 'Unscheduled',
      productionStatus: 'Not Started',
      printStatus: order.internalPrint === 'No' ? 'OUT' : 'In House',
      isExternalPrinting: order.internalPrint === 'No',
      cartonWidth: Number(order.cartonWidth) || 40,
      cartonLength: Number(order.cartonLength) || 50,
      cartonHeight: Number(order.cartonHeight) || 35,
      cartonTolerance: Number(order.cartonTolerance) || 1.5,
      cartonsNeeded,
      cartonsReserved: 0,
      cartonStockAvailable: 0,
      paperStockAvailable: 0,
      paperStockReserved: 0,
      materialReservationStatus: 'Not Reserved',
      isHighRisk: false,
    });

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'csOrders', id), {
        ...cleanOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'planningJobs', id), {
        ...cleanJob,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `csOrders/${id}`);
    }
  };

  const updateCSOrder = async (order: CSOrder) => {
    requireUid();
    const id = sanitizeId(order.id, 'ORD');
    const clean = stripUndefined(order);
    delete clean.id;
    delete clean.ownerUid;
    delete clean.createdAt;
    try {
      await updateDoc(doc(db, 'csOrders', id), {
        ...clean,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `csOrders/${id}`);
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

  const createPlanningJob = async (job: PlanningJob) => {
    const uid = requireUid();
    const id = sanitizeId(job.id, 'JOB');
    const clean = stripUndefined({
      ...job,
      id,
      ownerUid: uid,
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
    const clean = stripUndefined(job);
    delete clean.id;
    delete clean.ownerUid;
    delete clean.createdAt;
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
    try {
      const batch = writeBatch(db);
      for (const job of updatedJobs) {
        const id = sanitizeId(job.id, 'JOB');
        const clean = stripUndefined(job);
        delete clean.id;
        delete clean.ownerUid;
        delete clean.createdAt;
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
    const clean = stripUndefined({ ...item, id, ownerUid: uid });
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
    const clean = stripUndefined(item);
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
    const clean = stripUndefined({ ...reel, id, ownerUid: uid });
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
    const clean = stripUndefined(reel);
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
    const clean = stripUndefined({ ...pallet, id, ownerUid: uid });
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
    const clean = stripUndefined(pallet);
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
    const clean = stripUndefined({ ...item, id, ownerUid: uid });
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
    const clean = stripUndefined(item);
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
    const clean = stripUndefined({ ...container, id, ownerUid: uid });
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
    const clean = stripUndefined(container);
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
    const clean = stripUndefined({ ...plan, id, ownerUid: uid });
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
    const clean = stripUndefined({ ...member, id, ownerUid: uid });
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
    const clean = stripUndefined(member);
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

  const clearAllData = async () => {
    requireUid();
    try {
      const batch = writeBatch(db);
      csOrders.forEach((o) => batch.delete(doc(db, 'csOrders', o.id)));
      planningJobs.forEach((j) => batch.delete(doc(db, 'planningJobs', j.id)));
      warehouseStock.forEach((s) => batch.delete(doc(db, 'warehouseStock', s.id)));
      warehouseReels.forEach((r) => batch.delete(doc(db, 'warehouseReels', r.id)));
      finishedGoods.forEach((p) => batch.delete(doc(db, 'finishedGoods', p.id)));
      warehouseConsumables.forEach((c) => batch.delete(doc(db, 'warehouseConsumables', c.id)));
      exportContainers.forEach((e) => batch.delete(doc(db, 'exportContainers', e.id)));
      containerPlans.forEach((p) => batch.delete(doc(db, 'containerPlans', p.id)));
      scheduleShiftLogs.forEach((l) => batch.delete(doc(db, 'scheduleShiftLogs', l.id)));
      await batch.commit();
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
    const orders: Order[] = planningJobs.map((j) => mapJobToOrder(j, csMap.get(j.id)));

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
