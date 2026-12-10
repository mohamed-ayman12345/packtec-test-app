import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/firebase', () => ({
  db: {},
  auth: {},
  storage: {},
}));

import {
  generateUniqueJobOrderNumber,
  isJobOrderNumberUnique,
  matchRecordToJobOrder,
  searchJobOrdersGlobally,
} from '../services/jobOrderService';
import {
  applyDepartmentDecision,
  canScheduleJobInPrinting,
  detectSelectiveReapprovalInvalidations,
  isDepartmentRequiredForOrder,
  isPlainOrExternalPrintingOrder,
  resolveInitialManufacturingStage,
  resolveNormalizedApprovals,
  validateTransferGate,
} from '../services/approvalWorkflowService';
import {
  backendApiRequest,
  getBackendApiBaseUrl,
  isBackendApiConfigured,
} from '../services/backendApiClient';
import { computePartialPostingDelta } from '../services/inventoryEngine';
import {
  computeManufacturingMaterialTracking,
  computeMrpItemAvailability,
} from '../services/erpIntegrationService';
import {
  BAG_3D_HANDLE_TYPES,
  BAG_3D_TYPES,
  computeBagManufacturingSpecs,
  getDefaultHandleForBagType,
  isBagHandleCompatible,
} from '../components/studio3d/bagTypesAndMatrix';
import {
  formatLocalizedDate,
  formatLocalizedNumber,
  TRANSLATIONS,
  translateStatus,
} from '../i18n/translations';
import { CSOrder, MRPPurchaseOrder, PlanningJob } from '../types';
import {
  InventoryBalanceRecord,
  MaterialIssueRecord,
  MaterialPurchaseRequestRecord,
  MaterialReservationRecord,
  WarehouseItemRecord,
} from '../types/warehouse';

function makeBaseOrder(overrides: Partial<CSOrder> = {}): CSOrder {
  return {
    id: '261200',
    jobOrderNumber: 'JO-26-1200',
    date: '2026-12-01',
    client: 'Acme Bakery',
    clientName: 'Acme Bakery',
    preparedBy: 'CS Team',
    brand: 'Acme',
    brandName: 'Acme',
    bagDescription: 'Sos 26x14x32',
    csRevised: false,
    artwork: false,
    mrp: false,
    jobType: 'Sos',
    bagType: 'Sos',
    width: 26,
    gast: 14,
    length: 32,
    sealing: 2,
    cylinder: '34',
    paperWidth: '82',
    bagsQuantity: 50000,
    orderQty: 50000,
    paperType: 'Brown Kraft',
    gmm2: 80,
    paperColor: 'Brown',
    paperBrand: 'Mondi',
    handType: 'Twist',
    handColor: 'Brown',
    patchColor: 'Brown',
    printedOrPlain: 'Printed',
    numberOfColors: 2,
    packagingType: 'Carton Box',
    bagsPerPack: 250,
    cartonDimension: '40x30x25 cm',
    cartonWidth: 40,
    cartonLength: 30,
    cartonHeight: 25,
    designStatus: 'New Awaiting',
    ...overrides,
  };
}

function makeBaseJob(overrides: Partial<PlanningJob> = {}): PlanningJob {
  return {
    id: '261200',
    jobOrderNumber: 'JO-26-1200',
    csOrderId: '261200',
    salesOrderId: '261200',
    customer: 'Acme Bakery',
    bagDescription: 'Sos 26x14x32',
    qtyBags: 50000,
    onHand: 0,
    producedQty: 0,
    progressPercent: 0,
    jobOrderDate: '2026-12-01',
    deliveryType: 'Scheduled',
    deliveryDate: '2026-12-20',
    deadline: '2026-12-20',
    cylinder: '34',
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
    cartonsNeeded: 200,
    cartonsReserved: 200,
    cartonStockAvailable: 500,
    paperStockAvailable: 1000,
    paperStockReserved: 600,
    materialReservationStatus: 'Reserved',
    isHighRisk: false,
    ...overrides,
  };
}

