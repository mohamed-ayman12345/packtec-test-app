import * as XLSX from 'xlsx';
import { MRPMaterialItem, MRPMaterialType } from '../types';

export type WarehouseSheetCode = '11' | '12' | '33';

export interface ParsedSheetRow {
  sku: string;
  description: string;
  warehouseCode: WarehouseSheetCode;
  warehouseName: string;
  type: MRPMaterialType;
  unit: string;
  quantity: number;
  gsm?: number;
  widthCm?: number;
  color?: string;
  quality?: 'Virgin' | 'Recycled';
  paperSubTypes?: string[];
  dimensions?: string;
  cartonW?: number;
  cartonL?: number;
  cartonH?: number;
}

export interface ParsedWarehouseSheet {
  fileName: string;
  sheetName: string;
  warehouseCode: WarehouseSheetCode;
  warehouseName: string;
  sheetDate: string;
  rows: ParsedSheetRow[];
  totalQty: number;
  nonZeroCount: number;
  zeroCount: number;
}

const WAREHOUSE_LABELS: Record<WarehouseSheetCode, string> = {
  '11': 'خامات الورق (Paper Stock)',
  '12': 'خامات مساعدة (Auxiliary Materials)',
  '33': 'خامات سماح مؤقت (Temp Allowance)',
};

export function getWarehouseLabel(code: WarehouseSheetCode): string {
  return WAREHOUSE_LABELS[code] || `Warehouse ${code}`;
}

function toNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (val === undefined || val === null) return 0;
  const cleaned = String(val)
    .replace(/,/g, '')
    .replace(/[^\d.\-]/g, '')
    .trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

