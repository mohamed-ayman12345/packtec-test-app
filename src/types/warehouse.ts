export type WarehouseRoleType =
  | 'None'
  | 'Warehouse Viewer'
  | 'Warehouse Operator'
  | 'Warehouse Supervisor'
  | 'Inventory Controller'
  | 'Warehouse Manager'
  | 'ERP Administrator';

export const WAREHOUSE_ROLE_TYPES: WarehouseRoleType[] = [
  'None',
  'Warehouse Viewer',
  'Warehouse Operator',
  'Warehouse Supervisor',
  'Inventory Controller',
  'Warehouse Manager',
  'ERP Administrator',
];

export type WarehousePermissionKey =
  | 'view_warehouse'
  | 'create_goods_receipt'
  | 'approve_goods_receipt'
  | 'create_material_issue'
  | 'approve_material_issue'
  | 'create_material_return'
  | 'create_stock_transfer'
  | 'approve_stock_transfer'
  | 'create_stock_adjustment'
  | 'approve_stock_adjustment'
  | 'manage_finished_goods'
  | 'manage_item_master'
  | 'manage_warehouses_and_locations'
  | 'reverse_ledger_transaction'
  | 'view_warehouse_reports';

export const ALL_WAREHOUSE_PERMISSIONS: WarehousePermissionKey[] = [
  'view_warehouse',
  'create_goods_receipt',
  'approve_goods_receipt',
  'create_material_issue',
  'approve_material_issue',
  'create_material_return',
  'create_stock_transfer',
  'approve_stock_transfer',
  'create_stock_adjustment',
  'approve_stock_adjustment',
  'manage_finished_goods',
  'manage_item_master',
  'manage_warehouses_and_locations',
  'reverse_ledger_transaction',
  'view_warehouse_reports',
];

export const DEFAULT_WAREHOUSE_ROLE_PERMISSIONS: Record<WarehouseRoleType, WarehousePermissionKey[]> = {
  None: [],
  'Warehouse Viewer': ['view_warehouse', 'view_warehouse_reports'],
  'Warehouse Operator': [
    'view_warehouse',
    'create_goods_receipt',
    'create_material_issue',
    'create_material_return',
    'create_stock_transfer',
    'manage_finished_goods',
    'view_warehouse_reports',
  ],
  'Warehouse Supervisor': [
    'view_warehouse',
    'create_goods_receipt',
    'approve_goods_receipt',
    'create_material_issue',
    'approve_material_issue',
    'create_material_return',
    'create_stock_transfer',
    'approve_stock_transfer',
    'manage_finished_goods',
    'view_warehouse_reports',
  ],
  'Inventory Controller': [
    'view_warehouse',
    'create_goods_receipt',
    'approve_goods_receipt',
    'create_material_issue',
    'create_material_return',
    'create_stock_transfer',
    'create_stock_adjustment',
    'approve_stock_adjustment',
    'manage_item_master',
    'manage_finished_goods',
    'reverse_ledger_transaction',
    'view_warehouse_reports',
  ],
  'Warehouse Manager': [...ALL_WAREHOUSE_PERMISSIONS],
  'ERP Administrator': [...ALL_WAREHOUSE_PERMISSIONS],
};

export const WAREHOUSE_PERMISSION_LABELS: Record<WarehousePermissionKey, string> = {
  view_warehouse: 'View Warehouse & Stock Balances',
  create_goods_receipt: 'Create & Edit Goods Receipts',
  approve_goods_receipt: 'Approve / Post Goods Receipts & QC',
  create_material_issue: 'Create Material Issues & Reserve Stock',
  approve_material_issue: 'Approve / Post Material Issues',
  create_material_return: 'Create & Post Material Returns',
  create_stock_transfer: 'Create & Dispatch Stock Transfers',
  approve_stock_transfer: 'Approve & Complete Stock Transfers',
  create_stock_adjustment: 'Create Stock Adjustments / Physical Counts',
  approve_stock_adjustment: 'Approve & Post Stock Adjustments',
  manage_finished_goods: 'Manage WIP, FG Production & Dispatch',
  manage_item_master: 'Manage Item Master & UOM Conversions',
  manage_warehouses_and_locations: 'Manage Warehouses & Storage Locations',
  reverse_ledger_transaction: 'Reverse Posted Ledger Transactions',
  view_warehouse_reports: 'View & Export Warehouse Reports',
};

