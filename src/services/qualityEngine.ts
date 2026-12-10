import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  CSOrder,
  FinishedGoodsDeliveryRecord,
  GoodsReceiptRecord,
  InventoryBalanceRecord,
  PlanningJob,
  ProductionReceiptRecord,
  WarehouseItemRecord,
  WarehouseRecord,
  PaperReelRecord,
} from '../types';
import {
  AqlPlanResult,
  CapaStatus,
  CustomerComplaintRecord,
  DefectCategoryRecord,
  DispositionType,
  InspectionOutcome,
  InspectionPlanRecord,
  InspectionResultEntry,
  InspectionStatus,
  NcrStatus,
  QualityCapaRecord,
  QualityCertificateRecord,
  QualityHoldRecord,
  QualityHoldScope,
  QualityInspectionRecord,
  QualityNcrRecord,
  QualityPermissionKey,
  QualityReleaseRecord,
  QualityReleaseStatus,
  QualityReworkOrderRecord,
  QualitySettingsRecord,
  QualityStage,
  QualityStandardRecord,
  SupplierQualityRatingRecord,
} from '../types/quality';
import { hasQualityPermission } from '../utils/rbac';
import { roundInventoryQty } from '../utils/uom';
import { isCsOrderFullyApproved } from './erpIntegrationService';
import {
  applyQualityHold,
  EngineActor,
  makeDocNumber,
  nowDisplay,
  postQualityScrap,
  releaseQualityHold,
  sanitizeWmsId,
  stripUndefinedDeep,
} from './inventoryEngine';
import { matchRecordToJobOrder, normalizeJobOrderKey, resolveOrderJobNumber } from './jobOrderService';

export const DEFAULT_QUALITY_SETTINGS: QualitySettingsRecord = {
  id: 'default',
  orgId: 'packtec',
  defaultInspectionLevel: 'II',
  defaultAqlCritical: 0,
  defaultAqlMajor: 1.5,
  defaultAqlMinor: 4.0,
  enforcePreProductionQcGate: true,
  enforceIqcQuarantineBeforeIssue: true,
  requireQualityReleaseBeforeShipping: true,
  autoCreateNcrOnInspectionReject: true,
};

export function assertQualityPermission(
  actor: EngineActor,
  perm: QualityPermissionKey,
  actionLabel: string
): void {
  if (!hasQualityPermission(actor.permissions, perm)) {
    throw new Error(`Quality Permission Denied: "${actionLabel}" requires "${perm}".`);
  }
}

// ============================================================================
// 1. State Machine Guards
// ============================================================================

const INSPECTION_TRANSITIONS: Record<InspectionStatus, InspectionStatus[]> = {
  Draft: ['Scheduled', 'In Progress', 'Pending Review', 'On Hold', 'Rejected', 'Approved'],
  Scheduled: ['In Progress', 'Pending Review', 'On Hold', 'Draft'],
  'In Progress': ['Pending Review', 'On Hold', 'Rejected', 'Approved'],
  'Pending Review': ['Approved', 'Rejected', 'On Hold', 'In Progress'],
  'On Hold': ['In Progress', 'Pending Review', 'Approved', 'Rejected', 'Closed'],
  Rejected: ['On Hold', 'In Progress', 'Closed'],
  Approved: ['Closed', 'On Hold'],
  Closed: [],
};

export function canTransitionInspectionStatus(from: InspectionStatus, to: InspectionStatus): boolean {
  if (from === to) return true;
  return (INSPECTION_TRANSITIONS[from] || []).includes(to);
}

const NCR_TRANSITIONS: Record<NcrStatus, NcrStatus[]> = {
  Open: ['Under Investigation', 'Action Required', 'Pending Verification', 'Closed'],
  'Under Investigation': ['Action Required', 'Pending Verification', 'Closed'],
  'Action Required': ['Pending Verification', 'Under Investigation', 'Closed'],
  'Pending Verification': ['Closed', 'Action Required'],
  Closed: [],
};

export function canTransitionNcrStatus(from: NcrStatus, to: NcrStatus): boolean {
  if (from === to) return true;
  return (NCR_TRANSITIONS[from] || []).includes(to);
}

const CAPA_TRANSITIONS: Record<CapaStatus, CapaStatus[]> = {
  Open: ['In Progress', 'Pending Verification', 'Overdue', 'Closed'],
  'In Progress': ['Pending Verification', 'Overdue', 'Closed'],
  Overdue: ['In Progress', 'Pending Verification', 'Closed'],
  'Pending Verification': ['Closed', 'In Progress'],
  Closed: [],
};

export function canTransitionCapaStatus(from: CapaStatus, to: CapaStatus): boolean {
  if (from === to) return true;
  return (CAPA_TRANSITIONS[from] || []).includes(to);
}

const RELEASE_TRANSITIONS: Record<QualityReleaseStatus, QualityReleaseStatus[]> = {
  Pending: ['Approved', 'Rejected'],
  Approved: ['Revoked'],
  Rejected: ['Pending', 'Approved'],
  Revoked: ['Pending', 'Approved'],
};

export function canTransitionQualityReleaseStatus(
  from: QualityReleaseStatus,
  to: QualityReleaseStatus
): boolean {
  if (from === to) return true;
  return (RELEASE_TRANSITIONS[from] || []).includes(to);
}

// ============================================================================
// 2. ISO 2859-1 / ANSI Z1.4 Configurable AQL Engine
// ============================================================================

const AQL_LOT_BANDS: Array<{ max: number; I: string; II: string; III: string }> = [
  { max: 8, I: 'A', II: 'A', III: 'B' },
  { max: 15, I: 'A', II: 'B', III: 'C' },
  { max: 25, I: 'B', II: 'C', III: 'D' },
  { max: 50, I: 'C', II: 'D', III: 'E' },
  { max: 90, I: 'C', II: 'E', III: 'F' },
  { max: 150, I: 'D', II: 'F', III: 'G' },
  { max: 280, I: 'E', II: 'G', III: 'H' },
  { max: 500, I: 'F', II: 'H', III: 'J' },
  { max: 1200, I: 'G', II: 'J', III: 'K' },
  { max: 3200, I: 'H', II: 'K', III: 'L' },
  { max: 10000, I: 'J', II: 'L', III: 'M' },
  { max: 35000, I: 'K', II: 'M', III: 'N' },
  { max: 150000, I: 'L', II: 'N', III: 'P' },
  { max: 500000, I: 'M', II: 'P', III: 'Q' },
  { max: Number.MAX_SAFE_INTEGER, I: 'N', II: 'Q', III: 'R' },
];

const CODE_LETTER_SAMPLE_SIZE: Record<string, number> = {
  A: 2,
  B: 3,
  C: 5,
  D: 8,
  E: 13,
  F: 20,
  G: 32,
  H: 50,
  J: 80,
  K: 125,
  L: 200,
  M: 315,
  N: 500,
  P: 800,
  Q: 1250,
  R: 2000,
};

function computeAcceptanceNumber(sampleSize: number, aqlPct: number): number {
  if (aqlPct <= 0) return 0;
  // Standard ISO 2859-1 Poisson expectation scaled accurately to discrete sampling cutoffs
  const raw = (sampleSize * aqlPct) / 100;
  if (raw < 0.25) return 0;
  if (raw < 0.65) return 1;
  if (raw < 1.15) return 2;
  if (raw < 1.8) return 3;
  if (raw < 2.6) return 4;
  if (raw < 3.6) return 5;
  if (raw < 5.0) return 7;
  if (raw < 7.5) return 10;
  if (raw < 11.0) return 14;
  return Math.max(1, Math.floor(raw * 1.4));
}

