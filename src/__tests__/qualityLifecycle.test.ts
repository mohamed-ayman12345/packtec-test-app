import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/firebase', () => ({
  db: {},
  auth: {},
  storage: {},
}));

import {
  canTransitionCapaStatus,
  canTransitionInspectionStatus,
  canTransitionNcrStatus,
  canTransitionQualityReleaseStatus,
  computeAqlPlan,
  computeQualityDashboardAnalytics,
  computeSupplierRatingsFromRecords,
  detectOverdueCapas,
  evaluateAqlOutcome,
  runReadOnlyReconciliationAudit,
  validatePreProductionReadiness,
} from '../services/qualityEngine';
import { validateShippingQualityGate } from '../services/inventoryEngine';
import { CSOrder, PlanningJob } from '../types';
import { InventoryBalanceRecord, FinishedGoodsDeliveryRecord } from '../types/warehouse';
import {
  QualityCapaRecord,
  QualityHoldRecord,
  QualityInspectionRecord,
  QualityNcrRecord,
  QualityReleaseRecord,
  QualityReworkOrderRecord,
} from '../types/quality';

function makeOrder(overrides: Partial<CSOrder> = {}): CSOrder {
  return {
    id: '265001',
    jobOrderNumber: 'JO-26-5001',
    date: '2026-12-05',
    client: 'Delta Foods',
    clientName: 'Delta Foods',
    preparedBy: 'CS Lead',
    brand: 'Delta',
    bagDescription: 'SOS 28x15x34 Printed',
    csRevised: true,
    artwork: true,
    artWorkApproved: true,
    plateArrived: true,
    mrp: true,
    printedOrPlain: 'Printed',
    numberOfColors: 3,
    pantones: ['Pantone 485C', 'Black', 'White'],
    cylinder: '36',
    designStatus: 'New Arrived',
    approvals: {
      cs: { department: 'cs', status: 'Approved', approvedBy: 'CS', approvedAt: '2026-12-05' },
      artwork: { department: 'artwork', status: 'Approved', approvedBy: 'Art', approvedAt: '2026-12-05' },
      plate: { department: 'plate', status: 'Approved', approvedBy: 'Plate', approvedAt: '2026-12-05' },
      mrp: { department: 'mrp', status: 'Approved', approvedBy: 'MRP', approvedAt: '2026-12-05' },
    },
    ...overrides,
  };
}

function makeJob(overrides: Partial<PlanningJob> = {}): PlanningJob {
  return {
    id: '265001',
    jobOrderNumber: 'JO-26-5001',
    salesOrderId: '265001',
    csOrderId: '265001',
    customer: 'Delta Foods',
    bagDescription: 'SOS 28x15x34 Printed',
    qtyBags: 25000,
    onHand: 0,
    producedQty: 0,
    progressPercent: 0,
    jobOrderDate: '2026-12-05',
    deliveryType: 'Scheduled',
    deliveryDate: '2026-12-28',
    deadline: '2026-12-28',
    cylinder: '36',
    bagType: 'Sos',
    handColor: 'Brown',
    mrpPaperReady: true,
    mrpCartonReady: true,
    status: 'Unscheduled',
    productionStatus: 'Not Started',
    printStatus: 'In House',
    cartonWidth: 40,
    cartonLength: 30,
    cartonHeight: 25,
    cartonsNeeded: 100,
    cartonsReserved: 100,
    cartonStockAvailable: 300,
    paperStockAvailable: 2000,
    paperStockReserved: 900,
    materialReservationStatus: 'Reserved',
    isHighRisk: false,
    ...overrides,
  };
}

