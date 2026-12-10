export type BagType = 'Bag' | 'Flour' | 'Sos' | 'V bottom' | 'Envelope' | 'Thermal' | 'Sheet' | 'P.bag';
export type Bag3DBagType = BagType;

export type HandleType = 'Flat' | 'Twist' | 'Thermal' | 'SOS' | 'Without';
export type Bag3DHandleType = HandleType;
export type Bag3DPaperSubstrate = 'KraftBrown' | 'WhiteKraft' | 'WhiteCoated' | 'WtkKraft';

export type OrderStatus = 
  | 'In Plan' 
  | 'Not In Plan' 
  | 'In Production' 
  | 'Completed' 
  | 'Ready to Run' 
  | 'Waiting Materials' 
  | 'Waiting Cartons' 
  | 'MRP Not Approved';

export type ProductionPhase = 'Printing' | 'Converting' | 'Waiting' | 'Completed';

export interface Order {
  id: string; // e.g. "EX261926" or "757"
  customer: string; // e.g. "Eco solution for packing" or "Bags ie" or "شركة مصر للطيران للخدمات الطبية"
  productDescription: string; // e.g. "Twist,Bag,FRESH CUTS,26*12*31"
  bagType: BagType;
  handleType: HandleType;
  isPrinted: boolean;
  orderQty: number; // e.g. 50000
  producedQty: number; // e.g. 0
  remainingQty: number; // e.g. 50000
  totalWeightTon: number; // e.g. 1.8
  remainingWeightTon: number;
  cbm: number; // e.g. 12.4
  orderDate: string; // e.g. "2026-10-27"
  expectedDelivery: string; // e.g. "2026-11-15"
  deadline: string; // e.g. "2026-11-20"
  isLate: boolean;
  isRisk: boolean;
  poPi: string; // e.g. "PI: EX562" or "PO: 3 · PI: 124"
  erpId?: string; // e.g. "121204521"
  status: OrderStatus;
  phase: ProductionPhase;
  machine?: string; // e.g. "Twist5", "Flour5"
  salesRep: string; // e.g. "Hassan Maher", "Ahmed Naguib"
  paperColor: 'White' | 'Brown' | 'Wtk';
  gsm: number; // e.g. 50, 60, 95
  paperWidth: number; // e.g. 101, 79
  boundel: number; // e.g. 1
  adjustedPaperWidth: number; // e.g. 101
  inStockPallets?: number;
  allocatedPallets?: number;
}

export interface Machine {
  id: string;
  name: string; // e.g. "Twist5"
  type: 'Twist' | 'Flat' | 'Thermal' | 'SOS' | 'Flour' | 'Vbottom' | 'Banana' | 'Printing';
  ordersCount: number;
  pcs: string; // e.g. "2.7m Pcs"
  weight: string; // e.g. "132t"
  stDays: number; // Standard Days
  actDays: number; // Actual Days
  uniqueSizes: number;
  capacityUtilization: number; // Percentage 0 - 100+
  loadedPcs: string;
  capacityPcs: string;
}

export interface ExportContainer {
  id: string; // e.g. "ALO-26-001"
  customer: string; // e.g. "ALONYAL LTD"
  portDescription?: string; // e.g. "Felixstowe Port"
  size: '40ft Hi' | '20ft Std' | '40ft Std';
  packingType?: 'Stuffing (Loose)' | 'Palletized';
  maxPallets: number; // e.g. 21
  currentPallets: number; // e.g. 0.0 or 14
  status: 'Palletized' | 'Active' | 'Shipped';
  expectedShipDate?: string;
  shippedDate?: string;
  assignedOrders: Array<{
    orderId: string;
    customer: string;
    description: string;
    pallets: number;
    pcs: number;
    salesRep?: string;
  }>;
}

export type PlanningRoleType =
  | 'Viewer'
  | 'Sales Rep'
  | 'Sales Manager'
  | 'Manager'
  | 'Plant Planner'
  | 'Admin';