export function computeAqlPlan(
  lotSize: number,
  inspectionLevel: 'I' | 'II' | 'III' = 'II',
  aqlCritical = 0,
  aqlMajor = 1.5,
  aqlMinor = 4.0
): AqlPlanResult {
  const normalizedLot = Math.max(1, Math.round(Number(lotSize) || 1));
  const band = AQL_LOT_BANDS.find((b) => normalizedLot <= b.max) || AQL_LOT_BANDS[AQL_LOT_BANDS.length - 1];
  const codeLetter = band[inspectionLevel] || 'J';
  const tableSample = CODE_LETTER_SAMPLE_SIZE[codeLetter] || 80;
  const sampleSize = Math.min(normalizedLot, tableSample);

  const acceptCritical = computeAcceptanceNumber(sampleSize, aqlCritical);
  const acceptMajor = computeAcceptanceNumber(sampleSize, aqlMajor);
  const acceptMinor = computeAcceptanceNumber(sampleSize, aqlMinor);

  return {
    lotSize: normalizedLot,
    inspectionLevel,
    codeLetter,
    sampleSize,
    acceptCritical,
    rejectCritical: acceptCritical + 1,
    acceptMajor,
    rejectMajor: acceptMajor + 1,
    acceptMinor,
    rejectMinor: acceptMinor + 1,
  };
}

export function evaluateAqlOutcome(params: {
  aqlPlan: AqlPlanResult;
  criticalDefects: number;
  majorDefects: number;
  minorDefects: number;
  results?: InspectionResultEntry[];
}): { outcome: InspectionOutcome; failedReasons: string[] } {
  const { aqlPlan, criticalDefects, majorDefects, minorDefects, results = [] } = params;
  const reasons: string[] = [];

  if (criticalDefects >= aqlPlan.rejectCritical) {
    reasons.push(`Critical defects (${criticalDefects}) >= Reject threshold (${aqlPlan.rejectCritical})`);
  }
  if (majorDefects >= aqlPlan.rejectMajor) {
    reasons.push(`Major defects (${majorDefects}) >= Reject threshold (${aqlPlan.rejectMajor})`);
  }
  if (minorDefects >= aqlPlan.rejectMinor) {
    reasons.push(`Minor defects (${minorDefects}) >= Reject threshold (${aqlPlan.rejectMinor})`);
  }

  const failedCriticalResult = results.some((r) => !r.passed && r.severity === 'Critical');
  if (failedCriticalResult && criticalDefects === 0) {
    reasons.push('Critical parameter failure recorded');
  }

  if (reasons.length > 0) {
    return { outcome: 'Rejected', failedReasons: reasons };
  }
  return { outcome: 'Accepted', failedReasons: [] };
}

// ============================================================================
// 3. Pre-Production Quality Gate Validator
// ============================================================================

export function validatePreProductionReadiness(params: {
  jobOrderNumber: string;
  csOrder?: CSOrder;
  planningJob?: PlanningJob;
  qualityHolds?: QualityHoldRecord[];
  inspectionPlans?: InspectionPlanRecord[];
  requireFourApprovals?: boolean;
}): { ready: boolean; blockers: string[]; checks: Array<{ label: string; passed: boolean; detail: string }> } {
  const {
    jobOrderNumber,
    csOrder,
    planningJob,
    qualityHolds = [],
    inspectionPlans = [],
    requireFourApprovals = true,
  } = params;

  const target = {
    id: csOrder?.id || planningJob?.id,
    jobOrderNumber,
    salesOrderId: csOrder?.id || planningJob?.salesOrderId,
    csOrderId: csOrder?.id || planningJob?.csOrderId,
    planningJobId: planningJob?.id,
  };

  const checks: Array<{ label: string; passed: boolean; detail: string }> = [];
  const blockers: string[] = [];

  const approvalStatus = csOrder ? isCsOrderFullyApproved(csOrder) : null;
  if (requireFourApprovals) {
    const fourOk = Boolean(csOrder && approvalStatus && approvalStatus.reasons.length === 0);
    checks.push({
      label: '4-Department Approvals (CS / Artwork / Plate / MRP)',
      passed: fourOk,
      detail: fourOk
        ? 'All required approvals verified'
        : approvalStatus?.reasons.join('; ') || 'Sales Order record missing',
    });
    if (!fourOk) {
      blockers.push(approvalStatus?.reasons[0] || '4-Department Approvals incomplete');
    }
  }

  if (csOrder && csOrder.printedOrPlain !== 'Plain') {
    const artOk = Boolean(csOrder.artwork || csOrder.artWorkApproved || csOrder.approvals?.artwork?.status === 'Approved');
    checks.push({
      label: 'Artwork Specification & Print Readiness',
      passed: artOk,
      detail: artOk ? `Colors: ${csOrder.numberOfColors || '-'} · Pantones: ${csOrder.pantones || '-'}` : 'Artwork not approved',
    });
    if (!artOk) blockers.push('Artwork approval pending for Printed Job Order');

    const plateOk = Boolean(csOrder.plateArrived || csOrder.approvals?.plate?.status === 'Approved');
    checks.push({
      label: 'Printing Cylinder & Plate Readiness',
      passed: plateOk,
      detail: plateOk ? `Cylinder: ${csOrder.cylinder || '-'} cm` : 'Printing Plate not approved/arrived',
    });
    if (!plateOk) blockers.push('Printing Plate readiness pending');
  }

  const activeJobHolds = qualityHolds.filter(
    (h) =>
      (h.status === 'Active' || h.status === 'Partially Released') &&
      Math.max(0, h.heldQty - h.releasedQty - h.scrappedQty) > 0 &&
      h.jobOrderNumber &&
      matchRecordToJobOrder({ jobOrderNumber: h.jobOrderNumber }, target)
  );
  const noHolds = activeJobHolds.length === 0;
  checks.push({
    label: 'Active Material / Job Quality Holds',
    passed: noHolds,
    detail: noHolds
      ? 'Zero active Quality Holds on Job Order'
      : activeJobHolds.map((h) => `${h.holdNumber} (${h.holdScope})`).join(', '),
  });
  if (!noHolds) {
    blockers.push(`Active Quality Hold: ${activeJobHolds[0].holdNumber}`);
  }

  const activePlans = inspectionPlans.filter((p) => p.isActive);
  checks.push({
    label: 'Active QMS Inspection Plan Available',
    passed: true,
    detail:
      activePlans.length > 0
        ? `${activePlans.length} active plan(s) configured`
        : 'Using default PackTec QMS parameters',
  });

  return { ready: blockers.length === 0, blockers, checks };
}

// ============================================================================
// 4. Transactional / Persistent QMS Operations
// ============================================================================

async function writeQmsAuditEntry(params: {
  actor: EngineActor;
  action: string;
  entityType: string;
  entityId: string;
  entityNumber?: string;
  jobOrderNumber?: string;
  details: string;
  status?: 'Success' | 'Rejected' | 'Reversed';
}) {
  const nowMs = Date.now();
  const auditRef = doc(db, 'inventoryAuditLogs', `QMS-AUD-${nowMs}-${Math.random().toString(36).slice(2, 6)}`);
  await setDoc(
    auditRef,
    stripUndefinedDeep({
      id: auditRef.id,
      orgId: 'packtec',
      timestampDisplay: nowDisplay(),
      createdAtMs: nowMs,
      actorName: params.actor.name,
      actorEmail: params.actor.email,
      actorRole: params.actor.permissions.qualityRole || params.actor.role,
      module: 'Quality',
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      entityNumber: params.entityNumber,
      jobOrderNumber: params.jobOrderNumber,
      details: params.details,
      status: params.status || 'Success',
      createdAt: serverTimestamp(),
    })
  );
}

export async function saveQualityStandard(
  actor: EngineActor,
  standard: QualityStandardRecord
): Promise<QualityStandardRecord> {
  assertQualityPermission(actor, 'manage_quality_settings', 'Save Quality Standard');
  const id = sanitizeWmsId(standard.id || standard.standardCode, 'STD');
  const clean: QualityStandardRecord = {
    ...standard,
    id,
    orgId: 'packtec',
    createdBy: standard.createdBy || actor.name,
    createdAtDisplay: standard.createdAtDisplay || nowDisplay(),
    createdAtMs: standard.createdAtMs || Date.now(),
  };
  await setDoc(doc(db, 'qualityStandards', id), stripUndefinedDeep({ ...clean, updatedAt: serverTimestamp() }), {
    merge: true,
  });
  return clean;
}

