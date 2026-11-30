import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { FileUp, X, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react';
import { CSOrder } from '../../types';

interface ImportChecklistModalProps {
  isOpen: boolean;
  isDarkMode: boolean;
  existingOrderIds: Set<string>;
  onClose: () => void;
  onImportOrder: (order: CSOrder) => Promise<void>;
  onToast: (msg: string) => void;
}

function normalizeKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function parseExcelDate(val: unknown): string {
  if (typeof val === 'number' && val > 20000) {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const str = String(val || '').trim();
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const d = new Date(str);
  if (!Number.isNaN(d.getTime())) return d.toISOString().split('T')[0];
  return '';
}

function extractChecklistFields(wb: XLSX.WorkBook, filename: string): CSOrder {
  const fields = new Map<string, string>();
  const baseName = filename.replace(/\.(xlsx|xls|csv)$/i, '').trim();

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: '' });

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];
      for (let c = 0; c < row.length; c++) {
        const cellVal = String(row[c] ?? '').trim();
        if (!cellVal) continue;
        const nk = normalizeKey(cellVal);
        if (nk.length >= 2 && nk.length <= 40) {
          // Look right for non-empty value
          for (let offset = 1; offset <= 3 && c + offset < row.length; offset++) {
            const candidate = row[c + offset];
            if (candidate !== '' && candidate !== null && candidate !== undefined) {
              const strVal = String(candidate).trim();
              if (strVal && !fields.has(nk)) {
                fields.set(nk, strVal);
              }
              break;
            }
          }
        }
      }
    }

    // Also inspect tabular header format if first row has headers
    const objs = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    if (objs.length > 0 && objs.length <= 5) {
      const first = objs[0];
      for (const [k, v] of Object.entries(first)) {
        const nk = normalizeKey(k);
        const strVal = String(v ?? '').trim();
        if (nk && strVal && !fields.has(nk)) {
          fields.set(nk, strVal);
        }
      }
    }
  }

  const pick = (...keys: string[]) => {
    for (const k of keys) {
      const v = fields.get(normalizeKey(k));
      if (v) return v;
    }
    return '';
  };

  const numPick = (...keys: string[]) => {
    const raw = pick(...keys).replace(/,/g, '').replace(/[^\d.]/g, '');
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };

  const orderIdRaw =
    pick('Job Order', 'JobOrder', 'Order No', 'OrderNo', 'Order Number', 'JO', 'Order #', 'PO#') ||
    baseName.replace(/\s+/g, '-');
  const id = orderIdRaw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 60) || `CS-${Date.now()}`;

  const client = pick('Customer', 'Client', 'Client Name', 'Company') || 'PackTec Client';
  const brand = pick('Brand', 'Brand Name', 'Product', 'Logo') || client;
  const width = numPick('Width', 'W', 'Bag Width') || 22;
  const gast = numPick('Gast', 'Gusset', 'G') || 10;
  const length = numPick('Length', 'L', 'Bag Length') || 28;
  const sealing = numPick('Sealing') || 2;
  const gmm2 = numPick('GSM', 'GM/M2', 'GMM2', 'Grammage') || 80;
  const qtyBags = numPick('Qty (bags)', 'Qty Bags', 'Quantity', 'Bags Quantity', 'Order Qty', 'Qty') || 25000;
  const colors = numPick('Colors', 'Number of Colors', 'No. of Colors') ?? 2;
  const handType = pick('Hand Type', 'Handle Type', 'Handle') || 'Twist';
  const bagType = pick('Bag Type', 'Type') || 'Bag';
  const rawDesc =
    pick('Bag Description', 'Description', 'Product Description') ||
    `${handType},${bagType},${brand},${width}*${gast}*${length}`;
  const paperColor = pick('Paper Color', 'Color', 'Material Color') || 'White';
  const handColor = pick('Hand Color', 'Handle Color') || 'White';
  const patchColor = pick('Patch Color') || '';
  const deliveryRaw = pick('Delivery Type', 'Dispatch Type').toLowerCase();
  const deliveryType: 'Direct' | 'Scheduled' | 'Export' =
    deliveryRaw.includes('direct') || deliveryRaw.includes('immediate')
      ? 'Direct'
      : deliveryRaw.includes('export')
      ? 'Export'
      : 'Scheduled';

  const todayStr = new Date().toISOString().split('T')[0];
  const deliveryDate =
    parseExcelDate(pick('Delivery Date', 'Expected Delivery', 'Deadline')) ||
    new Date(Date.now() + 21 * 86400000).toISOString().split('T')[0];

  const cylinder = pick('Cylinder') || String(Math.round(length + sealing));
  const paperWidth = pick('Paper Width', 'Paper W.') || String(Math.round((width + gast) * 2 + 2));

  return {
    id,
    date: parseExcelDate(pick('Job Order Date', 'Order Date', 'Date')) || todayStr,
    client,
    clientName: client,
    preparedBy: pick('Prepared By', 'Sales Person', 'Sales Rep') || 'Checklist Import',
    salesPerson: pick('Sales Person', 'Sales Rep') || 'CS Team',
    brand,
    brandName: brand,
    bagDescription: rawDesc,
    csRevised: true,
    artwork: true,
    mrp: true,
    designStatus: 'Repeat Arrived',
    orderQty: qtyBags,
    bagsQuantity: qtyBags,
    jobType: bagType,
    printedOrPlain: colors > 0 ? 'Printed' : 'Plain',
    deliveryType,
    deliveryDate,
    po: pick('PO', 'PO Number'),
    pi: pick('PI', 'PI Number'),
    erpCode: pick('ERP Code', 'Material ERP Code', 'Item Code'),
    bagType,
    width,
    gast,
    length,
    sealing,
    cylinder,
    paperWidth,
    gmm2,
    paperColor,
    handType,
    handColor,
    patchColor,
    numberOfColors: colors,
    internalPrint: 'Yes',
    bagsPerPack: numPick('Bags/Pack', 'Bags Per Pack', 'Packing') || 500,
    comment: pick('Comment', 'CS Comment', 'Notes'),
  };
}

