import React, { useMemo, useState } from 'react';
import {
  Building2,
  Edit3,
  Eye,
  Layers,
  MapPin,
  Plus,
  Power,
  Trash2,
} from 'lucide-react';
import { useErpData } from '../../contexts/ErpDataContext';
import {
  StorageLocationType,
  UOM_CODES,
  WarehouseLocationRecord,
  WarehouseRecord,
  WarehouseType,
} from '../../types/warehouse';
import { hasWarehousePermission } from '../../utils/rbac';
import { formatQty } from '../../utils/uom';

const WAREHOUSE_TYPES: WarehouseType[] = [
  'Raw Material',
  'Printing & Converting',
  'Work In Progress',
  'Packaging',
  'Finished Goods',
  'Spare Parts',
  'General',
  'Quarantine / QC',
];

const LOCATION_TYPES: StorageLocationType[] = [
  'Storage Area',
  'Zone',
  'Rack',
  'Shelf',
  'Bin',
  'Staging',
  'QC Hold',
];

export const WarehouseMasterTab: React.FC = () => {
  const {
    warehouses,
    warehouseLocations,
    inventoryBalances,
    upsertWarehouse,
    deleteWarehouse,
    upsertWarehouseLocation,
    deleteWarehouseLocation,
    engineActor,
  } = useErpData();

  const canManage = hasWarehousePermission(engineActor.permissions, 'manage_warehouses_and_locations');

  const [selectedWhId, setSelectedWhId] = useState<string>('');
  const [editingWh, setEditingWh] = useState<WarehouseRecord | null>(null);
  const [showWhForm, setShowWhForm] = useState(false);

  const [whForm, setWhForm] = useState<Partial<WarehouseRecord>>({
    code: '',
    name: '',
    type: 'Raw Material',
    managerName: '',
    managerEmail: '',
    capacityQty: 0,
    capacityUnit: 'TON',
    addressOrZone: '',
    isActive: true,
    notes: '',
  });

  const [showLocForm, setShowLocForm] = useState(false);
  const [locForm, setLocForm] = useState<Partial<WarehouseLocationRecord>>({
    code: '',
    name: '',
    locationType: 'Rack',
    parentZone: '',
    rack: '',
    shelf: '',
    bin: '',
    capacityQty: 0,
    isActive: true,
  });

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const activeWarehouse = useMemo(
    () => warehouses.find((w) => w.id === selectedWhId) || warehouses[0] || null,
    [warehouses, selectedWhId]
  );

  const whLocations = useMemo(
    () =>
      activeWarehouse
        ? warehouseLocations.filter((l) => l.warehouseId === activeWarehouse.id)
        : [],
    [warehouseLocations, activeWarehouse]
  );

  const whInventory = useMemo(
    () =>
      activeWarehouse
        ? inventoryBalances.filter((b) => b.warehouseId === activeWarehouse.id)
        : [],
    [inventoryBalances, activeWarehouse]
  );

  const openCreateWh = () => {
    setEditingWh(null);
    setWhForm({
      code: '',
      name: '',
      type: 'Raw Material',
      managerName: engineActor.name,
      managerEmail: engineActor.email || '',
      capacityQty: 0,
      capacityUnit: 'TON',
      addressOrZone: '',
      isActive: true,
      notes: '',
    });
    setShowWhForm(true);
  };

  const openEditWh = (wh: WarehouseRecord) => {
    setEditingWh(wh);
    setWhForm(wh);
    setShowWhForm(true);
  };

  const handleSaveWarehouse = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      if (!whForm.code?.trim() || !whForm.name?.trim()) {
        throw new Error('Warehouse code and name are required.');
      }
      const record: WarehouseRecord = {
        id: editingWh?.id || `WH-${whForm.code.trim().toUpperCase()}`,
        orgId: 'packtec',
        code: whForm.code.trim().toUpperCase(),
        name: whForm.name.trim(),
        type: (whForm.type as WarehouseType) || 'General',
        managerName: whForm.managerName?.trim() || 'Unassigned',
        managerEmail: whForm.managerEmail?.trim(),
        isActive: whForm.isActive ?? true,
        capacityQty: Number(whForm.capacityQty) || 0,
        capacityUnit: whForm.capacityUnit || 'TON',
        addressOrZone: whForm.addressOrZone?.trim(),
        notes: whForm.notes?.trim(),
      };
      await upsertWarehouse(record);
      setSelectedWhId(record.id);
      setShowWhForm(false);
      setFeedback({ type: 'ok', msg: `Warehouse "${record.name}" saved.` });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Failed to save warehouse.' });
    }
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!activeWarehouse) return;
    try {
      if (!locForm.code?.trim() || !locForm.name?.trim()) {
        throw new Error('Location code and name are required.');
      }
      const loc: WarehouseLocationRecord = {
        id: locForm.id || `LOC-${activeWarehouse.code}-${locForm.code.trim().toUpperCase()}`,
        orgId: 'packtec',
        warehouseId: activeWarehouse.id,
        warehouseCode: activeWarehouse.code,
        warehouseName: activeWarehouse.name,
        code: locForm.code.trim().toUpperCase(),
        name: locForm.name.trim(),
        locationType: (locForm.locationType as StorageLocationType) || 'Rack',
        parentZone: locForm.parentZone?.trim(),
        rack: locForm.rack?.trim(),
        shelf: locForm.shelf?.trim(),
        bin: locForm.bin?.trim(),
        capacityQty: Number(locForm.capacityQty) || 0,
        isActive: locForm.isActive ?? true,
      };
      await upsertWarehouseLocation(loc);
      setShowLocForm(false);
      setLocForm({ code: '', name: '', locationType: 'Rack', isActive: true });
      setFeedback({ type: 'ok', msg: `Location "${loc.code}" saved under ${activeWarehouse.name}.` });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Failed to save location.' });
    }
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

      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">Warehouse Master & Storage Topology</h2>
          <p className="text-xs text-slate-500">
            Configure warehouses, managers, capacity, zones, racks, shelves, bins, and view real-time warehouse stock.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreateWh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            New Warehouse
          </button>
        )}
      </div>

      {/* Create / Edit Warehouse Form */}
      {showWhForm && (
        <form onSubmit={handleSaveWarehouse} className="bg-white border border-emerald-200 rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="text-sm font-bold text-slate-900">
              {editingWh ? `Edit Warehouse: ${editingWh.name}` : 'Create New Warehouse'}
            </h3>
            <button type="button" onClick={() => setShowWhForm(false)} className="text-xs text-slate-500 hover:text-slate-800">
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Warehouse Code *</label>
              <input
                required
                value={whForm.code || ''}
                onChange={(e) => setWhForm({ ...whForm, code: e.target.value })}
                placeholder="e.g. WH-RAW-01"
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Warehouse Name *</label>
              <input
                required
                value={whForm.name || ''}
                onChange={(e) => setWhForm({ ...whForm, name: e.target.value })}
                placeholder="e.g. Main Raw Paper Store"
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Warehouse Type</label>
              <select
                value={whForm.type || 'Raw Material'}
                onChange={(e) => setWhForm({ ...whForm, type: e.target.value as WarehouseType })}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {WAREHOUSE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Warehouse Manager</label>
              <input
                value={whForm.managerName || ''}
                onChange={(e) => setWhForm({ ...whForm, managerName: e.target.value })}
                placeholder="Manager full name"
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Capacity</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  value={whForm.capacityQty ?? 0}
                  onChange={(e) => setWhForm({ ...whForm, capacityQty: Number(e.target.value) })}
                  className="w-2/3 px-3 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                />
                <select
                  value={whForm.capacityUnit || 'TON'}
                  onChange={(e) => setWhForm({ ...whForm, capacityUnit: e.target.value as any })}
                  className="w-1/3 px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {UOM_CODES.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Plant Area / Zone</label>
              <input
                value={whForm.addressOrZone || ''}
                onChange={(e) => setWhForm({ ...whForm, addressOrZone: e.target.value })}
                placeholder="Building / Bay / Dock"
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2 flex items-end justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer pb-1.5">
                <input
                  type="checkbox"
                  checked={whForm.isActive ?? true}
                  onChange={(e) => setWhForm({ ...whForm, isActive: e.target.checked })}
                />
                Active for transactions
              </label>
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
              >
                Save Warehouse
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Warehouse List */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">Configured Warehouses ({warehouses.length})</h3>
          </div>
          {warehouses.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No warehouses configured yet. Click "New Warehouse" to define your first warehouse.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {warehouses.map((wh) => {
                const isSelected = activeWarehouse?.id === wh.id;
                const balCount = inventoryBalances.filter((b) => b.warehouseId === wh.id && b.onHandQty > 0).length;
                const locCount = warehouseLocations.filter((l) => l.warehouseId === wh.id).length;
                return (
                  <div
                    key={wh.id}
                    onClick={() => setSelectedWhId(wh.id)}
                    className={`p-3.5 cursor-pointer transition-colors ${
                      isSelected ? 'bg-emerald-50/70 border-l-4 border-l-emerald-600' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-slate-500" />
                          <span className="text-xs font-bold font-mono text-slate-900">{wh.code}</span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                              wh.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {wh.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 mt-1">{wh.name}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {wh.type} · Mgr: {wh.managerName || '-'} · {locCount} locations · {balCount} SKUs
                        </div>
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            title="Edit Warehouse"
                            onClick={() => openEditWh(wh)}
                            className="p-1 text-slate-500 hover:text-slate-900"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title={wh.isActive ? 'Deactivate' : 'Activate'}
                            onClick={() => upsertWarehouse({ ...wh, isActive: !wh.isActive })}
                            className="p-1 text-slate-500 hover:text-amber-700"
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete Warehouse"
                            onClick={async () => {
                              try {
                                await deleteWarehouse(wh.id);
                                setFeedback({ type: 'ok', msg: `Deleted warehouse ${wh.name}.` });
                              } catch (err: any) {
                                setFeedback({ type: 'err', msg: err?.message });
                              }
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Detail Panel: Locations & Warehouse Inventory */}
        <div className="lg:col-span-2 space-y-5">
          {!activeWarehouse ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              Select or create a warehouse to manage storage zones, racks, shelves, bins, and inspect warehouse stock.
            </div>
          ) : (
            <>
              {/* Storage Locations */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-emerald-600" />
                      Storage Locations in {activeWarehouse.name} ({whLocations.length})
                    </h3>
                    <p className="text-xs text-slate-500">Areas, Zones, Racks, Shelves, Bins & QC Staging</p>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setShowLocForm(!showLocForm)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Location
                    </button>
                  )}
                </div>

                {showLocForm && (
                  <form onSubmit={handleSaveLocation} className="bg-slate-50 border border-slate-200 rounded-lg p-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <input
                      required
                      value={locForm.code || ''}
                      onChange={(e) => setLocForm({ ...locForm, code: e.target.value })}
                      placeholder="Location Code (e.g. A1-R2)"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    />
                    <input
                      required
                      value={locForm.name || ''}
                      onChange={(e) => setLocForm({ ...locForm, name: e.target.value })}
                      placeholder="Location Name"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    />
                    <select
                      value={locForm.locationType || 'Rack'}
                      onChange={(e) => setLocForm({ ...locForm, locationType: e.target.value as StorageLocationType })}
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    >
                      {LOCATION_TYPES.map((lt) => (
                        <option key={lt} value={lt}>
                          {lt}
                        </option>
                      ))}
                    </select>
                    <input
                      value={locForm.parentZone || ''}
                      onChange={(e) => setLocForm({ ...locForm, parentZone: e.target.value })}
                      placeholder="Zone / Area"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    />
                    <input
                      value={locForm.rack || ''}
                      onChange={(e) => setLocForm({ ...locForm, rack: e.target.value })}
                      placeholder="Rack"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    />
                    <input
                      value={locForm.shelf || ''}
                      onChange={(e) => setLocForm({ ...locForm, shelf: e.target.value })}
                      placeholder="Shelf"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    />
                    <input
                      value={locForm.bin || ''}
                      onChange={(e) => setLocForm({ ...locForm, bin: e.target.value })}
                      placeholder="Bin"
                      className="px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded"
                    >
                      Save Location
                    </button>
                  </form>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">Code</th>
                        <th className="text-left px-3 py-2 font-semibold">Name</th>
                        <th className="text-left px-3 py-2 font-semibold">Type</th>
                        <th className="text-left px-3 py-2 font-semibold">Zone / Rack / Shelf / Bin</th>
                        <th className="text-left px-3 py-2 font-semibold">Status</th>
                        {canManage && <th className="text-right px-3 py-2 font-semibold">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {whLocations.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                            No storage locations defined for this warehouse yet.
                          </td>
                        </tr>
                      ) : (
                        whLocations.map((loc) => (
                          <tr key={loc.id}>
                            <td className="px-3 py-2 font-mono font-semibold text-slate-900">{loc.code}</td>
                            <td className="px-3 py-2 text-slate-800">{loc.name}</td>
                            <td className="px-3 py-2 text-slate-600">{loc.locationType}</td>
                            <td className="px-3 py-2 text-slate-500">
                              {[loc.parentZone, loc.rack, loc.shelf, loc.bin].filter(Boolean).join(' / ') || '—'}
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                                  loc.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {loc.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </td>
                            {canManage && (
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => deleteWarehouseLocation(loc.id)}
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Warehouse Live Inventory */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-emerald-600" />
                    Current Inventory in {activeWarehouse.name} ({whInventory.length})
                  </h3>
                  <span className="text-xs text-slate-500 flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" /> Live Engine Balances
                  </span>
                </div>
                <div className="overflow-x-auto max-h-[300px]">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">Item Code</th>
                        <th className="text-left px-3 py-2 font-semibold">Item Name</th>
                        <th className="text-left px-3 py-2 font-semibold">Category</th>
                        <th className="text-right px-3 py-2 font-semibold">On Hand</th>
                        <th className="text-right px-3 py-2 font-semibold">Reserved</th>
                        <th className="text-right px-3 py-2 font-semibold">Available</th>
                        <th className="text-right px-3 py-2 font-semibold">Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {whInventory.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-3 py-8 text-center text-slate-500">
                            No stock held in {activeWarehouse.name} yet.
                          </td>
                        </tr>
                      ) : (
                        whInventory.map((b) => (
                          <tr key={b.id}>
                            <td className="px-3 py-2 font-mono text-slate-700">{b.itemCode}</td>
                            <td className="px-3 py-2 font-medium text-slate-900">{b.itemName}</td>
                            <td className="px-3 py-2 text-slate-600">{b.category}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">{formatQty(b.onHandQty, b.baseUnit)}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-700">{formatQty(b.reservedQty)}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-emerald-700">
                              {formatQty(b.availableQty, b.baseUnit)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">${(b.totalValue || 0).toLocaleString()}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