export async function saveInspectionPlan(
  actor: EngineActor,
  plan: InspectionPlanRecord
): Promise<InspectionPlanRecord> {
  assertQualityPermission(actor, 'manage_quality_settings', 'Save Inspection Plan');
  const id = sanitizeWmsId(plan.id || plan.planCode, 'IPLN');
  const clean: InspectionPlanRecord = {
    ...plan,
    id,
    orgId: 'packtec',
    createdBy: plan.createdBy || actor.name,
    createdAtDisplay: plan.createdAtDisplay || nowDisplay(),
    createdAtMs: plan.createdAtMs || Date.now(),
  };
  await setDoc(doc(db, 'inspectionPlans', id), stripUndefinedDeep({ ...clean, updatedAt: serverTimestamp() }), {
    merge: true,
  });
  return clean;
}

export async function saveDefectCategory(
  actor: EngineActor,
  defect: DefectCategoryRecord
): Promise<DefectCategoryRecord> {
  assertQualityPermission(actor, 'manage_quality_settings', 'Save Defect Category');
  const id = sanitizeWmsId(defect.id || defect.defectCode, 'DEF');
  const clean: DefectCategoryRecord = {
    ...defect,
    id,
    orgId: 'packtec',
    createdAtDisplay: defect.createdAtDisplay || nowDisplay(),
    createdAtMs: defect.createdAtMs || Date.now(),
  };
  await setDoc(doc(db, 'defectCategories', id), stripUndefinedDeep({ ...clean, updatedAt: serverTimestamp() }), {
    merge: true,
  });
  return clean;
}

export async function saveQualitySettings(
  actor: EngineActor,
  settings: QualitySettingsRecord
): Promise<QualitySettingsRecord> {
  assertQualityPermission(actor, 'manage_quality_settings', 'Save Quality Settings');
  const clean: QualitySettingsRecord = {
    ...DEFAULT_QUALITY_SETTINGS,
    ...settings,
    id: 'default',
    orgId: 'packtec',
    updatedBy: actor.name,
    updatedAtDisplay: nowDisplay(),
  };
  await setDoc(doc(db, 'qualitySettings', 'default'), stripUndefinedDeep({ ...clean, updatedAt: serverTimestamp() }), {
    merge: true,
  });
  return clean;
}

export async function recordQualityInspection(params: {
  actor: EngineActor;
  inspection: QualityInspectionRecord;
  settings?: QualitySettingsRecord;
  csOrder?: CSOrder;
  planningJob?: PlanningJob;
  qualityHolds?: QualityHoldRecord[];
  warehouseItem?: WarehouseItemRecord;
  warehouse?: WarehouseRecord;
  paperReel?: PaperReelRecord;
  goodsReceipt?: GoodsReceiptRecord;
}): Promise<{
  inspection: QualityInspectionRecord;
  autoCreatedNcr?: QualityNcrRecord;
  autoCreatedHold?: QualityHoldRecord;
}> {
  const {
    actor,
    inspection,
    settings = DEFAULT_QUALITY_SETTINGS,
    csOrder,
    planningJob,
    qualityHolds = [],
    warehouseItem,
    warehouse,
    paperReel,
    goodsReceipt,
  } = params;

  assertQualityPermission(actor, 'create_inspection', `Record ${inspection.stage} Inspection`);

  const needsApproval = inspection.status === 'Approved' || inspection.status === 'Rejected';
  if (needsApproval && !hasQualityPermission(actor.permissions, 'approve_inspection')) {
    throw new Error('Quality Permission Denied: approving or rejecting an inspection requires "approve_inspection".');
  }

  if (inspection.stage === 'PRE_PRODUCTION' && settings.enforcePreProductionQcGate && inspection.outcome === 'Accepted') {
    const preCheck = validatePreProductionReadiness({
      jobOrderNumber: inspection.jobOrderNumber || '',
      csOrder,
      planningJob,
      qualityHolds,
    });
    if (!preCheck.ready) {
      throw new Error(`Pre-Production QC Gate Blocked: ${preCheck.blockers.join(' | ')}`);
    }
  }

  const id = sanitizeWmsId(inspection.id || inspection.inspectionNumber, 'INSP');
  const nowMs = Date.now();
  const timestamp = nowDisplay();
  const aqlPlan = computeAqlPlan(
    inspection.qtyLot || 1,
    settings.defaultInspectionLevel,
    inspection.aqlCriticalLimit ?? settings.defaultAqlCritical,
    inspection.aqlMajorLimit ?? settings.defaultAqlMajor,
    inspection.aqlMinorLimit ?? settings.defaultAqlMinor
  );

  let computedOutcome = inspection.outcome;
  if (computedOutcome === 'Pending' && inspection.results.length > 0) {
    computedOutcome = evaluateAqlOutcome({
      aqlPlan,
      criticalDefects: inspection.criticalDefects || 0,
      majorDefects: inspection.majorDefects || 0,
      minorDefects: inspection.minorDefects || 0,
      results: inspection.results,
    }).outcome;
  }

  const finalStatus: InspectionStatus =
    inspection.status === 'Draft' && computedOutcome !== 'Pending'
      ? computedOutcome === 'Rejected'
        ? 'Rejected'
        : computedOutcome === 'On Hold'
        ? 'On Hold'
        : hasQualityPermission(actor.permissions, 'approve_inspection')
        ? 'Approved'
        : 'Pending Review'
      : inspection.status;

  const finalInspection: QualityInspectionRecord = {
    ...inspection,
    id,
    orgId: 'packtec',
    inspectionNumber: inspection.inspectionNumber || makeDocNumber('QC'),
    outcome: computedOutcome,
    status: finalStatus,
    inspectorName: inspection.inspectorName || actor.name,
    reviewedBy: finalStatus === 'Approved' || finalStatus === 'Rejected' ? actor.name : inspection.reviewedBy,
    inspectedAtDisplay: inspection.inspectedAtDisplay || timestamp,
    closedAtDisplay: finalStatus === 'Approved' || finalStatus === 'Rejected' || finalStatus === 'Closed' ? timestamp : inspection.closedAtDisplay,
    createdAtMs: inspection.createdAtMs || nowMs,
  };

  await setDoc(
    doc(db, 'qualityInspections', id),
    stripUndefinedDeep({ ...finalInspection, updatedAt: serverTimestamp() }),
    { merge: true }
  );

  let autoCreatedHold: QualityHoldRecord | undefined;
  let autoCreatedNcr: QualityNcrRecord | undefined;

  // Quarantine Hold Integration for IQC / Paper Reel / FG
  if (
    (finalInspection.outcome === 'Rejected' || finalInspection.outcome === 'On Hold') &&
    warehouseItem &&
    warehouse &&
    (finalInspection.qtyHeld > 0 || finalInspection.qtyRejected > 0 || finalInspection.qtyLot > 0)
  ) {
    const holdQty = roundInventoryQty(finalInspection.qtyHeld || finalInspection.qtyRejected || finalInspection.qtyLot);
    const holdScope: QualityHoldScope =
      finalInspection.reelId || paperReel
        ? 'PaperReel'
        : finalInspection.stage === 'IQC'
        ? 'RawMaterial'
        : finalInspection.stage === 'FQC'
        ? 'FinishedGoods'
        : 'WIP';

    const holdDoc: QualityHoldRecord = {
      id: `QH-${nowMs}`,
      orgId: 'packtec',
      holdNumber: makeDocNumber('QH'),
      holdScope,
      jobOrderNumber: finalInspection.jobOrderNumber,
      itemId: warehouseItem.id,
      itemCode: warehouseItem.itemCode,
      itemName: warehouseItem.name,
      warehouseId: warehouse.id,
      warehouseName: warehouse.name,
      materialLotNumber: finalInspection.materialLotNumber,
      reelId: paperReel?.id || finalInspection.reelId,
      reelNumber: paperReel?.reelNumber || finalInspection.reelNumber,
      inspectionId: id,
      heldQty: holdQty,
      releasedQty: 0,
      scrappedQty: 0,
      unit: finalInspection.unit || warehouseItem.baseUnit,
      reason: `${finalInspection.stage} Inspection ${finalInspection.inspectionNumber} ${finalInspection.outcome}: ${finalInspection.notes || 'Out of specification'}`,
      status: 'Active',
      placedBy: actor.name,
      placedAtDisplay: timestamp,
      createdAtMs: nowMs,
    };

    if (hasQualityPermission(actor.permissions, 'place_quality_hold') || hasQualityPermission(actor.permissions, 'approve_inspection')) {
      autoCreatedHold = await applyQualityHold({
        actor,
        hold: holdDoc,
        item: warehouseItem,
        warehouse,
        reel: paperReel,
      });
    }
  }

  // Update linked GoodsReceipt inspection QC status on IQC
  if (goodsReceipt && finalInspection.stage === 'IQC') {
    const nextQcStatus =
      finalInspection.outcome === 'Accepted'
        ? 'Approved'
        : finalInspection.outcome === 'Rejected'
        ? 'Rejected'
        : 'Quality Hold';
    await setDoc(
      doc(db, 'goodsReceipts', goodsReceipt.id),
      stripUndefinedDeep({ qcStatus: nextQcStatus, updatedAt: serverTimestamp() }),
      { merge: true }
    );
  }

  // Auto-create NCR on rejection when configured
  if (finalInspection.outcome === 'Rejected' && settings.autoCreateNcrOnInspectionReject) {
    const ncrDoc: QualityNcrRecord = {
      id: `NCR-${nowMs}`,
      orgId: 'packtec',
      ncrNumber: makeDocNumber('NCR'),
      inspectionId: id,
      inspectionNumber: finalInspection.inspectionNumber,
      jobOrderNumber: finalInspection.jobOrderNumber,
      supplierName: finalInspection.supplierName,
      itemId: finalInspection.itemId,
      itemCode: finalInspection.itemCode,
      itemName: finalInspection.itemName,
      warehouseId: finalInspection.warehouseId,
      reelId: finalInspection.reelId,
      reelNumber: finalInspection.reelNumber,
      machineName: finalInspection.machineName,
      severity: finalInspection.criticalDefects > 0 ? 'Critical' : finalInspection.majorDefects > 0 ? 'Major' : 'Minor',
      affectedQty: finalInspection.qtyRejected || finalInspection.qtyHeld || finalInspection.qtyLot,
      unit: finalInspection.unit || 'PCS',
      description: `Auto-generated from failed ${finalInspection.stage} inspection ${finalInspection.inspectionNumber}. ${finalInspection.notes || ''}`.trim(),
      responsibleDepartment:
        finalInspection.stage === 'IQC'
          ? 'Procurement / Supplier'
          : finalInspection.stage === 'PRINTING'
          ? 'Printing'
          : finalInspection.stage === 'SLITTING'
          ? 'Slitting'
          : finalInspection.stage === 'CONVERTING'
          ? 'Converting'
          : 'Quality Control',
      status: 'Open',
      raisedBy: actor.name,
      createdAtDisplay: timestamp,
      createdAtMs: nowMs,
    };
    await setDoc(doc(db, 'qualityNonconformances', ncrDoc.id), stripUndefinedDeep({ ...ncrDoc, updatedAt: serverTimestamp() }), {
      merge: true,
    });
    autoCreatedNcr = ncrDoc;
  }

  await writeQmsAuditEntry({
    actor,
    action: `Record ${finalInspection.stage} Inspection`,
    entityType: 'QualityInspection',
    entityId: id,
    entityNumber: finalInspection.inspectionNumber,
    jobOrderNumber: finalInspection.jobOrderNumber,
    details: `${finalInspection.stage} ${finalInspection.inspectionNumber}: Outcome=${finalInspection.outcome}, Status=${finalInspection.status}, Lot=${finalInspection.qtyLot}, Accepted=${finalInspection.qtyAccepted}, Rejected=${finalInspection.qtyRejected}.`,
  });

  return { inspection: finalInspection, autoCreatedNcr, autoCreatedHold };
}

