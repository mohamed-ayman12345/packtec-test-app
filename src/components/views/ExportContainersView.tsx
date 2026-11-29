import React, { useState } from 'react';
import {
  Truck,
  Plus,
  Search,
  Filter,
  ArrowUpDown,
  Printer,
  Trash2,
  Calendar,
  User,
  Layers,
  CheckCircle,
  PackageCheck,
  Split,
  EyeOff,
  Sparkles,
  Boxes,
} from 'lucide-react';
import { INITIAL_CONTAINERS, UNASSIGNED_EXPORTS } from '../../data/mockData';
import { ExportContainer } from '../../types';

interface ExportContainersViewProps {
  searchQuery: string;
  onLaunch3DOptimizer?: () => void;
}

export const ExportContainersView: React.FC<ExportContainersViewProps> = ({
  searchQuery,
  onLaunch3DOptimizer,
}) => {
  const [containers, setContainers] = useState<ExportContainer[]>(INITIAL_CONTAINERS);
  const [unassignedList, setUnassignedList] = useState(UNASSIGNED_EXPORTS);
  const [localSearch, setLocalSearch] = useState('');
  const [activeYardTab, setActiveYardTab] = useState<'Customer' | 'Sales' | 'Delivered' | 'Expected'>('Customer');
  const [draggedOrderId, setDraggedOrderId] = useState<string | null>(null);

  const query = (localSearch || searchQuery).toLowerCase();
  const filteredExports = unassignedList.filter((item) => {
    if (!query) return true;
    return (
      item.id.toLowerCase().includes(query) ||
      item.customer.toLowerCase().includes(query) ||
      item.productDescription.toLowerCase().includes(query) ||
      item.salesRep.toLowerCase().includes(query)
    );
  });

  const handleAutoPlan = () => {
    // Automatically match first unassigned export into ALO-26-001 container
    if (unassignedList.length === 0) return;
    const itemToAssign = unassignedList[0];

    setContainers((prev) =>
      prev.map((c) => {
        if (c.id === 'ALO-26-001') {
          const newPallets = Math.min(c.maxPallets, Number((c.currentPallets + itemToAssign.pallets).toFixed(1)));
          return {
            ...c,
            currentPallets: newPallets,
            assignedOrders: [
              ...c.assignedOrders,
              {
                orderId: itemToAssign.id,
                customer: itemToAssign.customer,
                description: itemToAssign.productDescription,
                pallets: itemToAssign.pallets,
                pcs: itemToAssign.producedQty,
              },
            ],
          };
        }
        return c;
      })
    );

    setUnassignedList((prev) => prev.filter((i) => i.id !== itemToAssign.id));
  };

  const handleAssignOrderToContainer = (orderId: string, containerId: string) => {
    const item = unassignedList.find((i) => i.id === orderId);
    if (!item) return;

    setContainers((prev) =>
      prev.map((c) => {
        if (c.id === containerId) {
          const newPallets = Math.min(c.maxPallets, Number((c.currentPallets + item.pallets).toFixed(1)));
          return {
            ...c,
            currentPallets: newPallets,
            assignedOrders: [
              ...c.assignedOrders,
              {
                orderId: item.id,
                customer: item.customer,
                description: item.productDescription,
                pallets: item.pallets,
                pcs: item.producedQty,
              },
            ],
          };
        }
        return c;
      })
    );

    setUnassignedList((prev) => prev.filter((i) => i.id !== orderId));
  };

  const handleRemoveFromContainer = (containerId: string, orderId: string) => {
    const container = containers.find((c) => c.id === containerId);
    if (!container) return;
    const removed = container.assignedOrders.find((a) => a.orderId === orderId);
    if (!removed) return;

    setContainers((prev) =>
      prev.map((c) => {
        if (c.id === containerId) {
          return {
            ...c,
            currentPallets: Math.max(0, Number((c.currentPallets - removed.pallets).toFixed(1))),
            assignedOrders: c.assignedOrders.filter((a) => a.orderId !== orderId),
          };
        }
        return c;
      })
    );

    // Return back to unassigned list
    setUnassignedList((prev) => [
      ...prev,
      {
        id: removed.orderId,
        customer: removed.customer,
        productDescription: removed.description,
        poPi: 'PO: Restored',
        erpId: '121200000',
        producedQty: removed.pcs,
        inStock: 0,
        currentPhase: 'Completed',
        deadline: '2026-05-01',
        salesRep: 'Restored Export',
        pallets: removed.pallets,
        status: 'Completed',
      },
    ]);
  };

  const handleCreateContainer = () => {
    const newId = `CTN-26-${Math.floor(100 + Math.random() * 900)}`;
    setContainers((prev) => [
      ...prev,
      {
        id: newId,
        customer: 'International Marine Cargo',
        size: '40ft Hi',
        maxPallets: 21,
        currentPallets: 0,
        status: 'Active',
        assignedOrders: [],
      },
    ]);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Breadcrumb */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Side: Unassigned Exports (col-span-5) */}
        <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Unassigned Exports
                </h2>
                <span className="text-xs bg-slate-100 text-slate-700 font-mono font-semibold px-2 py-0.5 rounded-full">
                  {unassignedList.length}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {onLaunch3DOptimizer && (
                  <button
                    onClick={onLaunch3DOptimizer}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                  >
                    <Boxes className="w-3.5 h-3.5" />
                    <span>3D Optimizer</span>
                  </button>
                )}
                <button
                  onClick={handleAutoPlan}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  <span>Auto-Plan</span>
                  <span className="text-[10px] bg-blue-200/70 text-blue-800 px-1.5 py-0.2 rounded font-mono">
                    1434
                  </span>
                </button>
              </div>
            </div>

            {/* Search and Filters */}
            <div className="my-3 space-y-2">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={localSearch}
                    onChange={(e) => setLocalSearch(e.target.value)}
                    placeholder="Search order, product, customer..."
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <button
                  onClick={() => {}}
                  className="px-3 py-1.5 bg-blue-600 text-white font-semibold rounded-xl text-xs shadow-xs hover:bg-blue-700 cursor-pointer"
                >
                  Search
                </button>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                <div className="flex items-center gap-1">
                  <Filter className="w-3 h-3 text-slate-400" />
                  <span className="font-semibold text-slate-700">FILTER:</span>
                  <span className="text-slate-600">All Orders</span>
                </div>
                <div className="flex items-center gap-1 text-[11px]">
                  <span>Customer ↑ then Deadline ↓</span>
                </div>
              </div>
            </div>

            {/* List of unassigned export cards */}
            <div className="space-y-3 min-h-[460px] max-h-[560px] overflow-y-auto pr-1">
              {filteredExports.map((item) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={() => setDraggedOrderId(item.id)}
                  className="p-3.5 bg-slate-50 hover:bg-blue-50/40 rounded-2xl border border-slate-200/90 transition-all shadow-xs group"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-xs text-slate-900 group-hover:text-blue-600">
                      {item.id}
                    </span>
                    <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full font-bold">
                      {item.status}
                    </span>
                  </div>

                  <div className="text-xs font-semibold text-slate-800 mt-1 truncate">
                    {item.customer}
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {item.productDescription}
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-mono text-purple-700 mt-2">
                    <span className="bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                      {item.poPi}
                    </span>
                    {item.erpId && (
                      <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                        ERP: {item.erpId}
                      </span>
                    )}
                  </div>

                  {/* Production & In Stock Meter */}
                  <div className="grid grid-cols-3 gap-2 text-[11px] font-mono mt-3 pt-2 border-t border-slate-200/70">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-sans">PRODUCED</span>
                      <span className="font-bold text-blue-600">{item.producedQty.toLocaleString()}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-sans">IN STOCK</span>
                      <span className="font-bold text-emerald-600">{item.inStock}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-sans">PHASE</span>
                      <span className="text-slate-700 font-medium">{item.currentPhase}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2.5 pt-2 border-t border-slate-100">
                    <div className="flex items-center gap-1 font-mono">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      <span>{item.deadline}</span>
                    </div>
                    <div className="flex items-center gap-1 truncate max-w-[140px]">
                      <User className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{item.salesRep}</span>
                    </div>
                  </div>

                  {/* Action bottom bar */}
                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-200/80 text-xs">
                    <div className="font-mono">
                      <span className="text-slate-400 text-[11px]">Pallets: </span>
                      <b className="text-rose-600">{item.pallets} Pallets</b>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleAssignOrderToContainer(item.id, containers[0]?.id)}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
                      >
                        Load to Yard →
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-400 text-center">
            Drag cards onto container bays on the right to simulate loading
          </div>
        </div>

        {/* Right Side: Active Yard (col-span-7) */}
        <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900">Active Yard</h2>
                <span className="text-xs bg-blue-50 text-blue-700 font-mono font-semibold px-2 py-0.5 rounded-full border border-blue-200">
                  {containers.length} containers
                </span>
              </div>

              {/* Sub tabs and + New container */}
              <div className="flex items-center gap-2">
                <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg text-xs font-semibold">
                  {(['Customer', 'Sales', 'Delivered', 'Expected'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveYardTab(tab)}
                      className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                        activeYardTab === tab
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <button
                  onClick={handleCreateContainer}
                  className="inline-flex items-center gap-1 px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>
            </div>

            {/* Container Cards Bay */}
            <div className="space-y-4 mt-4">
              {containers.map((container) => {
                const pct = Math.min(
                  100,
                  Math.round((container.currentPallets / container.maxPallets) * 100)
                );

                return (
                  <div
                    key={container.id}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (draggedOrderId) {
                        handleAssignOrderToContainer(draggedOrderId, container.id);
                        setDraggedOrderId(null);
                      }
                    }}
                    className="p-5 bg-gradient-to-br from-slate-50 to-white rounded-2xl border-2 border-slate-200 hover:border-blue-400 transition-all shadow-xs"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-extrabold text-base text-slate-900">
                            {container.id}
                          </span>
                          <span className="text-xs bg-slate-200/80 text-slate-700 font-semibold px-2 py-0.5 rounded">
                            {container.size}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-slate-600 mt-0.5">
                          {container.customer}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 text-slate-400">
                        <button
                          onClick={() => alert(`Printing Container Manifest for ${container.id}...`)}
                          className="p-1.5 hover:text-blue-600 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
                          title="Print Container Manifest"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Remove Container ${container.id}?`)) {
                              setContainers(containers.filter((c) => c.id !== container.id));
                            }
                          }}
                          className="p-1.5 hover:text-rose-600 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
                          title="Delete Container"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Status badges */}
                    <div className="flex items-center gap-1.5 mt-3">
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                        Palletized
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 border border-rose-200">
                        Active
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                        Shipped
                      </span>
                    </div>

                    {/* Pallets capacity meter */}
                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                        <span className="text-slate-500 font-sans font-medium">Pallets</span>
                        <span className="font-bold text-slate-900">
                          {container.currentPallets} / {container.maxPallets}{' '}
                          <span className="text-slate-400 font-normal">Pallets</span>{' '}
                          <span className="text-blue-600 font-bold ml-1">{pct}%</span>
                        </span>
                      </div>

                      <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full transition-all duration-300 ${
                            pct >= 100 ? 'bg-rose-500' : pct >= 75 ? 'bg-amber-500' : 'bg-blue-600'
                          }`}
                        />
                      </div>
                    </div>

                    {/* Assigned orders in this container */}
                    <div className="mt-4 pt-3 border-t border-slate-200/60">
                      <div className="text-xs font-bold text-slate-700 mb-2 flex items-center justify-between">
                        <span>Loaded Orders ({container.assignedOrders.length}):</span>
                        <span className="text-[11px] text-slate-400">
                          Available: {(container.maxPallets - container.currentPallets).toFixed(1)} Pallets
                        </span>
                      </div>

                      {container.assignedOrders.length > 0 ? (
                        <div className="space-y-2">
                          {container.assignedOrders.map((ord) => (
                            <div
                              key={ord.orderId}
                              className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between text-xs shadow-2xs"
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-blue-600">
                                    {ord.orderId}
                                  </span>
                                  <span className="font-semibold text-slate-900 truncate max-w-[140px]">
                                    {ord.customer}
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                                  {ord.description}
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                <div className="text-right font-mono">
                                  <div className="font-bold text-slate-900">{ord.pallets} Pallets</div>
                                  <div className="text-[10px] text-slate-400">
                                    {ord.pcs.toLocaleString()} Pcs
                                  </div>
                                </div>
                                <button
                                  onClick={() => handleRemoveFromContainer(container.id, ord.orderId)}
                                  className="text-slate-400 hover:text-rose-600 font-bold px-1.5 py-0.5 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                                  title="Unload from container"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        /* Dropzone placeholder */
                        <div className="h-28 border-2 border-dashed border-slate-200 rounded-xl flex flex-col items-center justify-center text-slate-400 text-xs">
                          <PackageCheck className="w-6 h-6 text-slate-300 mb-1" />
                          <span className="font-semibold text-slate-500">Drag orders here</span>
                          <span className="text-[11px] text-slate-400">
                            or click "Load to Yard" on any unassigned order
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-400 flex items-center justify-between">
            <span>Container Bay Capacity: 40ft High Cube Standard</span>
            <span className="font-mono font-bold text-emerald-600">Yard Status: Operational</span>
          </div>
        </div>
      </div>
    </div>
  );
};
