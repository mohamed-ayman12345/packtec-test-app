import {
  ApprovalDepartmentKey,
  ApprovalHistoryEntry,
  ApprovalStatus,
  CSOrder,
  DepartmentApprovalRecord,
  OrderSpecHashes,
} from '../types';
import { UserPermissions } from '../utils/rbac';

export const APPROVAL_DEPARTMENTS: ApprovalDepartmentKey[] = ['cs', 'artwork', 'plate', 'mrp'];

function stableHash(input: unknown): string {
  const json = JSON.stringify(input ?? '');
  let hash = 2166136261;
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `h_${(hash >>> 0).toString(16)}`;
}

export function computeOrderSpecHashes(order: Partial<CSOrder>): OrderSpecHashes {
  return {
    cs: stableHash({
      client: order.clientName || order.client,
      bagType: order.bagType,
      width: order.width,
      gast: order.gast,
      length: order.length,
      sealing: order.sealing,
      orderQty: order.bagsQuantity ?? order.orderQty,
      deliveryDate: order.deliveryDate,
      deliveryType: order.deliveryType,
      handType: order.handType,
      handColor: order.handColor,
      patchColor: order.patchColor,
      paperType: order.paperType,
      gsm: order.gmm2,
      paperColor: order.paperColor,
      packagingType: order.packagingType,
      bagsPerPack: order.bagsPerPack,
    }),
    artwork: stableHash({
      printedOrPlain: order.printedOrPlain,
      numberOfColors: order.numberOfColors,
      pantones: order.pantones,
      designStatus: order.designStatus,
      mainDesignFile: order.mainDesignFile,
      additionalDesignFile: order.additionalDesignFile,
      printingCoverage: order.printingCoverage,
      artworkAssets: (order.artworkAssets || []).map((a) => `${a.slot}:${a.versionNumber}:${a.fileName}`),
      bag3dConfigId: order.bag3dConfigId,
      bag3dVersionNumber: order.bag3dVersionNumber,
    }),
    plate: stableHash({
      printedOrPlain: order.printedOrPlain,
      plate: order.plate,
      cylinder: order.cylinder,
      numberOfColors: order.numberOfColors,
      bagType: order.bagType,
      width: order.width,
      length: order.length,
      gast: order.gast,
    }),
    mrp: stableHash({
      orderQty: order.bagsQuantity ?? order.orderQty,
      paperType: order.paperType,
      gsm: order.gmm2,
      paperWidth: order.paperWidth,
      paperColor: order.paperColor,
      cartonDimension: order.cartonDimension,
      cartonWidth: order.cartonWidth,
      cartonLength: order.cartonLength,
      cartonHeight: order.cartonHeight,
      bomLines: (order.bomLines || []).map((l) => `${l.itemCode || l.stockId}:${l.qty}:${l.unit}`),
    }),
  };
}

export function isDepartmentRequiredForOrder(order: Partial<CSOrder>, dept: ApprovalDepartmentKey): boolean {
  if (dept === 'cs') return order.requiresCsApproval !== false;
  if (dept === 'artwork') {
    if (order.requiresArtworkApproval === false) return false;
    if (order.printedOrPlain === 'Plain') return false;
    return true;
  }
  if (dept === 'plate') {
    if (order.requiresArtworkApproval === false) return false;
    if (order.printedOrPlain === 'Plain') return false;
    return true;
  }
  if (dept === 'mrp') return order.requiresMrpApproval !== false;
  return true;
}

export function isPlainOrExternalPrintingOrder(input: {
  printedOrPlain?: string;
  isExternalPrinting?: boolean;
  printStatus?: string;
  colorsCount?: number | '-';
  numberOfColors?: number | string;
}): boolean {
  if (input.printedOrPlain === 'Plain') return true;
  if (input.isExternalPrinting || input.printStatus === 'OUT') return true;
  if (input.colorsCount !== undefined && input.colorsCount !== '-' && Number(input.colorsCount) <= 0) {
    return true;
  }
  if (input.numberOfColors !== undefined && input.numberOfColors !== '-' && input.numberOfColors !== '' && Number(input.numberOfColors) <= 0) {
    return true;
  }
  return false;
}

export function resolveInitialManufacturingStage(input: {
  printedOrPlain?: string;
  isExternalPrinting?: boolean;
  printStatus?: string;
  colorsCount?: number | '-';
  numberOfColors?: number | string;
}): 'Printing' | 'Converting' {
  return isPlainOrExternalPrintingOrder(input) ? 'Converting' : 'Printing';
}