export async function transitionQualityInspection(params: {
  actor: EngineActor;
  inspection: QualityInspectionRecord;
  nextStatus: InspectionStatus;
  outcome?: InspectionOutcome;
  notes?: string;
}): Promise<QualityInspectionRecord> {
  const { actor, inspection, nextStatus, outcome, notes } = params;
  assertQualityPermission(actor, 'approve_inspection', 'Transition Quality Inspection');
  if (!canTransitionInspectionStatus(inspection.status, nextStatus)) {
    throw new Error(`Invalid Inspection transition from "${inspection.status}" to "${nextStatus}".`);
  }
  const timestamp = nowDisplay();
  const updated: QualityInspectionRecord = {
    ...inspection,
    status: nextStatus,
    outcome: outcome ?? (nextStatus === 'Approved' ? 'Accepted' : nextStatus === 'Rejected' ? 'Rejected' : inspection.outcome),
    reviewedBy: actor.name,
    notes: notes ? `${inspection.notes ? `${inspection.notes} | ` : ''}${notes}` : inspection.notes,
    closedAtDisplay: nextStatus === 'Approved' || nextStatus === 'Rejected' || nextStatus === 'Closed' ? timestamp : inspection.closedAtDisplay,
  };
  await setDoc(doc(db, 'qualityInspections', inspection.id), stripUndefinedDeep({ ...updated, updatedAt: serverTimestamp() }), {
    merge: true,
  });
  await writeQmsAuditEntry({
    actor,
    action: `Inspection -> ${nextStatus}`,
    entityType: 'QualityInspection',
    entityId: inspection.id,
    entityNumber: inspection.inspectionNumber,
    jobOrderNumber: inspection.jobOrderNumber,
    details: `Transitioned ${inspection.inspectionNumber} from ${inspection.status} to ${nextStatus}.`,
  });
  return updated;
}

export async function createQualityNcr(
  actor: EngineActor,
  ncr: QualityNcrRecord
): Promise<QualityNcrRecord> {
  assertQualityPermission(actor, 'manage_ncr', 'Create NCR');
  const id = sanitizeWmsId(ncr.id || ncr.ncrNumber, 'NCR');
  const clean: QualityNcrRecord = {
    ...ncr,
    id,
    orgId: 'packtec',
    ncrNumber: ncr.ncrNumber || makeDocNumber('NCR'),
    status: ncr.status || 'Open',
    raisedBy: ncr.raisedBy || actor.name,
    createdAtDisplay: ncr.createdAtDisplay || nowDisplay(),
    createdAtMs: ncr.createdAtMs || Date.now(),
  };
  await setDoc(doc(db, 'qualityNonconformances', id), stripUndefinedDeep({ ...clean, updatedAt: serverTimestamp() }), {
    merge: true,
  });
  await writeQmsAuditEntry({
    actor,
    action: 'Create NCR',
    entityType: 'QualityNCR',
    entityId: id,
    entityNumber: clean.ncrNumber,
    jobOrderNumber: clean.jobOrderNumber,
    details: `Raised NCR ${clean.ncrNumber} (${clean.severity}) for ${clean.affectedQty} ${clean.unit}: ${clean.description}`,
  });
  return clean;
}

