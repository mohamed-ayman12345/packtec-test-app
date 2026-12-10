import {
  CSOrder,
  MRPMaterialItem,
  MRPPurchaseOrder,
  PlanningJob,
  QualityHoldRecord,
  QualityInspectionRecord,
  QualityReleaseRecord,
} from '../types';
import {
  FinishedGoodsDeliveryRecord,
  InventoryBalanceRecord,
  InventoryTransactionRecord,
  ManufacturingMaterialTrackingLine,
  ManufacturingMaterialTrackingSummary,
  MaterialIssueRecord,
  MaterialPurchaseRequestRecord,
  MaterialReservationRecord,
  MaterialReturnRecord,
  OrderLifecycleStage,
  OrderReadinessSummary,
  ProductionReceiptRecord,
  WarehouseItemRecord,
} from '../types/warehouse';
import { roundInventoryQty } from '../utils/uom';
import { isDepartmentRequiredForOrder, resolveNormalizedApprovals } from './approvalWorkflowService';
import { matchRecordToJobOrder, resolveOrderJobNumber } from './jobOrderService';

export function isCsOrderFullyApproved(csOrder?: CSOrder): {
  csApproved: boolean;
  artworkApproved: boolean;
  plateApproved: boolean;
  mrpApproved: boolean;
  reasons: string[];
} {
  if (!csOrder) {
    return {
      csApproved: false,
      artworkApproved: false,
      plateApproved: false,
      mrpApproved: false,
      reasons: ['Missing Sales Order record'],
    };
  }
  const normalized = resolveNormalizedApprovals(csOrder);
  const csRequired = normalized.cs.required ?? isDepartmentRequiredForOrder(csOrder, 'cs');
  const artworkRequired = normalized.artwork.required ?? isDepartmentRequiredForOrder(csOrder, 'artwork');
  const plateRequired = normalized.plate.required ?? isDepartmentRequiredForOrder(csOrder, 'plate');
  const mrpRequired = normalized.mrp.required ?? isDepartmentRequiredForOrder(csOrder, 'mrp');
  const csApproved = !csRequired || normalized.cs.status === 'Approved';
  const artworkApproved = !artworkRequired || normalized.artwork.status === 'Approved';
  const plateApproved = !plateRequired || normalized.plate.status === 'Approved';
  const mrpApproved = !mrpRequired || normalized.mrp.status === 'Approved';

  const reasons: string[] = [];
  if (csOrder.isCancelled) reasons.push('Sales Order is cancelled');
  if (csOrder.isDraft) reasons.push('Sales Order is still a Draft');
  if (!csApproved) {
    reasons.push(
      normalized.cs.status === 'Rejected'
        ? `CS Rejected (${normalized.cs.rejectionReason || 'Revisions needed'})`
        : 'Awaiting CS Revision Approval'
    );
  }
  if (!artworkApproved) {
    reasons.push(
      normalized.artwork.status === 'Rejected'
        ? `Artwork Rejected (${normalized.artwork.rejectionReason || 'Corrections needed'})`
        : 'Awaiting Artwork Approval'
    );
  }
  if (!plateApproved) {
    reasons.push(
      normalized.plate.status === 'Rejected'
        ? `Plate Rejected (${normalized.plate.rejectionReason || 'Plate issue'})`
        : 'Awaiting Printing Plate Approval'
    );
  }
  if (!mrpApproved) {
    reasons.push(
      normalized.mrp.status === 'Rejected'
        ? `MRP Rejected (${normalized.mrp.rejectionReason || 'Material issue'})`
        : 'Awaiting MRP Material Approval'
    );
  }

  return { csApproved, artworkApproved, plateApproved, mrpApproved, reasons };
}

/**
 * Computes full cross-module Inventory, Production, Delivery, and Readiness Summary for a Sales Order.
 */