export function canScheduleJobInPrinting(input: {
  printedOrPlain?: string;
  isExternalPrinting?: boolean;
  printStatus?: string;
  colorsCount?: number | '-';
  numberOfColors?: number | string;
}): { allowed: boolean; reason?: string } {
  if (input.printedOrPlain === 'Plain') {
    return {
      allowed: false,
      reason: 'Plain orders skip Printing and route directly to Converting.',
    };
  }
  if (input.isExternalPrinting || input.printStatus === 'OUT') {
    return {
      allowed: false,
      reason: 'External printing (OUT) orders route directly to Converting.',
    };
  }
  if (
    (input.colorsCount !== undefined && input.colorsCount !== '-' && Number(input.colorsCount) <= 0) ||
    (input.numberOfColors !== undefined && input.numberOfColors !== '-' && input.numberOfColors !== '' && Number(input.numberOfColors) <= 0)
  ) {
    return {
      allowed: false,
      reason: 'Orders with 0 colors route directly to Converting.',
    };
  }
  return { allowed: true };
}

export function resolveNormalizedApprovals(order: Partial<CSOrder>): Record<ApprovalDepartmentKey, DepartmentApprovalRecord> {
  const existing = order.approvals;
  const resolveLegacyStatus = (dept: ApprovalDepartmentKey): ApprovalStatus => {
    const rec = existing?.[dept];
    if (rec?.status === 'Approved' || rec?.status === 'Rejected' || rec?.status === 'Pending') {
      return rec.status;
    }
    if (dept === 'cs') return order.csRevised || order.markAsRevised ? 'Approved' : order.csRejectedReason ? 'Rejected' : 'Pending';
    if (dept === 'artwork') return order.artwork || order.artWorkApproved ? 'Approved' : order.artworkRejectedReason ? 'Rejected' : 'Pending';
    if (dept === 'plate') return order.plateArrived ? 'Approved' : order.plateRejectedReason ? 'Rejected' : 'Pending';
    if (dept === 'mrp') return order.mrp ? 'Approved' : order.mrpRejectedReason ? 'Rejected' : 'Pending';
    return 'Pending';
  };

  return {
    cs: {
      ...(existing?.cs || {}),
      department: 'cs',
      status: resolveLegacyStatus('cs'),
      approvedBy: existing?.cs?.approvedBy || order.revisedBy,
      approvedAt: existing?.cs?.approvedAt || order.csApprovedAt || order.reviseDate,
      rejectionReason: existing?.cs?.rejectionReason || order.csRejectedReason,
    },
    artwork: {
      ...(existing?.artwork || {}),
      department: 'artwork',
      status: resolveLegacyStatus('artwork'),
      approvedBy: existing?.artwork?.approvedBy || order.artworkApprovedBy,
      approvedAt: existing?.artwork?.approvedAt || order.artworkApprovedAt || order.artWorkApprovalDate,
      rejectionReason: existing?.artwork?.rejectionReason || order.artworkRejectedReason,
    },
    plate: {
      ...(existing?.plate || {}),
      department: 'plate',
      status: resolveLegacyStatus('plate'),
      approvedBy: existing?.plate?.approvedBy || order.plateApprovedBy,
      approvedAt: existing?.plate?.approvedAt || order.plateApprovedAt || order.plateArrivalDate,
      rejectionReason: existing?.plate?.rejectionReason || order.plateRejectedReason,
      comment: existing?.plate?.comment || order.plateComment,
    },
    mrp: {
      ...(existing?.mrp || {}),
      department: 'mrp',
      status: resolveLegacyStatus('mrp'),
      approvedBy: existing?.mrp?.approvedBy || order.mrpApprovedBy,
      approvedAt: existing?.mrp?.approvedAt || order.mrpApprovedAt || order.mrpApprovalDate,
      rejectionReason: existing?.mrp?.rejectionReason || order.mrpRejectedReason,
    },
  };
}

export function canUserApproveDepartment(
  perms: UserPermissions,
  userRole: string | undefined,
  csRole: string | undefined,
  dept: ApprovalDepartmentKey
): boolean {
  if (perms.isAdmin) return true;
  if (dept === 'cs') {
    return perms.canAccessCS || csRole === 'CS Agent' || csRole === 'Manager' || userRole === 'Manager';
  }
  if (dept === 'artwork') {
    return csRole === 'ArtWork' || csRole === 'Manager' || perms.canAccessCS;
  }
  if (dept === 'plate') {
    return csRole === 'ArtWork' || csRole === 'Manager' || perms.canAccessCS || perms.canAccessPlanningSystem;
  }
  if (dept === 'mrp') {
    return perms.canAccessMRPMaterials || perms.canAccessPlanningSystem || csRole === 'Manager';
  }
  return false;
}