describe('Job Order Uniqueness & Global Cross-Module Traceability', () => {
  it('enforces uniqueness across CS Orders and Planning Jobs and generates non-colliding IDs', () => {
    const csOrders = [makeBaseOrder({ id: '261200', jobOrderNumber: 'JO-26-1200' })];
    const jobs = [makeBaseJob({ id: '261205', jobOrderNumber: 'JO-26-1205' })];

    expect(isJobOrderNumberUnique('jo-26-1200', csOrders, jobs).unique).toBe(false);
    expect(isJobOrderNumberUnique('JO-26-1205', csOrders, jobs).unique).toBe(false);
    expect(isJobOrderNumberUnique('JO-26-1200', csOrders, jobs, '261200').unique).toBe(true);
    expect(isJobOrderNumberUnique('JO-26-1206', csOrders, jobs).unique).toBe(true);

    const generated = generateUniqueJobOrderNumber(csOrders, jobs, 'JO');
    expect(generated.startsWith('JO-')).toBe(true);
    expect(isJobOrderNumberUnique(generated, csOrders, jobs).unique).toBe(true);
  });

  it('matches cross-module WMS & Studio records and aggregates global search hits', () => {
    const cs = makeBaseOrder();
    const pj = makeBaseJob();
    const target = {
      id: cs.id,
      jobOrderNumber: cs.jobOrderNumber,
      salesOrderId: cs.id,
      csOrderId: cs.id,
      planningJobId: pj.id,
    };

    expect(matchRecordToJobOrder({ jobOrderNumber: 'jo-26-1200' }, target)).toBe(true);
    expect(matchRecordToJobOrder({ salesOrderId: '261200' }, target)).toBe(true);
    expect(matchRecordToJobOrder({ jobOrderNumber: 'JO-99-9999' }, target)).toBe(false);

    const hits = searchJobOrdersGlobally('Acme', {
      csOrders: [cs],
      planningJobs: [pj],
      materialReservations: [],
      materialIssues: [],
      wipInventory: [],
      productionReceipts: [],
      finishedGoodsDeliveries: [],
      materialPurchaseRequests: [],
      goodsReceipts: [],
    });

    expect(hits).toHaveLength(1);
    expect(hits[0].jobOrderNumber).toBe('JO-26-1200');
    expect(hits[0].csOrder?.id).toBe('261200');
    expect(hits[0].planningJob?.id).toBe('261200');
  });
});

describe('4-Department Approval Workflow, Rejection Reasons & Selective Invalidation', () => {
  it('requires mandatory reason on rejection and enforces 4/4 gate before transfer', () => {
    let order = makeBaseOrder();

    expect(() =>
      applyDepartmentDecision(order, {
        department: 'artwork',
        decision: 'Rejected',
        actorName: 'Art Lead',
        reason: '   ',
      })
    ).toThrow(/mandatory/i);

    const csRes = applyDepartmentDecision(order, {
      department: 'cs',
      decision: 'Approved',
      actorName: 'CS Agent',
    });
    order = { ...order, ...csRes.updatedFields };
    expect(validateTransferGate(order).canTransfer).toBe(false);
    expect(validateTransferGate(order).pendingDepartments).toEqual(['artwork', 'plate', 'mrp']);

    const artRes = applyDepartmentDecision(order, {
      department: 'artwork',
      decision: 'Approved',
      actorName: 'Art Lead',
    });
    order = { ...order, ...artRes.updatedFields };

    const plateRes = applyDepartmentDecision(order, {
      department: 'plate',
      decision: 'Approved',
      actorName: 'Plate Tech',
    });
    order = { ...order, ...plateRes.updatedFields };

    const mrpRes = applyDepartmentDecision(order, {
      department: 'mrp',
      decision: 'Approved',
      actorName: 'MRP Planner',
    });
    order = { ...order, ...mrpRes.updatedFields };

    const gate = validateTransferGate(order);
    expect(gate.canTransfer).toBe(true);
    expect(gate.pendingDepartments).toHaveLength(0);
    expect(gate.rejectedDepartments).toHaveLength(0);
  });

  it('selectively invalidates only affected departments when critical specs change', () => {
    let order = makeBaseOrder();
    for (const dept of ['cs', 'artwork', 'plate', 'mrp'] as const) {
      const res = applyDepartmentDecision(order, {
        department: dept,
        decision: 'Approved',
        actorName: 'Approver',
      });
      order = { ...order, ...res.updatedFields };
    }

    // Change only cartonWidth (affects MRP hash, should NOT invalidate Artwork/CS/Plate)
    const editedOrder: CSOrder = {
      ...order,
      cartonWidth: 45,
      cartonDimension: '45x30x25 cm',
    };

    const { invalidatedDepartments, patchedFields } = detectSelectiveReapprovalInvalidations(
      order,
      editedOrder,
      'Planner User'
    );

    expect(invalidatedDepartments).toEqual(['mrp']);
    const afterApprovals = resolveNormalizedApprovals({ ...editedOrder, ...patchedFields });
    expect(afterApprovals.cs.status).toBe('Approved');
    expect(afterApprovals.artwork.status).toBe('Approved');
    expect(afterApprovals.plate.status).toBe('Approved');
    expect(afterApprovals.mrp.status).toBe('Pending');
    expect(afterApprovals.mrp.invalidatedReason).toBeTruthy();
  });
});