export type CSRoleType =
  | 'None (Planning Only)'
  | 'Viewer'
  | 'ArtWork'
  | 'CS Agent'
  | 'Manager'
  | 'Admin';

export interface OrderAuditEntry {
  id: string;
  timestamp: string;
  isoTimestamp?: string;
  date?: string;
  time?: string;
  user: string;
  userEmail?: string;
  userRole?: string;
  actionType?: 'create' | 'edit';
  eventGroupId?: string;
  field: string;
  oldValue: string;
  newValue: string;
}

export interface User {
  uid?: string;
  name: string;
  username?: string;
  email: string;
  role: string;
  planningRole?: PlanningRoleType;
  csRole?: CSRoleType;
  warehouseRole?: import('./warehouse').WarehouseRoleType;
  warehousePermissions?: import('./warehouse').WarehousePermissionKey[];
  qualityRole?: import('./quality').QualityRoleType;
  qualityPermissions?: import('./quality').QualityPermissionKey[];
  department?: string;
  status?: 'Active' | 'Inactive';
  initials: string;
}

export * from './warehouse';
export * from './quality';

export type TabType = 
  | 'overview' 
  | 'sales' 
  | 'backlog' 
  | 'production' 
  | 'machines' 
  | 'materials' 
  | 'completed' 
  | 'yard' 
  | 'capacity';

export type ApprovalStatus = 'Pending' | 'Approved' | 'Rejected';

export type ApprovalDepartmentKey = 'cs' | 'artwork' | 'plate' | 'mrp';

export interface DepartmentApprovalRecord {
  department: ApprovalDepartmentKey;
  status: ApprovalStatus;
  required?: boolean;
  approvedBy?: string;
  approvedByEmail?: string;
  approvedAt?: string;
  rejectedBy?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  comment?: string;
  specHash?: string;
  invalidatedAt?: string;
  invalidatedReason?: string;
}

export interface ApprovalHistoryEntry {
  id: string;
  department: ApprovalDepartmentKey | 'transfer';
  action: 'Approved' | 'Rejected' | 'Invalidated' | 'Transferred' | 'Reset';
  actorName: string;
  actorEmail?: string;
  actorRole?: string;
  timestamp: string;
  reason?: string;
  comment?: string;
}

export interface OrderSpecHashes {
  cs?: string;
  artwork?: string;
  plate?: string;
  mrp?: string;
}

export type ArtworkSlotType = 'main' | 'additional' | 'label' | 'carton' | 'plate_proof';

export interface ArtworkFileAsset {
  id: string;
  slot?: ArtworkSlotType;
  slotType?: ArtworkSlotType;
  fileName: string;
  mimeType: string;
  fileSizeBytes?: number;
  sizeBytes?: number;
  storagePath: string;
  downloadUrl: string;
  previewImageUrl?: string;
  previewUrl?: string;
  previewDataUrl?: string;
  previewStoragePath?: string;
  sanitizedSvg?: boolean;
  pageCount?: number;
  widthPx?: number;
  heightPx?: number;
  uploadedBy: string;
  uploadedByUid?: string;
  uploadedAt: string;
  versionNumber: number;
}

export interface ArtworkVersionRecord {
  id: string;
  orgId?: string;
  jobOrderNumber: string;
  salesOrderId?: string;
  csOrderId: string;
  versionNumber: number;
  slot?: ArtworkSlotType;
  files?: ArtworkFileAsset[];
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  storagePath?: string;
  downloadUrl?: string;
  previewImageUrl?: string;
  previewStoragePath?: string;
  pageCount?: number;
  status?: 'Active' | 'Superseded' | 'Approved' | 'Rejected';
  comment?: string;
  notes?: string;
  uploadedBy?: string;
  uploadedByUid?: string;
  uploadedAt?: string;
  createdBy?: string;
  createdByEmail?: string;
  createdAt?: string;
  createdAtMs?: number;
}

export type Bag3DPanelKey = 'front' | 'back' | 'leftGusset' | 'rightGusset' | 'bottom' | 'topFold';

