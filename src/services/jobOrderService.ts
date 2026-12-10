import {
  ArtworkVersionRecord,
  Bag3DConfig,
  CSOrder,
  FinishedGoodsDeliveryRecord,
  GoodsReceiptRecord,
  MaterialIssueRecord,
  MaterialPurchaseRequestRecord,
  MaterialReservationRecord,
  PlanningJob,
  ProductionReceiptRecord,
  QualityHoldRecord,
  QualityInspectionRecord,
  QualityNcrRecord,
  QualityReleaseRecord,
  QualityReleaseStatus,
  WipInventoryRecord,
} from '../types';

export function normalizeJobOrderKey(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toUpperCase();
}

export function resolveOrderJobNumber(
  order?: {
    id?: string;
    jobOrderNumber?: string;
    salesOrderId?: string;
    csOrderId?: string;
    planningJobId?: string;
    manufacturingOrderId?: string;
  },
  secondary?: {
    id?: string;
    jobOrderNumber?: string;
    salesOrderId?: string;
    csOrderId?: string;
    planningJobId?: string;
    manufacturingOrderId?: string;
  }
): string {
  const candidates = [
    order?.jobOrderNumber,
    secondary?.jobOrderNumber,
    order?.salesOrderId,
    secondary?.salesOrderId,
    order?.csOrderId,
    secondary?.csOrderId,
    order?.planningJobId,
    secondary?.planningJobId,
    order?.manufacturingOrderId,
    secondary?.manufacturingOrderId,
    order?.id,
    secondary?.id,
  ];
  for (const val of candidates) {
    const trimmed = String(val || '').trim();
    if (trimmed) return trimmed;
  }
  return '';
}

export function isJobOrderNumberUnique(
  candidate: string,
  csOrders: CSOrder[],
  planningJobs: PlanningJob[],
  excludeDocId?: string
): { unique: boolean; conflictSource?: 'csOrders' | 'planningJobs'; conflictId?: string } {
  const normalized = normalizeJobOrderKey(candidate);
  if (!normalized) {
    return { unique: false };
  }

  for (const o of csOrders) {
    if (excludeDocId && (o.id === excludeDocId || o.csOrderId === excludeDocId || o.salesOrderId === excludeDocId)) {
      continue;
    }
    const oKey = normalizeJobOrderKey(o.jobOrderNumber || o.id);
    if (oKey === normalized || normalizeJobOrderKey(o.id) === normalized) {
      return { unique: false, conflictSource: 'csOrders', conflictId: o.id };
    }
  }

  for (const j of planningJobs) {
    if (
      excludeDocId &&
      (j.id === excludeDocId || j.csOrderId === excludeDocId || j.salesOrderId === excludeDocId || j.planningJobId === excludeDocId)
    ) {
      continue;
    }
    const jKey = normalizeJobOrderKey(j.jobOrderNumber || j.id);
    if (jKey === normalized || normalizeJobOrderKey(j.id) === normalized) {
      return { unique: false, conflictSource: 'planningJobs', conflictId: j.id };
    }
  }

  return { unique: true };
}

export function generateUniqueJobOrderNumber(
  csOrders: CSOrder[],
  planningJobs: PlanningJob[],
  prefix = 'JO'
): string {
  const yearPrefix = new Date().getFullYear().toString().slice(-2);
  let maxSeq = 1000;

  const inspectId = (val?: string) => {
    const clean = String(val || '').trim();
    const digitsMatch = clean.match(/(\d{4,8})$/);
    if (digitsMatch) {
      const n = Number(digitsMatch[1]);
      if (Number.isFinite(n) && n >= maxSeq && n < 99999999) {
        maxSeq = n;
      }
    }
  };

  csOrders.forEach((o) => {
    inspectId(o.jobOrderNumber);
    inspectId(o.id);
  });
  planningJobs.forEach((j) => {
    inspectId(j.jobOrderNumber);
    inspectId(j.id);
  });

  for (let attempt = 1; attempt <= 500; attempt++) {
    const seq = maxSeq + attempt;
    const candidate = `${prefix}-${yearPrefix}-${String(seq).padStart(4, '0')}`;
    if (isJobOrderNumberUnique(candidate, csOrders, planningJobs).unique) {
      return candidate;
    }
  }

  return `${prefix}-${yearPrefix}-${Date.now().toString().slice(-6)}`;
}