export type WarehouseItemCategory =
  | 'Raw Materials'
  | 'Printing Materials'
  | 'Converting Materials'
  | 'Packaging Materials'
  | 'Consumables'
  | 'Work In Progress'
  | 'Finished Goods'
  | 'Spare Parts';

export const WAREHOUSE_ITEM_CATEGORIES: WarehouseItemCategory[] = [
  'Raw Materials',
  'Printing Materials',
  'Converting Materials',
  'Packaging Materials',
  'Consumables',
  'Work In Progress',
  'Finished Goods',
  'Spare Parts',
];

export type UomCode =
  | 'KG'
  | 'TON'
  | 'GRAM'
  | 'REEL'
  | 'SHEET'
  | 'PCS'
  | 'CARTON'
  | 'PALLET'
  | 'LITER'
  | 'METER';

export const UOM_CODES: UomCode[] = [
  'KG',
  'TON',
  'GRAM',
  'REEL',
  'SHEET',
  'PCS',
  'CARTON',
  'PALLET',
  'LITER',
  'METER',
];

export type WarehouseType =
  | 'Raw Material'
  | 'Printing & Converting'
  | 'Work In Progress'
  | 'Packaging'
  | 'Finished Goods'
  | 'Spare Parts'
  | 'General'
  | 'Quarantine / QC';

export interface WarehouseRecord {
  id: string;
  orgId?: string;
  code: string;
  name: string;
  type: WarehouseType;
  managerName: string;
  managerEmail?: string;
  isActive: boolean;
  capacityQty?: number;
  capacityUnit?: UomCode;
  addressOrZone?: string;
  notes?: string;
  createdAtDisplay?: string;
  updatedAtDisplay?: string;
}

export type StorageLocationType = 'Storage Area' | 'Zone' | 'Rack' | 'Shelf' | 'Bin' | 'Staging' | 'QC Hold';

export interface WarehouseLocationRecord {
  id: string;
  orgId?: string;
  warehouseId: string;
  warehouseCode?: string;
  warehouseName?: string;
  code: string;
  name: string;
  locationType: StorageLocationType;
  parentZone?: string;
  rack?: string;
  shelf?: string;
  bin?: string;
  capacityQty?: number;
  isActive: boolean;
  notes?: string;
}

export interface ItemAltUnitConversion {
  unit: UomCode;
  factorToBase: number; // 1 alt unit = X base units
}

export interface WarehouseItemRecord {
  id: string;
  orgId?: string;
  itemCode: string;
  sku?: string;
  name: string;
  category: WarehouseItemCategory;
  subCategory?: string;
  baseUnit: UomCode;
  altUnits?: ItemAltUnitConversion[];
  minStockLevel: number;
  maxStockLevel?: number;
  reorderLevel: number;
  unitCost: number;
  currency?: string;
  defaultWarehouseId?: string;
  defaultLocationId?: string;
  barcode?: string;
  supplierName?: string;
  isActive: boolean;
  trackByReel?: boolean;
  trackByBatch?: boolean;
  // Paper-specific attributes
  paperType?: string;
  paperQuality?: 'Virgin' | 'Recycled' | string;
  gsm?: number;
  widthCm?: number;
  color?: string;
  grade?: string;
  reelWeightStdKg?: number;
  // Finished goods attributes
  productCode?: string;
  productName?: string;
  bagDimensions?: string;
  bagType?: string;
  handleSpecs?: string;
  printingSpecs?: string;
  cartonQty?: number; // bags per carton
  qtyPerPallet?: number; // cartons or pcs per pallet
  // Flexible custom attributes
  customAttributes?: Record<string, string | number>;
  notes?: string;
  createdAtDisplay?: string;
  updatedAtDisplay?: string;
}

