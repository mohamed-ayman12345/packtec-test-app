import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  X,
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Headphones,
  Search,
  Cog,
} from 'lucide-react';
import { User, WarehouseStockItem } from '../../types';
import { UserManagementModal } from './UserManagementModal';
import { useErpData } from '../../contexts/ErpDataContext';

interface ActionModalsProps {
  activeModal: 'upload' | 'users' | 'cs' | 'manufacturing' | null;
  onClose: () => void;
  currentUser: User;
  onSwitchUser?: (user: User) => void;
}

export const ActionModals: React.FC<ActionModalsProps> = ({
  activeModal,
  onClose,
  currentUser,
  onSwitchUser,
}) => {
  if (!activeModal) return null;

  if (activeModal === 'users') {
    return (
      <UserManagementModal
        onClose={onClose}
        currentUser={currentUser}
        onSwitchUser={onSwitchUser}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      {activeModal === 'upload' && <UploadOnHandModal onClose={onClose} />}
      {activeModal === 'cs' && <CSSystemModal onClose={onClose} />}
      {activeModal === 'manufacturing' && <ManufacturingModal onClose={onClose} />}
    </div>
  );
};

// 1. Upload On-Hand Modal (Real XLSX / CSV parser -> Official Warehouse WMS)
const UploadOnHandModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { warehouses, warehouseItems, saveWarehouseItem, createStockAdjustment, postStockAdjustment } = useErpData();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setIsUploading(true);
    setErrorMsg(null);
    setImportedCount(null);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(new Uint8Array(buffer), { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws);

      if (rows.length === 0) {
        setErrorMsg('The selected spreadsheet is empty.');
        setIsUploading(false);
        return;
      }

      const targetWh = warehouses.find((w) => w.isActive) || warehouses[0];
      if (!targetWh) {
        setErrorMsg('No active Warehouse found in Warehouse WMS. Create or seed a warehouse in WMS first.');
        setIsUploading(false);
        return;
      }

      const adjustmentLines: Array<{
        lineId: string;
        itemId: string;
        itemCode: string;
        itemName: string;
        category: import('../../types').WarehouseItemCategory;
        systemQty: number;
        countedQty: number;
        differenceQty: number;
        unit: import('../../types').UomCode;
        reason: string;
      }> = [];

      let count = 0;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const norm: Record<string, any> = {};
        Object.keys(row).forEach((k) => {
          norm[k.toLowerCase().replace(/[^a-z0-9]/g, '')] = row[k];
        });

        const itemCode = String(norm.code || norm.itemcode || norm.reelcode || norm.id || `INV-${Date.now()}-${i}`).trim();
        const description = String(norm.description || norm.name || norm.item || norm.material || `Stock Item ${i + 1}`).trim();
        const rawQty = Number(norm.qty || norm.weight || norm.stock || norm.availablestock || norm.tons || 0);
        const categoryRaw = String(norm.category || '').toLowerCase();
        const category: import('../../types').WarehouseItemCategory = categoryRaw.includes('carton')
          ? 'Packaging Materials'
          : categoryRaw.includes('handle')
          ? 'Converting Materials'
          : categoryRaw.includes('ink')
          ? 'Printing Materials'
          : categoryRaw.includes('fg') || categoryRaw.includes('finish')
          ? 'Finished Goods'
          : 'Raw Materials';

        const unitRaw = String(norm.unit || '').toLowerCase();
        const baseUnit: import('../../types').UomCode = unitRaw.includes('carton') || unitRaw.includes('box')
          ? 'CARTON'
          : unitRaw.includes('ton')
          ? 'TON'
          : unitRaw.includes('pc')
          ? 'PCS'
          : unitRaw.includes('reel')
          ? 'REEL'
          : category === 'Raw Materials'
          ? 'KG'
          : 'PCS';

        const avail = isNaN(rawQty) ? 0 : Math.max(0, rawQty);
        const reorderPoint = Number(norm.reorder || norm.reorderpoint || 10) || 10;
        const existingItem = warehouseItems.find(
          (w) => w.itemCode.toLowerCase() === itemCode.toLowerCase()
        );
        const itemId = existingItem?.id || `wms_${itemCode.replace(/[^a-zA-Z0-9_-]/g, '-')}`;

        await saveWarehouseItem({
          id: itemId,
          itemCode,
          sku: itemCode,
          name: description,
          category,
          baseUnit,
          minStockLevel: existingItem?.minStockLevel ?? reorderPoint,
          reorderLevel: existingItem?.reorderLevel ?? reorderPoint,
          unitCost: existingItem?.unitCost ?? 0,
          defaultWarehouseId: targetWh.id,
          isActive: true,
          gsm: norm.gsm ? Number(norm.gsm) : existingItem?.gsm,
          widthCm: norm.width || norm.widthcm ? Number(norm.width || norm.widthcm) : existingItem?.widthCm,
          notes: `Imported via WMS On-Hand Upload (${file.name})`,
        });

        adjustmentLines.push({
          lineId: `imp_${i + 1}`,
          itemId,
          itemCode,
          itemName: description,
          category,
          systemQty: 0,
          countedQty: avail,
          differenceQty: avail,
          unit: baseUnit,
          reason: `On-Hand Upload (${file.name})`,
        });
        count++;
      }

      if (adjustmentLines.length > 0) {
        const adjId = `adj_upload_${Date.now()}`;
        await createStockAdjustment({
          id: adjId,
          adjustmentNumber: `ADJ-IMP-${Date.now().toString().slice(-6)}`,
          warehouseId: targetWh.id,
          warehouseName: targetWh.name,
          adjustmentType: 'Opening Balance',
          status: 'Pending Approval',
          lines: adjustmentLines,
          countDate: new Date().toISOString().slice(0, 10),
          createdBy: 'On-Hand Importer',
          createdAtMs: Date.now(),
          notes: `Imported from ${file.name} directly into WMS`,
        });
        await postStockAdjustment(adjId);
      }

      setImportedCount(count);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse and import spreadsheet into WMS.');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
      <div className="p-5 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <UploadCloud className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">Upload On-Hand Inventory</h3>
            <p className="text-xs text-slate-400">Import Excel or CSV stock balances directly to Firestore</p>
          </div>
        </div>
        <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-6 space-y-4">
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleFileChange}
          className="hidden"
        />

        {importedCount === null ? (
          <>
            <div
              onClick={() => fileInputRef.current?.click()}
              className="p-8 border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 rounded-2xl text-center cursor-pointer transition-all group"
            >
              <FileSpreadsheet className="w-10 h-10 text-emerald-600 mx-auto mb-2 group-hover:scale-105 transition-transform" />
              <div className="text-sm font-bold text-slate-800">
                Click to select Excel (.xlsx / .csv) file
              </div>
              <p className="text-xs text-slate-400 mt-1">Columns: itemCode, description, category, qty, unit, gsm, width, location</p>
            </div>

            {isUploading && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex items-center gap-3">
                <div className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                <span className="text-slate-600 font-medium">Importing inventory rows from {fileName}...</span>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </>
        ) : (
          <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <h4 className="font-bold text-emerald-900 text-base">On-Hand Inventory Updated</h4>
            <p className="text-xs text-emerald-700">
              Imported {importedCount} stock record(s) from {fileName} into live warehouse inventory.
            </p>
          </div>
        )}
      </div>

      <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
        <button
          onClick={onClose}
          className="px-4 py-2 bg-slate-800 text-white font-semibold rounded-xl text-xs hover:bg-slate-900 cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
};