function normalizeDateString(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return new Date().toISOString().split('T')[0];
  // Match DD-MM-YYYY or DD/MM/YYYY
  const dmy = s.match(/(\d{1,2})[\-/](\d{1,2})[\-/](\d{4})/);
  if (dmy) {
    const [, dd, mm, yyyy] = dmy;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  const ymd = s.match(/(\d{4})[\-/](\d{1,2})[\-/](\d{1,2})/);
  if (ymd) {
    const [, yyyy, mm, dd] = ymd;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  return new Date().toISOString().split('T')[0];
}

export function normalizeCartonDims(raw: string): {
  dimensions?: string;
  w?: number;
  l?: number;
  h?: number;
} {
  const text = (raw || '').trim();
  if (!text) return {};
  // Match patterns like "24W x 43L x 34H", "20*49*58.5", "43w 59l 23h", "32W * 44.5L* 29H"
  const labeled = text.match(
    /(\d+(?:\.\d+)?)\s*w?\s*[*xX×,\s]\s*(\d+(?:\.\d+)?)\s*l?\s*[*xX×,\s]\s*(\d+(?:\.\d+)?)\s*h?/i
  );
  if (!labeled) return {};
  const w = Number(labeled[1]);
  const l = Number(labeled[2]);
  const h = Number(labeled[3]);
  if (!Number.isFinite(w) || !Number.isFinite(l) || !Number.isFinite(h) || w <= 0 || l <= 0 || h <= 0) {
    return {};
  }
  return {
    dimensions: `${w} × ${l} × ${h}`,
    w,
    l,
    h,
  };
}

export function extractMaterialSpecs(
  description: string,
  sku: string,
  warehouseCode?: WarehouseSheetCode | string,
  overrides?: { paperColor?: string; paperGsm?: number; handType?: string }
): {
  type: MRPMaterialType;
  gsm?: number;
  widthCm?: number;
  color?: string;
  quality?: 'Virgin' | 'Recycled';
  paperSubTypes?: string[];
  dimensions?: string;
  cartonW?: number;
  cartonL?: number;
  cartonH?: number;
} {
  const desc = (description || '').trim();
  const lower = desc.toLowerCase();
  const code = (sku || '').trim();

  // 1. Classify Material Type
  let type: MRPMaterialType = 'OTHER';
  const cartonDims = normalizeCartonDims(desc);

  const isCartonText =
    lower.includes('carton') ||
    lower.includes('كرتون') ||
    code.startsWith('1107') ||
    code.startsWith('110555') ||
    (Boolean(cartonDims.dimensions) && !lower.includes('paper') && !lower.includes('gm'));

  const isAdhesiveText =
    lower.includes('adhesive') ||
    lower.includes('glue') ||
    lower.includes('لاصق') ||
    lower.includes('غراء') ||
    lower.includes('تيب') ||
    lower.includes('شفاف') ||
    code.startsWith('1105') ||
    code.startsWith('11080000');

  const isPatchText =
    lower.includes('patch') ||
    lower.includes('pach') ||
    lower.includes('دعام') ||
    code.startsWith('1103');

  const isHandleText =
    lower.includes('handle') ||
    lower.includes('cord') ||
    lower.includes('حبل') ||
    lower.includes('يد ') ||
    Boolean(overrides?.handType?.trim()) ||
    code.startsWith('1104');

  const isPaperText =
    warehouseCode === '11' ||
    warehouseCode === '33' ||
    code.startsWith('1101') ||
    code.startsWith('1102') ||
    code.startsWith('1111') ||
    lower.includes('paper') ||
    lower.includes('paer') ||
    lower.includes('kraft') ||
    lower.includes('glassine') ||
    lower.includes('flour') ||
    lower.includes('thermal') ||
    lower.includes('grease') ||
    lower.includes('recycled') ||
    lower.includes('gsm') ||
    /\d+\s*gm\b/i.test(lower);

  if (isCartonText) type = 'CARTON';
  else if (isAdhesiveText) type = 'ADHESIVE';
  else if (isPatchText) type = 'PATCH';
  else if (isHandleText) type = 'HANDLE';
  else if (isPaperText) type = 'PAPER';

  if (type === 'CARTON') {
    return {
      type,
      dimensions: cartonDims.dimensions,
      cartonW: cartonDims.w,
      cartonL: cartonDims.l,
      cartonH: cartonDims.h,
    };
  }

  // Parse paper/sheet specs when relevant
  let gsm: number | undefined =
    overrides?.paperGsm && overrides.paperGsm > 0 ? overrides.paperGsm : undefined;
  if (!gsm) {
    const gsmMatch = desc.match(/(\d+(?:\.\d+)?)\s*(?:gsm|gms|gm|g\/m2|جرام)/i);
    if (gsmMatch) {
      const val = Number(gsmMatch[1]);
      if (Number.isFinite(val) && val > 0 && val < 1000) gsm = val;
    }
  }

  let widthCm: number | undefined;
  const cmMatch = desc.match(/(\d+(?:\.\d+)?)\s*(?:cm|سم)\b/i);
  if (cmMatch) {
    const val = Number(cmMatch[1]);
    if (Number.isFinite(val) && val > 0 && val < 500) widthCm = val;
  } else {
    const mmMatch = desc.match(/(\d+(?:\.\d+)?)\s*mm\b/i);
    if (mmMatch) {
      const val = Number(mmMatch[1]);
      if (Number.isFinite(val) && val > 0 && val < 500) widthCm = val;
    }
  }

  let color: string | undefined = overrides?.paperColor?.trim()
    ? overrides.paperColor.trim().toLowerCase()
    : undefined;
  if (!color) {
    if (lower.includes('white') || lower.includes('ابيض') || lower.includes('أبيض') || lower.includes('wtk') || lower.includes('glassine') || lower.includes('thermal')) {
      color = 'white';
    } else if (lower.includes('brown') || lower.includes('بني') || lower.includes('بنى') || lower.includes('kraft') || lower.includes('adf')) {
      color = 'brown';
    }
  } else if (color.includes('white') || color.includes('wtk')) {
    color = 'white';
  } else if (color.includes('brown')) {
    color = 'brown';
  }

  const quality: 'Virgin' | 'Recycled' =
    lower.includes('recycled') || lower.includes('ريسايكل') || lower.includes('adf')
      ? 'Recycled'
      : 'Virgin';

  const paperSubTypes: string[] = [];
  if (lower.includes('flour')) paperSubTypes.push('Flour');
  if (lower.includes('grease')) paperSubTypes.push('GreaseProof');
  if (lower.includes('thermal')) paperSubTypes.push('Thermal');
  if (lower.includes('wtk') || lower.includes('white top')) paperSubTypes.push('WTK');
  if (lower.includes('coated')) paperSubTypes.push('coated');
  if (lower.includes('kraft')) paperSubTypes.push('kraft');
  if (lower.includes('liner')) paperSubTypes.push('liner');

  return {
    type,
    gsm,
    widthCm,
    color,
    quality,
    paperSubTypes: paperSubTypes.length > 0 ? paperSubTypes : undefined,
  };
}

function normalizeUnit(uom1Raw: string, type: MRPMaterialType): { unit: string; isWeightKg: boolean } {
  const u = (uom1Raw || '').trim().toLowerCase();
  if (u.includes('كيلو') || u.includes('كجم') || u === 'kg' || u === 'kgs') {
    return { unit: 'kg', isWeightKg: true };
  }
  if (u.includes('جرام') || u === 'gm' || u === 'g') {
    return { unit: 'kg', isWeightKg: true };
  }
  if (
    u.includes('قطعة') ||
    u.includes('قطعه') ||
    u.includes('عدد') ||
    u.includes('كرتون') ||
    u.includes('pcs') ||
    u.includes('pc') ||
    u.includes('box') ||
    u.includes('ctn')
  ) {
    return { unit: 'pcs', isWeightKg: false };
  }
  if (u.includes('لتر') || u === 'l' || u === 'liter') return { unit: 'L', isWeightKg: false };
  if (u.includes('متر') || u === 'm' || u === 'meter') return { unit: 'm', isWeightKg: false };
  if (u.includes('بكرة') || u.includes('رول') || u === 'roll' || u === 'reel') {
    return { unit: 'reels', isWeightKg: false };
  }
  return { unit: type === 'CARTON' ? 'pcs' : 'kg', isWeightKg: type === 'PAPER' };
}

function normalizeArabicDigits(text: string): string {
  return (text || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

function detectWarehouseCode(text: string): WarehouseSheetCode | undefined {
  const s = normalizeArabicDigits(text).trim();
  if (/\b33\b/.test(s) || s.includes('سماح مؤقت') || s.includes('سماح')) return '33';
  if (/\b12\b/.test(s) || s.includes('مساعدة') || s.includes('مساعده') || s.includes('مساعد')) return '12';
  if (/\b11\b/.test(s) || s.includes('الورق')) return '11';
  return undefined;
}

export async function parseWarehouseExcelFiles(
  files: File[],
  forcedWarehouseCode?: WarehouseSheetCode
): Promise<ParsedWarehouseSheet[]> {
  const results: ParsedWarehouseSheet[] = [];

  for (const file of files) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });

    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;

      const aoa = XLSX.utils.sheet_to_json<any[]>(sheet, {
        header: 1,
        defval: '',
        raw: true,
      });
      if (!aoa || aoa.length === 0) continue;

      // Scan top 20 rows for Warehouse & Date banner AND header row index
      let detectedCode: WarehouseSheetCode | undefined =
        forcedWarehouseCode ||
        detectWarehouseCode(sheetName) ||
        detectWarehouseCode(file.name);
      let detectedName = '';
      let detectedDate = '';
      let headerIdx = -1;

      for (let r = 0; r < Math.min(20, aoa.length); r++) {
        const row = aoa[r] || [];
        const joined = row.map((c) => String(c ?? '').trim()).join(' | ');

        if (!detectedCode) {
          const whMatch = joined.match(/Warehouse\s*:\s*([^\n|]+)/i);
          if (whMatch) {
            detectedCode = detectWarehouseCode(whMatch[1]);
            detectedName = whMatch[1].trim();
          } else {
            const codeCheck = detectWarehouseCode(joined);
            if (
              joined.toLowerCase().includes('warehouse') ||
              joined.includes('خامات') ||
              joined.includes('مخزن')
            ) {
              if (codeCheck) detectedCode = codeCheck;
            }
          }
        }

        if (!detectedDate) {
          const dMatch = joined.match(/Date\s*:\s*([0-9\-\/]+)/i);
          if (dMatch) {
            detectedDate = normalizeDateString(dMatch[1]);
          }
        }

        const lowerCells = row.map((c) => String(c ?? '').trim().toLowerCase());
        const hasItemCode = lowerCells.some(
          (c) =>
            c === 'item code' ||
            c === 'item_code' ||
            c === 'كود الصنف' ||
            c === 'كود' ||
            c === 'sku' ||
            c === 'erp code' ||
            c === 'code'
        );
        const hasItemName = lowerCells.some(
          (c) =>
            c === 'item name' ||
            c === 'item_name' ||
            c === 'اسم الصنف' ||
            c === 'الوصف' ||
            c === 'description' ||
            c === 'material' ||
            c === 'name'
        );
        if (hasItemCode && hasItemName) {
          headerIdx = r;
          break;
        }
      }

      if (headerIdx === -1) continue;

      const headerCells = (aoa[headerIdx] || []).map((c) => String(c ?? '').trim().toLowerCase());
      const colIndex = (candidates: string[]): number =>
        headerCells.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

      const idxWhCode = colIndex(['warehouse code', 'warehouse_code', 'wh code']);
      const idxWhName = colIndex(['warehouse name', 'warehouse_name', 'wh name']);
      const idxItemCode = colIndex(['item code', 'item_code', 'كود الصنف', 'كود', 'erp code', 'sku', 'code']);
      const idxItemName = colIndex(['item name', 'item_name', 'اسم الصنف', 'الوصف', 'description', 'material', 'name']);
      const idxPaperColor = colIndex(['paper color']);
      const idxHandType = colIndex(['hand type']);
      const idxPaperGsm = colIndex(['paper gsm', 'gsm']);
      const idxUom1 = colIndex(['uom-1', 'uom 1', 'uom1', 'uom', 'unit', 'الوحدة', 'وحده']);
      const idxQ1 = colIndex(['q-1', 'q 1', 'q1', 'on hand', 'on-hand', 'balance', 'stock', 'quantity', 'qty', 'الرصيد', 'الكمية', 'رصيد']);
      const idxUom2 = colIndex(['uom-2', 'uom 2', 'uom2']);
      const idxQ2 = colIndex(['q-2', 'q 2', 'q2']);

      if (idxItemCode === -1 || idxItemName === -1) continue;

      // Aggregate by warehouseCode + sku in case a sheet has duplicate lines or multiple warehouses
      const sheetBuckets = new Map<
        WarehouseSheetCode,
        { whName: string; rowMap: Map<string, ParsedSheetRow> }
      >();

      for (let r = headerIdx + 1; r < aoa.length; r++) {
        const row = aoa[r] || [];
        const sku = String(row[idxItemCode] ?? '').trim();
        const desc = String(row[idxItemName] ?? '').trim();
        if (!sku || !desc) continue;
        // Skip total/summary rows
        if (sku.toLowerCase().includes('total') || desc.toLowerCase().includes('إجمالي')) continue;

        const rowWhRaw = idxWhCode >= 0 ? String(row[idxWhCode] ?? '').trim() : '';
        const rowWhNameRaw = idxWhName >= 0 ? String(row[idxWhName] ?? '').trim() : '';

        const paperColorCol = idxPaperColor >= 0 ? String(row[idxPaperColor] ?? '').trim() : '';
        const handTypeCol = idxHandType >= 0 ? String(row[idxHandType] ?? '').trim() : '';
        const paperGsmCol = idxPaperGsm >= 0 ? toNumber(row[idxPaperGsm]) : 0;

        const initialWhHint =
          forcedWarehouseCode ||
          detectWarehouseCode(rowWhRaw) ||
          detectWarehouseCode(rowWhNameRaw) ||
          detectedCode;

        const prelimSpecs = extractMaterialSpecs(desc, sku, initialWhHint, {
          paperColor: paperColorCol,
          paperGsm: paperGsmCol > 0 ? paperGsmCol : undefined,
          handType: handTypeCol,
        });

        const rowWhCode: WarehouseSheetCode =
          initialWhHint || (prelimSpecs.type === 'PAPER' ? '11' : '12');

        const whName = rowWhNameRaw || detectedName || getWarehouseLabel(rowWhCode);

        const specs =
          rowWhCode === initialWhHint
            ? prelimSpecs
            : extractMaterialSpecs(desc, sku, rowWhCode, {
                paperColor: paperColorCol,
                paperGsm: paperGsmCol > 0 ? paperGsmCol : undefined,
                handType: handTypeCol,
              });

        const uom1 = idxUom1 >= 0 ? String(row[idxUom1] ?? '').trim() : '';
        const uom2 = idxUom2 >= 0 ? String(row[idxUom2] ?? '').trim() : '';
        const q1 = idxQ1 >= 0 ? toNumber(row[idxQ1]) : 0;
        const q2 = idxQ2 >= 0 ? toNumber(row[idxQ2]) : 0;

        const { unit } = normalizeUnit(uom1, specs.type);
        let qty = q1;
        if (unit === 'kg' && q2 > 0 && (!uom2 || uom2.includes('جرام') || uom2.toLowerCase().startsWith('g'))) {
          qty = Number((q1 + q2 / 1000).toFixed(3));
        } else if (uom1.includes('جرام')) {
          qty = Number((q1 / 1000).toFixed(3));
        }

        if (!sheetBuckets.has(rowWhCode)) {
          sheetBuckets.set(rowWhCode, { whName, rowMap: new Map() });
        }
        const bucket = sheetBuckets.get(rowWhCode)!;
        const existing = bucket.rowMap.get(sku);
        if (existing) {
          existing.quantity = Number((existing.quantity + qty).toFixed(3));
        } else {
          bucket.rowMap.set(sku, {
            sku,
            description: desc,
            warehouseCode: rowWhCode,
            warehouseName: whName,
            type: specs.type,
            unit,
            quantity: Number(qty.toFixed(3)),
            gsm: specs.gsm,
            widthCm: specs.widthCm,
            color: specs.color,
            quality: specs.quality,
            paperSubTypes: specs.paperSubTypes,
            dimensions: specs.dimensions,
            cartonW: specs.cartonW,
            cartonL: specs.cartonL,
            cartonH: specs.cartonH,
          });
        }
      }

      const finalDate = detectedDate || new Date().toISOString().split('T')[0];
      for (const [whCode, bucket] of sheetBuckets.entries()) {
        const rows = Array.from(bucket.rowMap.values());
        if (rows.length === 0) continue;
        const totalQty = Number(rows.reduce((s, r) => s + r.quantity, 0).toFixed(2));
        const nonZeroCount = rows.filter((r) => r.quantity > 0).length;
        results.push({
          fileName: file.name,
          sheetName,
          warehouseCode: whCode,
          warehouseName: bucket.whName || getWarehouseLabel(whCode),
          sheetDate: finalDate,
          rows,
          totalQty,
          nonZeroCount,
          zeroCount: rows.length - nonZeroCount,
        });
      }
    }
  }

  return results;
}

