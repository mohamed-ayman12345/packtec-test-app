import { OrderAuditEntry, User } from '../types';

export interface AuditActor {
  name: string;
  email?: string;
  role?: string;
}

export function formatAuditTimestamp(d = new Date()): {
  timestamp: string;
  isoTimestamp: string;
  date: string;
  time: string;
  usDisplay: string;
} {
  const date = d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const usDate = d.toLocaleDateString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
  });
  const time = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  return {
    timestamp: `${date} · ${time}`,
    isoTimestamp: d.toISOString(),
    date,
    time,
    usDisplay: `${usDate}, ${time}`,
  };
}

export function actorFromUser(user: User | null | undefined): AuditActor {
  const role =
    user?.csRole && user.csRole !== 'None (Planning Only)'
      ? user.csRole
      : user?.planningRole || user?.role || 'User';
  return {
    name: user?.name || user?.username || 'System User',
    email: user?.email || '',
    role: String(role).toLowerCase().replace(/\s+/g, ''),
  };
}

export function buildSingleAuditEntry(
  actor: AuditActor,
  field: string,
  oldValue: string,
  newValue: string,
  actionType: 'create' | 'edit' = 'edit',
  eventGroupId?: string
): OrderAuditEntry {
  const ts = formatAuditTimestamp();
  return {
    id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: ts.timestamp,
    isoTimestamp: ts.isoTimestamp,
    date: ts.date,
    time: ts.time,
    user: actor.name,
    userEmail: actor.email || '',
    userRole: actor.role || 'user',
    actionType,
    eventGroupId: eventGroupId || `GRP-${Date.now()}`,
    field,
    oldValue: oldValue || '∅',
    newValue: newValue || '-',
  };
}

const IGNORED_KEYS = new Set([
  'id',
  'ownerUid',
  'orgId',
  'creatorUid',
  'createdAt',
  'updatedAt',
  'createdAtDisplay',
  'auditTrail',
  'timelineEvents',
]);

