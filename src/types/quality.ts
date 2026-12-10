export type QualityRoleType =
  | 'None'
  | 'QC Viewer'
  | 'Quality Inspector'
  | 'QC Lead'
  | 'Quality Release Approver'
  | 'QA Manager';

export const QUALITY_ROLE_TYPES: QualityRoleType[] = [
  'None',
  'QC Viewer',
  'Quality Inspector',
  'QC Lead',
  'Quality Release Approver',
  'QA Manager',
];

export type QualityPermissionKey =
  | 'view_quality'
  | 'create_inspection'
  | 'approve_inspection'
  | 'manage_ncr'
  | 'manage_capa'
  | 'place_quality_hold'
  | 'release_quality_hold'
  | 'manage_rework'
  | 'approve_quality_release'
  | 'issue_coa'
  | 'manage_supplier_quality'
  | 'manage_customer_complaints'
  | 'manage_quality_settings'
  | 'view_quality_reports';

export const ALL_QUALITY_PERMISSIONS: QualityPermissionKey[] = [
  'view_quality',
  'create_inspection',
  'approve_inspection',
  'manage_ncr',
  'manage_capa',
  'place_quality_hold',
  'release_quality_hold',
  'manage_rework',
  'approve_quality_release',
  'issue_coa',
  'manage_supplier_quality',
  'manage_customer_complaints',
  'manage_quality_settings',
  'view_quality_reports',
];

export const DEFAULT_QUALITY_ROLE_PERMISSIONS: Record<QualityRoleType, QualityPermissionKey[]> = {
  None: [],
  'QC Viewer': ['view_quality', 'view_quality_reports'],
  'Quality Inspector': [
    'view_quality',
    'create_inspection',
    'manage_ncr',
    'place_quality_hold',
    'manage_rework',
    'view_quality_reports',
  ],
  'QC Lead': [
    'view_quality',
    'create_inspection',
    'approve_inspection',
    'manage_ncr',
    'manage_capa',
    'place_quality_hold',
    'release_quality_hold',
    'manage_rework',
    'manage_supplier_quality',
    'manage_customer_complaints',
    'view_quality_reports',
  ],
  'Quality Release Approver': [
    'view_quality',
    'approve_inspection',
    'approve_quality_release',
    'issue_coa',
    'release_quality_hold',
    'view_quality_reports',
  ],
  'QA Manager': [...ALL_QUALITY_PERMISSIONS],
};

export const QUALITY_PERMISSION_LABELS: Record<QualityPermissionKey, string> = {
  view_quality: 'View Quality System & Inspections',
  create_inspection: 'Create & Record Quality Inspections',
  approve_inspection: 'Approve / Close Quality Inspections',
  manage_ncr: 'Create & Manage Nonconformance Reports (NCR)',
  manage_capa: 'Manage CAPA & Effectiveness Verification',
  place_quality_hold: 'Quarantine & Place Quality Holds',
  release_quality_hold: 'Release or Scrap Held Stock',
  manage_rework: 'Create & Execute Rework Orders',
  approve_quality_release: 'Approve or Revoke Final Quality Releases',
  issue_coa: 'Issue Certificate of Analysis (CoA)',
  manage_supplier_quality: 'Manage Supplier Quality Ratings & Audits',
  manage_customer_complaints: 'Manage Customer Quality Complaints',
  manage_quality_settings: 'Configure Quality Standards, AQL & Gates',
  view_quality_reports: 'View & Export Quality Analytics & Reports',
};

export type QualityStage =
  | 'IQC'
  | 'PRE_PRODUCTION'
  | 'PRINTING'
  | 'SLITTING'
  | 'CONVERTING'
  | 'IN_PROCESS'
  | 'FQC';

export type InspectionMode =
  | 'Incoming'
  | 'FirstPiece'
  | 'Periodic'
  | 'Random'
  | 'Batch'
  | 'Shift'
  | 'FinalAQL'
  | 'PreProdGate';

export type InspectionOutcome = 'Pending' | 'Accepted' | 'Partially Accepted' | 'Rejected' | 'On Hold';
export type InspectionStatus = 'Draft' | 'Scheduled' | 'In Progress' | 'Pending Review' | 'Approved' | 'Rejected' | 'On Hold' | 'Closed';
export type DefectSeverity = 'Minor' | 'Major' | 'Critical';
export type NcrStatus = 'Open' | 'Under Investigation' | 'Action Required' | 'Pending Verification' | 'Closed';
export type CapaStatus = 'Open' | 'In Progress' | 'Pending Verification' | 'Overdue' | 'Closed';
export type QualityHoldScope = 'RawMaterial' | 'PaperReel' | 'WIP' | 'FinishedGoods' | 'Shipping';
export type QualityHoldStatus = 'Active' | 'Partially Released' | 'Released' | 'Scrapped';
export type DispositionType = 'UseAsIs' | 'Rework' | 'Scrap' | 'ReturnToSupplier' | 'SortAndSeparate';
export type QualityReleaseStatus = 'Pending' | 'Approved' | 'Rejected' | 'Revoked';