export function computeOrderReadiness(params: {
  csOrder?: CSOrder;
  planningJob?: PlanningJob;
  inventoryBalances: InventoryBalanceRecord[];
  warehouseItems: WarehouseItemRecord[];
  materialReservations: MaterialReservationRecord[];
  productionReceipts: ProductionReceiptRecord[];
  fgDeliveries: FinishedGoodsDeliveryRecord[];
  mrpMaterials?: MRPMaterialItem[];
}): OrderReadinessSummary {
  const {
    csOrder,
    planningJob,
    inventoryBalances,
    warehouseItems,
    materialReservations,
    productionReceipts,
    fgDeliveries,
    mrpMaterials = [],
  } = params;

  const soId = csOrder?.id || planningJob?.csOrderId || planningJob?.salesOrderId || planningJob?.id || '';
  const jobNumber = resolveOrderJobNumber(csOrder, planningJob);
  const matchTarget = {
    id: soId,
    jobOrderNumber: jobNumber,
    salesOrderId: csOrder?.id || planningJob?.salesOrderId,
    csOrderId: csOrder?.id || planningJob?.csOrderId,
    planningJobId: planningJob?.id,
  };
  const orderedQty =
    Number(csOrder?.orderQty !== '-' ? csOrder?.orderQty : csOrder?.bagsQuantity !== '-' ? csOrder?.bagsQuantity : 0) ||
    planningJob?.qtyBags ||
    0;

  // Match FG item in WMS by productCode / erpCode / itemCode / productName
  const fgItem = warehouseItems.find(
    (item) =>
      item.category === 'Finished Goods' &&
      ((csOrder?.erpCode && (item.itemCode === csOrder.erpCode || item.productCode === csOrder.erpCode)) ||
        (csOrder?.bagDescription && item.name.toLowerCase() === csOrder.bagDescription.toLowerCase()))
  );

  const fgBals = fgItem ? inventoryBalances.filter((b) => b.itemId === fgItem.id) : [];
  const fgOnHand = roundInventoryQty(fgBals.reduce((acc, b) => acc + (b.onHandQty || 0), 0));
  const fgReserved = roundInventoryQty(fgBals.reduce((acc, b) => acc + (b.reservedQty || 0), 0));
  const fgAvailable = roundInventoryQty(fgBals.reduce((acc, b) => acc + (b.availableQty || 0), 0));

  // Production metrics from WMS ProductionReceipts + PlanningJob
  const orderProdReceipts = productionReceipts.filter((p) => matchRecordToJobOrder(p, matchTarget));
  const wmsProduced = roundInventoryQty(orderProdReceipts.reduce((acc, p) => acc + (p.producedQty || 0), 0));
  const wmsRejected = roundInventoryQty(orderProdReceipts.reduce((acc, p) => acc + (p.rejectedQty || 0), 0));
  const wmsAccepted = roundInventoryQty(orderProdReceipts.reduce((acc, p) => acc + (p.acceptedQty || 0), 0));

  const plannedQty = orderedQty;
  const startedQty = planningJob && planningJob.status !== 'Unscheduled' ? plannedQty : 0;
  const producedQty = Math.max(wmsProduced, Number(planningJob?.producedQty) || 0);
  const rejectedQty = Math.max(wmsRejected, Number(planningJob?.scrapQty) || 0);
  const acceptedQty = wmsAccepted > 0 ? wmsAccepted : Math.max(0, producedQty - rejectedQty);
  const remainingProductionQty = Math.max(0, plannedQty - acceptedQty);

  // Delivery metrics from FinishedGoodsDeliveries
  const orderDeliveries = fgDeliveries.filter(
    (d) => matchRecordToJobOrder(d, matchTarget) && d.status !== 'Cancelled'
  );
  const reservedForDeliveryQty = roundInventoryQty(
    orderDeliveries
      .filter((d) => d.status === 'Reserved')
      .reduce((acc, d) => acc + Math.max(0, d.reservedQty - d.dispatchedQty), 0)
  );
  const dispatchedQty = roundInventoryQty(orderDeliveries.reduce((acc, d) => acc + (d.dispatchedQty || 0), 0));
  const deliveredQty = roundInventoryQty(orderDeliveries.reduce((acc, d) => acc + (d.deliveredQty || 0), 0));
  const remainingDeliveryQty = Math.max(0, orderedQty - dispatchedQty);

  // Material readiness check against BOM lines (WMS InventoryBalances + MRP fallback)
  const bomLines = csOrder?.bomLines || [];
  const shortageDetails: OrderReadinessSummary['materialShortageDetails'] = [];

  for (const bom of bomLines) {
    const reqQty = Number(bom.qty) || 0;
    if (reqQty <= 0) continue;

    // Prefer live WMS Item & Balance when matching SKU/code
    const matchedItem = warehouseItems.find(
      (i) =>
        (bom.stockId && i.id === bom.stockId) ||
        (bom.itemCode && (i.itemCode === bom.itemCode || i.sku === bom.itemCode))
    );

    let avail = 0;
    if (matchedItem) {
      avail = inventoryBalances
        .filter((b) => b.itemId === matchedItem.id)
        .reduce((acc, b) => acc + (b.availableQty || 0), 0);
      // Include active reservation already held for this SO on that item
      const heldForThisSo = materialReservations
        .filter(
          (r) =>
            matchRecordToJobOrder(r, matchTarget) &&
            r.itemId === matchedItem.id &&
            (r.status === 'Active' || r.status === 'Partially Issued')
        )
        .reduce((acc, r) => acc + (r.remainingReservedQty || 0), 0);
      avail = roundInventoryQty(avail + heldForThisSo);
    } else if (bom.itemCode || bom.stockId) {
      const legacy = mrpMaterials.find((m) => m.id === bom.stockId || m.sku === bom.itemCode);
      if (legacy) avail = Number(legacy.onHand) || 0;
    }

    if (avail < reqQty) {
      shortageDetails.push({
        itemCode: bom.itemCode || matchedItem?.itemCode || '-',
        itemName: bom.itemName,
        requiredQty: reqQty,
        availableQty: avail,
        shortageQty: roundInventoryQty(reqQty - avail),
        unit: bom.unit,
      });
    }
  }

  const approvalCheck = isCsOrderFullyApproved(csOrder);
  const blockerReasons = [...approvalCheck.reasons];
  if (shortageDetails.length > 0) {
    blockerReasons.push(
      `Material Shortage (${shortageDetails.map((s) => `${s.itemName}: -${s.shortageQty} ${s.unit}`).slice(0, 2).join(', ')})`
    );
  }

  return {
    salesOrderId: soId,
    jobOrderNumber: jobNumber,
    isReadyForManufacturing: approvalCheck.reasons.length === 0,
    isMaterialReady: shortageDetails.length === 0,
    blockerReasons,
    fgOnHand,
    fgReserved,
    fgAvailable,
    requiredProductionQty: Math.max(0, orderedQty - fgAvailable),
    plannedQty,
    startedQty,
    producedQty,
    rejectedQty,
    acceptedQty,
    remainingProductionQty,
    reservedForDeliveryQty,
    dispatchedQty,
    deliveredQty,
    remainingDeliveryQty,
    materialShortagesCount: shortageDetails.length,
    materialShortageDetails: shortageDetails,
  };
}

function isOrderDeadlinePast(dateStr?: string): boolean {
  if (!dateStr || dateStr === '-') return false;
  const parsed = Date.parse(dateStr);
  if (Number.isNaN(parsed)) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return parsed < today.getTime();
}

/**
 * Builds Centralized 20-Stage Order Lifecycle Timeline for a Sales Order & Manufacturing Job.
 */