export const ImportChecklistModal: React.FC<ImportChecklistModalProps> = ({
  isOpen,
  isDarkMode,
  existingOrderIds,
  onClose,
  onImportOrder,
  onToast,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [summary, setSummary] = useState<{
    imported: string[];
    skipped: string[];
    errors: string[];
  } | null>(null);

  if (!isOpen) return null;

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setIsProcessing(true);
    const imported: string[] = [];
    const skipped: string[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: 'array' });
        const order = extractChecklistFields(wb, file.name);
        if (existingOrderIds.has(order.id)) {
          skipped.push(order.id);
          continue;
        }
        await onImportOrder(order);
        existingOrderIds.add(order.id);
        imported.push(order.id);
      } catch (err) {
        errors.push(`${file.name}: ${err instanceof Error ? err.message : 'Failed to parse'}`);
      }
    }

    setSummary({ imported, skipped, errors });
    setIsProcessing(false);
    e.target.value = '';
    if (imported.length > 0) {
      onToast(`Imported ${imported.length} order(s) from checklist${skipped.length ? `, skipped ${skipped.length}` : ''}.`);
    } else if (skipped.length > 0) {
      onToast(`All ${skipped.length} order(s) already exist in Firebase and were skipped.`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${
          isDarkMode
            ? 'bg-[#0D1322] border-amber-500/30 text-slate-100'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        <div className="px-6 pt-5 pb-4 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-amber-500/15 text-amber-400 shrink-0 mt-0.5">
              <FileUp className="w-5 h-5" />
            </div>
            <h3 className="text-base font-black tracking-wide uppercase leading-snug">
              IMPORT CS ORDERS FROM CHECKLIST
            </h3>
          </div>
          <button
            onClick={() => {
              setSummary(null);
              onClose();
            }}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pb-5 space-y-4 text-xs">
          <p className="text-slate-400 leading-relaxed">
            Select one or more <strong className={isDarkMode ? 'text-slate-200' : 'text-slate-900'}>PackTec checklist</strong> (.xlsx) files. Each file = one order. Orders already in Firebase are skipped automatically.
          </p>

          <div className="space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
              SELECT FILES
            </label>
            <div className="flex items-center gap-3">
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                multiple
                disabled={isProcessing}
                onChange={handleFilesSelected}
                className="text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border file:border-slate-500 file:bg-slate-100 file:text-slate-900 file:font-semibold file:cursor-pointer hover:file:bg-white cursor-pointer"
              />
              {isProcessing && <Loader2 className="w-4 h-4 animate-spin text-amber-400" />}
            </div>
          </div>

          {summary && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 space-y-1.5 text-xs">
              {summary.imported.length > 0 && (
                <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Imported ({summary.imported.length}): {summary.imported.join(', ')}</span>
                </div>
              )}
              {summary.skipped.length > 0 && (
                <div className="flex items-center gap-2 text-amber-400">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Skipped existing ({summary.skipped.length}): {summary.skipped.join(', ')}</span>
                </div>
              )}
              {summary.errors.length > 0 && (
                <div className="text-rose-400">
                  {summary.errors.join(' | ')}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-800/80 flex justify-end">
          <button
            onClick={() => {
              setSummary(null);
              onClose();
            }}
            className="px-4 py-1.5 text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