export interface QualityParameterSpec {
  id: string;
  parameterCode: string;
  parameterName: string;
  checkType: 'Numeric' | 'Boolean' | 'Visual' | 'Color' | 'Functional';
  targetValue?: string;
  minValue?: number;
  maxValue?: number;
  unit?: string;
  isCritical?: boolean;
  testMethod?: string;
}

export interface QualityStandardRecord {
  id: string;
  orgId?: string;
  standardCode: string;
  name: string;
  stage: QualityStage;
  bagType?: string;
  customerName?: string;
  aqlCode: string;
  inspectionLevel: 'I' | 'II' | 'III';
  parameters: QualityParameterSpec[];
  version: number;
  isActive: boolean;
  createdBy: string;
  createdAtDisplay: string;
  createdAtMs: number;
}

export interface InspectionPlanRecord {
  id: string;
  orgId?: string;
  planCode: string;
  name: string;
  stage: QualityStage;
  standardId?: string;
  materialCategory?: string;
  supplierName?: string;
  customerName?: string;
  aqlCritical: number;
  aqlMajor: number;
  aqlMinor: number;
  inspectionLevel: 'I' | 'II' | 'III';
  frequencyLabel?: string;
  items: QualityParameterSpec[];
  isActive: boolean;
  createdBy: string;
  createdAtDisplay: string;
  createdAtMs: number;
}

export interface InspectionResultEntry {
  id: string;
  inspectionId: string;
  inspectionNumber?: string;
  jobOrderNumber?: string;
  stage?: QualityStage;
  parameterName: string;
  measuredValue: string;
  numericValue?: number;
  specMin?: number;
  specMax?: number;
  passed: boolean;
  defectCode?: string;
  severity?: DefectSeverity;
  defectQty: number;
  recordedBy: string;
  recordedAtDisplay: string;
}