// 2. CS System Modal (Live csOrders from Firestore)
const CSSystemModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { csOrders } = useErpData();
  const [ticketSearch, setTicketSearch] = useState('');

  const filtered = csOrders.filter((o) => {
    if (!ticketSearch) return true;
    const q = ticketSearch.toLowerCase();
    return (
      o.id.toLowerCase().includes(q) ||
      o.client.toLowerCase().includes(q) ||
      (o.po || '').toLowerCase().includes(q) ||
      (o.bagDescription || '').toLowerCase().includes(q)
    );
  });

  const pendingOrders = filtered.filter((o) => !o.csRevised || !o.artwork || !o.mrp);

  return (
    <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
      <div className="p-5 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-green-50 text-green-600 flex items-center justify-center">
            <Headphones className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Customer Service Desk (CS System)</h3>
            <p className="text-xs text-slate-400">Live CS order approvals &amp; client queue</p>
          </div>
        </div>
        <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-6 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={ticketSearch}
            onChange={(e) => setTicketSearch(e.target.value)}
            placeholder="Search by Customer name, PO or Job Order..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-500/20"
          />
        </div>

        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs max-h-72 overflow-y-auto">
          <div className="flex items-center justify-between font-bold text-slate-900">
            <span>Pending CS / Artwork / MRP</span>
            <span className="text-[10px] text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
              {pendingOrders.length} Open
            </span>
          </div>

          {pendingOrders.length === 0 ? (
            <div className="py-6 text-center text-slate-400">
              {csOrders.length === 0
                ? 'No CS orders recorded yet.'
                : 'No pending CS orders match your search.'}
            </div>
          ) : (
            <div className="space-y-1.5 pt-2">
              {pendingOrders.slice(0, 8).map((o) => (
                <div key={o.id} className="p-2.5 bg-white rounded-lg border border-slate-200/80">
                  <div className="font-semibold text-slate-800">
                    {o.client} · {o.brand || 'Order'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Job {o.id} · {!o.csRevised ? 'Pending CS Review' : !o.artwork ? 'Pending Artwork' : 'Pending MRP'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
        <button
          onClick={onClose}
          className="px-4 py-2 bg-slate-800 text-white font-semibold rounded-xl text-xs hover:bg-slate-900 cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
};

// 3. Manufacturing Quick Dispatch Modal (Live machines & orders from Firestore)
const ManufacturingModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { machines, orders, overviewKpis } = useErpData();

  const activeMachines = machines.filter((m) => m.ordersCount > 0);
  const avgUtil = machines.length
    ? Math.round(machines.reduce((s, m) => s + m.capacityUtilization, 0) / machines.length)
    : 0;
  const busyMachines = [...activeMachines]
    .sort((a, b) => b.capacityUtilization - a.capacityUtilization)
    .slice(0, 5);

  return (
    <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
      <div className="p-5 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Cog className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Manufacturing Shopfloor Dispatch</h3>
            <p className="text-xs text-slate-400">
              {activeMachines.length} of {machines.length} lines currently queued
            </p>
          </div>
        </div>
        <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-6 space-y-4">
        <div className="grid grid-cols-3 gap-3 text-xs font-mono">
          <div className="p-3 bg-indigo-50/60 border border-indigo-100 rounded-xl">
            <span className="text-[11px] text-indigo-600 font-sans block">Lines With Jobs</span>
            <span className="text-xl font-bold text-indigo-900">{activeMachines.length} / {machines.length}</span>
          </div>
          <div className="p-3 bg-emerald-50/60 border border-emerald-100 rounded-xl">
            <span className="text-[11px] text-emerald-600 font-sans block">Avg Line Load</span>
            <span className="text-xl font-bold text-emerald-900">{avgUtil}%</span>
          </div>
          <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-xl">
            <span className="text-[11px] text-blue-600 font-sans block">Open Orders Qty</span>
            <span className="text-xl font-bold text-blue-900">{overviewKpis.totalPcs} Pcs</span>
          </div>
        </div>

        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2">
          <span className="font-bold text-slate-800 block">Line Load Summary</span>
          {busyMachines.length === 0 ? (
            <div className="py-4 text-center text-slate-400">
              {orders.length === 0
                ? 'No manufacturing orders scheduled yet.'
                : 'All machines are currently idle.'}
            </div>
          ) : (
            <div className="space-y-1.5 text-slate-600">
              {busyMachines.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between p-2 bg-white rounded border border-slate-200"
                >
                  <span className="font-mono font-bold text-indigo-600">{m.name}</span>
                  <span>
                    {m.ordersCount} Orders queued ({m.weight}) · {m.capacityUtilization}% load
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
        <button
          onClick={onClose}
          className="px-4 py-2 bg-slate-800 text-white font-semibold rounded-xl text-xs hover:bg-slate-900 cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
};