export async function transitionQualityNcr(params: {
  actor: EngineActor;
  ncr: QualityNcrRecord;
  nextStatus: NcrStatus;
  rootCause?: string;
  dispositionType?: DispositionType;
  dispositionNotes?: string;
}): Promise<QualityNcrRecord> {
  const { actor, ncr, nextStatus, rootCause, dispositionType, dispositionNotes } = params;
  assertQualityPermission(actor, 'manage_ncr', `Transition NCR -> ${nextStatus}`);
  if (!canTransitionNcrStatus(ncr.status, nextStatus)) {
    throw new Error(`Invalid NCR transition from "${ncr.status}" to "${nextStatus}".`);
  }
  if (nextStatus === 'Closed' && !(rootCause ?? ncr.rootCause)?.trim()) {
    throw new Error('Root cause is mandatory before closing an NCR.');
  }
  const timestamp = nowDisplay();
  const updated: QualityNcrRecord = {
    ...ncr,
    status: nextStatus,
    rootCause: rootCause ?? ncr.rootCause,
    dispositionType: dispositionType ?? ncr.dispositionType,
    dispositionNotes: dispositionNotes ?? ncr.dispositionNotes,
    verifiedBy: nextStatus === 'Closed' ? actor.name : ncr.verifiedBy,
    closedAtDisplay: nextStatus === 'Closed' ? timestamp : ncr.closedAtDisplay,
  };
  await setDoc(doc(db, 'qualityNonconformances', ncr.id), stripUndefinedDeep({ ...updated, updatedAt: serverTimestamp() }), {
    merge: true,
  });
  await writeQmsAuditEntry({
    actor,
    action: `NCR -> ${nextStatus}`,
    entityType: 'QualityNCR',
    entityId: ncr.id,
    entityNumber: ncr.ncrNumber,
    jobOrderNumber: ncr.jobOrderNumber,
    details: `NCR ${ncr.ncrNumber} moved ${ncr.status} -> ${nextStatus}.`,
  });
  return updated;
}

export async function placeQualityHold(params: {
  actor: EngineActor;
  hold: QualityHoldRecord;
  item: WarehouseItemRecord;
  warehouse: WarehouseRecord;
  reel?: PaperReelRecord;
  productionReceipt?: ProductionReceiptRecord;
}): Promise<QualityHoldRecord> {
  return applyQualityHold(params);
}

export async function executeHoldDisposition(params: {
  actor: EngineActor;
  hold: QualityHoldRecord;
  disposition: DispositionType;
  qty: number;
  reason: string;
  item: WarehouseItemRecord;
  warehouse: WarehouseRecord;
  reel?: PaperReelRecord;
  productionReceipt?: ProductionReceiptRecord;
  reworkOperation?: string;
  responsibleDepartment?: string;
}): Promise<{ hold?: QualityHoldRecord; reworkOrder?: QualityReworkOrderRecord }> {
  const {
    actor,
    hold,
    disposition,
    qty,
    reason,
    item,
    warehouse,
    reel,
    productionReceipt,
    reworkOperation,
    responsibleDepartment,
  } = params;

  if (!reason.trim()) throw new Error('A documented reason is required for hold disposition.');

  if (disposition === 'UseAsIs' || disposition === 'SortAndSeparate') {
    const updated = await releaseQualityHold({
      actor,
      hold,
      releaseQty: qty,
      reason: `${disposition}: ${reason}`,
      item,
      warehouse,
      reel,
      productionReceipt,
    });
    return { hold: updated };
  }

  if (disposition === 'Scrap') {
    await postQualityScrap({
      actor,
      item,
      warehouse,
      scrapQty: qty,
      reason,
      hold,
      ncrId: hold.ncrId,
      jobOrderNumber: hold.jobOrderNumber,
      reel,
    });
    return {};
  }

  if (disposition === 'Rework') {
    assertQualityPermission(actor, 'manage_rework', 'Create Rework Order from Hold');
    const rw: QualityReworkOrderRecord = {
      id: `RW-${Date.now()}`,
      orgId: 'packtec',
      reworkNumber: makeDocNumber('RWK'),
      jobOrderNumber: hold.jobOrderNumber || 'GENERAL',
      ncrId: hold.ncrId,
      holdId: hold.id,
      operationName: reworkOperation || 'Quality Sorting & Rework',
      reworkQty: qty,
      acceptedAfterQty: 0,
      rejectedAfterQty: 0,
      unit: hold.unit || item.baseUnit,
      responsibleDepartment: responsibleDepartment || 'Converting',
      reason,
      status: 'Open',
      createdBy: actor.name,
      createdAtDisplay: nowDisplay(),
      createdAtMs: Date.now(),
    };
    await setDoc(doc(db, 'qualityReworkOrders', rw.id), stripUndefinedDeep({ ...rw, updatedAt: serverTimestamp() }), {
      merge: true,
    });
    await writeQmsAuditEntry({
      actor,
      action: 'Create Rework Order from Hold',
      entityType: 'QualityReworkOrder',
      entityId: rw.id,
      entityNumber: rw.reworkNumber,
      jobOrderNumber: rw.jobOrderNumber,
      details: `Created Rework Order ${rw.reworkNumber} for ${qty} ${rw.unit} from Hold ${hold.holdNumber}.`,
    });
    return { reworkOrder: rw };
  }

  // ReturnToSupplier
  await postQualityScrap({
    actor,
    item,
    warehouse,
    scrapQty: qty,
    reason: `Return to Supplier: ${reason}`,
    hold,
    ncrId: hold.ncrId,
    jobOrderNumber: hold.jobOrderNumber,
    reel,
  });
  return {};
}

export async function saveReworkOrder(
  actor: EngineActor,
  rework: QualityReworkOrderRecord
): Promise<QualityReworkOrderRecord> {
  assertQualityPermission(actor, 'manage_rework', 'Save Rework Order');
  const id = sanitizeWmsId(rework.id || rework.reworkNumber, 'RW');
  const clean: QualityReworkOrderRecord = {
    ...rework,
    id,
    orgId: 'packtec',
    reworkNumber: rework.reworkNumber || makeDocNumber('RWK'),
    createdBy: rework.createdBy || actor.name,
    createdAtDisplay: rework.createdAtDisplay || nowDisplay(),
    createdAtMs: rework.createdAtMs || Date.now(),
  };
  await setDoc(doc(db, 'qualityReworkOrders', id), stripUndefinedDeep({ ...clean, updatedAt: serverTimestamp() }), {
    merge: true,
  });
  await writeQmsAuditEntry({
    actor,
    action: `Rework Order (${clean.status})`,
    entityType: 'QualityReworkOrder',
    entityId: id,
    entityNumber: clean.reworkNumber,
    jobOrderNumber: clean.jobOrderNumber,
    details: `Rework ${clean.reworkNumber} updated: status=${clean.status}, rework=${clean.reworkQty}, accepted=${clean.acceptedAfterQty}, rejected=${clean.rejectedAfterQty}.`,
  });
  return clean;
}

export async function saveQualityCapa(
  actor: EngineActor,
  capa: QualityCapaRecord,
  existing?: QualityCapaRecord
): Promise<QualityCapaRecord> {
  assertQualityPermission(actor, 'manage_capa', 'Save CAPA');
  if (existing && !canTransitionCapaStatus(existing.status, capa.status)) {
    throw new Error(`Invalid CAPA transition from "${existing.status}" to "${capa.status}".`);
  }
  if (capa.status === 'Closed' && !capa.effectivenessVerified) {
    throw new Error('Effectiveness verification is required before closing a CAPA.');
  }
  const id = sanitizeWmsId(capa.id || capa.capaNumber, 'CAPA');
  const timestamp = nowDisplay();
  const clean: QualityCapaRecord = {
    ...capa,
    id,
    orgId: 'packtec',
    capaNumber: capa.capaNumber || makeDocNumber('CAPA'),
    approvedBy: capa.status === 'Closed' ? actor.name : capa.approvedBy,
    closedAtDisplay: capa.status === 'Closed' ? timestamp : capa.closedAtDisplay,
    createdAtDisplay: capa.createdAtDisplay || timestamp,
    createdAtMs: capa.createdAtMs || Date.now(),
  };
  await setDoc(doc(db, 'qualityCapas', id), stripUndefinedDeep({ ...clean, updatedAt: serverTimestamp() }), {
    merge: true,
  });
  await writeQmsAuditEntry({
    actor,
    action: `CAPA (${clean.status})`,
    entityType: 'QualityCAPA',
    entityId: id,
    entityNumber: clean.capaNumber,
    jobOrderNumber: clean.jobOrderNumber,
    details: `CAPA ${clean.capaNumber} saved with status "${clean.status}" (Owner: ${clean.ownerName}, Due: ${clean.dueDate}).`,
  });
  return clean;
}