export function buildOrder20StageTimeline(params: {
  csOrder?: CSOrder;
  planningJob?: PlanningJob;
  readiness: OrderReadinessSummary;
  reservations: MaterialReservationRecord[];
  purchaseRequests: MaterialPurchaseRequestRecord[];
  materialIssues: MaterialIssueRecord[];
  productionReceipts: ProductionReceiptRecord[];
  fgDeliveries: FinishedGoodsDeliveryRecord[];
  qualityInspections?: QualityInspectionRecord[];
  qualityReleases?: QualityReleaseRecord[];
  qualityHolds?: QualityHoldRecord[];
}): OrderLifecycleStage[] {
  const {
    csOrder,
    planningJob,
    readiness,
    reservations,
    purchaseRequests,
    materialIssues,
    productionReceipts,
    fgDeliveries,
    qualityInspections = [],
    qualityReleases = [],
    qualityHolds = [],
  } = params;

  const soId = csOrder?.id || planningJob?.csOrderId || planningJob?.salesOrderId || planningJob?.id || '';
  const jobNumber = resolveOrderJobNumber(csOrder, planningJob);
  const matchTarget = {
    id: soId,
    jobOrderNumber: jobNumber,
    salesOrderId: csOrder?.id || planningJob?.salesOrderId,
    csOrderId: csOrder?.id || planningJob?.csOrderId,
    planningJobId: planningJob?.id,
  };

  const soReservations = reservations.filter((r) => matchRecordToJobOrder(r, matchTarget));
  const soPRs = purchaseRequests.filter((p) => matchRecordToJobOrder(p, matchTarget));
  const soIssues = materialIssues.filter((i) => matchRecordToJobOrder(i, matchTarget));
  const postedIssues = soIssues.filter((i) => i.status === 'Issued' || i.status === 'Partially Issued');
  const soProdReceipts = productionReceipts.filter((p) => matchRecordToJobOrder(p, matchTarget));
  const approvedProdReceipts = soProdReceipts.filter((p) => p.qcStatus === 'Approved');
  const soDeliveries = fgDeliveries.filter(
    (d) => matchRecordToJobOrder(d, matchTarget) && d.status !== 'Cancelled'
  );
  const dispatchedDeliveries = soDeliveries.filter((d) => d.dispatchedQty > 0);
  const deliveredDeliveries = soDeliveries.filter((d) => d.status === 'Delivered');
  const soQmsInspections = qualityInspections.filter((q) => matchRecordToJobOrder(q, matchTarget));
  const soFqcApproved = soQmsInspections.find((q) => q.stage === 'FQC' && q.outcome === 'Accepted');
  const soActiveHolds = qualityHolds.filter(
    (h) => (h.status === 'Active' || h.status === 'Partially Released') && matchRecordToJobOrder(h, matchTarget)
  );
  const soApprovedRelease = qualityReleases.find(
    (r) => r.status === 'Approved' && matchRecordToJobOrder(r, matchTarget)
  );

  const approvals = csOrder ? resolveNormalizedApprovals(csOrder) : null;
  const csRequired = csOrder ? (approvals?.cs.required ?? isDepartmentRequiredForOrder(csOrder, 'cs')) : true;
  const artworkRequired = csOrder ? (approvals?.artwork.required ?? isDepartmentRequiredForOrder(csOrder, 'artwork')) : true;
  const plateRequired = csOrder ? (approvals?.plate.required ?? isDepartmentRequiredForOrder(csOrder, 'plate')) : true;
  const mrpRequired = csOrder ? (approvals?.mrp.required ?? isDepartmentRequiredForOrder(csOrder, 'mrp')) : true;
  const isCsApproved = approvals ? !csRequired || approvals.cs.status === 'Approved' : false;
  const isArtworkApproved = approvals ? !artworkRequired || approvals.artwork.status === 'Approved' : false;
  const isPlateApproved = approvals ? !plateRequired || approvals.plate.status === 'Approved' : false;
  const isMrpApproved = approvals ? !mrpRequired || approvals.mrp.status === 'Approved' : false;

  const isTransferred = Boolean(
    csOrder?.transferredToManufacturing ||
      (planningJob && (!csOrder || isCsOrderFullyApproved(csOrder).reasons.length === 0))
  );
  const pastDue = isOrderDeadlinePast(
    (csOrder?.deliveryDate && csOrder.deliveryDate !== '-' ? csOrder.deliveryDate : undefined) || planningJob?.deadline
  );

  const mapDeptStatus = (
    dept: { required?: boolean; status: string; rejectionReason?: string } | undefined,
    requiredFlag: boolean,
    prerequisiteDone: boolean
  ): OrderLifecycleStage['status'] => {
    if (!csOrder || !dept) return 'pending';
    if (!requiredFlag) return 'skipped';
    if (dept.status === 'Approved') return 'completed';
    if (dept.status === 'Rejected') return 'blocked';
    return prerequisiteDone ? 'in_progress' : 'pending';
  };

  const stages: OrderLifecycleStage[] = [
    {
      index: 1,
      key: 'order_created',
      label: 'Order Created',
      labelAr: 'تم إنشاء الطلب',
      responsibleDepartment: 'Customer Service / Sales',
      status: csOrder ? 'completed' : 'pending',
      timestamp: csOrder?.createdAtDisplay || csOrder?.date,
      responsibleUser: csOrder?.createdBy || csOrder?.preparedBy,
      quantityDisplay: readiness.plannedQty ? `${readiness.plannedQty.toLocaleString()} pcs` : undefined,
      referenceNumber: jobNumber || csOrder?.id,
      notes: csOrder?.client,
      targetSystem: 'cs_system',
    },
    {
      index: 2,
      key: 'cs_approval',
      label: 'CS Approval',
      labelAr: 'اعتماد خدمة العملاء',
      responsibleDepartment: 'Customer Service',
      status: mapDeptStatus(approvals?.cs, csRequired, Boolean(csOrder && !csOrder.isDraft)),
      timestamp: approvals?.cs.approvedAt || csOrder?.csApprovedAt || csOrder?.reviseDate,
      responsibleUser: approvals?.cs.approvedBy || csOrder?.revisedBy,
      referenceNumber: jobNumber || csOrder?.id,
      notes:
        approvals?.cs.status === 'Rejected'
          ? approvals.cs.rejectionReason
          : isCsApproved
          ? 'CS Revised & Verified'
          : 'Awaiting CS revision',
      isDelayed: !isCsApproved && pastDue,
      targetSystem: 'cs_system',
    },
    {
      index: 3,
      key: 'artwork_approval',
      label: 'Artwork Approval',
      labelAr: 'اعتماد التصميم',
      responsibleDepartment: 'ArtWork & Design',
      status: mapDeptStatus(approvals?.artwork, artworkRequired, isCsApproved),
      timestamp: approvals?.artwork.approvedAt || csOrder?.artworkApprovedAt || csOrder?.artWorkApprovalDate,
      responsibleUser: approvals?.artwork.approvedBy || csOrder?.artworkApprovedBy,
      referenceNumber: csOrder?.mainDesignFile ? 'Artwork Uploaded' : undefined,
      notes:
        approvals?.artwork.status === 'Rejected'
          ? approvals.artwork.rejectionReason
          : !artworkRequired
          ? 'Not required (Plain order)'
          : isArtworkApproved
          ? 'Artwork approved for production'
          : 'Awaiting artwork approval',
      isDelayed: !isArtworkApproved && pastDue,
      targetSystem: 'cs_system',
    },
    {
      index: 4,
      key: 'plate_approval',
      label: 'Plate Approval',
      labelAr: 'اعتماد الكليشيهات',
      responsibleDepartment: 'Plates / Pre-Press',
      status: mapDeptStatus(approvals?.plate, plateRequired, isArtworkApproved),
      timestamp: approvals?.plate.approvedAt || csOrder?.plateArrivalDate,
      responsibleUser: approvals?.plate.approvedBy,
      referenceNumber: csOrder?.plate || (isPlateApproved ? 'Plate Ready' : undefined),
      notes:
        approvals?.plate.status === 'Rejected'
          ? approvals.plate.rejectionReason
          : !plateRequired
          ? 'Not required (Plain)'
          : csOrder?.plateComment || (isPlateApproved ? 'Printing plate ready' : 'Awaiting plate arrival'),
      isDelayed: !isPlateApproved && pastDue,
      targetSystem: 'cs_system',
    },
    {
      index: 5,
      key: 'mrp_reviewed',
      label: 'MRP Approval',
      labelAr: 'اعتماد تخطيط الاحتياجات (MRP)',
      responsibleDepartment: 'Material Requirements Planning',
      status: mapDeptStatus(approvals?.mrp, mrpRequired, isCsApproved && isArtworkApproved && isPlateApproved),
      timestamp: approvals?.mrp.approvedAt || csOrder?.mrpApprovedAt || csOrder?.mrpApprovalDate,
      responsibleUser: approvals?.mrp.approvedBy || csOrder?.mrpApprovedBy,
      referenceNumber: csOrder?.bomLines?.length ? `BOM (${csOrder.bomLines.length} lines)` : 'Legacy Status',
      notes:
        approvals?.mrp.status === 'Rejected'
          ? approvals.mrp.rejectionReason
          : csOrder?.paperMaterialStatus || (isMrpApproved ? 'MRP Approved' : 'Pending MRP approval'),
      isDelayed: !isMrpApproved && pastDue,
      targetSystem: 'mrp_materials',
    },
    {
      index: 6,
      key: 'material_availability',
      label: 'Material Availability Checked',
      labelAr: 'فحص توفر الخامات',
      responsibleDepartment: 'MRP & Warehouse WMS',
      status: !csOrder?.bomLines?.length
        ? isMrpApproved
          ? 'completed'
          : 'pending'
        : readiness.isMaterialReady
        ? 'completed'
        : 'blocked',
      quantityDisplay:
        readiness.materialShortagesCount > 0 ? `${readiness.materialShortagesCount} shortages` : 'All Available',
      notes:
        readiness.materialShortagesCount > 0
          ? readiness.materialShortageDetails.map((s) => s.itemName).join(', ')
          : 'Stock verified via Warehouse WMS',
      isDelayed: !readiness.isMaterialReady && pastDue,
      targetSystem: 'mrp_materials',
    },
    {
      index: 7,
      key: 'material_reserved',
      label: 'Material Reserved',
      labelAr: 'حجز الخامات بالمخزن',
      responsibleDepartment: 'Warehouse WMS',
      status:
        soReservations.length > 0
          ? soReservations.every((r) => r.status === 'Fulfilled') ||
            soReservations.some((r) => r.status === 'Active' || r.status === 'Partially Issued')
            ? 'completed'
            : 'pending'
          : 'pending',
      timestamp: soReservations[0]?.createdAtDisplay,
      responsibleUser: soReservations[0]?.createdBy,
      quantityDisplay:
        soReservations.length > 0
          ? `${soReservations.reduce((a, r) => a + r.reservedQty, 0).toLocaleString()} reserved`
          : undefined,
      referenceNumber: soReservations[0]?.reservationNumber,
      targetSystem: 'warehouse_system',
      targetTab: 'ledger',
    },
    {
      index: 8,
      key: 'procurement_requested',
      label: 'Procurement Requested',
      labelAr: 'طلب شراء خامات',
      responsibleDepartment: 'Procurement',
      status:
        soPRs.length > 0
          ? soPRs.every((p) => p.status === 'Received')
            ? 'completed'
            : 'in_progress'
          : readiness.materialShortagesCount > 0
          ? 'blocked'
          : 'skipped',
      timestamp: soPRs[0]?.createdAtDisplay,
      responsibleUser: soPRs[0]?.requestedBy,
      referenceNumber: soPRs[0]?.requestNumber,
      quantityDisplay:
        soPRs.length > 0 ? `${soPRs.reduce((a, p) => a + p.requestedQty, 0).toLocaleString()} req` : 'No Shortage',
      targetSystem: 'mrp_materials',
    },
    {
      index: 9,
      key: 'transferred_to_manufacturing',
      label: 'Transferred to Manufacturing',
      labelAr: 'التحويل الرسمي للتصنيع',
      responsibleDepartment: 'Pre-Production Control Gate',
      status: isTransferred
        ? 'completed'
        : readiness.isReadyForManufacturing
        ? 'in_progress'
        : 'pending',
      timestamp: csOrder?.transferredAt,
      responsibleUser: csOrder?.transferredBy,
      referenceNumber: planningJob?.id || jobNumber,
      notes: isTransferred
        ? 'All 4 approvals verified & transferred to Manufacturing'
        : readiness.isReadyForManufacturing
        ? 'Ready for explicit Transfer to Manufacturing'
        : `Blocked: ${readiness.blockerReasons[0] || 'Awaiting 4 approvals'}`,
      isDelayed: !isTransferred && pastDue,
      targetSystem: isTransferred ? 'planning_system' : 'cs_system',
    },
    {
      index: 10,
      key: 'mo_created',
      label: 'Manufacturing Order Scheduled',
      labelAr: 'تخطيط وجدولة أمر التصنيع',
      responsibleDepartment: 'Production Planning',
      status: planningJob
        ? planningJob.status !== 'Unscheduled' || planningJob.machine || planningJob.convertingMachine
          ? 'completed'
          : 'in_progress'
        : 'pending',
      timestamp: planningJob?.jobOrderDate,
      quantityDisplay: planningJob ? `${planningJob.qtyBags.toLocaleString()} pcs` : undefined,
      referenceNumber: planningJob?.jobOrderNumber || planningJob?.id,
      notes: planningJob ? `Status: ${planningJob.status}` : 'Awaiting transfer to Manufacturing',
      isDelayed: (!planningJob || planningJob.status === 'Unscheduled') && pastDue,
      targetSystem: 'planning_system',
    },
    {
      index: 11,
      key: 'materials_issued',
      label: 'Materials Issued',
      labelAr: 'صرف الخامات للتشغيل',
      responsibleDepartment: 'Warehouse WMS',
      status:
        postedIssues.length > 0
          ? postedIssues.every((i) => i.status === 'Issued')
            ? 'completed'
            : 'in_progress'
          : soIssues.length > 0
          ? 'in_progress'
          : 'pending',
      timestamp: postedIssues[0]?.approvedAtDisplay || soIssues[0]?.issueDate,
      responsibleUser: postedIssues[0]?.approvedBy || soIssues[0]?.createdBy,
      referenceNumber: (postedIssues[0] || soIssues[0])?.issueNumber,
      quantityDisplay:
        postedIssues.length > 0
          ? `${postedIssues.length} issue(s) posted`
          : soIssues.length > 0
          ? 'Pending Approval'
          : undefined,
      targetSystem: 'warehouse_system',
      targetTab: 'issues',
    },
    {
      index: 12,
      key: 'production_started',
      label: 'Production Started',
      labelAr: 'بدء التشغيل والإنتاج',
      responsibleDepartment: 'Production Floor',
      status: !planningJob
        ? 'pending'
        : planningJob.productionStatus === 'Completed' ||
          planningJob.status === 'Completed' ||
          planningJob.producedQty > 0 ||
          planningJob.status !== 'Unscheduled'
        ? 'completed'
        : 'pending',
      timestamp: planningJob?.printActualStart || planningJob?.convActualStart,
      referenceNumber: planningJob?.machine || planningJob?.convertingMachine,
      targetSystem: 'planning_system',
    },
    {
      index: 13,
      key: 'printing_completed',
      label: 'Printing Completed',
      labelAr: 'اكتمال مرحلة الطباعة',
      responsibleDepartment: 'Printing Dept',
      status:
        csOrder?.printedOrPlain === 'Plain'
          ? 'skipped'
          : !planningJob
          ? 'pending'
          : planningJob.status === 'Converting' ||
            planningJob.status === 'Completed' ||
            Boolean(planningJob.printActualEnd)
          ? 'completed'
          : planningJob.status === 'Printing'
          ? 'in_progress'
          : 'pending',
      timestamp: planningJob?.printActualEnd || planningJob?.printPlannedEnd,
      quantityDisplay: planningJob?.printProducedMeters ? `${planningJob.printProducedMeters.toLocaleString()} m` : undefined,
      referenceNumber: planningJob?.printMachine || planningJob?.machine,
      targetSystem: 'planning_system',
    },
    {
      index: 14,
      key: 'converting_completed',
      label: 'Converting Completed',
      labelAr: 'اكتمال مرحلة التشكيل',
      responsibleDepartment: 'Converting Dept',
      status: !planningJob
        ? 'pending'
        : planningJob.status === 'Completed' ||
          planningJob.productionStatus === 'Completed' ||
          Boolean(planningJob.convActualEnd)
        ? 'completed'
        : planningJob.status === 'Converting'
        ? 'in_progress'
        : 'pending',
      timestamp: planningJob?.convActualEnd || planningJob?.convPlannedEnd,
      quantityDisplay: planningJob?.producedQty ? `${planningJob.producedQty.toLocaleString()} pcs` : undefined,
      referenceNumber: planningJob?.convertingMachine,
      targetSystem: 'planning_system',
    },
    {
      index: 15,
      key: 'qc_checked',
      label: 'QC Checked & Released',
      labelAr: 'فحص الجودة والإفراج النهائي',
      responsibleDepartment: 'Quality Control / QA',
      status:
        soActiveHolds.length > 0
          ? 'blocked'
          : soApprovedRelease || (soFqcApproved && (soProdReceipts.length === 0 || approvedProdReceipts.length === soProdReceipts.length))
          ? 'completed'
          : soQmsInspections.length > 0 || soProdReceipts.length > 0 || planningJob?.status === 'Completed'
          ? 'in_progress'
          : 'pending',
      timestamp: soApprovedRelease?.approvedAtDisplay || soFqcApproved?.closedAtDisplay || approvedProdReceipts[0]?.approvedAtDisplay,
      responsibleUser: soApprovedRelease?.approvedBy || soFqcApproved?.inspectorName || approvedProdReceipts[0]?.approvedBy,
      referenceNumber: soApprovedRelease?.releaseNumber || soFqcApproved?.inspectionNumber,
      quantityDisplay:
        soApprovedRelease
          ? `Released ${soApprovedRelease.releasedQty.toLocaleString()} ${soApprovedRelease.unit}`
          : soProdReceipts.length > 0
          ? `Accepted ${readiness.acceptedQty.toLocaleString()} · Rej ${readiness.rejectedQty.toLocaleString()}`
          : soQmsInspections.length > 0
          ? `${soQmsInspections.length} inspection(s)`
          : undefined,
      notes:
        soActiveHolds.length > 0
          ? `Blocked: Active Hold ${soActiveHolds[0].holdNumber}`
          : soApprovedRelease
          ? `Release ${soApprovedRelease.releaseNumber} Approved`
          : undefined,
      targetSystem: 'quality_system',
    },
    {
      index: 16,
      key: 'fg_received',
      label: 'Finished Goods Received',
      labelAr: 'استلام المنتج التام بالمخزن',
      responsibleDepartment: 'Warehouse WMS (FG)',
      status:
        approvedProdReceipts.length > 0
          ? readiness.remainingProductionQty === 0
            ? 'completed'
            : 'in_progress'
          : 'pending',
      timestamp: approvedProdReceipts[0]?.receiptDate,
      responsibleUser: approvedProdReceipts[0]?.createdBy,
      referenceNumber: approvedProdReceipts[0]?.receiptNumber,
      quantityDisplay: approvedProdReceipts.length > 0 ? `${readiness.acceptedQty.toLocaleString()} pcs` : undefined,
      targetSystem: 'warehouse_system',
      targetTab: 'wip_fg',
    },
    {
      index: 17,
      key: 'fg_reserved',
      label: 'Finished Goods Reserved',
      labelAr: 'حجز المنتج التام للعميل',
      responsibleDepartment: 'Warehouse WMS (FG)',
      status:
        soDeliveries.length > 0
          ? 'completed'
          : readiness.fgOnHand > 0
          ? 'in_progress'
          : 'pending',
      timestamp: soDeliveries[0]?.deliveryDate,
      quantityDisplay:
        readiness.reservedForDeliveryQty > 0 ? `${readiness.reservedForDeliveryQty.toLocaleString()} pcs` : undefined,
      referenceNumber: soDeliveries[0]?.deliveryNumber,
      targetSystem: 'warehouse_system',
      targetTab: 'wip_fg',
    },
    {
      index: 18,
      key: 'delivery_created',
      label: 'Delivery Order Created',
      labelAr: 'إنشاء إذن الشحن والتسليم',
      responsibleDepartment: 'Logistics',
      status: soDeliveries.length > 0 ? 'completed' : 'pending',
      timestamp: soDeliveries[0]?.deliveryDate,
      responsibleUser: soDeliveries[0]?.createdBy,
      referenceNumber: soDeliveries[0]?.deliveryNumber,
      targetSystem: 'warehouse_system',
      targetTab: 'wip_fg',
    },
    {
      index: 19,
      key: 'goods_dispatched',
      label: 'Goods Dispatched',
      labelAr: 'تم الشحن والتحميل',
      responsibleDepartment: 'Logistics / Export',
      status:
        dispatchedDeliveries.length > 0
          ? readiness.remainingDeliveryQty === 0
            ? 'completed'
            : 'in_progress'
          : 'pending',
      timestamp: dispatchedDeliveries[0]?.dispatchedAtDisplay,
      responsibleUser: dispatchedDeliveries[0]?.dispatchedBy,
      referenceNumber: dispatchedDeliveries[0]?.deliveryNumber,
      quantityDisplay: readiness.dispatchedQty > 0 ? `${readiness.dispatchedQty.toLocaleString()} pcs` : undefined,
      isDelayed: dispatchedDeliveries.length === 0 && pastDue,
      targetSystem: 'warehouse_system',
      targetTab: 'wip_fg',
    },
    {
      index: 20,
      key: 'order_completed',
      label: 'Order Completed',
      labelAr: 'إغلاق واكتمال الطلب',
      responsibleDepartment: 'Customer Service & Logistics',
      status:
        deliveredDeliveries.length > 0 && readiness.remainingDeliveryQty === 0
          ? 'completed'
          : dispatchedDeliveries.length > 0
          ? 'in_progress'
          : 'pending',
      timestamp: deliveredDeliveries[0]?.deliveredAtDisplay,
      quantityDisplay: readiness.deliveredQty > 0 ? `${readiness.deliveredQty.toLocaleString()} delivered` : undefined,
      isDelayed: !(deliveredDeliveries.length > 0 && readiness.remainingDeliveryQty === 0) && pastDue,
      targetSystem: 'cs_system',
    },
  ];

  return stages;
}