describe('QMS ISO 2859-1 AQL Engine', () => {
  it('computes accurate code letters, sample sizes, and accept/reject limits', () => {
    const plan = computeAqlPlan(25000, 'II', 0, 1.5, 4.0);
    expect(plan.codeLetter).toBe('M');
    expect(plan.sampleSize).toBe(315);
    expect(plan.acceptCritical).toBe(0);
    expect(plan.rejectCritical).toBe(1);
    expect(plan.acceptMajor).toBeGreaterThanOrEqual(7);
    expect(plan.rejectMajor).toBe(plan.acceptMajor + 1);
    expect(plan.acceptMinor).toBeGreaterThan(plan.acceptMajor);

    // Small lot caps sampleSize at lotSize
    const smallPlan = computeAqlPlan(12, 'II', 0, 1.5, 4.0);
    expect(smallPlan.codeLetter).toBe('B');
    expect(smallPlan.sampleSize).toBe(3);
  });

  it('evaluates AQL pass/reject outcomes across defect severities and critical result failures', () => {
    const plan = computeAqlPlan(5000, 'II', 0, 1.5, 4.0);

    const pass = evaluateAqlOutcome({
      aqlPlan: plan,
      criticalDefects: 0,
      majorDefects: 1,
      minorDefects: 2,
      results: [
        {
          id: 'r1',
          inspectionId: 'insp1',
          parameterName: 'Bag Width',
          measuredValue: '28.0 cm',
          passed: true,
          defectQty: 0,
          recordedBy: 'QC',
          recordedAtDisplay: '2026-12-05',
        },
      ],
    });
    expect(pass.outcome).toBe('Accepted');
    expect(pass.failedReasons).toHaveLength(0);

    const failCritical = evaluateAqlOutcome({
      aqlPlan: plan,
      criticalDefects: 1,
      majorDefects: 0,
      minorDefects: 0,
    });
    expect(failCritical.outcome).toBe('Rejected');
    expect(failCritical.failedReasons[0]).toMatch(/Critical defects/i);

    const failParam = evaluateAqlOutcome({
      aqlPlan: plan,
      criticalDefects: 0,
      majorDefects: 0,
      minorDefects: 0,
      results: [
        {
          id: 'r2',
          inspectionId: 'insp2',
          parameterName: 'Bottom Seal Strength',
          measuredValue: 'Failed Delamination',
          passed: false,
          severity: 'Critical',
          defectQty: 1,
          recordedBy: 'QC',
          recordedAtDisplay: '2026-12-05',
        },
      ],
    });
    expect(failParam.outcome).toBe('Rejected');
    expect(failParam.failedReasons[0]).toMatch(/Critical parameter failure/i);
  });
});

describe('QMS State-Machine Transition Guards', () => {
  it('enforces valid Inspection, NCR, CAPA, and Quality Release transitions', () => {
    expect(canTransitionInspectionStatus('Draft', 'Pending Review')).toBe(true);
    expect(canTransitionInspectionStatus('Pending Review', 'Approved')).toBe(true);
    expect(canTransitionInspectionStatus('Closed', 'Draft')).toBe(false);

    expect(canTransitionNcrStatus('Open', 'Under Investigation')).toBe(true);
    expect(canTransitionNcrStatus('Closed', 'Open')).toBe(false);

    expect(canTransitionCapaStatus('Open', 'In Progress')).toBe(true);
    expect(canTransitionCapaStatus('Overdue', 'Closed')).toBe(true);
    expect(canTransitionCapaStatus('Closed', 'In Progress')).toBe(false);

    expect(canTransitionQualityReleaseStatus('Pending', 'Approved')).toBe(true);
    expect(canTransitionQualityReleaseStatus('Approved', 'Revoked')).toBe(true);
    expect(canTransitionQualityReleaseStatus('Approved', 'Rejected')).toBe(false);
  });
});