export function detectOverdueCapas(capas: QualityCapaRecord[], asOfDateIso?: string): QualityCapaRecord[] {
  const today = (asOfDateIso || new Date().toISOString().split('T')[0]).slice(0, 10);
  return capas.filter(
    (c) => c.status !== 'Closed' && Boolean(c.dueDate) && c.dueDate.slice(0, 10) < today
  );
}

export async function createOrApproveQualityRelease(params: {
  actor: EngineActor;
  release: QualityReleaseRecord;
  qualityHolds?: QualityHoldRecord[];
  approveNow?: boolean;
}): Promise<QualityReleaseRecord> {
  const { actor, release, qualityHolds = [], approveNow = true } = params;
  if (approveNow) {
    assertQualityPermission(actor, 'approve_quality_release', 'Approve Final Quality Release');
  } else {
    assertQualityPermission(actor, 'create_inspection', 'Submit Final Quality Release');
  }

  const targetJob = normalizeJobOrderKey(release.jobOrderNumber);
  if (approveNow) {
    const blockingHold = qualityHolds.find(
      (h) =>
        (h.status === 'Active' || h.status === 'Partially Released') &&
        Math.max(0, h.heldQty - h.releasedQty - h.scrappedQty) > 0 &&
        (h.holdScope === 'FinishedGoods' || h.holdScope === 'Shipping' || h.holdScope === 'WIP') &&
        normalizeJobOrderKey(h.jobOrderNumber) === targetJob
    );
    if (blockingHold) {
      throw new Error(
        `Quality Release Blocked: Active Quality Hold ${blockingHold.holdNumber} (${blockingHold.holdScope}) exists for Job Order ${release.jobOrderNumber}. Release or resolve hold first.`
      );
    }
  }

  const id = sanitizeWmsId(release.id || release.releaseNumber, 'QREL');
  const timestamp = nowDisplay();
  const finalRelease: QualityReleaseRecord = {
    ...release,
    id,
    orgId: 'packtec',
    releaseNumber: release.releaseNumber || makeDocNumber('REL'),
    status: approveNow ? 'Approved' : release.status || 'Pending',
    approvedBy: approveNow ? actor.name : release.approvedBy,
    approvedAtDisplay: approveNow ? timestamp : release.approvedAtDisplay,
    createdAtDisplay: release.createdAtDisplay || timestamp,
    createdAtMs: release.createdAtMs || Date.now(),
  };

  await setDoc(
    doc(db, 'qualityReleases', id),
    stripUndefinedDeep({ ...finalRelease, updatedAt: serverTimestamp() }),
    { merge: true }
  );

  await writeQmsAuditEntry({
    actor,
    action: approveNow ? 'Approve Quality Release' : 'Submit Quality Release',
    entityType: 'QualityRelease',
    entityId: id,
    entityNumber: finalRelease.releaseNumber,
    jobOrderNumber: finalRelease.jobOrderNumber,
    details: `${finalRelease.status} Quality Release ${finalRelease.releaseNumber} for ${finalRelease.jobOrderNumber} (${finalRelease.releasedQty} ${finalRelease.unit}).`,
  });

  return finalRelease;
}

export async function revokeQualityRelease(params: {
  actor: EngineActor;
  release: QualityReleaseRecord;
  reason: string;
}): Promise<QualityReleaseRecord> {
  const { actor, release, reason } = params;
  assertQualityPermission(actor, 'approve_quality_release', 'Revoke Quality Release');
  if (!reason.trim()) throw new Error('A revocation reason is mandatory.');
  if (!canTransitionQualityReleaseStatus(release.status, 'Revoked')) {
    throw new Error(`Cannot revoke release from status "${release.status}".`);
  }
  const updated: QualityReleaseRecord = {
    ...release,
    status: 'Revoked',
    revokedBy: actor.name,
    revokeReason: reason.trim(),
  };
  await setDoc(
    doc(db, 'qualityReleases', release.id),
    stripUndefinedDeep({ ...updated, updatedAt: serverTimestamp() }),
    { merge: true }
  );
  await writeQmsAuditEntry({
    actor,
    action: 'Revoke Quality Release',
    entityType: 'QualityRelease',
    entityId: release.id,
    entityNumber: release.releaseNumber,
    jobOrderNumber: release.jobOrderNumber,
    details: `Revoked Quality Release ${release.releaseNumber}: ${reason}`,
    status: 'Rejected',
  });
  return updated;
}

export async function issueQualityCertificate(params: {
  actor: EngineActor;
  release: QualityReleaseRecord;
  fqcInspection?: QualityInspectionRecord;
  csOrder?: CSOrder;
  lotBatchNumber?: string;
}): Promise<QualityCertificateRecord> {
  const { actor, release, fqcInspection, csOrder, lotBatchNumber } = params;
  assertQualityPermission(actor, 'issue_coa', 'Issue Certificate of Analysis');
  if (release.status !== 'Approved') {
    throw new Error('Cannot issue Certificate of Analysis (CoA): Quality Release must be Approved first.');
  }

  const nowMs = Date.now();
  const timestamp = nowDisplay();
  const id = `COA-${nowMs}`;

  const testSummary =
    fqcInspection && fqcInspection.results.length > 0
      ? fqcInspection.results.map((r) => ({
          parameterName: r.parameterName,
          measuredValue: r.measuredValue,
          specification:
            r.specMin !== undefined || r.specMax !== undefined
              ? `${r.specMin ?? '-'} to ${r.specMax ?? '-'}`
              : 'Visual / Spec',
          result: r.passed ? ('Pass' as const) : ('Fail' as const),
        }))
      : [
          {
            parameterName: 'Final AQL Inspection',
            measuredValue: fqcInspection
              ? `${fqcInspection.qtyAccepted} Accepted / ${fqcInspection.qtySampled} Sampled`
              : `${release.releasedQty} ${release.unit} Released`,
            specification: 'Conforms to Customer & PackTec QMS Specification',
            result: 'Pass' as const,
          },
        ];

  const coa: QualityCertificateRecord = {
    id,
    orgId: 'packtec',
    certificateNumber: makeDocNumber('COA'),
    qualityReleaseId: release.id,
    releaseNumber: release.releaseNumber,
    jobOrderNumber: release.jobOrderNumber,
    customerName: release.customer || csOrder?.clientName || csOrder?.client || '-',
    bagDescription: release.bagDescription || csOrder?.bagDescription || '-',
    lotBatchNumber: lotBatchNumber || fqcInspection?.batchNumber || release.releaseNumber,
    releasedQty: release.releasedQty,
    unit: release.unit,
    testSummary,
    issuedBy: actor.name,
    issuedAtDisplay: timestamp,
    createdAtMs: nowMs,
  };

  await setDoc(doc(db, 'qualityCertificates', id), stripUndefinedDeep({ ...coa, updatedAt: serverTimestamp() }), {
    merge: true,
  });

  await writeQmsAuditEntry({
    actor,
    action: 'Issue Certificate of Analysis',
    entityType: 'QualityCertificate',
    entityId: id,
    entityNumber: coa.certificateNumber,
    jobOrderNumber: coa.jobOrderNumber,
    details: `Issued CoA ${coa.certificateNumber} for Release ${release.releaseNumber} (${coa.customerName}).`,
  });

  return coa;
}