export interface UnitOfMeasureRecord {
  id: string;
  orgId?: string;
  code: UomCode;
  name: string;
  dimension: 'Weight' | 'Count' | 'Volume' | 'Length' | 'Packaging';
  baseUom: UomCode;
  factorToBase: number;
  isSystemDefault?: boolean;
  isActive: boolean;
}

export interface InventoryBalanceRecord {
  id: string; // `${warehouseId}__${itemId}`
  orgId?: string;
  warehouseId: string;
  warehouseCode?: string;
  warehouseName?: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: WarehouseItemCategory;
  baseUnit: UomCode;
  onHandQty: number;
  reservedQty: number;
  qualityHoldQty: number;
  availableQty: number;
  inTransitQty?: number;
  unitCost: number;
  totalValue: number;
  reorderLevel: number;
  minStockLevel: number;
  lastTxId?: string;
  lastTxAtDisplay?: string;
}

export type InventoryTxType =
  | 'GOODS_RECEIPT'
  | 'SUPPLIER_RETURN'
  | 'MATERIAL_ISSUE'
  | 'MATERIAL_RETURN'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'ADJUSTMENT_IN'
  | 'ADJUSTMENT_OUT'
  | 'PRODUCTION_RECEIPT'
  | 'FG_DISPATCH'
  | 'WIP_STAGE_MOVE'
  | 'WIP_CONSUME'
  | 'REEL_SPLIT'
  | 'QUALITY_HOLD'
  | 'QUALITY_RELEASE'
  | 'QUALITY_SCRAP'
  | 'REWORK_ISSUE'
  | 'REVERSAL';

export type LedgerSourceModule =
  | 'Warehouse'
  | 'Procurement'
  | 'MRP'
  | 'Manufacturing'
  | 'SalesOrders'
  | 'QC';

export interface InventoryTransactionRecord {
  id: string;
  orgId?: string;
  txNumber: string;
  txType: InventoryTxType;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: WarehouseItemCategory;
  warehouseId: string;
  warehouseName?: string;
  locationId?: string;
  locationName?: string;
  qtyIn: number;
  qtyOut: number;
  balanceAfter: number;
  unit: UomCode;
  originalQty?: number;
  originalUnit?: UomCode;
  unitCost?: number;
  totalValue?: number;
  batchNumber?: string;
  reelId?: string;
  reelNumber?: string;
  refDocType: string;
  refDocId: string;
  refDocNumber: string;
  jobOrderNumber?: string;
  salesOrderId?: string;
  csOrderId?: string;
  planningJobId?: string;
  manufacturingOrderId?: string;
  sourceModule: LedgerSourceModule;
  idempotencyKey?: string;
  isReversed?: boolean;
  reversedTxId?: string;
  reversalReason?: string;
  notes?: string;
  createdBy: string;
  approvedBy?: string;
  timestampDisplay: string;
  createdAtMs: number;
}

export interface MaterialReservationRecord {
  id: string;
  orgId?: string;
  reservationNumber: string;
  jobOrderNumber?: string;
  salesOrderId: string;
  csOrderId?: string;
  planningJobId?: string;
  manufacturingOrderId?: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: WarehouseItemCategory;
  warehouseId: string;
  warehouseName?: string;
  reelId?: string;
  reelNumber?: string;
  reservedQty: number;
  issuedQty: number;
  remainingReservedQty: number;
  unit: UomCode;
  status: 'Active' | 'Partially Issued' | 'Fulfilled' | 'Released' | 'Cancelled';
  createdBy: string;
  createdAtDisplay: string;
  createdAtMs: number;
  releasedBy?: string;
  releasedAtDisplay?: string;
  notes?: string;
}