export interface Bag3DPanelArtworkPlacement {
  panel: Bag3DPanelKey;
  assetUrl?: string;
  imageUrl?: string;
  previewDataUrl?: string;
  fileName?: string;
  mimeType?: string;
  scale: number;
  offsetX: number;
  offsetY: number;
  rotationDeg: number;
  tintColor?: string;
}

export interface Bag3DConfig {
  id: string;
  orgId?: string;
  jobOrderNumber: string;
  salesOrderId: string;
  csOrderId: string;
  planningJobId?: string;
  versionNumber: number;
  bagType: BagType;
  handleType: HandleType;
  widthCm: number;
  gussetCm: number;
  lengthCm: number;
  sealingCm?: number;
  gsm: number;
  paperColor?: 'Brown' | 'White' | 'Wtk';
  paperFinish?: string;
  paperSubstrate?: Bag3DPaperSubstrate;
  handleColor: string;
  patchColor?: string;
  thumbHole?: boolean;
  pantones?: string[];
  panels?: Partial<Record<Bag3DPanelKey, Bag3DPanelArtworkPlacement>>;
  panelPlacements?: Partial<Record<Bag3DPanelKey, Bag3DPanelArtworkPlacement>>;
  approved: boolean;
  approvalStatus?: ApprovalStatus;
  approvedBy?: string;
  approvedAt?: string;
  approvalComments?: string;
  notes?: string;
  snapshotDataUrl?: string;
  snapshotStorageUrl?: string;
  createdBy: string;
  createdByEmail?: string;
  createdAt: string;
  createdAtMs?: number;
}

export interface Bag3DVersionRecord extends Bag3DConfig {
  isLatest: boolean;
}

// CS System Specific Types
export interface CSOrderBomLine {
  id: string;
  category: 'Paper' | 'Patch' | 'Handle' | 'Carton' | 'Manual';
  itemName: string;
  stockId?: string;
  itemCode?: string;
  qty: number;
  unit: string;
  matchStatus: 'Matched' | 'Partial' | 'New' | 'Manual';
  notes?: string;
}

export interface CSOrder {
  id: string; // Job Order e.g. "261249", "261250", "261248"
  jobOrderNumber?: string; // Canonical globally unique Job Order number
  salesOrderId?: string;
  csOrderId?: string;
  planningJobId?: string;
  manufacturingOrderId?: string;
  date: string; // e.g. "01-11-2026"
  client: string; // e.g. "اي زد لادارة وتطوير المشروعات الدوائية"
  preparedBy: string; // e.g. "Nada Ehab" or "Sherif Khaled"
  brand: string; // e.g. "El Ezaby"
  bagDescription: string; // e.g. "Twist,Bag, El Ezaby,18*8*23"
  csRevised: boolean;
  artwork: boolean;
  mrp: boolean;
  designStatus: 'New Awaiting' | 'New Arrived' | 'Repeat Arrived' | 'Repeat Awaiting';
  isDraft?: boolean;
  isCancelled?: boolean;
  ownerUid?: string;
  orderQty?: number | '-';
  notes?: string;
  createdAt?: any;

  // 1. Order Info Fields (Screenshot 083320)
  jobType?: string; // 'Twist Bag' | 'Flat Bag' | 'Thermal Sacks' | 'SOS Sacks' | 'V-Bottom' | 'Flour Sack'
  printedOrPlain?: 'Printed' | 'Plain' | '-';
  deliveryType?: 'Direct' | 'Scheduled' | 'Export' | '-';
  deliveryDate?: string;
  pi?: string;
  po?: string;
  erpCode?: string;
  salesPerson?: string;
  csEntryDate?: string;

  // 2. Client Info Fields (Screenshot 083332)
  clientName?: string;
  clientCode?: string;
  country?: string;
  city?: string;
  location?: string;
  brandName?: string;