export const buildOrder17StageTimeline = buildOrder20StageTimeline;

/**
 * Builds Manufacturing Material Tracking per MO.
 */
export function computeManufacturingMaterialTracking(params: {
  job: PlanningJob;
  csOrder?: CSOrder;
  warehouseItems: WarehouseItemRecord[];
  reservations: MaterialReservationRecord[];
  materialIssues: MaterialIssueRecord[];
  materialReturns: MaterialReturnRecord[];
  productionReceipts: ProductionReceiptRecord[];
}): ManufacturingMaterialTrackingSummary {
  const { job, csOrder, warehouseItems, reservations, materialIssues, materialReturns, productionReceipts } = params;

  const jobNumber = resolveOrderJobNumber(csOrder, job);
  const matchTarget = {
    id: job.csOrderId || job.salesOrderId || job.id,
    jobOrderNumber: jobNumber,
    salesOrderId: job.salesOrderId || csOrder?.id || job.id,
    csOrderId: job.csOrderId || csOrder?.id || job.id,
    planningJobId: job.id,
  };

  const lineMap = new Map<string, ManufacturingMaterialTrackingLine>();

  const getOrInit = (
    itemId: string,
    itemCode: string,
    itemName: string,
    category: any,
    unit: any
  ): ManufacturingMaterialTrackingLine => {
    const key = itemId || itemCode || itemName;
    if (!lineMap.has(key)) {
      lineMap.set(key, {
        itemId: itemId || key,
        itemCode,
        itemName,
        category: category || 'Raw Materials',
        unit: unit || 'KG',
        plannedQty: 0,
        reservedQty: 0,
        issuedQty: 0,
        actualConsumedQty: 0,
        returnedQty: 0,
        remainingOnOrderQty: 0,
        varianceQty: 0,
        wasteQty: 0,
      });
    }
    return lineMap.get(key)!;
  };

  // Planned from CS BOM lines
  (csOrder?.bomLines || []).forEach((bom) => {
    const matched = warehouseItems.find(
      (i) => (bom.stockId && i.id === bom.stockId) || (bom.itemCode && i.itemCode === bom.itemCode)
    );
    const rec = getOrInit(
      matched?.id || bom.stockId || bom.itemCode || bom.id,
      bom.itemCode || matched?.itemCode || '-',
      bom.itemName,
      matched?.category || 'Raw Materials',
      matched?.baseUnit || (bom.unit?.toUpperCase() as any) || 'KG'
    );
    rec.plannedQty = roundInventoryQty(rec.plannedQty + (Number(bom.qty) || 0));
  });

  // Reservations
  reservations
    .filter(
      (r) => matchRecordToJobOrder(r, matchTarget) && r.status !== 'Released' && r.status !== 'Cancelled'
    )
    .forEach((r) => {
      const rec = getOrInit(r.itemId, r.itemCode, r.itemName, r.category, r.unit);
      rec.reservedQty = roundInventoryQty(rec.reservedQty + (r.remainingReservedQty || 0));
    });

  // Posted Material Issues
  materialIssues
    .filter(
      (i) =>
        matchRecordToJobOrder(i, matchTarget) &&
        (i.status === 'Issued' || i.status === 'Partially Issued')
    )
    .forEach((issue) => {
      issue.lines.forEach((l) => {
        const rec = getOrInit(l.itemId, l.itemCode, l.itemName, l.category, l.unit);
        rec.issuedQty = roundInventoryQty(rec.issuedQty + (l.issuedQty || 0));
        rec.actualConsumedQty = roundInventoryQty(
          rec.actualConsumedQty + (l.actualConsumedQty ?? l.issuedQty ?? 0)
        );
        rec.wasteQty = roundInventoryQty(rec.wasteQty + (l.wasteQty || 0));
      });
    });

  // Approved Material Returns
  materialReturns
    .filter((r) => matchRecordToJobOrder(r, matchTarget) && r.status === 'Approved')
    .forEach((ret) => {
      ret.lines.forEach((l) => {
        const rec = getOrInit(l.itemId, l.itemCode, l.itemName, l.category, l.unit);
        rec.returnedQty = roundInventoryQty(rec.returnedQty + (l.returnedQty || 0));
        // Reduce net consumed when returned
        rec.actualConsumedQty = roundInventoryQty(Math.max(0, rec.actualConsumedQty - (l.returnedQty || 0)));
      });
    });

  const lines = Array.from(lineMap.values()).map((l) => {
    const remainingOnOrderQty = roundInventoryQty(Math.max(0, l.plannedQty - l.issuedQty + l.returnedQty));
    const varianceQty = roundInventoryQty(l.actualConsumedQty - l.plannedQty);
    return { ...l, remainingOnOrderQty, varianceQty };
  });

  const prodReceipts = productionReceipts.filter((p) => matchRecordToJobOrder(p, matchTarget));
  const wmsProduced = roundInventoryQty(prodReceipts.reduce((a, p) => a + (p.producedQty || 0), 0));
  const wmsRejected = roundInventoryQty(prodReceipts.reduce((a, p) => a + (p.rejectedQty || 0), 0));
  const wmsAccepted = roundInventoryQty(prodReceipts.reduce((a, p) => a + (p.acceptedQty || 0), 0));

  return {
    jobOrderNumber: jobNumber,
    manufacturingOrderId: job.id,
    salesOrderId: csOrder?.id || job.salesOrderId || job.id,
    lines,
    totalPlannedQty: roundInventoryQty(lines.reduce((a, l) => a + l.plannedQty, 0)),
    totalReservedQty: roundInventoryQty(lines.reduce((a, l) => a + l.reservedQty, 0)),
    totalIssuedQty: roundInventoryQty(lines.reduce((a, l) => a + l.issuedQty, 0)),
    totalConsumedQty: roundInventoryQty(lines.reduce((a, l) => a + l.actualConsumedQty, 0)),
    totalReturnedQty: roundInventoryQty(lines.reduce((a, l) => a + l.returnedQty, 0)),
    totalVarianceQty: roundInventoryQty(lines.reduce((a, l) => a + l.varianceQty, 0)),
    totalWasteQty: roundInventoryQty(lines.reduce((a, l) => a + l.wasteQty, 0)),
    producedQty: Math.max(wmsProduced, job.producedQty || 0),
    rejectedQty: Math.max(wmsRejected, job.scrapQty || 0),
    acceptedFinishedQty: wmsAccepted > 0 ? wmsAccepted : Math.max(0, (job.producedQty || 0) - (job.scrapQty || 0)),
  };
}