export interface GoodsReceiptReelInput {
  reelNumber: string;
  barcode?: string;
  batchNumber?: string;
  grossWeightKg: number;
  netWeightKg: number;
  paperType?: string;
  gsm?: number;
  widthCm?: number;
  color?: string;
  grade?: string;
  mfgDate?: string;
  locationId?: string;
}

export interface GoodsReceiptLine {
  lineId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: WarehouseItemCategory;
  locationId?: string;
  locationName?: string;
  expectedQty: number;
  receivedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  holdQty?: number;
  postedQty?: number;
  remainingQty?: number;
  unit: UomCode;
  unitCost: number;
  batchNumber?: string;
  mfgDate?: string;
  qcLineStatus: 'Pending' | 'Passed' | 'Partial' | 'Failed';
  reels?: GoodsReceiptReelInput[];
  notes?: string;
}

export type GoodsReceiptStatus =
  | 'Draft'
  | 'Pending QC'
  | 'Partially Received'
  | 'Approved'
  | 'Rejected'
  | 'Supplier Return'
  | 'Cancelled';

export interface GoodsReceiptRecord {
  id: string;
  orgId?: string;
  receiptNumber: string;
  receiptType: 'Purchase Receipt' | 'Partial Receipt' | 'Supplier Return';
  purchaseOrderNumber?: string;
  purchaseRequestId?: string;
  supplierName: string;
  warehouseId: string;
  warehouseName?: string;
  jobOrderNumber?: string;
  salesOrderId?: string;
  csOrderId?: string;
  planningJobId?: string;
  manufacturingOrderId?: string;
  qcStatus: 'Pending QC' | 'Approved' | 'Partial QC' | 'Rejected';
  status: GoodsReceiptStatus;
  lines: GoodsReceiptLine[];
  processedIdempotencyKeys?: string[];
  receivedDate: string;
  createdBy: string;
  approvedBy?: string;
  approvedAtDisplay?: string;
  createdAtMs: number;
  notes?: string;
}

export interface MaterialIssueLine {
  lineId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: WarehouseItemCategory;
  warehouseId: string;
  warehouseName?: string;
  locationId?: string;
  locationName?: string;
  reelId?: string;
  reelNumber?: string;
  batchNumber?: string;
  reservationId?: string;
  requestedQty: number;
  issuedQty: number;
  postedQty?: number;
  remainingQty?: number;
  actualConsumedQty?: number;
  returnedQty?: number;
  wasteQty?: number;
  unit: UomCode;
  selectionMode?: 'FIFO' | 'Manual' | 'Standard';
  notes?: string;
}

export type MaterialIssueStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Partially Issued'
  | 'Issued'
  | 'Rejected'
  | 'Cancelled';

export interface MaterialIssueRecord {
  id: string;
  orgId?: string;
  issueNumber: string;
  jobOrderNumber?: string;
  manufacturingOrderId: string;
  planningJobId?: string;
  salesOrderId?: string;
  csOrderId?: string;
  departmentOrLine?: string;
  machineName?: string;
  targetWipStage?: WipStage;
  status: MaterialIssueStatus;
  lines: MaterialIssueLine[];
  processedIdempotencyKeys?: string[];
  issueDate: string;
  createdBy: string;
  approvedBy?: string;
  approvedAtDisplay?: string;
  createdAtMs: number;
  notes?: string;
}

export interface MaterialReturnLine {
  lineId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: WarehouseItemCategory;
  reelId?: string;
  reelNumber?: string;
  batchNumber?: string;
  returnedQty: number;
  unit: UomCode;
  condition: 'Good' | 'Damaged' | 'Quarantined';
  destinationLocationId?: string;
  notes?: string;
}

export interface MaterialReturnRecord {
  id: string;
  orgId?: string;
  returnNumber: string;
  originalIssueId: string;
  originalIssueNumber: string;
  jobOrderNumber?: string;
  manufacturingOrderId: string;
  planningJobId?: string;
  salesOrderId?: string;
  csOrderId?: string;
  destinationWarehouseId: string;
  destinationWarehouseName?: string;
  status: 'Draft' | 'Pending Approval' | 'Approved' | 'Rejected';
  lines: MaterialReturnLine[];
  returnDate: string;
  createdBy: string;
  approvedBy?: string;
  approvedAtDisplay?: string;
  createdAtMs: number;
  notes?: string;
}