  // 3. Bag Specs Fields (Screenshot 083347)
  bagType?: string;
  width?: number | '-';
  gast?: number | '-'; // Gusset cm
  length?: number | '-'; // Length cm
  sealing?: number | '-'; // Sealing cm
  cylinder?: string | number; // AUTO calculated
  paperWidth?: string | number; // AUTO calculated
  paperType?: string;
  bagsQuantity?: number | '-';
  gmm2?: number | '-'; // GM/M² (GSM)
  paperColor?: string;
  paperBrand?: string;
  handType?: string;
  handColor?: string;
  patchColor?: string;
  thumbHole?: 'No' | 'Yes' | '-';

  // 4. Print & Design Fields (Screenshot 083429)
  numberOfColors?: string | number;
  fscMix?: string;
  internalPrint?: 'No' | 'Yes' | '-';
  orderStatus?: 'New Order' | 'Repeat Order' | '-' | '';
  orderStatusDetails?: string;
  repeatOrder?: string;
  newDesign?: string;
  modifiedDesign?: string;
  plate?: string;
  printingCoverage?: number | string;
  pantones?: string[]; // Pantone 1 to 8
  mainDesignFile?: string;
  additionalDesignFile?: string;
  needsDesign?: boolean;

  // 5. Packaging Details Fields (Screenshot 083417)
  packagingType?: string;
  bagsPerPack?: number | string;
  cartonDimension?: string;
  cartonWidth?: number | '-';
  cartonLength?: number | '-';
  cartonHeight?: number | '-';
  cartonTolerance?: number | '-';
  secondLevelPacking?: string;
  secondLevelBagsPerPack?: number | string;
  printCartonBoxes?: string;
  cartonBoxesPacking?: string;
  pallets?: string;
  palletDimension?: string;
  labelDimensions?: string;
  labelPosition?: string;
  labelDesignFile?: string;
  cartonDesignFile?: string;
  printStatus?: 'OUT' | 'In House' | 'Pending';
  isExternalPrinting?: boolean;
  productionStatus?: string;
  progressPercent?: number;

  // 6. Comments (Screenshot 083358)
  comment?: string;

  // 7. Approvals Fields & Required Routing
  requiresCsApproval?: boolean;
  requiresArtworkApproval?: boolean;
  requiresMrpApproval?: boolean;
  createdBy?: string;
  creatorUid?: string;
  createdByRole?: string;
  createdAtDisplay?: string;
  markAsRevised?: boolean;
  revisedBy?: string;
  reviseDate?: string;
  csApprovedAt?: string;
  csRejectedReason?: string;
  artWorkApproved?: boolean;
  artWorkApprovalDate?: string;
  artworkApprovedBy?: string;
  artworkApprovedAt?: string;
  artworkRejectedReason?: string;
  plateArrived?: boolean;
  plateArrivalDate?: string;
  plateComment?: string;
  plateApprovedBy?: string;
  plateApprovedAt?: string;
  plateRejectedReason?: string;

  // Structured Multi-Department Approvals & Manufacturing Transfer Gate
  approvals?: Record<ApprovalDepartmentKey, DepartmentApprovalRecord>;
  approvalHistory?: ApprovalHistoryEntry[];
  approvalSpecHashes?: OrderSpecHashes;
  transferredToManufacturing?: boolean;
  transferredAt?: string;
  transferredBy?: string;
  transferredByEmail?: string;
  transferLocked?: boolean;

  // Real Artwork Storage Assets & 3D Studio Integration
  artworkAssets?: ArtworkFileAsset[];
  latestArtworkVersion?: number;
  bag3dConfigId?: string;
  bag3dVersionNumber?: number;
  bag3dApproved?: boolean;
  bag3dApprovedBy?: string;
  bag3dApprovedAt?: string;
  bag3dSnapshotUrl?: string;