describe('WMS Partial Delta Posting & MRP PR/PO Anti-Double-Counting', () => {
  it('computes accurate partial posting deltas and prevents over-posting', () => {
    const first = computePartialPostingDelta({
      targetCumulativeQty: 400,
      alreadyPostedQty: 0,
      maxAllowedQty: 1000,
      itemName: 'Brown Kraft Reel',
    });
    expect(first.deltaQty).toBe(400);
    expect(first.remainingQty).toBe(600);
    expect(first.isComplete).toBe(false);

    const second = computePartialPostingDelta({
      targetCumulativeQty: 1000,
      alreadyPostedQty: 400,
      maxAllowedQty: 1000,
      itemName: 'Brown Kraft Reel',
    });
    expect(second.deltaQty).toBe(600);
    expect(second.remainingQty).toBe(0);
    expect(second.isComplete).toBe(true);

    // Re-submitting identical cumulative quantity yields zero delta (idempotent)
    const duplicate = computePartialPostingDelta({
      targetCumulativeQty: 1000,
      alreadyPostedQty: 1000,
      maxAllowedQty: 1000,
      itemName: 'Brown Kraft Reel',
    });
    expect(duplicate.deltaQty).toBe(0);

    expect(() =>
      computePartialPostingDelta({
        targetCumulativeQty: 1200,
        alreadyPostedQty: 400,
        maxAllowedQty: 1000,
        itemName: 'Brown Kraft Reel',
      })
    ).toThrow(/exceeds allowed limit/i);
  });

  it('prevents double-counting when a PR has been converted to a PO and tracks MO material flow', () => {
    const items: WarehouseItemRecord[] = [
      {
        id: 'itm-paper-1',
        itemCode: '110200100',
        sku: '110200100',
        name: 'Brown Kraft 80gsm 82cm',
        category: 'Raw Materials',
        baseUnit: 'KG',
        minStockLevel: 100,
        reorderLevel: 200,
        unitCost: 0,
        isActive: true,
      },
    ];
    const balances: InventoryBalanceRecord[] = [
      {
        id: 'wh1__itm-paper-1',
        warehouseId: 'wh1',
        warehouseName: 'Main Warehouse',
        itemId: 'itm-paper-1',
        itemCode: '110200100',
        itemName: 'Brown Kraft 80gsm 82cm',
        category: 'Raw Materials',
        baseUnit: 'KG',
        onHandQty: 1000,
        reservedQty: 200,
        availableQty: 800,
        qualityHoldQty: 0,
        unitCost: 0,
        totalValue: 0,
        reorderLevel: 200,
        minStockLevel: 100,
      },
    ];
    const pos: MRPPurchaseOrder[] = [
      {
        id: 'po-1',
        poNumber: 'PO-26-001',
        kind: 'Paper',
        origin: 'Foreign',
        materialId: 'itm-paper-1',
        sku: '110200100',
        description: 'Brown Kraft 80gsm 82cm',
        supplier: 'Mondi',
        quantity: 500,
        receivedQuantity: 100,
        unit: 'kg',
        status: 'Partial',
        linkedPrId: 'pr-converted',
        expectedDate: '2026-12-10',
        createdBy: 'Buyer',
      },
    ];
    const prs: MaterialPurchaseRequestRecord[] = [
      {
        id: 'pr-converted',
        requestNumber: 'PR-26-001',
        itemId: 'itm-paper-1',
        itemCode: '110200100',
        itemName: 'Brown Kraft 80gsm 82cm',
        category: 'Raw Materials',
        requiredQty: 500,
        availableQtySnapshot: 800,
        incomingQtySnapshot: 0,
        shortageQty: 500,
        unit: 'KG',
        priority: 'Normal',
        requestedQty: 500,
        convertedQty: 500,
        status: 'PO Created',
        linkedPoId: 'po-1',
        linkedPoNumber: 'PO-26-001',
        requestedBy: 'MRP',
        createdAtDisplay: '2026-12-01',
        createdAtMs: 1000,
      },
      {
        id: 'pr-open',
        requestNumber: 'PR-26-002',
        itemId: 'itm-paper-1',
        itemCode: '110200100',
        itemName: 'Brown Kraft 80gsm 82cm',
        category: 'Raw Materials',
        requiredQty: 300,
        availableQtySnapshot: 800,
        incomingQtySnapshot: 0,
        shortageQty: 300,
        unit: 'KG',
        priority: 'Normal',
        requestedQty: 300,
        convertedQty: 100,
        status: 'Approved',
        requestedBy: 'MRP',
        createdAtDisplay: '2026-12-02',
        createdAtMs: 2000,
      },
    ];

    const availability = computeMrpItemAvailability({
      itemId: 'itm-paper-1',
      itemCode: '110200100',
      grossRequirement: 2000,
      warehouseItems: items,
      inventoryBalances: balances,
      mrpMaterials: [],
      mrpPurchaseOrders: pos,
      purchaseRequests: prs,
    });

    expect(availability.available).toBe(800);
    // Remaining open PO = 500 - 100 = 400; unconverted open PR = 300 - 100 = 200 (pr-converted excluded)
    expect(availability.incomingPoQty).toBe(400);
    expect(availability.openPrQty).toBe(200);
    expect(availability.netRequirement).toBe(600); // 2000 - 800 - 600

    const reservations: MaterialReservationRecord[] = [
      {
        id: 'res-1',
        reservationNumber: 'RES-1',
        jobOrderNumber: 'JO-26-1200',
        salesOrderId: '261200',
        csOrderId: '261200',
        warehouseId: 'wh1',
        warehouseName: 'Main Warehouse',
        itemId: 'itm-paper-1',
        itemCode: '110200100',
        itemName: 'Brown Kraft 80gsm 82cm',
        category: 'Raw Materials',
        unit: 'KG',
        reservedQty: 600,
        issuedQty: 250,
        remainingReservedQty: 350,
        status: 'Partially Issued',
        createdBy: 'Planner',
        createdAtDisplay: '2026-12-02',
        createdAtMs: 2000,
      },
    ];
    const issues: MaterialIssueRecord[] = [
      {
        id: 'iss-1',
        issueNumber: 'ISS-1',
        jobOrderNumber: 'JO-26-1200',
        manufacturingOrderId: '261200',
        planningJobId: '261200',
        status: 'Issued',
        lines: [
          {
            lineId: 'line-1',
            itemId: 'itm-paper-1',
            itemCode: '110200100',
            itemName: 'Brown Kraft 80gsm 82cm',
            category: 'Raw Materials',
            warehouseId: 'wh1',
            unit: 'KG',
            requestedQty: 250,
            issuedQty: 250,
            actualConsumedQty: 240,
            wasteQty: 10,
          },
        ],
        approvedBy: 'Storekeeper',
        issueDate: '2026-12-03',
        createdBy: 'Storekeeper',
        createdAtMs: 3000,
      },
    ];

    const tracking = computeManufacturingMaterialTracking({
      job: makeBaseJob(),
      csOrder: makeBaseOrder({
        bomLines: [
          {
            id: 'b1',
            category: 'Paper',
            stockId: 'itm-paper-1',
            itemCode: '110200100',
            itemName: 'Brown Kraft 80gsm 82cm',
            qty: 800,
            unit: 'kg',
            matchStatus: 'Matched',
          },
        ],
      }),
      warehouseItems: items,
      reservations,
      materialIssues: issues,
      materialReturns: [],
      productionReceipts: [],
    });

    expect(tracking.totalPlannedQty).toBe(800);
    expect(tracking.totalReservedQty).toBe(350);
    expect(tracking.totalIssuedQty).toBe(250);
    expect(tracking.totalConsumedQty).toBe(240);
    expect(tracking.totalWasteQty).toBe(10);
  });
});