export function sanitizeMaterialDocId(sku: string): string {
  const cleaned = (sku || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 110);
  return cleaned || `MAT-${Date.now()}`;
}

export function buildMergedMaterialDocs(
  parsedSheets: ParsedWarehouseSheet[],
  existingMaterials: MRPMaterialItem[],
  syncMode: 'replace_warehouse' | 'merge_only'
): {
  upserts: MRPMaterialItem[];
  touchedWarehouses: WarehouseSheetCode[];
  unchangedSkipped: number;
} {
  const existingById = new Map<string, MRPMaterialItem>();
  existingMaterials.forEach((m) => existingById.set(m.id, m));

  // Track which warehouse codes were uploaded in this batch
  const uploadedWhRows = new Map<WarehouseSheetCode, Map<string, ParsedSheetRow>>();
  const whSheetDates = new Map<WarehouseSheetCode, string>();

  for (const sheet of parsedSheets) {
    if (!uploadedWhRows.has(sheet.warehouseCode)) {
      uploadedWhRows.set(sheet.warehouseCode, new Map());
    }
    whSheetDates.set(sheet.warehouseCode, sheet.sheetDate);
    const map = uploadedWhRows.get(sheet.warehouseCode)!;
    for (const row of sheet.rows) {
      const prev = map.get(row.sku);
      if (prev) {
        prev.quantity = Number((prev.quantity + row.quantity).toFixed(3));
      } else {
        map.set(row.sku, { ...row });
      }
    }
  }

  const touchedWarehouses = Array.from(uploadedWhRows.keys());
  // Collect all affected material IDs
  const allCandidateSkus = new Map<string, ParsedSheetRow>();
  for (const [, rowMap] of uploadedWhRows.entries()) {
    for (const [sku, row] of rowMap.entries()) {
      if (!allCandidateSkus.has(sku)) {
        allCandidateSkus.set(sku, row);
      }
    }
  }

  const upserts: MRPMaterialItem[] = [];
  let unchangedSkipped = 0;

  // 1. Process all SKUs present in uploaded sheets
  const handledIds = new Set<string>();
  for (const [sku, sampleRow] of allCandidateSkus.entries()) {
    const id = sanitizeMaterialDocId(sku);
    handledIds.add(id);
    const prev = existingById.get(id);

    const wh11Map = uploadedWhRows.get('11');
    const wh12Map = uploadedWhRows.get('12');
    const wh33Map = uploadedWhRows.get('33');

    const onHandWh11 = wh11Map
      ? wh11Map.get(sku)?.quantity ?? (syncMode === 'replace_warehouse' ? 0 : prev?.onHandWh11 ?? 0)
      : prev?.onHandWh11 ?? 0;
    const onHandWh12 = wh12Map
      ? wh12Map.get(sku)?.quantity ?? (syncMode === 'replace_warehouse' ? 0 : prev?.onHandWh12 ?? 0)
      : prev?.onHandWh12 ?? 0;
    const onHandWh33 = wh33Map
      ? wh33Map.get(sku)?.quantity ?? (syncMode === 'replace_warehouse' ? 0 : prev?.onHandWh33 ?? 0)
      : prev?.onHandWh33 ?? 0;

    const totalOnHand = Number((onHandWh11 + onHandWh12 + onHandWh33).toFixed(3));

    const codes = new Set<string>(prev?.warehouseCodes || []);
    if (onHandWh11 > 0 || wh11Map?.has(sku)) codes.add('11');
    if (onHandWh12 > 0 || wh12Map?.has(sku)) codes.add('12');
    if (onHandWh33 > 0 || wh33Map?.has(sku)) codes.add('33');

    const latestDate =
      (wh33Map?.has(sku) && whSheetDates.get('33')) ||
      (wh12Map?.has(sku) && whSheetDates.get('12')) ||
      (wh11Map?.has(sku) && whSheetDates.get('11')) ||
      sampleRow.warehouseCode && whSheetDates.get(sampleRow.warehouseCode) ||
      prev?.sheetDate;

    const nextItem: MRPMaterialItem = {
      ...(prev || {}),
      id,
      orgId: 'packtec',
      sku,
      description: sampleRow.description || prev?.description || sku,
      type: sampleRow.type || prev?.type || 'OTHER',
      unit: sampleRow.unit || prev?.unit || 'kg',
      onHand: totalOnHand,
      onHandWh11,
      onHandWh12,
      onHandWh33,
      gsm: sampleRow.gsm ?? prev?.gsm,
      widthCm: sampleRow.widthCm ?? prev?.widthCm,
      color: sampleRow.color ?? prev?.color,
      quality: sampleRow.quality ?? prev?.quality,
      paperSubTypes: sampleRow.paperSubTypes ?? prev?.paperSubTypes,
      dimensions: sampleRow.dimensions ?? prev?.dimensions,
      cartonW: sampleRow.cartonW ?? prev?.cartonW,
      cartonL: sampleRow.cartonL ?? prev?.cartonL,
      cartonH: sampleRow.cartonH ?? prev?.cartonH,
      warehouseCodes: Array.from(codes).slice(0, 10),
      sheetDate: latestDate,
      source: 'ERP Upload',
    };

    if (
      prev &&
      prev.description === nextItem.description &&
      prev.type === nextItem.type &&
      prev.unit === nextItem.unit &&
      prev.onHand === nextItem.onHand &&
      prev.onHandWh11 === nextItem.onHandWh11 &&
      prev.onHandWh12 === nextItem.onHandWh12 &&
      prev.onHandWh33 === nextItem.onHandWh33 &&
      prev.sheetDate === nextItem.sheetDate
    ) {
      unchangedSkipped++;
      continue;
    }

    upserts.push(nextItem);
  }

  // 2. If replace_warehouse mode, zero out missing items for uploaded warehouses
  if (syncMode === 'replace_warehouse') {
    for (const prev of existingMaterials) {
      if (handledIds.has(prev.id)) continue;
      if (prev.source === 'Manual') continue;

      let changed = false;
      let wh11 = prev.onHandWh11 || 0;
      let wh12 = prev.onHandWh12 || 0;
      let wh33 = prev.onHandWh33 || 0;

      if (uploadedWhRows.has('11') && wh11 > 0 && !uploadedWhRows.get('11')!.has(prev.sku)) {
        wh11 = 0;
        changed = true;
      }
      if (uploadedWhRows.has('12') && wh12 > 0 && !uploadedWhRows.get('12')!.has(prev.sku)) {
        wh12 = 0;
        changed = true;
      }
      if (uploadedWhRows.has('33') && wh33 > 0 && !uploadedWhRows.get('33')!.has(prev.sku)) {
        wh33 = 0;
        changed = true;
      }

      if (changed) {
        upserts.push({
          ...prev,
          onHandWh11: wh11,
          onHandWh12: wh12,
          onHandWh33: wh33,
          onHand: Number((wh11 + wh12 + wh33).toFixed(3)),
        });
      }
    }
  }

  return { upserts, touchedWarehouses, unchangedSkipped };
}