  // 8. MRP Fields (Status legacy + BOM)
  mrpSubTab?: 'Status (legacy)' | 'BOM' | 'Draft';
  bomStatus?: 'Draft' | 'Saved';
  bomLines?: CSOrderBomLine[];
  mrpApprovalDate?: string;
  mrpApprovedBy?: string;
  mrpApprovedAt?: string;
  mrpRejectedReason?: string;
  paperMaterialSpecs?: string;
  paperMaterialStatus?: string;
  paperAvailableDate?: string;
  paperComment?: string;
  cartonDimensionsLinked?: string;
  palletDimensionsLinked?: string;
  cartonBoxStatus?: string;
  cartonAvailableDate?: string;
  cartonComment?: string;

  // 9. Timeline & 10. Audit (Screenshots 083514 & 083536)
  timelineEvents?: Array<{
    id: string;
    step: string;
    timestamp: string;
    user: string;
    status: 'completed' | 'in_progress' | 'pending';
  }>;
  auditTrail?: OrderAuditEntry[];
}

// Manufacturing / Packtec Planning System Types
export interface ProductionShiftLog {
  id: string;
  date: string;
  shift: 'Shift A' | 'Shift B' | 'Shift C';
  operator: string;
  quantity: number;
  scrap: number;
  machine: string;
  notes?: string;
}

export interface PlanningJob {
  id: string; // Order No. e.g. "EX261938"
  jobOrderNumber?: string; // Canonical Job Order identifier matching CSOrder
  salesOrderId?: string;
  csOrderId?: string;
  planningJobId?: string;
  manufacturingOrderId?: string;
  isExceptionalJob?: boolean;
  exceptionalReason?: string;
  exceptionalAuthorizedBy?: string;
  exceptionalAuthorizedAt?: string;
  transferredFromCsAt?: string;
  transferredFromCsBy?: string;
  artworkVersionNumber?: number;
  bag3dConfigId?: string;
  bag3dApproved?: boolean;
  ownerUid?: string;
  poNumber?: string;
  customer: string;
  bagDescription: string;
  qtyBags: number;
  onHand: number;
  producedQty: number; // For tracking actual shift production
  scrapQty?: number;
  progressPercent: number; // producedQty / qtyBags * 100
  jobOrderDate: string;
  deliveryType: 'Direct' | 'Scheduled' | 'Export';
  deliveryDate: string;
  deadline: string;
  cylinder: string;
  bagType: BagType;
  handColor: string;
  mrpPaperReady: boolean;
  mrpCartonReady: boolean;
  machine?: string; // Printing machine
  convertingMachine?: string; // Converting machine (Twist 1-5, Flat 1-3, SOS 1-4, Flour 1-2)
  slittingMachine?: string; // Rewinding & Slitting machine (Slitter 1, Slitter 2, Rewinder)
  status: 'Unscheduled' | 'Printing' | 'Converting' | 'Completed';
  
  // Requirement 1 & 5: Status Control & External Printing
  productionStatus: 'Not Started' | 'In Progress' | 'Completed' | 'Over Production';
  printStatus: 'In House' | 'OUT' | 'Pending'; // External printing displays "OUT" instead of "HOLD"
  isExternalPrinting?: boolean;

  // Requirement 4: Carton Dimensions divided into three separate fields & Stock Integration
  cartonWidth: number; // Separate field
  cartonLength: number; // Separate field
  cartonHeight: number; // Separate field
  cartonTolerance?: number; // e.g. ±1.5 cm tolerance (coordinated with Eng. Asmaa)
  cartonsNeeded: number;
  cartonsReserved: number;
  cartonStockAvailable: number;

  // Requirement 1: Material Reservation & Warehouse Stock
  paperStockAvailable: number;
  paperStockReserved: number;
  materialReservationStatus: 'Reserved' | 'Partial' | 'Not Reserved';

  // Requirement 5: High Risk flag for orders approaching delivery date
  isHighRisk: boolean;
  riskReason?: string;
  daysRemaining?: number;

  // Requirement 3: Shift Productivity Logs
  shiftLogs?: ProductionShiftLog[];

  // Audit history across dashboard & planning system
  auditTrail?: OrderAuditEntry[];