/**
 * Computes MRP Net Requirement integrated with InventoryEngine live balances.
 * Net Requirement = Gross Requirement - Available Stock - Eligible Incoming Stock.
 * Prevents double-counting when a Purchase Request has already been converted into a Purchase Order.
 */
export function computeMrpItemAvailability(params: {
  itemCode?: string;
  itemId?: string;
  grossRequirement: number;
  warehouseItems: WarehouseItemRecord[];
  inventoryBalances: InventoryBalanceRecord[];
  mrpMaterials: MRPMaterialItem[];
  mrpPurchaseOrders: MRPPurchaseOrder[];
  purchaseRequests: MaterialPurchaseRequestRecord[];
}) {
  const {
    itemCode,
    itemId,
    grossRequirement,
    warehouseItems,
    inventoryBalances,
    mrpMaterials,
    mrpPurchaseOrders,
    purchaseRequests,
  } = params;

  const matchedItem = warehouseItems.find(
    (i) => (itemId && i.id === itemId) || (itemCode && (i.itemCode === itemCode || i.sku === itemCode))
  );

  let onHand = 0;
  let reserved = 0;
  let qualityHold = 0;
  let available = 0;
  let source: 'WMS' | 'MRP Legacy' = 'MRP Legacy';

  if (matchedItem) {
    const bals = inventoryBalances.filter((b) => b.itemId === matchedItem.id);
    if (bals.length > 0) {
      source = 'WMS';
      onHand = roundInventoryQty(bals.reduce((a, b) => a + (b.onHandQty || 0), 0));
      reserved = roundInventoryQty(bals.reduce((a, b) => a + (b.reservedQty || 0), 0));
      qualityHold = roundInventoryQty(bals.reduce((a, b) => a + (b.qualityHoldQty || 0), 0));
      available = roundInventoryQty(Math.max(0, onHand - reserved - qualityHold));
    }
  }

  if (source === 'MRP Legacy') {
    const legacy = mrpMaterials.find((m) => (itemId && m.id === itemId) || (itemCode && m.sku === itemCode));
    if (legacy) {
      onHand = Number(legacy.onHand) || 0;
      available = onHand;
    }
  }

  // Incoming purchase qty (Open/Partial POs ONLY — never counted as On Hand until Goods Receipt approved)
  const matchingOpenPOs = mrpPurchaseOrders.filter(
    (po) =>
      (po.status === 'Open' || po.status === 'Partial') &&
      ((itemCode && po.sku === itemCode) || (itemId && po.materialId === itemId))
  );
  const incomingPoQty = roundInventoryQty(
    matchingOpenPOs.reduce((a, po) => a + Math.max(0, (po.quantity || 0) - (po.receivedQuantity || 0)), 0)
  );

  const activePoIds = new Set(matchingOpenPOs.map((po) => po.id));
  const activePoNumbers = new Set(matchingOpenPOs.map((po) => po.poNumber));
  const linkedPrIdsFromPo = new Set(
    mrpPurchaseOrders
      .filter((po) => po.status !== 'Cancelled' && po.linkedPrId)
      .map((po) => po.linkedPrId!)
  );

  // Count ONLY unconverted open PR quantity so PR + PO are never double-counted
  const openPrQty = roundInventoryQty(
    purchaseRequests
      .filter((pr) => {
        if (
          pr.status === 'PO Created' ||
          pr.status === 'Received' ||
          pr.status === 'Cancelled'
        ) {
          return false;
        }
        if (linkedPrIdsFromPo.has(pr.id)) return false;
        if (pr.linkedPoId && activePoIds.has(pr.linkedPoId)) return false;
        if (pr.linkedPoNumber && activePoNumbers.has(pr.linkedPoNumber)) return false;
        return (matchedItem && pr.itemId === matchedItem.id) || (itemCode && pr.itemCode === itemCode);
      })
      .reduce((a, pr) => a + Math.max(0, (pr.requestedQty || 0) - (pr.convertedQty || 0)), 0)
  );

  const incomingTotal = roundInventoryQty(incomingPoQty + openPrQty);
  const netRequirement = roundInventoryQty(Math.max(0, grossRequirement - available - incomingTotal));
  const shortage = roundInventoryQty(Math.max(0, grossRequirement - available));
  const suggestedPurchaseQty = netRequirement;

  return {
    source,
    matchedItem,
    grossRequirement: roundInventoryQty(grossRequirement),
    onHand,
    reserved,
    qualityHold,
    available,
    incomingPoQty,
    openPrQty,
    incomingQty: incomingTotal,
    netRequirement,
    shortage,
    suggestedPurchaseQty,
  };
}