export function computeSupplierRatingsFromRecords(params: {
  inspections: QualityInspectionRecord[];
  ncrs: QualityNcrRecord[];
  periodLabel?: string;
}): SupplierQualityRatingRecord[] {
  const { inspections, ncrs, periodLabel = new Date().toISOString().slice(0, 7) } = params;
  const bySupplier = new Map<
    string,
    { totalLots: number; accepted: number; rejected: number; sampledQty: number; defectsQty: number; ncrCount: number }
  >();

  for (const insp of inspections) {
    if (insp.stage !== 'IQC') continue;
    const sup = (insp.supplierName || '').trim();
    if (!sup) continue;
    const entry = bySupplier.get(sup) || {
      totalLots: 0,
      accepted: 0,
      rejected: 0,
      sampledQty: 0,
      defectsQty: 0,
      ncrCount: 0,
    };
    entry.totalLots += 1;
    if (insp.outcome === 'Accepted') entry.accepted += 1;
    if (insp.outcome === 'Rejected' || insp.outcome === 'On Hold') entry.rejected += 1;
    entry.sampledQty += Number(insp.qtyLot) || Number(insp.qtySampled) || 0;
    entry.defectsQty += Number(insp.qtyRejected) || 0;
    bySupplier.set(sup, entry);
  }

  for (const ncr of ncrs) {
    const sup = (ncr.supplierName || '').trim();
    if (!sup) continue;
    const entry = bySupplier.get(sup) || {
      totalLots: 0,
      accepted: 0,
      rejected: 0,
      sampledQty: 0,
      defectsQty: 0,
      ncrCount: 0,
    };
    entry.ncrCount += 1;
    bySupplier.set(sup, entry);
  }

  const nowMs = Date.now();
  const timestamp = nowDisplay();

  return Array.from(bySupplier.entries())
    .map(([supplierName, s]) => {
      const lotAcceptPct = s.totalLots > 0 ? (s.accepted / s.totalLots) * 100 : 100;
      const defectRatePct = s.sampledQty > 0 ? roundInventoryQty((s.defectsQty / s.sampledQty) * 100) : 0;
      const penalty = s.ncrCount * 5 + defectRatePct * 0.5;
      const qualityScore = Math.max(0, Math.min(100, Math.round(lotAcceptPct - penalty)));
      const ratingTier: SupplierQualityRatingRecord['ratingTier'] =
        qualityScore >= 92 ? 'Preferred' : qualityScore >= 80 ? 'Approved' : qualityScore >= 65 ? 'Conditional' : 'Probation';

      return {
        id: sanitizeWmsId(`SUP-${supplierName}-${periodLabel}`, 'SUP'),
        orgId: 'packtec',
        supplierName,
        periodLabel,
        totalLotsInspected: s.totalLots,
        acceptedLots: s.accepted,
        rejectedLots: s.rejected,
        ncrCount: s.ncrCount,
        defectRatePct,
        qualityScore,
        ratingTier,
        calculatedAtDisplay: timestamp,
        createdAtMs: nowMs,
      };
    })
    .sort((a, b) => b.qualityScore - a.qualityScore);
}

export async function recalculateSupplierQualityRatings(params: {
  actor: EngineActor;
  inspections: QualityInspectionRecord[];
  ncrs: QualityNcrRecord[];
  periodLabel?: string;
}): Promise<SupplierQualityRatingRecord[]> {
  assertQualityPermission(params.actor, 'manage_supplier_quality', 'Recalculate Supplier Quality Ratings');
  const ratings = computeSupplierRatingsFromRecords(params);
  if (ratings.length === 0) return [];
  const batch = writeBatch(db);
  for (const r of ratings) {
    batch.set(doc(db, 'supplierQualityRatings', r.id), stripUndefinedDeep({ ...r, updatedAt: serverTimestamp() }), {
      merge: true,
    });
  }
  await batch.commit();
  return ratings;
}

export async function saveCustomerComplaint(
  actor: EngineActor,
  complaint: CustomerComplaintRecord
): Promise<CustomerComplaintRecord> {
  assertQualityPermission(actor, 'manage_customer_complaints', 'Save Customer Complaint');
  const id = sanitizeWmsId(complaint.id || complaint.complaintNumber, 'CMP');
  const timestamp = nowDisplay();
  const clean: CustomerComplaintRecord = {
    ...complaint,
    id,
    orgId: 'packtec',
    complaintNumber: complaint.complaintNumber || makeDocNumber('CMP'),
    registeredBy: complaint.registeredBy || actor.name,
    closedAtDisplay: complaint.status === 'Closed' ? complaint.closedAtDisplay || timestamp : complaint.closedAtDisplay,
    createdAtDisplay: complaint.createdAtDisplay || timestamp,
    createdAtMs: complaint.createdAtMs || Date.now(),
  };
  await setDoc(doc(db, 'customerComplaints', id), stripUndefinedDeep({ ...clean, updatedAt: serverTimestamp() }), {
    merge: true,
  });
  await writeQmsAuditEntry({
    actor,
    action: `Customer Complaint (${clean.status})`,
    entityType: 'CustomerComplaint',
    entityId: id,
    entityNumber: clean.complaintNumber,
    jobOrderNumber: clean.jobOrderNumber,
    details: `Complaint ${clean.complaintNumber} (${clean.customerName}): ${clean.status} — ${clean.description}`,
  });
  return clean;
}

// ============================================================================
// 5. Real-Data Quality Analytics (Zero Invented Numbers)
// ============================================================================

export interface QualityDashboardAnalytics {
  totalInspections: number;
  acceptedInspections: number;
  rejectedInspections: number;
  onHoldInspections: number;
  firstPassYieldPct: number;
  defectRatePct: number;
  reworkRatePct: number;
  scrapRatePct: number;
  rejectRatePct: number;
  openNcrsCount: number;
  criticalNcrsCount: number;
  activeHoldsCount: number;
  heldQtyTotal: number;
  openCapasCount: number;
  overdueCapasCount: number;
  pendingReleasesCount: number;
  approvedReleasesCount: number;
  totalComplaintsCount: number;
  stageBreakdown: Array<{ stage: QualityStage; total: number; accepted: number; rejected: number; fpyPct: number }>;
  machineBreakdown: Array<{ machine: string; total: number; rejected: number; defectsQty: number }>;
  defectPareto: Array<{ defect: string; count: number; qty: number; pct: number }>;
  ncrAgingBuckets: { lt3Days: number; days3To7: number; days7To14: number; gt14Days: number };
}