describe('Pre-Production Readiness & Shipping Quality Gates', () => {
  it('blocks Pre-Production readiness if approvals are incomplete or active job hold exists', () => {
    const incompleteOrder = makeOrder({
      artwork: false,
      artWorkApproved: false,
      approvals: {
        cs: { department: 'cs', status: 'Approved' },
        artwork: { department: 'artwork', status: 'Pending' },
        plate: { department: 'plate', status: 'Approved' },
        mrp: { department: 'mrp', status: 'Approved' },
      },
    });
    const blockedByApproval = validatePreProductionReadiness({
      jobOrderNumber: 'JO-26-5001',
      csOrder: incompleteOrder,
      planningJob: makeJob(),
    });
    expect(blockedByApproval.ready).toBe(false);
    expect(blockedByApproval.blockers.length).toBeGreaterThan(0);

    const activeHold: QualityHoldRecord = {
      id: 'QH-1',
      holdNumber: 'QH-26-001',
      holdScope: 'PaperReel',
      jobOrderNumber: 'JO-26-5001',
      itemId: 'itm-1',
      warehouseId: 'wh-1',
      heldQty: 500,
      releasedQty: 0,
      scrappedQty: 0,
      unit: 'KG',
      reason: 'Moisture out of spec',
      status: 'Active',
      placedBy: 'QC Inspector',
      placedAtDisplay: '2026-12-06',
      createdAtMs: 1000,
    };

    const blockedByHold = validatePreProductionReadiness({
      jobOrderNumber: 'JO-26-5001',
      csOrder: makeOrder(),
      planningJob: makeJob(),
      qualityHolds: [activeHold],
    });
    expect(blockedByHold.ready).toBe(false);
    expect(blockedByHold.blockers[0]).toContain('QH-26-001');

    const readyCheck = validatePreProductionReadiness({
      jobOrderNumber: 'JO-26-5001',
      csOrder: makeOrder(),
      planningJob: makeJob(),
      qualityHolds: [{ ...activeHold, status: 'Released', releasedQty: 500 }],
    });
    expect(readyCheck.ready).toBe(true);
    expect(readyCheck.blockers).toHaveLength(0);
  });

  it('enforces Shipping Quality Gate against missing releases, active holds, and over-dispatching', () => {
    const delivery: FinishedGoodsDeliveryRecord = {
      id: 'DEL-1',
      deliveryNumber: 'DEL-26-001',
      jobOrderNumber: 'JO-26-5001',
      salesOrderId: '265001',
      manufacturingOrderId: '265001',
      customer: 'Delta Foods',
      warehouseId: 'wh-fg',
      warehouseName: 'FG Warehouse',
      itemId: 'fg-1',
      itemCode: 'FG-5001',
      itemName: 'Delta SOS Bag',
      unit: 'PCS',
      reservedQty: 25000,
      dispatchedQty: 0,
      deliveredQty: 0,
      status: 'Reserved',
      deliveryDate: '2026-12-28',
      createdBy: 'Warehouse',
      createdAtMs: 1000,
    };

    // 1. Blocked without Approved release
    const noRelease = validateShippingQualityGate({
      delivery,
      dispatchQtyNow: 10000,
      qualityHolds: [],
      qualityReleases: [],
      requireQualityRelease: true,
    });
    expect(noRelease.allowed).toBe(false);
    expect(noRelease.reason).toMatch(/Approved Final Quality Release/i);

    const approvedRelease: QualityReleaseRecord = {
      id: 'REL-1',
      releaseNumber: 'REL-26-001',
      jobOrderNumber: 'JO-26-5001',
      releasedQty: 20000,
      unit: 'PCS',
      status: 'Approved',
      approvedBy: 'QA Lead',
      createdAtDisplay: '2026-12-08',
      createdAtMs: 2000,
    };

    // 2. Blocked when active FinishedGoods/Shipping Hold exists
    const fgHold: QualityHoldRecord = {
      id: 'QH-FG-1',
      holdNumber: 'QH-FG-01',
      holdScope: 'FinishedGoods',
      jobOrderNumber: 'JO-26-5001',
      itemId: 'fg-1',
      warehouseId: 'wh-fg',
      heldQty: 5000,
      releasedQty: 0,
      scrappedQty: 0,
      unit: 'PCS',
      reason: 'Print smearing on pallet 2',
      status: 'Active',
      placedBy: 'QC',
      placedAtDisplay: '2026-12-08',
      createdAtMs: 2100,
    };
    const blockedHold = validateShippingQualityGate({
      delivery,
      dispatchQtyNow: 10000,
      qualityHolds: [fgHold],
      qualityReleases: [approvedRelease],
      requireQualityRelease: true,
    });
    expect(blockedHold.allowed).toBe(false);
    expect(blockedHold.reason).toContain('QH-FG-01');

    // 3. Blocked when requested dispatch > released quantity
    const overQty = validateShippingQualityGate({
      delivery,
      dispatchQtyNow: 22000,
      qualityHolds: [],
      qualityReleases: [approvedRelease],
      requireQualityRelease: true,
    });
    expect(overQty.allowed).toBe(false);
    expect(overQty.reason).toMatch(/exceeds Approved Quality Release quantity/i);

    // 4. Allowed when covered by Approved release & zero active holds
    const ok = validateShippingQualityGate({
      delivery,
      dispatchQtyNow: 20000,
      qualityHolds: [],
      qualityReleases: [approvedRelease],
      requireQualityRelease: true,
    });
    expect(ok.allowed).toBe(true);
    expect(ok.approvedReleaseId).toBe('REL-1');
  });
});

