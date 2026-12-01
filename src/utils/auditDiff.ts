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
} {
  const date = d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const time = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  return {
    timestamp: `${date} · ${time}`,
    isoTimestamp: d.toISOString(),
    date,
    time,
  };
}

export function actorFromUser(user: User | null | undefined): AuditActor {
  return {
    name: user?.name || user?.username || 'System User',
    email: user?.email || '',
    role: user?.planningRole || user?.role || 'User',
  };
}

export function buildSingleAuditEntry(
  actor: AuditActor,
  field: string,
  oldValue: string,
  newValue: string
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
    userRole: actor.role || 'User',
    field,
    oldValue: oldValue || '—',
    newValue: newValue || '—',
  };
}

const IGNORED_KEYS = new Set([
  'id',
  'ownerUid',
  'orgId',
  'createdAt',
  'updatedAt',
  'auditTrail',
  'timelineEvents',
]);

const FIELD_LABELS: Record<string, string> = {
  customer: 'Customer',
  client: 'Client',
  clientName: 'Client Name',
  brand: 'Brand',
  brandName: 'Brand Name',
  poNumber: 'PO Number',
  po: 'PO',
  pi: 'PI',
  bagDescription: 'Bag Description',
  qtyBags: 'Order Qty (Bags)',
  bagsQuantity: 'Bags Quantity',
  orderQty: 'Order Qty',
  onHand: 'On Hand Stock',
  producedQty: 'Produced Qty',
  scrapQty: 'Scrap Qty',
  progressPercent: 'Progress %',
  jobOrderDate: 'Job Order Date',
  deliveryType: 'Delivery Type',
  deliveryDate: 'Delivery Date',
  deadline: 'Deadline',
  shipDate: 'Ship Date',
  cylinder: 'Cylinder (cm)',
  bagType: 'Bag Type',
  handColor: 'Hand Color',
  handType: 'Handle Type',
  patchColor: 'Patch Color',
  mrpPaperReady: 'MRP Paper Ready',
  mrpCartonReady: 'MRP Carton Ready',
  mrp: 'MRP Approved',
  artwork: 'Artwork Approved',
  csRevised: 'CS Revised',
  designStatus: 'Design Status',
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
  width: 'Bag Width (cm)',
  gussetCm: 'Gusset (cm)',
  gast: 'Gusset (cm)',
  lengthCm: 'Bag Length (cm)',
  length: 'Bag Length (cm)',
  gsm: 'Paper GSM',
  gmm2: 'Paper GSM',
  paperWidthCm: 'Paper Width (cm)',
  paperWidth: 'Paper Width (cm)',
  paperColor: 'Paper Color',
  colorsCount: 'Colors Count',
  numberOfColors: 'Colors Count',
  bagsPerPack: 'Bags / Pack',
  materialComment: 'Material Comment',
  prodComment: 'Production Comment',
  comment: 'Comment',
  csComment: 'CS Comment',
  notes: 'Notes',
  salesPerson: 'Sales Rep',
  preparedBy: 'Prepared By',
  shiftLogs: 'Shift Productivity Logs',
};

function formatAuditVal(val: unknown): string {
  if (val === undefined || val === null || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : '—';
  if (Array.isArray(val)) return `${val.length} item(s)`;
  if (typeof val === 'object') return JSON.stringify(val).slice(0, 120);
  return String(val).slice(0, 180);
}

export function computeFieldDiffAuditEntries(
  prevObj: Record<string, any> | undefined,
  nextObj: Record<string, any>,
  actor: AuditActor
): OrderAuditEntry[] {
  if (!prevObj) {
    return [
      buildSingleAuditEntry(
        actor,
        'Order Created',
        '—',
        `${nextObj.id || ''} (${nextObj.customer || nextObj.client || 'Record'})`
      ),
    ];
  }

  const ts = formatAuditTimestamp();
  const entries: OrderAuditEntry[] = [];
  const allKeys = new Set([...Object.keys(prevObj), ...Object.keys(nextObj)]);

  for (const key of allKeys) {
    if (IGNORED_KEYS.has(key)) continue;
    const prevVal = prevObj[key];
    const nextVal = nextObj[key];

    if (prevVal === undefined && nextVal === undefined) continue;
    if (prevVal === nextVal) continue;

    // Deep check for arrays/objects to avoid false positives
    const prevStr = formatAuditVal(prevVal);
    const nextStr = formatAuditVal(nextVal);
    if (prevStr === nextStr) continue;

    // Skip spurious initial undefined -> empty false/0 noise unless meaningful
    if ((prevVal === undefined || prevVal === null || prevVal === '') && (nextVal === '' || nextVal === undefined || nextVal === null)) {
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
      userRole: actor.role || 'User',
      field: FIELD_LABELS[key] || key,
      oldValue: prevStr,
      newValue: nextStr,
    });
  }

  return entries;
}