export function applyDepartmentDecision(
  order: CSOrder,
  params: {
    department: ApprovalDepartmentKey;
    decision: 'Approved' | 'Rejected' | 'Pending';
    actorName: string;
    actorEmail?: string;
    actorRole?: string;
    reason?: string;
    comment?: string;
  }
): {
  updatedFields: Partial<CSOrder>;
  historyEntry: ApprovalHistoryEntry;
} {
  const { department, decision, actorName, actorEmail, actorRole, reason, comment } = params;
  if (decision === 'Rejected' && (!reason || !reason.trim())) {
    throw new Error('Rejection reason is mandatory when rejecting a department approval.');
  }

  const nowIso = new Date().toISOString();
  const hashes = computeOrderSpecHashes(order);
  const currentApprovals = resolveNormalizedApprovals(order);

  const nextRecord: DepartmentApprovalRecord = {
    ...currentApprovals[department],
    department,
    status: decision,
    specHash: hashes[department],
    comment: comment?.trim() || currentApprovals[department].comment,
  };

  if (decision === 'Approved') {
    nextRecord.approvedBy = actorName;
    nextRecord.approvedByEmail = actorEmail;
    nextRecord.approvedAt = nowIso;
    nextRecord.rejectionReason = undefined;
    nextRecord.rejectedBy = undefined;
    nextRecord.rejectedAt = undefined;
  } else if (decision === 'Rejected') {
    nextRecord.rejectedBy = actorName;
    nextRecord.rejectedAt = nowIso;
    nextRecord.rejectionReason = reason!.trim();
    nextRecord.approvedBy = undefined;
    nextRecord.approvedAt = undefined;
  } else {
    nextRecord.approvedBy = undefined;
    nextRecord.approvedAt = undefined;
    nextRecord.rejectedBy = undefined;
    nextRecord.rejectedAt = undefined;
    nextRecord.rejectionReason = undefined;
  }

  const nextApprovals: Record<ApprovalDepartmentKey, DepartmentApprovalRecord> = {
    ...currentApprovals,
    [department]: nextRecord,
  };

  const historyEntry: ApprovalHistoryEntry = {
    id: `app_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    department,
    action: decision === 'Pending' ? 'Reset' : decision,
    actorName,
    actorEmail,
    actorRole,
    timestamp: nowIso,
    reason: decision === 'Rejected' ? reason!.trim() : undefined,
    comment: comment?.trim() || undefined,
  };

  const updatedFields: Partial<CSOrder> = {
    approvals: nextApprovals,
    approvalSpecHashes: hashes,
    approvalHistory: [historyEntry, ...(order.approvalHistory || [])].slice(0, 120),
  };

  // Sync legacy boolean & metadata fields for full backward compatibility
  if (department === 'cs') {
    updatedFields.csRevised = decision === 'Approved';
    updatedFields.markAsRevised = decision === 'Approved';
    if (decision === 'Approved') {
      updatedFields.revisedBy = actorName;
      updatedFields.csApprovedAt = nowIso;
      updatedFields.reviseDate = nowIso.slice(0, 10);
      updatedFields.csRejectedReason = '';
    } else if (decision === 'Rejected') {
      updatedFields.csRejectedReason = reason!.trim();
    }
  } else if (department === 'artwork') {
    updatedFields.artwork = decision === 'Approved';
    updatedFields.artWorkApproved = decision === 'Approved';
    if (decision === 'Approved') {
      updatedFields.artworkApprovedBy = actorName;
      updatedFields.artworkApprovedAt = nowIso;
      updatedFields.artWorkApprovalDate = nowIso.slice(0, 10);
      updatedFields.artworkRejectedReason = '';
    } else if (decision === 'Rejected') {
      updatedFields.artworkRejectedReason = reason!.trim();
    }
  } else if (department === 'plate') {
    updatedFields.plateArrived = decision === 'Approved';
    if (decision === 'Approved') {
      updatedFields.plateApprovedBy = actorName;
      updatedFields.plateApprovedAt = nowIso;
      updatedFields.plateArrivalDate = nowIso.slice(0, 10);
      updatedFields.plateRejectedReason = '';
    } else if (decision === 'Rejected') {
      updatedFields.plateRejectedReason = reason!.trim();
    }
    if (comment?.trim()) {
      updatedFields.plateComment = comment.trim();
    }
  } else if (department === 'mrp') {
    updatedFields.mrp = decision === 'Approved';
    if (decision === 'Approved') {
      updatedFields.mrpApprovedBy = actorName;
      updatedFields.mrpApprovedAt = nowIso;
      updatedFields.mrpApprovalDate = nowIso.slice(0, 10);
      updatedFields.mrpRejectedReason = '';
    } else if (decision === 'Rejected') {
      updatedFields.mrpRejectedReason = reason!.trim();
    }
  }

  // If a department approval becomes Rejected or Pending after transfer, flag transfer lock / require re-transfer unless already in active production
  if (decision !== 'Approved' && order.transferredToManufacturing && !order.transferLocked) {
    updatedFields.transferredToManufacturing = false;
  }

  return { updatedFields, historyEntry };
}

export function detectSelectiveReapprovalInvalidations(
  prevOrder: CSOrder,
  nextOrder: CSOrder,
  actorName: string
): {
  invalidatedDepartments: ApprovalDepartmentKey[];
  patchedFields: Partial<CSOrder>;
} {
  const prevHashes = prevOrder.approvalSpecHashes || computeOrderSpecHashes(prevOrder);
  const nextHashes = computeOrderSpecHashes(nextOrder);
  const currentApprovals = resolveNormalizedApprovals(nextOrder);
  const nowIso = new Date().toISOString();

  const invalidated: ApprovalDepartmentKey[] = [];
  const nextApprovals = { ...currentApprovals };
  const addedHistory: ApprovalHistoryEntry[] = [];
  const patchedFields: Partial<CSOrder> = {
    approvalSpecHashes: nextHashes,
  };

  for (const dept of APPROVAL_DEPARTMENTS) {
    if (prevHashes[dept] && prevHashes[dept] !== nextHashes[dept] && currentApprovals[dept].status === 'Approved') {
      invalidated.push(dept);
      nextApprovals[dept] = {
        ...currentApprovals[dept],
        status: 'Pending',
        invalidatedAt: nowIso,
        invalidatedReason: `${dept.toUpperCase()} specifications were edited by ${actorName}. Re-approval required.`,
      };
      addedHistory.push({
        id: `inv_${dept}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        department: dept,
        action: 'Invalidated',
        actorName,
        timestamp: nowIso,
        reason: `Specification hash changed (${prevHashes[dept]} -> ${nextHashes[dept]})`,
      });

      if (dept === 'cs') {
        patchedFields.csRevised = false;
        patchedFields.markAsRevised = false;
      } else if (dept === 'artwork') {
        patchedFields.artwork = false;
        patchedFields.artWorkApproved = false;
      } else if (dept === 'plate') {
        patchedFields.plateArrived = false;
      } else if (dept === 'mrp') {
        patchedFields.mrp = false;
      }
    }
  }

  if (invalidated.length > 0) {
    patchedFields.approvals = nextApprovals;
    patchedFields.approvalHistory = [...addedHistory, ...(nextOrder.approvalHistory || [])].slice(0, 120);
    if (nextOrder.transferredToManufacturing && !nextOrder.transferLocked) {
      patchedFields.transferredToManufacturing = false;
    }
  }

  return { invalidatedDepartments: invalidated, patchedFields };
}