describe('3D Bag Studio Compatibility Matrix & Bilingual Localization', () => {
  it('validates all 8 bag types × 5 handle types and calculates manufacturing dimensions', () => {
    expect(BAG_3D_TYPES).toHaveLength(8);
    expect(BAG_3D_HANDLE_TYPES).toHaveLength(5);

    expect(isBagHandleCompatible('Envelope', 'Twist')).toBe(false);
    expect(isBagHandleCompatible('Envelope', 'Without')).toBe(true);
    expect(isBagHandleCompatible('Thermal', 'Thermal')).toBe(true);
    expect(getDefaultHandleForBagType('Flour')).toBe('Without');

    const specs = computeBagManufacturingSpecs({
      bagType: 'Sos',
      widthCm: 26,
      gussetCm: 14,
      lengthCm: 32,
      sealingCm: 2,
      gsm: 80,
    });
    expect(specs.webWidthCm).toBe(82); // 2*26 + 2*14 + 2
    expect(specs.cylinderCm).toBe(34); // 32 + 2
    expect(specs.unitWeightGrams).toBeGreaterThan(20);
  });

  it('maintains full English and Arabic translation parity and localized formatters', () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const arKeys = Object.keys(TRANSLATIONS.ar).sort();
    expect(arKeys).toEqual(enKeys);
    for (const k of enKeys) {
      expect(TRANSLATIONS.en[k].trim().length).toBeGreaterThan(0);
      expect(TRANSLATIONS.ar[k].trim().length).toBeGreaterThan(0);
    }

    expect(translateStatus('ar', 'Printing')).toBe('الطباعة');
    expect(translateStatus('ar', 'Converting')).toBe('التشكيل والتحويل');
    expect(translateStatus('en', 'Converting')).toBe('Converting');
    expect(formatLocalizedNumber('en', '-')).toBe('-');
    expect(formatLocalizedNumber('en', 12500, 0)).toBe('12,500');
    expect(formatLocalizedDate('en', '-')).toBe('-');
    expect(formatLocalizedDate('en', '2026-12-09')).toContain('2026');
  });
});