  // Enhanced Manufacturing Scheduling & Dual-Stage Fields
  priority?: number;
  isLocked?: boolean;
  isTabExceptionVisible?: boolean;
  printMachine?: string;
  printPlannedStart?: string;
  printPlannedEnd?: string;
  printActualStart?: string;
  printActualEnd?: string;
  printProducedMeters?: number;
  printHours?: number;
  printSpeedMpm?: number;
  convPlannedStart?: string;
  convPlannedEnd?: string;
  convActualStart?: string;
  convActualEnd?: string;
  convHours?: number;
  widthCm?: number;
  gussetCm?: number;
  lengthCm?: number;
  gsm?: number;
  paperWidthCm?: number;
  paperColor?: string;
  boundel?: number;
  colorsCount?: number;
  meters?: number;
  weightKg?: number;
  bagsPerPack?: number;
  patchColor?: string;
  shipDate?: string;
  materialComment?: string;
  materialErpCode?: string;
  prodComment?: string;
  comment?: string;
  csComment?: string;
  erpCode?: string;
}

export type DigestCause =
  | 'Displaced by higher priority'
  | 'Upstream qty increased'
  | 'Machine reassignment'
  | 'Locked anchor pushed'
  | 'Priority change'
  | 'Manual drag'
  | 'Manual reschedule'
  | 'Gap fill'
  | 'Split redistribution'
  | 'Recalc cascade';

export interface ScheduleShiftLog {
  id: string;
  jobId: string;
  customer: string;
  machine: string;
  originalEdd: string;
  currentEdd: string;
  deltaDays: number;
  cause: DigestCause;
  comment?: string;
  isWatchlist?: boolean;
  timestamp: string;
}

export interface PublicHolidayItem {
  id: string;
  date: string;
  description: string;
  exceptions: string[]; // Machine names that still work on this holiday
}

export interface PlannedMaintenanceItem {
  id: string;
  machine: string;
  startDateTime: string;
  durationHours: number;
  note: string;
}

export interface CustomerLeadTimeItem {
  customer: string;
  leadDays: number;
}

export interface PlanningConfig {
  id: string;
  productionEfficiency: number; // default 90
  downtimeOverhead: number; // default 1.1
  printingOverlap: boolean; // default false
  qtyCascadeFromCs: boolean; // default false
  qtyCascadeFromConverting: boolean; // default true
  transferBufferHours: number; // default 3
  convertingBatchHours: number; // default 72
  safetyBufferHours: number; // default 2
  runHoursPerDay: number; // default 24
  workStartHour: number; // default 8
  shiftStartTime: string; // default '08:00'
  offDay: number; // default 5 (Friday)
  defaultLeadDays: number; // default 60
  thermalWaste: number; // default 1.05
  printingWaste: number; // default 1.10
  schedulingMode: 'coupled' | 'decoupled';
  convertingStrategy: 'FIXED_SIZE' | 'SIZE_FIRST' | 'DEADLINE_FIRST';
  printingStrategy: 'CONVERTING_PRIORITY' | 'WIDTH_FIRST' | 'COLOR_FIRST';
  loadBalanceThresholdHours: number; // default 12
  sizeToleranceCm: number; // default 0.5
  changeoverWidthThresholdCm: number; // default 1
  changeoverGastThresholdCm: number; // default 1
  maxSchedulerIterations: number; // default 20
  printingTabFrom: string;
  printingTabTo: string;
  convertingTabFrom: string;
  convertingTabTo: string;
  publicHolidays: PublicHolidayItem[];
  plannedMaintenance: PlannedMaintenanceItem[];
  customerLeadTimes: CustomerLeadTimeItem[];
}

export interface WarehouseStockItem {
  id: string;
  category: 'Paper Reels' | 'Cartons' | 'Handles' | 'Inks';
  itemCode: string;
  description: string;
  dimensions?: {
    width?: number;
    length?: number;
    height?: number;
    gsm?: number;
  };
  totalStock: number;
  reservedStock: number;
  availableStock: number;
  unit: 'Reels' | 'Boxes' | 'Cartons' | 'Kg' | 'Pcs';
  reorderPoint: number;
  status: 'In Stock' | 'Low Stock' | 'Critical';
}