export function validateTransferGate(order: Partial<CSOrder>): {
  canTransfer: boolean;
  pendingDepartments: ApprovalDepartmentKey[];
  rejectedDepartments: ApprovalDepartmentKey[];
  summaryText: string;
} {
  if (order.isDraft) {
    return {
      canTransfer: false,
      pendingDepartments: [...APPROVAL_DEPARTMENTS],
      rejectedDepartments: [],
      summaryText: 'Order is still a Draft. Save & finalize the Sales Order before transfer.',
    };
  }
  if (order.isCancelled) {
    return {
      canTransfer: false,
      pendingDepartments: [],
      rejectedDepartments: [],
      summaryText: 'Order is cancelled and cannot be transferred to Manufacturing.',
    };
  }

  const approvals = resolveNormalizedApprovals(order);
  const pendingDepartments: ApprovalDepartmentKey[] = [];
  const rejectedDepartments: ApprovalDepartmentKey[] = [];

  for (const dept of APPROVAL_DEPARTMENTS) {
    if (!isDepartmentRequiredForOrder(order, dept)) continue;
    const status = approvals[dept].status;
    if (status === 'Rejected') rejectedDepartments.push(dept);
    else if (status !== 'Approved') pendingDepartments.push(dept);
  }

  const canTransfer = pendingDepartments.length === 0 && rejectedDepartments.length === 0;
  let summaryText = 'All 4 required approvals (CS, Artwork, Plate, MRP) are Approved.';
  if (!canTransfer) {
    const parts: string[] = [];
    if (rejectedDepartments.length > 0) parts.push(`Rejected: ${rejectedDepartments.map((d) => d.toUpperCase()).join(', ')}`);
    if (pendingDepartments.length > 0) parts.push(`Pending: ${pendingDepartments.map((d) => d.toUpperCase()).join(', ')}`);
    summaryText = `Transfer locked — ${parts.join(' | ')}`;
  }

  return { canTransfer, pendingDepartments, rejectedDepartments, summaryText };
}