const FIELD_LABELS: Record<string, string> = {
  customer: 'Customer',
  client: 'ClientName',
  clientName: 'ClientName',
  clientCode: 'ClientCode',
  country: 'Country',
  city: 'City',
  location: 'Location',
  brand: 'BrandName',
  brandName: 'BrandName',
  poNumber: 'PO Number',
  po: 'PO',
  pi: 'PI',
  erpCode: 'ERPCode',
  date: 'JobOrderDate',
  jobType: 'JobType',
  printedOrPlain: 'PrintedOrPlain',
  bagDescription: 'BagDescription',
  qtyBags: 'Order Qty (Bags)',
  bagsQuantity: 'BagsQTY',
  orderQty: 'OrderQty',
  onHand: 'On Hand Stock',
  producedQty: 'Produced Qty',
  scrapQty: 'Scrap Qty',
  progressPercent: 'Progress %',
  jobOrderDate: 'JobOrderDate',
  deliveryType: 'OrderDeliveryType',
  deliveryDate: 'DeliveryDate',
  deadline: 'Deadline',
  shipDate: 'Ship Date',
  cylinder: 'Cylinder',
  bagType: 'BagType',
  sealing: 'Sealing',
  handColor: 'HandColor',
  handType: 'HandType',
  patchColor: 'PatchColor',
  thumbHole: 'SunHole',
  mrpPaperReady: 'MRP Paper Ready',
  mrpCartonReady: 'MRP Carton Ready',
  mrp: 'MRPApproved',
  mrpApprovalDate: 'MRPApprovalDate',
  mrpApprovedBy: 'MRPApprovedBy',
  mrpApprovedAt: 'MRPApprovedAt',
  bomStatus: 'BOMStatus',
  bomLines: 'BOMLines',
  artwork: 'ArtWorkApproved',
  artWorkApproved: 'ArtWorkApproved',
  artWorkApprovalDate: 'ArtWorkApprovalDate',
  artworkApprovedBy: 'ArtWorkApprovedBy',
  artworkApprovedAt: 'ArtWorkApprovedAt',
  csRevised: 'CSRevised',
  markAsRevised: 'MarkAsRevised',
  revisedBy: 'CSRevisedBy',
  reviseDate: 'CSReviseDate',
  csApprovedAt: 'CSApprovedAt',
  plateArrived: 'PlateArrived',
  plateArrivalDate: 'PlateArriveDate',
  plateComment: 'PlateComment',
  requiresCsApproval: 'RequiresCSApproval',
  requiresArtworkApproval: 'RequiresArtworkApproval',
  requiresMrpApproval: 'RequiresMRPApproval',
  designStatus: 'DesignStatus',
  orderStatus: 'OrderStatus',
  orderStatusDetails: 'OrderStatusDetails',
  repeatOrder: 'RepeatOrder',
  newDesign: 'NewDesign',
  modifiedDesign: 'ModifiedDesign',
  plate: 'Plate',
  fscMix: 'FSCMix',
  internalPrint: 'InternalPrint',
  printingCoverage: 'PrintingCoverage',
  pantones: 'PantoneColors',
  mainDesignFile: 'ArtWorkFilePath',
  additionalDesignFile: 'AdditionalDesignFile',
  needsDesign: 'NeedsDesign',
  labelDesignFile: 'LabelDesignFile',
  cartonDesignFile: 'CartonDesignFile',
  packagingType: 'PackagingType',
  cartonDimension: 'CartonDimensionCM',
  secondLevelPacking: 'SecondLevelPacking',
  secondLevelBagsPerPack: 'SecondLevelBagsPerPack',
  printCartonBoxes: 'PrintCartonBoxes',
  cartonBoxesPacking: 'CartonBoxesPacking',
  pallets: 'Pallets',
  palletDimension: 'PalletDimensionCM',
  labelDimensions: 'LabelDimensions',
  labelPosition: 'LabelPosition',
  isDraft: 'IsDraft',
  isCancelled: 'Cancelled',
  machine: 'Printing / Primary Machine',
  printMachine: 'Printing Machine',
  convertingMachine: 'Converting Machine',
  slittingMachine: 'Slitting Machine',
  status: 'Workflow Status',
  productionStatus: 'Production Status',
  printStatus: 'Print Status',
  isExternalPrinting: 'External Printing',
  priority: 'Priority',
  isLocked: 'Schedule Locked',
  cartonWidth: 'Carton Width (cm)',
  cartonLength: 'Carton Length (cm)',
  cartonHeight: 'Carton Height (cm)',
  cartonTolerance: 'Carton Tolerance (cm)',
  cartonsNeeded: 'Cartons Needed',
  cartonsReserved: 'Cartons Reserved',
  materialReservationStatus: 'Material Reservation',
  printPlannedStart: 'Print Planned Start',
  printPlannedEnd: 'Print Planned End',
  printActualStart: 'Print Actual Start',
  printActualEnd: 'Print Actual End',
  printProducedMeters: 'Print Produced (m)',
  printSpeedMpm: 'Print Speed (m/min)',
  convPlannedStart: 'Conv. Planned Start',
  convPlannedEnd: 'Conv. Planned End',
  convActualStart: 'Conv. Actual Start',
  convActualEnd: 'Conv. Actual End',
  widthCm: 'Bag Width (cm)',
  width: 'Width',
  gussetCm: 'Gusset (cm)',
  gast: 'Gast',
  lengthCm: 'Bag Length (cm)',
  length: 'Length',
  gsm: 'Paper GSM',
  gmm2: 'GSM',
  paperWidthCm: 'Paper Width (cm)',
  paperWidth: 'PaperWidth',
  paperColor: 'PaperColor',
  paperType: 'PaperType',
  paperBrand: 'PaperBrand',
  colorsCount: 'Colors Count',
  numberOfColors: 'NoOfColor',
  bagsPerPack: 'NumberOfBagsPack',
  materialComment: 'Material Comment',
  prodComment: 'Production Comment',
  comment: 'Comment',
  csComment: 'CS Comment',
  notes: 'Notes',
  salesPerson: 'SalesPerson',
  preparedBy: 'PreparedBy',
  createdBy: 'CreatedBy',
  createdByRole: 'CreatedByRole',
  shiftLogs: 'Shift Productivity Logs',
};

export function formatAuditVal(val: unknown, emptyFallback = '∅'): string {
  if (val === undefined || val === null || val === '') return emptyFallback;
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : emptyFallback;
  if (Array.isArray(val)) {
    const cleaned = val
      .map((item) => (item === undefined || item === null ? '' : String(item).trim()))
      .filter(Boolean);
    if (cleaned.length === 0) return emptyFallback;
    if (val.every((v) => typeof v === 'string' || typeof v === 'number')) {
      return cleaned.join(', ').slice(0, 180);
    }
    return `${cleaned.length} item(s)`;
  }
  if (typeof val === 'object') return JSON.stringify(val).slice(0, 120);
  const str = String(val);
  if (str.startsWith('data:') || (str.length > 260 && str.includes(';base64,'))) {
    return 'ATTACHED';
  }
  return str.slice(0, 180);
}