export interface CartonOptimizerResult {
  bagDimensions: { width: number; gusset: number; length: number };
  recommendedCarton: {
    length: number;
    width: number;
    height: number;
    code: string;
    inStock: boolean;
    availableBoxes: number;
  };
  bagsPerCarton: number;
  bundlesCount: number;
  weightKg: number;
  layersCount: number;
  fitsTolerance: boolean;
}

export interface CSRequest {
  id: string;
  ownerUid?: string;
  orgId?: string;
  submittedBy: string;
  submittedByUid?: string;
  submittedAt: string;
  createdAtMs: number;
  answeredAt?: string;
  answeredAtMs?: number;
  answeredBy?: string;
  status: 'Pending' | 'Answered' | 'Rejected';
  bagType: string;
  width: number;
  gast: number;
  length: number;
  sealing: number;
  cylinder: number;
  paperWidth: number;
  paperQuality: string;
  bagsQuantity: number;
  gsm: number;
  paperColor: string;
  paperBrand?: string;
  handType: string;
  csComment?: string;
  orderConfirmed: boolean;
  confirmedOrderId?: string;
  computedAt?: string;
  advisoryPaperKg?: number;
  advisorySummary?: string;
  stuffingComputed?: boolean;
  stuffingBagsPerCarton?: number;
  stuffingCartonsNeeded?: number;
  stuffingTotalWeightKg?: number;
  stuffingPalletsNeeded?: number;
  stuffingContainer20Pct?: number;
  stuffingContainer40Pct?: number;
  decisionComment?: string;
}

export type MRPMaterialType = 'PAPER' | 'CARTON' | 'ADHESIVE' | 'PATCH' | 'HANDLE' | 'OTHER';

export interface MRPMaterialItem {
  id: string;
  ownerUid?: string;
  orgId?: string;
  sku: string;
  description: string;
  type: MRPMaterialType;
  unit: string;
  onHand: number;
  onHandWh11: number;
  onHandWh12: number;
  onHandWh33: number;
  snapshotQty?: number;
  snapshotTaQty?: number;
  snapshotUpdatedAt?: string;
  gsm?: number;
  widthCm?: number;
  color?: string;
  quality?: 'Virgin' | 'Recycled';
  paperSubTypes?: string[];
  dimensions?: string;
  cartonW?: number;
  cartonL?: number;
  cartonH?: number;
  warehouseCodes?: string[];
  sheetDate?: string;
  source?: 'ERP Upload' | 'Manual';
}

export interface MRPPurchaseOrder {
  id: string;
  ownerUid?: string;
  orgId?: string;
  poNumber: string;
  kind: 'Paper' | 'Carton';
  origin: 'Local' | 'Foreign';
  supplier?: string;
  materialId?: string;
  sku?: string;
  description?: string;
  gsm?: number;
  widthCm?: number;
  color?: string;
  quality?: 'Virgin' | 'Recycled';
  paperSubType?: string;
  tempAllowance?: boolean;
  dimensions?: string;
  quantity: number;
  receivedQuantity?: number;
  unit: 'kg' | 'pcs';
  expectedDate: string;
  status: 'Open' | 'Partial' | 'Received' | 'Cancelled';
  linkedPrId?: string;
  linkedPrNumber?: string;
  jobOrderNumber?: string;
  salesOrderId?: string;
  csOrderId?: string;
  planningJobId?: string;
  notes?: string;
  createdBy?: string;
}

export interface MRPUploadLog {
  id: string;
  ownerUid?: string;
  orgId?: string;
  warehouseCode: '11' | '12' | '33' | 'mixed';
  warehouseName: string;
  sheetDate: string;
  fileName: string;
  itemCount: number;
  totalQty: number;
  uploadedBy: string;
  uploadedAtDisplay: string;
}