export function matchRecordToJobOrder(
  record: {
    jobOrderNumber?: string;
    salesOrderId?: string;
    csOrderId?: string;
    planningJobId?: string;
    manufacturingOrderId?: string;
    id?: string;
  },
  target: {
    id?: string;
    jobOrderNumber?: string;
    salesOrderId?: string;
    csOrderId?: string;
    planningJobId?: string;
    manufacturingOrderId?: string;
  }
): boolean {
  const targetKeys = new Set(
    [
      target.jobOrderNumber,
      target.salesOrderId,
      target.csOrderId,
      target.planningJobId,
      target.manufacturingOrderId,
      target.id,
    ]
      .map(normalizeJobOrderKey)
      .filter(Boolean)
  );
  if (targetKeys.size === 0) return false;

  const recKeys = [
    record.jobOrderNumber,
    record.salesOrderId,
    record.csOrderId,
    record.planningJobId,
    record.manufacturingOrderId,
  ]
    .map(normalizeJobOrderKey)
    .filter(Boolean);

  return recKeys.some((k) => targetKeys.has(k));
}

export interface GlobalJobSearchHit {
  jobOrderNumber: string;
  customer: string;
  brand?: string;
  bagDescription: string;
  csOrder?: CSOrder;
  planningJob?: PlanningJob;
  artworkVersionsCount: number;
  has3dConfig: boolean;
  bag3dApproved: boolean;
  reservationsCount: number;
  issuesCount: number;
  wipRecordsCount: number;
  fgReceiptsCount: number;
  deliveriesCount: number;
  purchaseRequestsCount: number;
  goodsReceiptsCount: number;
  qcInspectionsCount: number;
  openNcrsCount: number;
  activeHoldsCount: number;
  qualityReleaseStatus?: QualityReleaseStatus;
  overallStatus: string;
}