export interface QualityAttachment {
  id: string;
  fileName: string;
  downloadUrl: string;
  storagePath: string;
  mimeType?: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface QualityInspectionRecord {
  id: string;
  orgId?: string;
  inspectionNumber: string;
  stage: QualityStage;
  inspectionMode: InspectionMode;
  inspectionPlanId?: string;
  jobOrderNumber?: string;
  salesOrderId?: string;
  planningJobId?: string;
  goodsReceiptId?: string;
  purchaseOrderNumber?: string;
  supplierName?: string;
  itemId?: string;
  itemCode?: string;
  itemName?: string;
  warehouseId?: string;
  materialLotNumber?: string;
  reelId?: string;
  reelNumber?: string;
  machineName?: string;
  shift?: 'Shift A' | 'Shift B' | 'Shift C' | string;
  operatorName?: string;
  batchNumber?: string;
  qtyLot: number;
  qtySampled: number;
  qtyAccepted: number;
  qtyRejected: number;
  qtyHeld: number;
  unit?: string;
  aqlCriticalLimit: number;
  aqlMajorLimit: number;
  aqlMinorLimit: number;
  criticalDefects: number;
  majorDefects: number;
  minorDefects: number;
  outcome: InspectionOutcome;
  status: InspectionStatus;
  results: InspectionResultEntry[];
  attachments?: QualityAttachment[];
  coaReference?: string;
  inspectorName: string;
  reviewedBy?: string;
  notes?: string;
  inspectedAtDisplay: string;
  closedAtDisplay?: string;
  createdAtMs: number;
}

export interface DefectCategoryRecord {
  id: string;
  orgId?: string;
  defectCode: string;
  name: string;
  nameAr?: string;
  category: string;
  defaultSeverity: DefectSeverity;
  applicableStage: QualityStage | 'ALL';
  isActive: boolean;
  createdAtDisplay: string;
  createdAtMs: number;
}

export interface QualityNcrRecord {
  id: string;
  orgId?: string;
  ncrNumber: string;
  inspectionId?: string;
  inspectionNumber?: string;
  jobOrderNumber?: string;
  supplierName?: string;
  itemId?: string;
  itemCode?: string;
  itemName?: string;
  warehouseId?: string;
  reelId?: string;
  reelNumber?: string;
  machineName?: string;
  customerComplaintId?: string;
  defectCode?: string;
  defectName?: string;
  severity: DefectSeverity;
  affectedQty: number;
  unit: string;
  description: string;
  rootCause?: string;
  responsibleDepartment: string;
  dispositionType?: DispositionType;
  dispositionNotes?: string;
  status: NcrStatus;
  raisedBy: string;
  verifiedBy?: string;
  attachments?: QualityAttachment[];
  createdAtDisplay: string;
  closedAtDisplay?: string;
  createdAtMs: number;
}

export interface QualityHoldRecord {
  id: string;
  orgId?: string;
  holdNumber: string;
  holdScope: QualityHoldScope;
  jobOrderNumber?: string;
  itemId: string;
  itemCode?: string;
  itemName?: string;
  warehouseId: string;
  warehouseName?: string;
  materialLotNumber?: string;
  reelId?: string;
  reelNumber?: string;
  inspectionId?: string;
  ncrId?: string;
  heldQty: number;
  releasedQty: number;
  scrappedQty: number;
  unit: string;
  reason: string;
  status: QualityHoldStatus;
  inventoryTxId?: string;
  placedBy: string;
  releasedBy?: string;
  placedAtDisplay: string;
  releasedAtDisplay?: string;
  createdAtMs: number;
}

export interface QualityReworkOrderRecord {
  id: string;
  orgId?: string;
  reworkNumber: string;
  jobOrderNumber: string;
  ncrId?: string;
  ncrNumber?: string;
  holdId?: string;
  operationName: string;
  reworkQty: number;
  acceptedAfterQty: number;
  rejectedAfterQty: number;
  unit: string;
  responsibleDepartment: string;
  reason: string;
  status: 'Open' | 'In Progress' | 'Pending Re-Inspection' | 'Accepted' | 'Rejected' | 'Closed';
  reInspectionId?: string;
  createdBy: string;
  createdAtDisplay: string;
  createdAtMs: number;
}

export interface CapaActionItem {
  id: string;
  actionType: 'Containment' | 'Corrective' | 'Preventive' | 'Verification';
  description: string;
  assignedTo: string;
  dueDate: string;
  completed: boolean;
  evidenceUrl?: string;
  completedAtDisplay?: string;
}

export interface QualityCapaRecord {
  id: string;
  orgId?: string;
  capaNumber: string;
  ncrId?: string;
  ncrNumber?: string;
  jobOrderNumber?: string;
  problemDescription: string;
  containmentAction?: string;
  rootCause?: string;
  fiveWhys?: string[];
  fishboneFactors?: {
    man?: string;
    machine?: string;
    material?: string;
    method?: string;
    measurement?: string;
    environment?: string;
  };
  correctiveAction?: string;
  preventiveAction?: string;
  actions: CapaActionItem[];
  ownerName: string;
  dueDate: string;
  effectivenessVerified: boolean;
  effectivenessNotes?: string;
  status: CapaStatus;
  approvedBy?: string;
  closedAtDisplay?: string;
  createdAtDisplay: string;
  createdAtMs: number;
}

export interface QualityReleaseRecord {
  id: string;
  orgId?: string;
  releaseNumber: string;
  jobOrderNumber: string;
  customer?: string;
  bagDescription?: string;
  fqcInspectionId?: string;
  fqcInspectionNumber?: string;
  releasedQty: number;
  unit: string;
  status: QualityReleaseStatus;
  approvedBy?: string;
  approvedAtDisplay?: string;
  revokedBy?: string;
  revokeReason?: string;
  notes?: string;
  createdAtDisplay: string;
  createdAtMs: number;
}

export interface QualityCertificateRecord {
  id: string;
  orgId?: string;
  certificateNumber: string;
  qualityReleaseId: string;
  releaseNumber?: string;
  jobOrderNumber: string;
  customerName: string;
  bagDescription: string;
  lotBatchNumber?: string;
  releasedQty: number;
  unit: string;
  testSummary: Array<{
    parameterName: string;
    measuredValue: string;
    specification: string;
    result: 'Pass' | 'Fail';
  }>;
  issuedBy: string;
  issuedAtDisplay: string;
  createdAtMs: number;
}

export interface SupplierQualityRatingRecord {
  id: string;
  orgId?: string;
  supplierName: string;
  periodLabel: string;
  totalLotsInspected: number;
  acceptedLots: number;
  rejectedLots: number;
  ncrCount: number;
  defectRatePct: number;
  qualityScore: number;
  ratingTier: 'Preferred' | 'Approved' | 'Conditional' | 'Probation';
  calculatedAtDisplay: string;
  createdAtMs: number;
}

export interface CustomerComplaintRecord {
  id: string;
  orgId?: string;
  complaintNumber: string;
  jobOrderNumber?: string;
  customerName: string;
  defectCode?: string;
  severity: DefectSeverity;
  affectedQty: number;
  unit?: string;
  description: string;
  investigationNotes?: string;
  rootCause?: string;
  correctiveAction?: string;
  customerResponse?: string;
  linkedNcrId?: string;
  linkedCapaId?: string;
  status: 'Registered' | 'Under Investigation' | 'CAPA Initiated' | 'Responded' | 'Closed';
  registeredBy: string;
  createdAtDisplay: string;
  closedAtDisplay?: string;
  createdAtMs: number;
}

export interface QualitySettingsRecord {
  id: string;
  orgId?: string;
  defaultInspectionLevel: 'I' | 'II' | 'III';
  defaultAqlCritical: number;
  defaultAqlMajor: number;
  defaultAqlMinor: number;
  enforcePreProductionQcGate: boolean;
  enforceIqcQuarantineBeforeIssue: boolean;
  requireQualityReleaseBeforeShipping: boolean;
  autoCreateNcrOnInspectionReject: boolean;
  updatedBy?: string;
  updatedAtDisplay?: string;
}

export interface AqlPlanResult {
  lotSize: number;
  inspectionLevel: 'I' | 'II' | 'III';
  codeLetter: string;
  sampleSize: number;
  acceptCritical: number;
  rejectCritical: number;
  acceptMajor: number;
  rejectMajor: number;
  acceptMinor: number;
  rejectMinor: number;
}