describe('Dash (-) Field Support, Plain vs Printed Stage Routing & Backend Client Guard', () => {
  it('preserves dash (-) values on optional order fields and evaluates Plain 2/2 vs Printed 4/4 approval gate', () => {
    const plainOrder = makeBaseOrder({
      id: '261301',
      jobOrderNumber: 'JO-26-1301',
      printedOrPlain: 'Plain',
      numberOfColors: '-',
      pantones: ['-'],
      plate: '-',
      cartonDimension: '-',
      csRevised: true,
      mrp: true,
    });

    expect(plainOrder.numberOfColors).toBe('-');
    expect(plainOrder.pantones).toEqual(['-']);
    expect(isDepartmentRequiredForOrder(plainOrder, 'artwork')).toBe(false);
    expect(isDepartmentRequiredForOrder(plainOrder, 'plate')).toBe(false);
    expect(isDepartmentRequiredForOrder(plainOrder, 'cs')).toBe(true);
    expect(isDepartmentRequiredForOrder(plainOrder, 'mrp')).toBe(true);
    expect(validateTransferGate(plainOrder).canTransfer).toBe(true);

    const printedOrder = makeBaseOrder({
      printedOrPlain: 'Printed',
      csRevised: true,
      mrp: true,
      artwork: false,
      plateArrived: false,
    });
    const printedGate = validateTransferGate(printedOrder);
    expect(printedGate.canTransfer).toBe(false);
    expect(printedGate.pendingDepartments).toEqual(['artwork', 'plate']);
  });

  it('routes Plain and External (OUT) orders directly to Converting while allowing Printed In-House to Printing', () => {
    expect(
      resolveInitialManufacturingStage({ printedOrPlain: 'Printed', isExternalPrinting: false, numberOfColors: 2 })
    ).toBe('Printing');
    expect(
      canScheduleJobInPrinting({ printedOrPlain: 'Printed', isExternalPrinting: false, numberOfColors: 2 }).allowed
    ).toBe(true);

    expect(resolveInitialManufacturingStage({ printedOrPlain: 'Plain', numberOfColors: '-' })).toBe('Converting');
    expect(canScheduleJobInPrinting({ printedOrPlain: 'Plain', numberOfColors: '-' }).allowed).toBe(false);

    expect(
      resolveInitialManufacturingStage({ printedOrPlain: 'Printed', isExternalPrinting: true, printStatus: 'OUT' })
    ).toBe('Converting');
    expect(
      canScheduleJobInPrinting({ printedOrPlain: 'Printed', isExternalPrinting: true, printStatus: 'OUT' }).allowed
    ).toBe(false);
    expect(isPlainOrExternalPrintingOrder({ colorsCount: 0 })).toBe(true);
  });

  it('fails closed without network calls in backendApiClient when VITE_API_BASE_URL is not configured', async () => {
    expect(getBackendApiBaseUrl()).toBe('');
    expect(isBackendApiConfigured()).toBe(false);
    const res = await backendApiRequest('/orders.php', { method: 'GET' });
    expect(res.success).toBe(false);
    expect(res.error).toContain('VITE_API_BASE_URL');
  });
});