export function searchJobOrdersGlobally(
  query: string,
  data: {
    csOrders: CSOrder[];
    planningJobs: PlanningJob[];
    artworkVersions?: ArtworkVersionRecord[];
    bag3dConfigs?: Bag3DConfig[];
    materialReservations: MaterialReservationRecord[];
    materialIssues: MaterialIssueRecord[];
    wipInventory: WipInventoryRecord[];
    productionReceipts: ProductionReceiptRecord[];
    finishedGoodsDeliveries: FinishedGoodsDeliveryRecord[];
    materialPurchaseRequests: MaterialPurchaseRequestRecord[];
    goodsReceipts: GoodsReceiptRecord[];
    qualityInspections?: QualityInspectionRecord[];
    qualityNcrs?: QualityNcrRecord[];
    qualityHolds?: QualityHoldRecord[];
    qualityReleases?: QualityReleaseRecord[];
  }
): GlobalJobSearchHit[] {
  const q = query.trim().toLowerCase();
  const byJobKey = new Map<string, { cs?: CSOrder; pj?: PlanningJob }>();

  for (const o of data.csOrders) {
    const key = normalizeJobOrderKey(o.jobOrderNumber || o.id);
    if (!key) continue;
    const prev = byJobKey.get(key) || {};
    byJobKey.set(key, { ...prev, cs: o });
  }

  for (const j of data.planningJobs) {
    const key = normalizeJobOrderKey(j.jobOrderNumber || j.salesOrderId || j.csOrderId || j.id);
    if (!key) continue;
    const prev = byJobKey.get(key) || {};
    byJobKey.set(key, { ...prev, pj: j });
  }

  const hits: GlobalJobSearchHit[] = [];

  for (const [, entry] of byJobKey.entries()) {
    const cs = entry.cs;
    const pj = entry.pj;
    const jobOrderNumber = resolveOrderJobNumber({
      id: cs?.id || pj?.id || '',
      jobOrderNumber: cs?.jobOrderNumber || pj?.jobOrderNumber,
      salesOrderId: cs?.salesOrderId || pj?.salesOrderId,
      csOrderId: cs?.csOrderId || cs?.id || pj?.csOrderId,
      planningJobId: pj?.id || cs?.planningJobId,
    });
    const customer = cs?.clientName || cs?.client || pj?.customer || 'Unknown';
    const brand = cs?.brandName || cs?.brand || '';
    const bagDescription = cs?.bagDescription || pj?.bagDescription || '';
    const poPi = `${cs?.po || ''} ${cs?.pi || ''} ${pj?.poNumber || ''}`;
    const erpCode = `${cs?.erpCode || ''} ${pj?.erpCode || ''}`;

    if (q) {
      const haystack = `${jobOrderNumber} ${cs?.id || ''} ${pj?.id || ''} ${customer} ${brand} ${bagDescription} ${poPi} ${erpCode}`.toLowerCase();
      if (!haystack.includes(q)) continue;
    }

    const target = {
      id: cs?.id || pj?.id,
      jobOrderNumber,
      salesOrderId: cs?.salesOrderId || cs?.id || pj?.salesOrderId,
      csOrderId: cs?.id || pj?.csOrderId,
      planningJobId: pj?.id,
      manufacturingOrderId: pj?.id,
    };

    const reservationsCount = data.materialReservations.filter((r) => matchRecordToJobOrder(r, target)).length;
    const issuesCount = data.materialIssues.filter((r) => matchRecordToJobOrder(r, target)).length;
    const wipRecordsCount = data.wipInventory.filter((r) => matchRecordToJobOrder(r, target)).length;
    const fgReceiptsCount = data.productionReceipts.filter((r) => matchRecordToJobOrder(r, target)).length;
    const deliveriesCount = data.finishedGoodsDeliveries.filter((r) => matchRecordToJobOrder(r, target)).length;
    const purchaseRequestsCount = data.materialPurchaseRequests.filter((r) => matchRecordToJobOrder(r, target)).length;
    const goodsReceiptsCount = data.goodsReceipts.filter((r) => matchRecordToJobOrder(r, target)).length;
    const artworkVersionsCount = (data.artworkVersions || []).filter((a) => matchRecordToJobOrder(a, target)).length;
    const bag3dMatches = (data.bag3dConfigs || []).filter((b) => matchRecordToJobOrder(b, target));
    const qcInspectionsCount = (data.qualityInspections || []).filter((q) => matchRecordToJobOrder(q, target)).length;
    const openNcrsCount = (data.qualityNcrs || []).filter(
      (n) => n.status !== 'Closed' && matchRecordToJobOrder(n, target)
    ).length;
    const activeHoldsCount = (data.qualityHolds || []).filter(
      (h) => (h.status === 'Active' || h.status === 'Partially Released') && matchRecordToJobOrder(h, target)
    ).length;
    const jobReleases = (data.qualityReleases || []).filter((r) => matchRecordToJobOrder(r, target));
    const qualityReleaseStatus =
      jobReleases.find((r) => r.status === 'Approved')?.status ||
      jobReleases[0]?.status;

    let overallStatus = 'Draft / Sales Order Created';
    if (cs?.isCancelled) overallStatus = 'Cancelled';
    else if (activeHoldsCount > 0) overallStatus = 'Quality Hold Active';
    else if (deliveriesCount > 0 && data.finishedGoodsDeliveries.some((d) => matchRecordToJobOrder(d, target) && d.status === 'Delivered')) {
      overallStatus = 'Delivered / Completed';
    } else if (pj?.status === 'Completed' || pj?.productionStatus === 'Completed') {
      overallStatus = qualityReleaseStatus === 'Approved' ? 'Production & QC Released' : 'Production Completed';
    } else if (pj?.status === 'Printing' || pj?.status === 'Converting' || pj?.productionStatus === 'In Progress') {
      overallStatus = `In Manufacturing (${pj.status})`;
    } else if (pj) {
      overallStatus = 'Scheduled in Planning';
    } else if (cs?.transferredToManufacturing) {
      overallStatus = 'Transferred to Manufacturing';
    } else if (cs) {
      overallStatus = 'CS & Pre-Production Approvals';
    }

    hits.push({
      jobOrderNumber,
      customer,
      brand,
      bagDescription,
      csOrder: cs,
      planningJob: pj,
      artworkVersionsCount,
      has3dConfig: bag3dMatches.length > 0 || Boolean(cs?.bag3dConfigId),
      bag3dApproved: Boolean(cs?.bag3dApproved || bag3dMatches.some((b) => b.approved)),
      reservationsCount,
      issuesCount,
      wipRecordsCount,
      fgReceiptsCount,
      deliveriesCount,
      purchaseRequestsCount,
      goodsReceiptsCount,
      qcInspectionsCount,
      openNcrsCount,
      activeHoldsCount,
      qualityReleaseStatus,
      overallStatus,
    });
  }

  return hits.sort((a, b) => a.jobOrderNumber.localeCompare(b.jobOrderNumber));
}