export type StockTransferStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'In Transit'
  | 'Partially Received'
  | 'Completed'
  | 'Rejected'
  | 'Cancelled';

export interface StockTransferLine {
  lineId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: WarehouseItemCategory;
  reelId?: string;
  reelNumber?: string;
  batchNumber?: string;
  requestedQty: number;
  dispatchedQty: number;
  receivedQty: number;
  unit: UomCode;
  sourceLocationId?: string;
  destinationLocationId?: string;
  notes?: string;
}

export interface StockTransferRecord {
  id: string;
  orgId?: string;
  transferNumber: string;
  fromWarehouseId: string;
  fromWarehouseName?: string;
  toWarehouseId: string;
  toWarehouseName?: string;
  status: StockTransferStatus;
  lines: StockTransferLine[];
  transferDate: string;
  createdBy: string;
  approvedBy?: string;
  dispatchedBy?: string;
  receivedBy?: string;
  completedAtDisplay?: string;
  createdAtMs: number;
  notes?: string;
}

export interface StockAdjustmentLine {
  lineId: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: WarehouseItemCategory;
  locationId?: string;
  reelId?: string;
  reelNumber?: string;
  systemQty: number;
  countedQty: number;
  differenceQty: number;
  unit: UomCode;
  reason: string;
}

export interface StockAdjustmentRecord {
  id: string;
  orgId?: string;
  adjustmentNumber: string;
  warehouseId: string;
  warehouseName?: string;
  adjustmentType: 'Physical Count' | 'Cycle Count' | 'Damage Write-Off' | 'Opening Balance' | 'Correction';
  status: 'Draft' | 'Pending Approval' | 'Approved' | 'Rejected';
  lines: StockAdjustmentLine[];
  countDate: string;
  createdBy: string;
  approvedBy?: string;
  approvedAtDisplay?: string;
  createdAtMs: number;
  notes?: string;
}

export type PaperReelStatus =
  | 'Available'
  | 'Reserved'
  | 'Partially Consumed'
  | 'Consumed'
  | 'Damaged'
  | 'Quarantined';

export interface PaperReelMovementEntry {
  id: string;
  timestampDisplay: string;
  txType: InventoryTxType | 'SPLIT' | 'STATUS_CHANGE';
  deltaKg: number;
  remainingAfterKg: number;
  refDocNumber: string;
  jobOrderNumber?: string;
  manufacturingOrderId?: string;
  salesOrderId?: string;
  warehouseId?: string;
  user: string;
  notes?: string;
}

export interface PaperReelRecord {
  id: string;
  orgId?: string;
  reelNumber: string;
  barcode: string;
  parentReelId?: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  paperType: string;
  gsm: number;
  widthCm: number;
  color: string;
  grade: string;
  supplier: string;
  batchNumber: string;
  originalWeightKg: number;
  grossWeightKg: number;
  remainingWeightKg: number;
  consumedWeightKg: number;
  reservedWeightKg: number;
  warehouseId: string;
  warehouseName?: string;
  locationId?: string;
  locationName?: string;
  mfgDate?: string;
  receivingDate: string;
  status: PaperReelStatus;
  reservedForSoId?: string;
  reservedForMoId?: string;
  lastReceiptId?: string;
  movementHistory?: PaperReelMovementEntry[];
  createdAtMs: number;
}

export type WipStage =
  | 'Raw Material Issued'
  | 'Printing WIP'
  | 'Printing Completed'
  | 'Converting WIP'
  | 'Converting Completed'
  | 'Semi-Finished'
  | 'Rework'
  | 'Rejected'
  | 'Finished Goods';

