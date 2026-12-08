import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Download,
  Edit3,
  FolderSync,
  Plus,
  Scale,
  Search,
  Trash2,
} from 'lucide-react';
import { useErpData } from '../../contexts/ErpDataContext';
import {
  UOM_CODES,
  UnitOfMeasureRecord,
  UomCode,
  WAREHOUSE_ITEM_CATEGORIES,
  WarehouseItemCategory,
  WarehouseItemRecord,
} from '../../types/warehouse';
import { hasWarehousePermission } from '../../utils/rbac';

export const ItemMasterTab: React.FC = () => {
  const {
    warehouses,
    warehouseLocations,
    warehouseItems,
    unitsOfMeasure,
    inventoryBalances,
    mrpMaterials,
    upsertWarehouseItem,
    deleteWarehouseItem,
    upsertUom,
    initDefaultUomsIfEmpty,
    syncLegacyMrpToWarehouseCatalog,
    engineActor,
  } = useErpData();

  const canManage = hasWarehousePermission(engineActor.permissions, 'manage_item_master');

  const [subTab, setSubTab] = useState<'items' | 'uoms'>('items');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [showItemForm, setShowItemForm] = useState(false);
  const [editingItem, setEditingItem] = useState<WarehouseItemRecord | null>(null);
  const [itemForm, setItemForm] = useState<Partial<WarehouseItemRecord>>({
    itemCode: '',
    name: '',
    category: 'Raw Materials',
    baseUnit: 'KG',
    minStockLevel: 0,
    maxStockLevel: 0,
    reorderLevel: 0,
    unitCost: 0,
    isActive: true,
    trackByReel: false,
    trackByBatch: false,
    altUnits: [],
    customAttributes: {},
  });

  const [altUnitDraft, setAltUnitDraft] = useState<{ unit: UomCode; factorToBase: number }>({
    unit: 'TON',
    factorToBase: 1000,
  });
  const [customAttrKey, setCustomAttrKey] = useState('');
  const [customAttrVal, setCustomAttrVal] = useState('');

  const [uomForm, setUomForm] = useState<Partial<UnitOfMeasureRecord>>({
    code: 'CARTON',
    name: '',
    dimension: 'Packaging',
    baseUom: 'PCS',
    factorToBase: 500,
    isActive: true,
  });

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return warehouseItems.filter((item) => {
      if (catFilter !== 'ALL' && item.category !== catFilter) return false;
      if (activeFilter === 'ACTIVE' && !item.isActive) return false;
      if (activeFilter === 'INACTIVE' && item.isActive) return false;
      if (q) {
        const hay = `${item.itemCode} ${item.name} ${item.sku || ''} ${item.barcode || ''} ${item.supplierName || ''} ${item.paperType || ''} ${item.productCode || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [warehouseItems, catFilter, activeFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const pagedItems = filteredItems.slice((page - 1) * pageSize, page * pageSize);

  const openNewItem = () => {
    setEditingItem(null);
    setItemForm({
      itemCode: '',
      name: '',
      category: 'Raw Materials',
      baseUnit: 'KG',
      minStockLevel: 0,
      maxStockLevel: 0,
      reorderLevel: 0,
      unitCost: 0,
      defaultWarehouseId: warehouses[0]?.id || '',
      barcode: '',
      supplierName: '',
      isActive: true,
      trackByReel: true,
      trackByBatch: true,
      altUnits: [],
      customAttributes: {},
    });
    setShowItemForm(true);
  };

  const openEditItem = (item: WarehouseItemRecord) => {
    setEditingItem(item);
    setItemForm({ ...item, altUnits: item.altUnits || [], customAttributes: item.customAttributes || {} });
    setShowItemForm(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      if (!itemForm.itemCode?.trim() || !itemForm.name?.trim()) {
        throw new Error('Item Code and Item Name are required.');
      }
      const record: WarehouseItemRecord = {
        id: editingItem?.id || `ITM-${itemForm.itemCode.trim()}`,
        orgId: 'packtec',
        itemCode: itemForm.itemCode.trim(),
        sku: itemForm.sku?.trim() || itemForm.itemCode.trim(),
        name: itemForm.name.trim(),
        category: (itemForm.category as WarehouseItemCategory) || 'Raw Materials',
        subCategory: itemForm.subCategory?.trim(),
        baseUnit: (itemForm.baseUnit as UomCode) || 'KG',
        altUnits: itemForm.altUnits || [],
        minStockLevel: Math.max(0, Number(itemForm.minStockLevel) || 0),
        maxStockLevel: Math.max(0, Number(itemForm.maxStockLevel) || 0),
        reorderLevel: Math.max(0, Number(itemForm.reorderLevel) || 0),
        unitCost: Math.max(0, Number(itemForm.unitCost) || 0),
        currency: itemForm.currency || 'USD',
        defaultWarehouseId: itemForm.defaultWarehouseId || undefined,
        defaultLocationId: itemForm.defaultLocationId || undefined,
        barcode: itemForm.barcode?.trim() || itemForm.itemCode.trim(),
        supplierName: itemForm.supplierName?.trim(),
        isActive: itemForm.isActive ?? true,
        trackByReel: Boolean(itemForm.trackByReel),
        trackByBatch: Boolean(itemForm.trackByBatch),
        paperType: itemForm.paperType?.trim(),
        paperQuality: itemForm.paperQuality?.trim(),
        gsm: itemForm.gsm ? Number(itemForm.gsm) : undefined,
        widthCm: itemForm.widthCm ? Number(itemForm.widthCm) : undefined,
        color: itemForm.color?.trim(),
        grade: itemForm.grade?.trim(),
        reelWeightStdKg: itemForm.reelWeightStdKg ? Number(itemForm.reelWeightStdKg) : undefined,
        productCode: itemForm.productCode?.trim(),
        productName: itemForm.productName?.trim(),
        bagDimensions: itemForm.bagDimensions?.trim(),
        bagType: itemForm.bagType?.trim(),
        handleSpecs: itemForm.handleSpecs?.trim(),
        printingSpecs: itemForm.printingSpecs?.trim(),
        cartonQty: itemForm.cartonQty ? Number(itemForm.cartonQty) : undefined,
        qtyPerPallet: itemForm.qtyPerPallet ? Number(itemForm.qtyPerPallet) : undefined,
        customAttributes: itemForm.customAttributes,
        notes: itemForm.notes?.trim(),
      };
      await upsertWarehouseItem(record);
      setShowItemForm(false);
      setFeedback({ type: 'ok', msg: `Item "${record.itemCode} — ${record.name}" saved.` });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Failed to save item.' });
    }
  };

  const handleExportExcel = () => {
    const rows = filteredItems.map((i) => {
      const totalOnHand = inventoryBalances
        .filter((b) => b.itemId === i.id)
        .reduce((a, b) => a + b.onHandQty, 0);
      return {
        ItemCode: i.itemCode,
        Name: i.name,
        Category: i.category,
        BaseUnit: i.baseUnit,
        OnHand: totalOnHand,
        ReorderLevel: i.reorderLevel,
        MinLevel: i.minStockLevel,
        UnitCost: i.unitCost,
        Supplier: i.supplierName || '',
        GSM: i.gsm || '',
        WidthCm: i.widthCm || '',
        Color: i.color || '',
        Active: i.isActive ? 'Yes' : 'No',
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ItemMaster');
    XLSX.writeFile(wb, `PackTec_WMS_ItemMaster_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{feedback.msg}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline ml-3">
            Dismiss
          </button>
        </div>
      )}

      {/* Header + Subtabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('items')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg ${
              subTab === 'items' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Item Master ({warehouseItems.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('uoms')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 ${
              subTab === 'uoms' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            Units of Measure ({unitsOfMeasure.length})
          </button>
        </div>

        {subTab === 'items' && (
          <div className="flex flex-wrap items-center gap-2">
            {canManage && mrpMaterials.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const count = await syncLegacyMrpToWarehouseCatalog(warehouses[0]?.id);
                    setFeedback({
                      type: 'ok',
                      msg:
                        count > 0
                          ? `Imported ${count} item definitions from MRP Materials catalog (0 initial balances; receive stock via Goods Receipt).`
                          : 'All MRP catalog SKUs already exist in Item Master.',
                    });
                  } catch (err: any) {
                    setFeedback({ type: 'err', msg: err?.message });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg whitespace-nowrap"
              >
                <FolderSync className="w-3.5 h-3.5" />
                Import Catalog Definitions from MRP ({mrpMaterials.length})
              </button>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel
            </button>
            {canManage && (
              <button
                type="button"
                onClick={openNewItem}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
              >
                <Plus className="w-4 h-4" />
                New Item
              </button>
            )}
          </div>
        )}
      </div>

      {subTab === 'items' ? (
        <>
          {/* Item Create / Edit Form */}
          {showItemForm && (
            <form onSubmit={handleSaveItem} className="bg-white border border-emerald-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-900">
                  {editingItem ? `Edit Item: ${editingItem.itemCode}` : 'Create Item Master Record'}
                </h3>
                <button type="button" onClick={() => setShowItemForm(false)} className="text-xs text-slate-500 hover:text-slate-900">
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Item Code *</label>
                  <input
                    required
                    value={itemForm.itemCode || ''}
                    onChange={(e) => setItemForm({ ...itemForm, itemCode: e.target.value })}
                    placeholder="e.g. 110200937"
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Item Name *</label>
                  <input
                    required
                    value={itemForm.name || ''}
                    onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                    placeholder="Full material or finished product description"
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category *</label>
                  <select
                    value={itemForm.category || 'Raw Materials'}
                    onChange={(e) => setItemForm({ ...itemForm, category: e.target.value as WarehouseItemCategory })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {WAREHOUSE_ITEM_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Base Unit *</label>
                  <select
                    value={itemForm.baseUnit || 'KG'}
                    onChange={(e) => setItemForm({ ...itemForm, baseUnit: e.target.value as UomCode })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    {UOM_CODES.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Min Stock Level</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={itemForm.minStockLevel ?? 0}
                    onChange={(e) => setItemForm({ ...itemForm, minStockLevel: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Reorder Level</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={itemForm.reorderLevel ?? 0}
                    onChange={(e) => setItemForm({ ...itemForm, reorderLevel: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Max Stock Level</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={itemForm.maxStockLevel ?? 0}
                    onChange={(e) => setItemForm({ ...itemForm, maxStockLevel: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Standard Unit Cost ($)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.001"
                    value={itemForm.unitCost ?? 0}
                    onChange={(e) => setItemForm({ ...itemForm, unitCost: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Default Warehouse</label>
                  <select
                    value={itemForm.defaultWarehouseId || ''}
                    onChange={(e) => setItemForm({ ...itemForm, defaultWarehouseId: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">-- Select Default --</option>
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.code} — {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Default Location</label>
                  <select
                    value={itemForm.defaultLocationId || ''}
                    onChange={(e) => setItemForm({ ...itemForm, defaultLocationId: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">-- Optional --</option>
                    {warehouseLocations
                      .filter((l) => !itemForm.defaultWarehouseId || l.warehouseId === itemForm.defaultWarehouseId)
                      .map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.code} — {l.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Barcode & Supplier</label>
                  <div className="flex gap-2">
                    <input
                      value={itemForm.barcode || ''}
                      onChange={(e) => setItemForm({ ...itemForm, barcode: e.target.value })}
                      placeholder="Barcode"
                      className="w-1/2 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                    />
                    <input
                      value={itemForm.supplierName || ''}
                      onChange={(e) => setItemForm({ ...itemForm, supplierName: e.target.value })}
                      placeholder="Supplier"
                      className="w-1/2 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Paper Attributes */}
              {(itemForm.category === 'Raw Materials' || itemForm.trackByReel) && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                  <div className="text-xs font-bold text-slate-800">Paper & Reel Attributes</div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                    <input
                      value={itemForm.paperType || ''}
                      onChange={(e) => setItemForm({ ...itemForm, paperType: e.target.value })}
                      placeholder="Paper Type (Kraft/Greaseproof)"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    />
                    <input
                      type="number"
                      value={itemForm.gsm ?? ''}
                      onChange={(e) => setItemForm({ ...itemForm, gsm: Number(e.target.value) })}
                      placeholder="GSM"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white font-mono"
                    />
                    <input
                      type="number"
                      value={itemForm.widthCm ?? ''}
                      onChange={(e) => setItemForm({ ...itemForm, widthCm: Number(e.target.value) })}
                      placeholder="Width (cm)"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white font-mono"
                    />
                    <input
                      value={itemForm.color || ''}
                      onChange={(e) => setItemForm({ ...itemForm, color: e.target.value })}
                      placeholder="Color (Brown/White)"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    />
                    <input
                      value={itemForm.grade || ''}
                      onChange={(e) => setItemForm({ ...itemForm, grade: e.target.value })}
                      placeholder="Grade / Virgin/Recycled"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    />
                    <input
                      type="number"
                      value={itemForm.reelWeightStdKg ?? ''}
                      onChange={(e) => setItemForm({ ...itemForm, reelWeightStdKg: Number(e.target.value) })}
                      placeholder="Std Reel Kg"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Finished Goods Attributes */}
              {itemForm.category === 'Finished Goods' && (
                <div className="bg-emerald-50/50 border border-emerald-200 rounded-lg p-3 space-y-2">
                  <div className="text-xs font-bold text-emerald-900">Finished Goods Specifications</div>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                    <input
                      value={itemForm.productCode || ''}
                      onChange={(e) => setItemForm({ ...itemForm, productCode: e.target.value })}
                      placeholder="Product Code"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white font-mono"
                    />
                    <input
                      value={itemForm.bagDimensions || ''}
                      onChange={(e) => setItemForm({ ...itemForm, bagDimensions: e.target.value })}
                      placeholder="Bag Dims (W*G*L)"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    />
                    <input
                      value={itemForm.bagType || ''}
                      onChange={(e) => setItemForm({ ...itemForm, bagType: e.target.value })}
                      placeholder="Bag Type (Twist/SOS)"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    />
                    <input
                      value={itemForm.handleSpecs || ''}
                      onChange={(e) => setItemForm({ ...itemForm, handleSpecs: e.target.value })}
                      placeholder="Handle Specs"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    />
                    <input
                      type="number"
                      value={itemForm.cartonQty ?? ''}
                      onChange={(e) => setItemForm({ ...itemForm, cartonQty: Number(e.target.value) })}
                      placeholder="Bags / Carton"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white font-mono"
                    />
                    <input
                      type="number"
                      value={itemForm.qtyPerPallet ?? ''}
                      onChange={(e) => setItemForm({ ...itemForm, qtyPerPallet: Number(e.target.value) })}
                      placeholder="Cartons / Pallet"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Alt Units + Custom Attributes + Toggles */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-lg p-3 space-y-2">
                  <div className="text-xs font-bold text-slate-800">Alternate Unit Conversions (1 Alt Unit = X Base Units)</div>
                  <div className="flex gap-2">
                    <select
                      value={altUnitDraft.unit}
                      onChange={(e) => setAltUnitDraft({ ...altUnitDraft, unit: e.target.value as UomCode })}
                      className="px-2.5 py-1 text-xs border border-slate-200 rounded bg-white"
                    >
                      {UOM_CODES.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.0001"
                      value={altUnitDraft.factorToBase}
                      onChange={(e) => setAltUnitDraft({ ...altUnitDraft, factorToBase: Number(e.target.value) })}
                      className="w-28 px-2.5 py-1 text-xs border border-slate-200 rounded font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (altUnitDraft.factorToBase <= 0) return;
                        const next = [...(itemForm.altUnits || []).filter((u) => u.unit !== altUnitDraft.unit), altUnitDraft];
                        setItemForm({ ...itemForm, altUnits: next });
                      }}
                      className="px-3 py-1 bg-slate-800 text-white text-xs font-semibold rounded"
                    >
                      Add Unit
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(itemForm.altUnits || []).map((u) => (
                      <span key={u.unit} className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-slate-100 text-slate-800 text-[11px] rounded">
                        1 {u.unit} = {u.factorToBase} {itemForm.baseUnit}
                        <button
                          type="button"
                          onClick={() =>
                            setItemForm({
                              ...itemForm,
                              altUnits: (itemForm.altUnits || []).filter((x) => x.unit !== u.unit),
                            })
                          }
                          className="text-rose-600 font-bold"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg p-3 space-y-2">
                  <div className="text-xs font-bold text-slate-800">Custom Attributes & Tracking Flags</div>
                  <div className="flex gap-2">
                    <input
                      value={customAttrKey}
                      onChange={(e) => setCustomAttrKey(e.target.value)}
                      placeholder="Attribute name"
                      className="w-1/2 px-2.5 py-1 text-xs border border-slate-200 rounded"
                    />
                    <input
                      value={customAttrVal}
                      onChange={(e) => setCustomAttrVal(e.target.value)}
                      placeholder="Value"
                      className="w-1/2 px-2.5 py-1 text-xs border border-slate-200 rounded"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!customAttrKey.trim()) return;
                        setItemForm({
                          ...itemForm,
                          customAttributes: { ...(itemForm.customAttributes || {}), [customAttrKey.trim()]: customAttrVal },
                        });
                        setCustomAttrKey('');
                        setCustomAttrVal('');
                      }}
                      className="px-3 py-1 bg-slate-800 text-white text-xs font-semibold rounded"
                    >
                      Add
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(itemForm.trackByReel)}
                        onChange={(e) => setItemForm({ ...itemForm, trackByReel: e.target.checked })}
                      />
                      Track by Reel ID
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(itemForm.trackByBatch)}
                        onChange={(e) => setItemForm({ ...itemForm, trackByBatch: e.target.checked })}
                      />
                      Track by Batch
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={itemForm.isActive ?? true}
                        onChange={(e) => setItemForm({ ...itemForm, isActive: e.target.checked })}
                      />
                      Active Item
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                >
                  Save Item Master Record
                </button>
              </div>
            </form>
          )}

          {/* Filter & Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search item code, name, barcode, GSM, supplier..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <select
                value={catFilter}
                onChange={(e) => {
                  setCatFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">All Categories</option>
                {WAREHOUSE_ITEM_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={activeFilter}
                onChange={(e) => {
                  setActiveFilter(e.target.value as any);
                  setPage(1);
                }}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active Only</option>
                <option value="INACTIVE">Inactive Only</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Item Code</th>
                    <th className="text-left px-3 py-2 font-semibold">Item Name & Specs</th>
                    <th className="text-left px-3 py-2 font-semibold">Category</th>
                    <th className="text-left px-3 py-2 font-semibold">Base Unit</th>
                    <th className="text-right px-3 py-2 font-semibold">Total On Hand</th>
                    <th className="text-right px-3 py-2 font-semibold">Reorder</th>
                    <th className="text-right px-3 py-2 font-semibold">Cost</th>
                    <th className="text-left px-3 py-2 font-semibold">Status</th>
                    {canManage && <th className="text-right px-3 py-2 font-semibold">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                        No items in Item Master matching your search. Create an item or import catalog definitions from MRP.
                      </td>
                    </tr>
                  ) : (
                    pagedItems.map((item) => {
                      const onHand = inventoryBalances
                        .filter((b) => b.itemId === item.id)
                        .reduce((a, b) => a + b.onHandQty, 0);
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2 font-mono font-semibold text-slate-900">{item.itemCode}</td>
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-900">{item.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {[
                                item.gsm ? `${item.gsm} GSM` : '',
                                item.widthCm ? `${item.widthCm} cm` : '',
                                item.color || '',
                                item.bagDimensions || '',
                                item.trackByReel ? 'Reel-Tracked' : '',
                              ]
                                .filter(Boolean)
                                .join(' · ') || 'Standard'}
                            </div>
                          </td>
                          <td className="px-3 py-2 text-slate-700">{item.category}</td>
                          <td className="px-3 py-2 font-mono text-slate-700">{item.baseUnit}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {onHand.toLocaleString()} {item.baseUnit}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{item.reorderLevel}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">${item.unitCost}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                                item.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {item.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          {canManage && (
                            <td className="px-3 py-2 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditItem(item)}
                                className="text-slate-500 hover:text-slate-900 mr-2"
                              >
                                <Edit3 className="w-3.5 h-3.5 inline" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await deleteWarehouseItem(item.id);
                                    setFeedback({ type: 'ok', msg: `Deleted ${item.itemCode}.` });
                                  } catch (err: any) {
                                    setFeedback({ type: 'err', msg: err?.message });
                                  }
                                }}
                                className="text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="px-4 py-2.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Page {page} of {totalPages} ({filteredItems.length} items)
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                    className="px-2.5 py-1 border border-slate-200 rounded disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage(page + 1)}
                    className="px-2.5 py-1 border border-slate-200 rounded disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      ) : (
        /* UOM Registry Management */
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Configurable Units of Measurement & Base Conversions</h3>
              <p className="text-xs text-slate-500">All inventory ledger balances normalize to item Base Unit automatically.</p>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={async () => {
                  const n = await initDefaultUomsIfEmpty();
                  setFeedback({
                    type: 'ok',
                    msg: n > 0 ? `Saved ${n} standard UOM records to Firestore.` : 'UOM registry is already populated.',
                  });
                }}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg"
              >
                Save Standard UOMs to Firestore
              </button>
            )}
          </div>

          {canManage && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!uomForm.name?.trim()) return;
                await upsertUom({
                  id: `UOM-${uomForm.code}`,
                  orgId: 'packtec',
                  code: (uomForm.code as UomCode) || 'PCS',
                  name: uomForm.name.trim(),
                  dimension: (uomForm.dimension as any) || 'Count',
                  baseUom: (uomForm.baseUom as UomCode) || 'KG',
                  factorToBase: Number(uomForm.factorToBase) || 1,
                  isActive: true,
                });
                setFeedback({ type: 'ok', msg: `Saved UOM ${uomForm.code}.` });
              }}
              className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 bg-slate-50 p-3 rounded-lg border border-slate-200"
            >
              <select
                value={uomForm.code}
                onChange={(e) => setUomForm({ ...uomForm, code: e.target.value as UomCode })}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
              >
                {UOM_CODES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
              <input
                required
                value={uomForm.name || ''}
                onChange={(e) => setUomForm({ ...uomForm, name: e.target.value })}
                placeholder="Display Name"
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
              />
              <select
                value={uomForm.dimension}
                onChange={(e) => setUomForm({ ...uomForm, dimension: e.target.value as any })}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
              >
                <option value="Weight">Weight</option>
                <option value="Count">Count</option>
                <option value="Packaging">Packaging</option>
                <option value="Volume">Volume</option>
                <option value="Length">Length</option>
              </select>
              <select
                value={uomForm.baseUom}
                onChange={(e) => setUomForm({ ...uomForm, baseUom: e.target.value as UomCode })}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
              >
                {UOM_CODES.map((u) => (
                  <option key={u} value={u}>
                    Base: {u}
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.0001"
                value={uomForm.factorToBase ?? 1}
                onChange={(e) => setUomForm({ ...uomForm, factorToBase: Number(e.target.value) })}
                placeholder="Factor to base"
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white font-mono"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded"
              >
                Save UOM
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Code</th>
                  <th className="text-left px-3 py-2 font-semibold">Name</th>
                  <th className="text-left px-3 py-2 font-semibold">Dimension</th>
                  <th className="text-left px-3 py-2 font-semibold">Base UOM</th>
                  <th className="text-right px-3 py-2 font-semibold">Conversion Factor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {unitsOfMeasure.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-2 font-mono font-bold text-slate-900">{u.code}</td>
                    <td className="px-3 py-2 text-slate-800">{u.name}</td>
                    <td className="px-3 py-2 text-slate-600">{u.dimension}</td>
                    <td className="px-3 py-2 font-mono text-slate-700">{u.baseUom}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900">
                      1 {u.code} = {u.factorToBase} {u.baseUom}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