export function buildCSOrderCreationSnapshotEntries(
  order: Record<string, any>,
  actor: AuditActor
): OrderAuditEntry[] {
  const ts = formatAuditTimestamp();
  const groupId = `GRP-CREATE-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const pantones = Array.isArray(order.pantones) ? order.pantones : [];

  const snapshotPairs: Array<[string, unknown]> = [
    ['ArtWorkApprovalDate', order.artWorkApprovalDate],
    ['ArtWorkApproved', Boolean(order.artwork)],
    ['ArtWorkFilePath', order.mainDesignFile ? 'ATTACHED' : '-'],
    ['BagDescription', order.bagDescription],
    ['BagType', order.bagType || order.jobType],
    ['BagsQTY', order.bagsQuantity ?? order.orderQty],
    ['BrandName', order.brandName || order.brand],
    ['CSReviseDate', order.reviseDate],
    ['CSRevised', Boolean(order.csRevised)],
    ['CSRevisedBy', order.revisedBy],
    ['CartonDimensionCM', order.cartonDimension || (order.cartonWidth ? `${order.cartonWidth}x${order.cartonLength || 0}x${order.cartonHeight || 0}` : '')],
    ['City', order.city],
    ['ClientCode', order.clientCode],
    ['ClientName', order.client || order.clientName],
    ['Comment', order.comment || order.notes],
    ['Country', order.country],
    ['Cylinder', order.cylinder],
    ['DeliveryDate', order.deliveryDate],
    ['ERPCode', order.erpCode],
    ['FSCMix', order.fscMix],
    ['GSM', order.gmm2],
    ['Gast', order.gast],
    ['HandColor', order.handColor],
    ['HandType', order.handType],
    ['InternalPrint', order.internalPrint || 'No'],
    ['JobOrderDate', order.date],
    ['JobType', order.jobType],
    ['Length', order.length],
    ['Location', order.location],
    ['ModifiedDesign', order.modifiedDesign],
    ['NewDesign', order.newDesign],
    ['NoOfColor', order.numberOfColors],
    ['NumberOfBagsPack', order.bagsPerPack],
    ['OrderDeliveryType', order.deliveryType],
    ['OrderStatus', order.orderStatus],
    ['OrderStatusDetails', order.orderStatusDetails],
    ['PI', order.pi],
    ['PO', order.po],
    ['PackagingType', order.packagingType],
    ['PalletDimensionCM', order.palletDimension],
    ['Pallets', order.pallets],
    ['PantoneColor', pantones[0]],
    ['PantoneColor2', pantones[1]],
    ['PaperBrand', order.paperBrand],
    ['PaperColor', order.paperColor],
    ['PaperType', order.paperType],
    ['PaperWidth', order.paperWidth],
    ['PatchColor', order.patchColor],
    ['Plate', order.plate],
    ['PlateArriveDate', order.plateArrivalDate],
    ['PlateArrived', Boolean(order.plateArrived)],
    ['PreparedBy', order.preparedBy || actor.name],
    ['PrintCartonBoxes', order.printCartonBoxes],
    ['PrintedOrPlain', order.printedOrPlain],
    ['RepeatOrder', order.repeatOrder],
    ['RequiresArtworkApproval', order.requiresArtworkApproval !== false],
    ['RequiresCSApproval', order.requiresCsApproval !== false],
    ['RequiresMRPApproval', order.requiresMrpApproval !== false],
    ['SalesPerson', order.salesPerson],
    ['Sealing', order.sealing],
    ['SunHole', order.thumbHole || 'No'],
    ['Width', order.width],
    ['createdAt', ts.isoTimestamp],
  ];

  return snapshotPairs.map(([field, rawVal], idx) => ({
    id: `AUD-${Date.now()}-CR-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: ts.timestamp,
    isoTimestamp: ts.isoTimestamp,
    date: ts.date,
    time: ts.time,
    user: actor.name,
    userEmail: actor.email || '',
    userRole: actor.role || 'user',
    actionType: 'create',
    eventGroupId: groupId,
    field,
    oldValue: '∅',
    newValue: formatAuditVal(rawVal, '-'),
  }));
}

export function computeFieldDiffAuditEntries(
  prevObj: Record<string, any> | undefined,
  nextObj: Record<string, any>,
  actor: AuditActor
): OrderAuditEntry[] {
  if (!prevObj) {
    return buildCSOrderCreationSnapshotEntries(nextObj, actor);
  }

  const ts = formatAuditTimestamp();
  const groupId = `GRP-EDIT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const entries: OrderAuditEntry[] = [];
  const allKeys = new Set([...Object.keys(prevObj), ...Object.keys(nextObj)]);

  for (const key of allKeys) {
    if (IGNORED_KEYS.has(key)) continue;
    const prevVal = prevObj[key];
    const nextVal = nextObj[key];

    if (prevVal === undefined && nextVal === undefined) continue;
    if (prevVal === nextVal) continue;

    const prevStr = formatAuditVal(prevVal, '∅');
    const nextStr = formatAuditVal(nextVal, '∅');
    if (prevStr === nextStr) continue;

    // Skip spurious initial undefined/null -> empty string noise
    if (
      (prevVal === undefined || prevVal === null || prevVal === '') &&
      (nextVal === '' || nextVal === undefined || nextVal === null)
    ) {
      continue;
    }

    entries.push({
      id: `AUD-${Date.now()}-${key}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: ts.timestamp,
      isoTimestamp: ts.isoTimestamp,
      date: ts.date,
      time: ts.time,
      user: actor.name,
      userEmail: actor.email || '',
      userRole: actor.role || 'user',
      actionType: 'edit',
      eventGroupId: groupId,
      field: FIELD_LABELS[key] || key,
      oldValue: prevStr,
      newValue: nextStr,
    });
  }

  return entries;
}