export const WIP_STAGES: WipStage[] = [
  'Raw Material Issued',
  'Printing WIP',
  'Printing Completed',
  'Converting WIP',
  'Converting Completed',
  'Semi-Finished',
  'Rework',
  'Rejected',
  'Finished Goods',
];

export interface WipInventoryRecord {
  id: string;
  orgId?: string;
  wipNumber: string;
  jobOrderNumber?: string;
  manufacturingOrderId: string;
  planningJobId?: string;
  salesOrderId?: string;
  csOrderId?: string;
  customer?: string;
  itemId?: string;
  itemCode?: string;
  itemName: string;
  stage: WipStage;
  machineName?: string;
  batchNumber?: string;
  reelId?: string;
  reelNumber?: string;
  quantity: number;
  unit: UomCode;
  wasteQty?: number;
  warehouseId?: string;
  operatorName: string;
  stageDate: string;
  notes?: string;
  updatedAtMs: number;
}

export interface ProductionReceiptRecord {
  id: string;
  orgId?: string;
  receiptNumber: string;
  jobOrderNumber?: string;
  manufacturingOrderId: string;
  planningJobId?: string;
  salesOrderId?: string;
  csOrderId?: string;
  customer?: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  warehouseId: string;
  warehouseName?: string;
  locationId?: string;
  producedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  unit: UomCode;
  bagsPerCarton?: number;
  cartonsGenerated?: number;
  palletNumber?: string;
  qtyPerPallet?: number;
  palletsGenerated?: number;
  batchNumber?: string;
  qcStatus: 'Pending QC' | 'Approved' | 'Quality Hold' | 'Rejected';
  isPartialReceipt: boolean;
  machineName?: string;
  operatorName?: string;
  receiptDate: string;
  createdBy: string;
  approvedBy?: string;
  approvedAtDisplay?: string;
  createdAtMs: number;
  notes?: string;
}

export interface FinishedGoodsDeliveryRecord {
  id: string;
  orgId?: string;
  deliveryNumber: string;
  jobOrderNumber?: string;
  salesOrderId: string;
  csOrderId?: string;
  planningJobId?: string;
  manufacturingOrderId?: string;
  customer: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  warehouseId: string;
  warehouseName?: string;
  locationId?: string;
  reservedQty: number;
  dispatchedQty: number;
  deliveredQty: number;
  unit: UomCode;
  cartonsCount?: number;
  palletsCount?: number;
  palletNumbers?: string[];
  vehicleOrContainer?: string;
  driverOrWaybill?: string;
  status: 'Reserved' | 'Partially Dispatched' | 'Dispatched' | 'Delivered' | 'Cancelled';
  deliveryDate: string;
  dispatchedAtDisplay?: string;
  deliveredAtDisplay?: string;
  createdBy: string;
  dispatchedBy?: string;
  qualityReleaseId?: string;
  createdAtMs: number;
  notes?: string;
}

export interface MaterialPurchaseRequestRecord {
  id: string;
  orgId?: string;
  requestNumber: string;
  jobOrderNumber?: string;
  salesOrderId?: string;
  csOrderId?: string;
  planningJobId?: string;
  manufacturingOrderId?: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: WarehouseItemCategory;
  requiredQty: number;
  availableQtySnapshot: number;
  incomingQtySnapshot: number;
  shortageQty: number;
  requestedQty: number;
  convertedQty?: number;
  unit: UomCode;
  priority: 'Normal' | 'Urgent' | 'Critical';
  supplierName?: string;
  expectedDate?: string;
  linkedPoId?: string;
  linkedPoNumber?: string;
  status: 'Open' | 'Approved' | 'PO Created' | 'Partially Received' | 'Received' | 'Cancelled';
  requestedBy: string;
  createdAtDisplay: string;
  createdAtMs: number;
  notes?: string;
}