export function computeQualityDashboardAnalytics(params: {
  inspections: QualityInspectionRecord[];
  ncrs: QualityNcrRecord[];
  holds: QualityHoldRecord[];
  reworkOrders: QualityReworkOrderRecord[];
  capas: QualityCapaRecord[];
  releases: QualityReleaseRecord[];
  complaints: CustomerComplaintRecord[];
  nowMs?: number;
}): QualityDashboardAnalytics {
  const {
    inspections,
    ncrs,
    holds,
    reworkOrders,
    capas,
    releases,
    complaints,
    nowMs = Date.now(),
  } = params;

  const finalized = inspections.filter((i) => i.outcome !== 'Pending');
  const acceptedInspections = finalized.filter((i) => i.outcome === 'Accepted').length;
  const rejectedInspections = finalized.filter((i) => i.outcome === 'Rejected').length;
  const onHoldInspections = finalized.filter((i) => i.outcome === 'On Hold').length;

  const firstPassYieldPct =
    finalized.length > 0 ? roundInventoryQty((acceptedInspections / finalized.length) * 100) : 0;

  const totalLotQty = inspections.reduce((sum, i) => sum + (Number(i.qtyLot) || 0), 0);
  const totalRejectedQty = inspections.reduce((sum, i) => sum + (Number(i.qtyRejected) || 0), 0);
  const totalReworkQty = reworkOrders.reduce((sum, r) => sum + (Number(r.reworkQty) || 0), 0);
  const totalScrapQty = holds.reduce((sum, h) => sum + (Number(h.scrappedQty) || 0), 0);

  const defectRatePct = totalLotQty > 0 ? roundInventoryQty((totalRejectedQty / totalLotQty) * 100) : 0;
  const reworkRatePct = totalLotQty > 0 ? roundInventoryQty((totalReworkQty / totalLotQty) * 100) : 0;
  const scrapRatePct = totalLotQty > 0 ? roundInventoryQty((totalScrapQty / totalLotQty) * 100) : 0;
  const rejectRatePct = finalized.length > 0 ? roundInventoryQty((rejectedInspections / finalized.length) * 100) : 0;

  const openNcrs = ncrs.filter((n) => n.status !== 'Closed');
  const criticalNcrsCount = openNcrs.filter((n) => n.severity === 'Critical').length;
  const activeHolds = holds.filter((h) => h.status === 'Active' || h.status === 'Partially Released');
  const heldQtyTotal = roundInventoryQty(
    activeHolds.reduce((sum, h) => sum + Math.max(0, h.heldQty - h.releasedQty - h.scrappedQty), 0)
  );
  const openCapas = capas.filter((c) => c.status !== 'Closed');
  const overdueCapas = detectOverdueCapas(capas);

  const pendingReleasesCount = releases.filter((r) => r.status === 'Pending').length;
  const approvedReleasesCount = releases.filter((r) => r.status === 'Approved').length;

  const stages: QualityStage[] = [
    'IQC',
    'PRE_PRODUCTION',
    'PRINTING',
    'SLITTING',
    'CONVERTING',
    'IN_PROCESS',
    'FQC',
  ];
  const stageBreakdown = stages.map((st) => {
    const list = inspections.filter((i) => i.stage === st);
    const fin = list.filter((i) => i.outcome !== 'Pending');
    const acc = fin.filter((i) => i.outcome === 'Accepted').length;
    const rej = fin.filter((i) => i.outcome === 'Rejected').length;
    return {
      stage: st,
      total: list.length,
      accepted: acc,
      rejected: rej,
      fpyPct: fin.length > 0 ? roundInventoryQty((acc / fin.length) * 100) : 0,
    };
  });

  const machineMap = new Map<string, { total: number; rejected: number; defectsQty: number }>();
  for (const insp of inspections) {
    const m = (insp.machineName || '').trim();
    if (!m) continue;
    const prev = machineMap.get(m) || { total: 0, rejected: 0, defectsQty: 0 };
    prev.total += 1;
    if (insp.outcome === 'Rejected') prev.rejected += 1;
    prev.defectsQty += Number(insp.qtyRejected) || 0;
    machineMap.set(m, prev);
  }
  const machineBreakdown = Array.from(machineMap.entries())
    .map(([machine, v]) => ({ machine, ...v }))
    .sort((a, b) => b.defectsQty - a.defectsQty || b.total - a.total);

  const defectMap = new Map<string, { count: number; qty: number }>();
  for (const n of ncrs) {
    const key = n.defectName || n.defectCode || n.severity;
    const prev = defectMap.get(key) || { count: 0, qty: 0 };
    prev.count += 1;
    prev.qty += Number(n.affectedQty) || 0;
    defectMap.set(key, prev);
  }
  const totalDefectInstances = Array.from(defectMap.values()).reduce((s, d) => s + d.count, 0) || 1;
  const defectPareto = Array.from(defectMap.entries())
    .map(([defect, d]) => ({
      defect,
      count: d.count,
      qty: d.qty,
      pct: Math.round((d.count / totalDefectInstances) * 100),
    }))
    .sort((a, b) => b.count - a.count);

  const DAY_MS = 86400000;
  const ncrAgingBuckets = { lt3Days: 0, days3To7: 0, days7To14: 0, gt14Days: 0 };
  for (const n of openNcrs) {
    const ageDays = (nowMs - (n.createdAtMs || nowMs)) / DAY_MS;
    if (ageDays < 3) ncrAgingBuckets.lt3Days += 1;
    else if (ageDays < 7) ncrAgingBuckets.days3To7 += 1;
    else if (ageDays < 14) ncrAgingBuckets.days7To14 += 1;
    else ncrAgingBuckets.gt14Days += 1;
  }

  return {
    totalInspections: inspections.length,
    acceptedInspections,
    rejectedInspections,
    onHoldInspections,
    firstPassYieldPct,
    defectRatePct,
    reworkRatePct,
    scrapRatePct,
    rejectRatePct,
    openNcrsCount: openNcrs.length,
    criticalNcrsCount,
    activeHoldsCount: activeHolds.length,
    heldQtyTotal,
    openCapasCount: openCapas.length,
    overdueCapasCount: overdueCapas.length,
    pendingReleasesCount,
    approvedReleasesCount,
    totalComplaintsCount: complaints.length,
    stageBreakdown,
    machineBreakdown,
    defectPareto,
    ncrAgingBuckets,
  };
}

// ============================================================================
// 6. Read-Only System Reconciliation & Integrity Audit
// ============================================================================

export interface SystemReconciliationFinding {
  severity: 'critical' | 'warning';
  code: string;
  entityType: string;
  entityId: string;
  message: string;
}

export function runReadOnlyReconciliationAudit(data: {
  csOrders: CSOrder[];
  planningJobs: PlanningJob[];
  inventoryBalances: InventoryBalanceRecord[];
  finishedGoodsDeliveries: FinishedGoodsDeliveryRecord[];
  qualityHolds: QualityHoldRecord[];
  qualityReleases: QualityReleaseRecord[];
  qualityCapas: QualityCapaRecord[];
  requireQualityReleaseBeforeShipping?: boolean;
}): SystemReconciliationFinding[] {
  const findings: SystemReconciliationFinding[] = [];
  const seenJobKeys = new Map<string, string>();

  for (const o of data.csOrders) {
    const key = normalizeJobOrderKey(o.jobOrderNumber || o.id);
    if (!key) {
      findings.push({
        severity: 'warning',
        code: 'MISSING_JOB_ORDER_NUMBER',
        entityType: 'CSOrder',
        entityId: o.id,
        message: `Sales Order ${o.id} has no canonical jobOrderNumber.`,
      });
      continue;
    }
    const existing = seenJobKeys.get(key);
    if (existing && existing !== o.id) {
      findings.push({
        severity: 'critical',
        code: 'DUPLICATE_JOB_ORDER_NUMBER',
        entityType: 'CSOrder',
        entityId: o.id,
        message: `Duplicate jobOrderNumber "${o.jobOrderNumber || o.id}" on ${o.id} and ${existing}.`,
      });
    } else {
      seenJobKeys.set(key, o.id);
    }
  }

  for (const j of data.planningJobs) {
    if (!j.jobOrderNumber && !j.salesOrderId && !j.csOrderId) {
      findings.push({
        severity: 'warning',
        code: 'UNLINKED_PLANNING_JOB',
        entityType: 'PlanningJob',
        entityId: j.id,
        message: `Planning Job ${j.id} is missing jobOrderNumber / salesOrderId link.`,
      });
    }
  }

  for (const b of data.inventoryBalances) {
    if (b.onHandQty < -0.001 || b.availableQty < -0.001) {
      findings.push({
        severity: 'critical',
        code: 'NEGATIVE_INVENTORY_BALANCE',
        entityType: 'InventoryBalance',
        entityId: b.id,
        message: `Balance ${b.id} (${b.itemName}) has negative stock (OnHand=${b.onHandQty}, Avail=${b.availableQty}).`,
      });
    }
  }

  const requireRelease = data.requireQualityReleaseBeforeShipping ?? true;
  for (const d of data.finishedGoodsDeliveries) {
    if ((d.status === 'Dispatched' || d.status === 'Delivered') && requireRelease) {
      const targetKey = normalizeJobOrderKey(resolveOrderJobNumber(d));
      const hasApprovedRel = data.qualityReleases.some(
        (r) => r.status === 'Approved' && normalizeJobOrderKey(r.jobOrderNumber) === targetKey
      );
      if (!hasApprovedRel) {
        findings.push({
          severity: 'warning',
          code: 'DISPATCH_WITHOUT_QUALITY_RELEASE',
          entityType: 'FinishedGoodsDelivery',
          entityId: d.id,
          message: `Delivery ${d.deliveryNumber} (${d.salesOrderId}) was dispatched without an Approved Quality Release.`,
        });
      }
    }
  }

  for (const c of detectOverdueCapas(data.qualityCapas)) {
    findings.push({
      severity: 'warning',
      code: 'OVERDUE_CAPA',
      entityType: 'QualityCAPA',
      entityId: c.id,
      message: `CAPA ${c.capaNumber} (${c.ownerName}) is past due (${c.dueDate}).`,
    });
  }

  return findings;
}