describe('Supplier Scorecard, Real-Data Analytics & Read-Only Reconciliation', () => {
  it('computes real supplier quality ratings strictly from IQC and NCR history', () => {
    const inspections: QualityInspectionRecord[] = [
      {
        id: 'iqc-1',
        inspectionNumber: 'IQC-1',
        stage: 'IQC',
        inspectionMode: 'Incoming',
        supplierName: 'Mondi Paper',
        qtyLot: 1000,
        qtySampled: 50,
        qtyAccepted: 1000,
        qtyRejected: 0,
        qtyHeld: 0,
        aqlCriticalLimit: 0,
        aqlMajorLimit: 1.5,
        aqlMinorLimit: 4,
        criticalDefects: 0,
        majorDefects: 0,
        minorDefects: 0,
        outcome: 'Accepted',
        status: 'Approved',
        results: [],
        inspectorName: 'QC1',
        inspectedAtDisplay: '2026-12-01',
        createdAtMs: 1000,
      },
      {
        id: 'iqc-2',
        inspectionNumber: 'IQC-2',
        stage: 'IQC',
        inspectionMode: 'Incoming',
        supplierName: 'Weak Mill Co',
        qtyLot: 1000,
        qtySampled: 50,
        qtyAccepted: 600,
        qtyRejected: 400,
        qtyHeld: 400,
        aqlCriticalLimit: 0,
        aqlMajorLimit: 1.5,
        aqlMinorLimit: 4,
        criticalDefects: 1,
        majorDefects: 2,
        minorDefects: 0,
        outcome: 'Rejected',
        status: 'Rejected',
        results: [],
        inspectorName: 'QC1',
        inspectedAtDisplay: '2026-12-02',
        createdAtMs: 2000,
      },
    ];
    const ncrs: QualityNcrRecord[] = [
      {
        id: 'ncr-sup-1',
        ncrNumber: 'NCR-1',
        supplierName: 'Weak Mill Co',
        severity: 'Critical',
        affectedQty: 400,
        unit: 'KG',
        description: 'Torn reel cores',
        responsibleDepartment: 'Procurement / Supplier',
        status: 'Open',
        raisedBy: 'QC1',
        createdAtDisplay: '2026-12-02',
        createdAtMs: 2000,
      },
    ];

    const ratings = computeSupplierRatingsFromRecords({ inspections, ncrs, periodLabel: '2026-12' });
    expect(ratings).toHaveLength(2);
    expect(ratings[0].supplierName).toBe('Mondi Paper');
    expect(ratings[0].qualityScore).toBe(100);
    expect(ratings[0].ratingTier).toBe('Preferred');
    expect(ratings[1].supplierName).toBe('Weak Mill Co');
    expect(ratings[1].ratingTier).toBe('Probation');
    expect(ratings[1].ncrCount).toBe(1);
  });

  it('calculates exact FPY%, defect/rework/scrap rates, Pareto, and overdue CAPAs', () => {
    const nowMs = Date.UTC(2026, 11, 10);
    const inspections: QualityInspectionRecord[] = [
      {
        id: 'i1',
        inspectionNumber: 'QC-1',
        stage: 'PRINTING',
        inspectionMode: 'FirstPiece',
        machineName: 'Flexo 1',
        qtyLot: 1000,
        qtySampled: 50,
        qtyAccepted: 1000,
        qtyRejected: 0,
        qtyHeld: 0,
        aqlCriticalLimit: 0,
        aqlMajorLimit: 1.5,
        aqlMinorLimit: 4,
        criticalDefects: 0,
        majorDefects: 0,
        minorDefects: 0,
        outcome: 'Accepted',
        status: 'Approved',
        results: [],
        inspectorName: 'QC',
        inspectedAtDisplay: '2026-12-09',
        createdAtMs: nowMs - 86400000,
      },
      {
        id: 'i2',
        inspectionNumber: 'QC-2',
        stage: 'CONVERTING',
        inspectionMode: 'Periodic',
        machineName: 'SOS Line 2',
        qtyLot: 1000,
        qtySampled: 50,
        qtyAccepted: 900,
        qtyRejected: 100,
        qtyHeld: 100,
        aqlCriticalLimit: 0,
        aqlMajorLimit: 1.5,
        aqlMinorLimit: 4,
        criticalDefects: 0,
        majorDefects: 3,
        minorDefects: 0,
        outcome: 'Rejected',
        status: 'Rejected',
        results: [],
        inspectorName: 'QC',
        inspectedAtDisplay: '2026-12-09',
        createdAtMs: nowMs - 5 * 86400000,
      },
    ];
    const ncrs: QualityNcrRecord[] = [
      {
        id: 'n1',
        ncrNumber: 'NCR-01',
        defectName: 'Weak Bottom Glue',
        severity: 'Major',
        affectedQty: 100,
        unit: 'PCS',
        description: 'Glue skip',
        responsibleDepartment: 'Converting',
        status: 'Open',
        raisedBy: 'QC',
        createdAtDisplay: '2026-12-04',
        createdAtMs: nowMs - 5 * 86400000,
      },
    ];
    const holds: QualityHoldRecord[] = [
      {
        id: 'h1',
        holdNumber: 'QH-1',
        holdScope: 'WIP',
        itemId: 'i',
        warehouseId: 'w',
        heldQty: 100,
        releasedQty: 50,
        scrappedQty: 20,
        unit: 'PCS',
        reason: 'Defect',
        status: 'Partially Released',
        placedBy: 'QC',
        placedAtDisplay: '2026-12-09',
        createdAtMs: nowMs - 86400000,
      },
    ];
    const reworks: QualityReworkOrderRecord[] = [
      {
        id: 'rw1',
        reworkNumber: 'RWK-1',
        jobOrderNumber: 'JO-26-5001',
        operationName: 'Reglue',
        reworkQty: 50,
        acceptedAfterQty: 45,
        rejectedAfterQty: 5,
        unit: 'PCS',
        responsibleDepartment: 'Converting',
        reason: 'Glue skip',
        status: 'Closed',
        createdBy: 'QC',
        createdAtDisplay: '2026-12-09',
        createdAtMs: nowMs - 86400000,
      },
    ];
    const capas: QualityCapaRecord[] = [
      {
        id: 'c1',
        capaNumber: 'CAPA-1',
        problemDescription: 'Nozzle clog',
        actions: [],
        ownerName: 'Maintenance',
        dueDate: '2020-01-01',
        effectivenessVerified: false,
        status: 'Open',
        createdAtDisplay: '2020-01-01',
        createdAtMs: nowMs - 10 * 86400000,
      },
    ];

    expect(detectOverdueCapas(capas, '2026-12-10')).toHaveLength(1);

    const analytics = computeQualityDashboardAnalytics({
      inspections,
      ncrs,
      holds,
      reworkOrders: reworks,
      capas,
      releases: [],
      complaints: [],
      nowMs,
    });

    expect(analytics.firstPassYieldPct).toBe(50);
    expect(analytics.defectRatePct).toBe(5); // 100 / 2000
    expect(analytics.reworkRatePct).toBe(2.5); // 50 / 2000
    expect(analytics.scrapRatePct).toBe(1); // 20 / 2000
    expect(analytics.heldQtyTotal).toBe(30); // 100 - 50 - 20
    expect(analytics.ncrAgingBuckets.days3To7).toBe(1);
    expect(analytics.defectPareto[0].defect).toBe('Weak Bottom Glue');
  });

  it('flags duplicate jobOrderNumbers, negative stock, unapproved dispatches, and overdue CAPAs', () => {
    const bal: InventoryBalanceRecord = {
      id: 'b1',
      warehouseId: 'w1',
      warehouseName: 'WH1',
      itemId: 'i1',
      itemCode: '1101',
      itemName: 'Kraft',
      category: 'Raw Materials',
      baseUnit: 'KG',
      onHandQty: -5,
      reservedQty: 0,
      availableQty: -5,
      qualityHoldQty: 0,
      unitCost: 0,
      totalValue: 0,
      reorderLevel: 0,
      minStockLevel: 0,
    };
    const del: FinishedGoodsDeliveryRecord = {
      id: 'd1',
      deliveryNumber: 'DEL-99',
      jobOrderNumber: 'JO-26-9999',
      salesOrderId: '9999',
      customer: 'Cust',
      warehouseId: 'wfg',
      warehouseName: 'FG',
      itemId: 'fg',
      itemCode: 'FG1',
      itemName: 'Bag',
      unit: 'PCS',
      reservedQty: 100,
      dispatchedQty: 100,
      deliveredQty: 0,
      status: 'Dispatched',
      deliveryDate: '2026-12-28',
      createdBy: 'WH',
      createdAtMs: 1000,
    };

    const findings = runReadOnlyReconciliationAudit({
      csOrders: [
        makeOrder({ id: '1', jobOrderNumber: 'JO-26-DUP' }),
        makeOrder({ id: '2', jobOrderNumber: 'JO-26-DUP' }),
      ],
      planningJobs: [makeJob({ id: 'p-orphan', jobOrderNumber: '', salesOrderId: '', csOrderId: '' })],
      inventoryBalances: [bal],
      finishedGoodsDeliveries: [del],
      qualityHolds: [],
      qualityReleases: [],
      qualityCapas: [
        {
          id: 'cap-late',
          capaNumber: 'CAPA-LATE',
          problemDescription: 'Late issue',
          actions: [],
          ownerName: 'QA',
          dueDate: '2020-01-01',
          effectivenessVerified: false,
          status: 'Open',
          createdAtDisplay: '2020-01-01',
          createdAtMs: 1000,
        },
      ],
    });

    const codes = findings.map((f) => f.code);
    expect(codes).toContain('DUPLICATE_JOB_ORDER_NUMBER');
    expect(codes).toContain('UNLINKED_PLANNING_JOB');
    expect(codes).toContain('NEGATIVE_INVENTORY_BALANCE');
    expect(codes).toContain('DISPATCH_WITHOUT_QUALITY_RELEASE');
    expect(codes).toContain('OVERDUE_CAPA');
  });
});