export interface InventoryAuditLogRecord {
  id: string;
  orgId?: string;
  timestampDisplay: string;
  createdAtMs: number;
  actorName: string;
  actorEmail?: string;
  actorRole?: string;
  module: LedgerSourceModule | 'Security';
  action: string;
  entityType: string;
  entityId: string;
  entityNumber?: string;
  salesOrderId?: string;
  manufacturingOrderId?: string;
  warehouseId?: string;
  details: string;
  status: 'Success' | 'Blocked' | 'Reversed';
}

export type OrderLifecycleStageKey =
  | 'order_created'
  | 'cs_approval'
  | 'artwork_approval'
  | 'plate_approval'
  | 'mrp_reviewed'
  | 'material_availability'
  | 'material_reserved'
  | 'procurement_requested'
  | 'transferred_to_manufacturing'
  | 'mo_created'
  | 'materials_issued'
  | 'production_started'
  | 'printing_completed'
  | 'converting_completed'
  | 'qc_checked'
  | 'fg_received'
  | 'fg_reserved'
  | 'delivery_created'
  | 'goods_dispatched'
  | 'order_completed';

export interface OrderLifecycleStage {
  key: OrderLifecycleStageKey;
  index: number;
  label: string;
  labelAr?: string;
  responsibleDepartment?: string;
  status: 'completed' | 'in_progress' | 'blocked' | 'pending' | 'skipped';
  isDelayed?: boolean;
  timestamp?: string;
  responsibleUser?: string;
  quantityDisplay?: string;
  referenceNumber?: string;
  notes?: string;
  targetSystem?: 'cs_system' | 'mrp_materials' | 'planning_system' | 'warehouse_system' | 'quality_system' | 'bag_studio_3d';
  targetTab?: string;
}

export interface OrderReadinessSummary {
  salesOrderId: string;
  jobOrderNumber?: string;
  isReadyForManufacturing: boolean;
  isMaterialReady: boolean;
  blockerReasons: string[];
  fgOnHand: number;
  fgReserved: number;
  fgAvailable: number;
  requiredProductionQty: number;
  plannedQty: number;
  startedQty: number;
  producedQty: number;
  rejectedQty: number;
  acceptedQty: number;
  remainingProductionQty: number;
  reservedForDeliveryQty: number;
  dispatchedQty: number;
  deliveredQty: number;
  remainingDeliveryQty: number;
  materialShortagesCount: number;
  materialShortageDetails: Array<{
    itemCode: string;
    itemName: string;
    requiredQty: number;
    availableQty: number;
    shortageQty: number;
    unit: string;
  }>;
}

export interface ManufacturingMaterialTrackingLine {
  itemId: string;
  itemCode: string;
  itemName: string;
  category: WarehouseItemCategory;
  unit: UomCode;
  plannedQty: number;
  reservedQty: number;
  issuedQty: number;
  actualConsumedQty: number;
  returnedQty: number;
  remainingOnOrderQty: number;
  varianceQty: number;
  wasteQty: number;
}

export interface ManufacturingMaterialTrackingSummary {
  manufacturingOrderId: string;
  jobOrderNumber?: string;
  salesOrderId?: string;
  lines: ManufacturingMaterialTrackingLine[];
  totalPlannedQty: number;
  totalReservedQty: number;
  totalIssuedQty: number;
  totalConsumedQty: number;
  totalReturnedQty: number;
  totalVarianceQty: number;
  totalWasteQty: number;
  producedQty: number;
  rejectedQty: number;
  acceptedFinishedQty: number;
}

export interface WarehouseDashboardStats {
  totalWarehouses: number;
  totalActiveItems: number;
  totalInventoryQty: number;
  totalInventoryValue: number;
  rawMaterialsStock: number;
  wipStock: number;
  finishedGoodsStock: number;
  packagingMaterialsStock: number;
  consumablesStock: number;
  sparePartsStock: number;
  lowStockAlertsCount: number;
  outOfStockAlertsCount: number;
  pendingReceivingDocs: number;
  pendingMaterialIssues: number;
  pendingTransfers: number;
  recentMovementsCount: number;
}
