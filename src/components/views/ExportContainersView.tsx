import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Filter,
  Printer,
  Trash2,
  Calendar,
  User,
  PackageCheck,
  Sparkles,
  Boxes,
  X,
  Truck,
  Building2,
  ArrowUp,
  ArrowDown,
  Split,
  EyeOff,
  Eye,
  FileSpreadsheet,
  Save,
  Ship,
  Warehouse,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { ExportContainer } from '../../types';
import { useErpData } from '../../contexts/ErpDataContext';

interface ExportContainersViewProps {
  searchQuery: string;
  onLaunch3DOptimizer?: () => void;
}

type UnassignedFilterType = 'All Orders' | 'Export Only' | 'Completed' | 'Ready to Run' | 'In Production';
type SortField = 'Customer' | 'Deadline' | 'Order Qty' | 'Phase';

const SIZE_DEFAULT_PALLETS: Record<'40ft Hi' | '40ft Std' | '20ft Std', number> = {
  '40ft Hi': 21,
  '40ft Std': 20,
  '20ft Std': 10,
};

export const ExportContainersView: React.FC<ExportContainersViewProps> = ({
  searchQuery,
  onLaunch3DOptimizer,
}) => {
  const {
    exportContainers: containers,
    orders,
    csOrders,
    createExportContainer,
    updateExportContainer,
    deleteExportContainer,
  } = useErpData();

  const csMap = useMemo(() => new Map(csOrders.map((c) => [c.id, c])), [csOrders]);

  // Left panel filters & sorting
  const [localSearch, setLocalSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<UnassignedFilterType>('All Orders');
  const [sortPrimary, setSortPrimary] = useState<SortField>('Customer');
  const [sortPrimaryAsc, setSortPrimaryAsc] = useState(true);
  const [sortSecondary, setSortSecondary] = useState<SortField>('Deadline');
  const [sortSecondaryAsc, setSortSecondaryAsc] = useState(true);
  const [hiddenOrderIds, setHiddenOrderIds] = useState<string[]>([]);

  // Right panel tabs & filters
  const [activeYardTab, setActiveYardTab] = useState<'Customer' | 'Sales'>('Customer');
  const [yardFilterEntity, setYardFilterEntity] = useState<string>('ALL');
  const [draggedOrderId, setDraggedOrderId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Split allocation modal
  const [splitOrderId, setSplitOrderId] = useState<string | null>(null);
  const [splitTargetContainerId, setSplitTargetContainerId] = useState<string>('');
  const [splitQtyPcs, setSplitQtyPcs] = useState<number>(0);
  const [splitPallets, setSplitPallets] = useState<number>(1);

  // New Container Modal (Screenshots 3, 4, 7, 8, 9, 10, 11)
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newContCustomer, setNewContCustomer] = useState('');
  const [newContCustomCustomer, setNewContCustomCustomer] = useState('');
  const [newContPort, setNewContPort] = useState('');
  const [newContSize, setNewContSize] = useState<'40ft Hi' | '40ft Std' | '20ft Std'>('40ft Hi');
  const [newContPackingType, setNewContPackingType] = useState<'Stuffing (Loose)' | 'Palletized'>('Stuffing (Loose)');
  const [newContExpectedDate, setNewContExpectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().split('T')[0];
  });

  // Expected Containers Modal (Screenshot 1)
  const [isExpectedModalOpen, setIsExpectedModalOpen] = useState(false);
  const [expFromDate, setExpFromDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [expToDate, setExpToDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 31);
    return d.toISOString().split('T')[0];
  });
  const [expReportType, setExpReportType] = useState<'customer' | 'sales'>('customer');
  const [expSelectedEntity, setExpSelectedEntity] = useState('');

  // Delivered Report Modal (Screenshot 6)
  const [isDeliveredModalOpen, setIsDeliveredModalOpen] = useState(false);
  const [delFromDate, setDelFromDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [delToDate, setDelToDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [delReportType, setDelReportType] = useState<'customer' | 'sales'>('customer');
  const [delSelectedEntity, setDelSelectedEntity] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  // Allocated qty per order across all containers
  const allocatedByOrder = useMemo(() => {
    const map = new Map<string, { pcs: number; pallets: number }>();
    containers.forEach((c) => {
      c.assignedOrders.forEach((o) => {
        const prev = map.get(o.orderId) || { pcs: 0, pallets: 0 };
        map.set(o.orderId, {
          pcs: prev.pcs + o.pcs,
          pallets: prev.pallets + o.pallets,
        });
      });
    });
    return map;
  }, [containers]);

  const unassignedList = useMemo(() => {
    return orders
      .map((o) => {
        const cs = csMap.get(o.id);
        const alloc = allocatedByOrder.get(o.id) || { pcs: 0, pallets: 0 };
        const totalQty = o.orderQty || 0;
        const remainingToAllocate = Math.max(0, totalQty - alloc.pcs);
        const estTotalPallets = Math.max(1, Math.round(o.cbm / 1.8) || 1);
        const remainingPallets = Math.max(1, estTotalPallets - alloc.pallets);
        const locationParts = [cs?.country, cs?.city].filter(Boolean).join(', ');

        return {
          id: o.id,
          customer: o.customer,
          location: locationParts,
          productDescription: o.productDescription,
          poPi: o.poPi,
          erpId: o.erpId || '',
          producedQty: o.producedQty || 0,
          orderQty: totalQty,
          notAllocatedQty: remainingToAllocate,
          inStock: o.inStockPallets || 0,
          currentPhase: o.phase,
          deadline: o.deadline,
          deliveryType: cs?.deliveryType || 'Scheduled',
          salesRep: o.salesRep,
          pallets: remainingPallets,
          status: o.status,
        };
      })
      .filter((item) => item.notAllocatedQty > 0);
  }, [orders, csMap, allocatedByOrder]);

  const effectiveQuery = (appliedSearch || localSearch || searchQuery).trim().toLowerCase();

  const filteredExports = useMemo(() => {
    const filtered = unassignedList.filter((item) => {
      if (hiddenOrderIds.includes(item.id)) return false;

      if (orderFilter === 'Export Only' && item.deliveryType !== 'Export') return false;
      if (orderFilter === 'Completed' && item.status !== 'Completed') return false;
      if (orderFilter === 'Ready to Run' && item.status !== 'Ready to Run') return false;
      if (orderFilter === 'In Production' && item.status !== 'In Production') return false;

      if (effectiveQuery) {
        const hit =
          item.id.toLowerCase().includes(effectiveQuery) ||
          item.customer.toLowerCase().includes(effectiveQuery) ||
          item.productDescription.toLowerCase().includes(effectiveQuery) ||
          item.salesRep.toLowerCase().includes(effectiveQuery) ||
          item.poPi.toLowerCase().includes(effectiveQuery);
        if (!hit) return false;
      }
      return true;
    });

    const compareBy = (
      a: (typeof unassignedList)[number],
      b: (typeof unassignedList)[number],
      field: SortField,
      asc: boolean
    ) => {
      let cmp = 0;
      if (field === 'Customer') cmp = a.customer.localeCompare(b.customer);
      else if (field === 'Deadline') cmp = (a.deadline || '').localeCompare(b.deadline || '');
      else if (field === 'Order Qty') cmp = a.notAllocatedQty - b.notAllocatedQty;
      else if (field === 'Phase') cmp = a.currentPhase.localeCompare(b.currentPhase);
      return asc ? cmp : -cmp;
    };

    return filtered.sort((a, b) => {
      const p = compareBy(a, b, sortPrimary, sortPrimaryAsc);
      if (p !== 0) return p;
      return compareBy(a, b, sortSecondary, sortSecondaryAsc);
    });
  }, [
    unassignedList,
    hiddenOrderIds,
    orderFilter,
    effectiveQuery,
    sortPrimary,
    sortPrimaryAsc,
    sortSecondary,
    sortSecondaryAsc,
  ]);

  // Unique customer list sorted alphabetically (for New Container modal)
  const allCustomersList = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => o.customer && set.add(o.customer.trim()));
    csOrders.forEach((c) => c.client && set.add(c.client.trim()));
    containers.forEach((c) => c.customer && set.add(c.customer.trim()));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [orders, csOrders, containers]);

  // Unique sales reps map per order & container
  const orderSalesMap = useMemo(() => {
    const m = new Map<string, string>();
    orders.forEach((o) => m.set(o.id, o.salesRep || 'Sales Team'));
    return m;
  }, [orders]);

  const getContainerSalesReps = (container: ExportContainer): string[] => {
    const reps = new Set<string>();
    container.assignedOrders.forEach((ao) => {
      const rep = ao.salesRep || orderSalesMap.get(ao.orderId);
      if (rep) reps.add(rep);
    });
    orders
      .filter((o) => o.customer.toLowerCase() === container.customer.toLowerCase())
      .forEach((o) => o.salesRep && reps.add(o.salesRep));
    return Array.from(reps);
  };

  // Yard filter options for Customer / Sales tab
  const yardFilterOptions = useMemo(() => {
    if (activeYardTab === 'Customer') {
      return Array.from(new Set(containers.map((c) => c.customer))).sort((a, b) =>
        a.localeCompare(b)
      );
    }
    const reps = new Set<string>();
    containers.forEach((c) => getContainerSalesReps(c).forEach((r) => reps.add(r)));
    return Array.from(reps).sort((a, b) => a.localeCompare(b));
  }, [containers, activeYardTab, orderSalesMap, orders]);

  const visibleContainers = useMemo(() => {
    if (yardFilterEntity === 'ALL') return containers;
    if (activeYardTab === 'Customer') {
      return containers.filter((c) => c.customer === yardFilterEntity);
    }
    return containers.filter((c) => getContainerSalesReps(c).includes(yardFilterEntity));
  }, [containers, activeYardTab, yardFilterEntity, orderSalesMap, orders]);

  // Expected modal entities in range
  const expectedContainersInRange = useMemo(() => {
    return containers.filter((c) => {
      if (c.status === 'Shipped') return false;
      const dt = c.expectedShipDate || '';
      if (!dt) return true;
      return (!expFromDate || dt >= expFromDate) && (!expToDate || dt <= expToDate);
    });
  }, [containers, expFromDate, expToDate]);

  const expectedEntityOptions = useMemo(() => {
    if (expReportType === 'customer') {
      return Array.from(new Set(expectedContainersInRange.map((c) => c.customer))).sort((a, b) =>
        a.localeCompare(b)
      );
    }
    const reps = new Set<string>();
    expectedContainersInRange.forEach((c) =>
      getContainerSalesReps(c).forEach((r) => reps.add(r))
    );
    return Array.from(reps).sort((a, b) => a.localeCompare(b));
  }, [expectedContainersInRange, expReportType, orderSalesMap, orders]);

  // Delivered modal entities in range
  const deliveredContainersInRange = useMemo(() => {
    return containers.filter((c) => {
      if (c.status !== 'Shipped') return false;
      const dt = c.shippedDate || c.expectedShipDate || '';
      if (!dt) return true;
      return (!delFromDate || dt >= delFromDate) && (!delToDate || dt <= delToDate);
    });
  }, [containers, delFromDate, delToDate]);

  const deliveredEntityOptions = useMemo(() => {
    if (delReportType === 'customer') {
      return Array.from(new Set(deliveredContainersInRange.map((c) => c.customer))).sort((a, b) =>
        a.localeCompare(b)
      );
    }
    const reps = new Set<string>();
    deliveredContainersInRange.forEach((c) =>
      getContainerSalesReps(c).forEach((r) => reps.add(r))
    );
    return Array.from(reps).sort((a, b) => a.localeCompare(b));
  }, [deliveredContainersInRange, delReportType, orderSalesMap, orders]);

  const handleAssignOrderToContainer = async (
    orderId: string,
    containerId: string,
    customQty?: number,
    customPallets?: number
  ) => {
    const item = unassignedList.find((i) => i.id === orderId);
    const target = containers.find((c) => c.id === containerId);
    if (!item || !target) return;

    const assignQty = customQty ?? item.notAllocatedQty;
    const assignPallets = customPallets ?? item.pallets;

    const newPallets = Number((target.currentPallets + assignPallets).toFixed(1));
    const existingEntry = target.assignedOrders.find((a) => a.orderId === item.id);
    const nextAssigned = existingEntry
      ? target.assignedOrders.map((a) =>
          a.orderId === item.id
            ? {
                ...a,
                pallets: Number((a.pallets + assignPallets).toFixed(1)),
                pcs: a.pcs + assignQty,
              }
            : a
        )
      : [
          ...target.assignedOrders,
          {
            orderId: item.id,
            customer: item.customer,
            description: item.productDescription,
            pallets: assignPallets,
            pcs: assignQty,
            salesRep: item.salesRep,
          },
        ];

    await updateExportContainer({
      ...target,
      currentPallets: newPallets,
      assignedOrders: nextAssigned,
    });
    showToast(`Loaded ${item.id} into container ${target.id}`);
  };

  const handleAutoPlan = async () => {
    if (unassignedList.length === 0 || containers.length === 0) return;
    const itemToAssign = unassignedList[0];
    const matchingCustomerContainer = containers.find(
      (c) =>
        c.status !== 'Shipped' &&
        c.customer.toLowerCase() === itemToAssign.customer.toLowerCase() &&
        c.currentPallets + itemToAssign.pallets <= c.maxPallets
    );
    const target =
      matchingCustomerContainer ||
      containers.find(
        (c) => c.status !== 'Shipped' && c.currentPallets + itemToAssign.pallets <= c.maxPallets
      ) ||
      containers[0];
    await handleAssignOrderToContainer(itemToAssign.id, target.id);
  };

  const handleRemoveFromContainer = async (containerId: string, orderId: string) => {
    const container = containers.find((c) => c.id === containerId);
    if (!container) return;
    const removed = container.assignedOrders.find((a) => a.orderId === orderId);
    if (!removed) return;

    await updateExportContainer({
      ...container,
      currentPallets: Math.max(0, Number((container.currentPallets - removed.pallets).toFixed(1))),
      assignedOrders: container.assignedOrders.filter((a) => a.orderId !== orderId),
    });
  };

  const handleCreateContainer = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenCustomer =
      newContCustomer === '__CUSTOM__'
        ? newContCustomCustomer.trim()
        : newContCustomer.trim();
    if (!chosenCustomer) return;

    const prefix = chosenCustomer.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'EXP';
    const seq = String(containers.length + 1).padStart(3, '0');
    const year = String(new Date().getFullYear()).slice(-2);
    const id = `${prefix}-${year}-${seq}`;

    const newContainer: ExportContainer = {
      id,
      customer: chosenCustomer,
      portDescription: newContPort.trim() || undefined,
      size: newContSize,
      packingType: newContPackingType,
      maxPallets: SIZE_DEFAULT_PALLETS[newContSize],
      currentPallets: 0,
      status: 'Active',
      expectedShipDate: newContExpectedDate,
      assignedOrders: [],
    };
    await createExportContainer(newContainer);
    setNewContCustomer('');
    setNewContCustomCustomer('');
    setNewContPort('');
    setIsNewModalOpen(false);
    showToast(`Created container ${id} for ${chosenCustomer}`);
  };

  const handleToggleContainerStatus = async (
    container: ExportContainer,
    nextStatus: 'Active' | 'Shipped'
  ) => {
    if (container.status === nextStatus) return;
    await updateExportContainer({
      ...container,
      status: nextStatus,
      shippedDate:
        nextStatus === 'Shipped'
          ? container.shippedDate || new Date().toISOString().split('T')[0]
          : undefined,
    });
  };

  const handleUpdateMaxPallets = async (container: ExportContainer, nextMax: number) => {
    if (!Number.isFinite(nextMax) || nextMax <= 0) return;
    await updateExportContainer({
      ...container,
      maxPallets: Math.round(nextMax),
    });
  };

  const openSplitModal = (item: (typeof unassignedList)[number]) => {
    setSplitOrderId(item.id);
    setSplitTargetContainerId(containers[0]?.id || '');
    setSplitQtyPcs(Math.max(1, Math.round(item.notAllocatedQty / 2)));
    setSplitPallets(Math.max(1, Math.round(item.pallets / 2)));
  };

  const handleConfirmSplit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!splitOrderId || !splitTargetContainerId || splitQtyPcs <= 0) return;
    await handleAssignOrderToContainer(
      splitOrderId,
      splitTargetContainerId,
      splitQtyPcs,
      splitPallets
    );
    setSplitOrderId(null);
  };

  const exportContainersExcel = (
    list: ExportContainer[],
    filenamePrefix: string
  ) => {
    const rows = list.flatMap((c) => {
      if (c.assignedOrders.length === 0) {
        return [
          {
            'Container ID': c.id,
            Customer: c.customer,
            'Port / Description': c.portDescription || '',
            Size: c.size,
            'Packing Type': c.packingType || 'Palletized',
            Status: c.status,
            'Expected Ship Date': c.expectedShipDate || '',
            'Shipped Date': c.shippedDate || '',
            'Current Pallets': c.currentPallets,
            'Max Pallets': c.maxPallets,
            'Order ID': '-',
            'Product Description': 'No orders loaded',
            'Order Pallets': 0,
            'Order Qty (Pcs)': 0,
          },
        ];
      }
      return c.assignedOrders.map((ao) => ({
        'Container ID': c.id,
        Customer: c.customer,
        'Port / Description': c.portDescription || '',
        Size: c.size,
        'Packing Type': c.packingType || 'Palletized',
        Status: c.status,
        'Expected Ship Date': c.expectedShipDate || '',
        'Shipped Date': c.shippedDate || '',
        'Current Pallets': c.currentPallets,
        'Max Pallets': c.maxPallets,
        'Order ID': ao.orderId,
        'Product Description': ao.description,
        'Order Pallets': ao.pallets,
        'Order Qty (Pcs)': ao.pcs,
      }));
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Containers');
    XLSX.writeFile(
      workbook,
      `${filenamePrefix}_${new Date().toISOString().split('T')[0]}.xlsx`
    );
  };

  const filterExpectedList = (all: boolean) => {
    if (all || !expSelectedEntity) return expectedContainersInRange;
    if (expReportType === 'customer') {
      return expectedContainersInRange.filter((c) => c.customer === expSelectedEntity);
    }
    return expectedContainersInRange.filter((c) =>
      getContainerSalesReps(c).includes(expSelectedEntity)
    );
  };

  const filterDeliveredList = (all: boolean) => {
    if (all || !delSelectedEntity) return deliveredContainersInRange;
    if (delReportType === 'customer') {
      return deliveredContainersInRange.filter((c) => c.customer === delSelectedEntity);
    }
    return deliveredContainersInRange.filter((c) =>
      getContainerSalesReps(c).includes(delSelectedEntity)
    );
  };

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl shadow-xl">
          {toastMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Side: Unassigned Exports (col-span-5) */}
        <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Unassigned Exports
                </h2>
              </div>

              <div className="flex items-center gap-2">
                {hiddenOrderIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setHiddenOrderIds([])}
                    className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                    title="Show hidden orders"
                  >
                    <Eye className="w-3 h-3" />
                    <span>{hiddenOrderIds.length}</span>
                  </button>
                )}
                {onLaunch3DOptimizer && (
                  <button
                    type="button"
                    onClick={onLaunch3DOptimizer}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                  >
                    <Boxes className="w-3.5 h-3.5" />
                    <span>3D</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAutoPlan}
                  disabled={filteredExports.length === 0 || containers.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 disabled:opacity-50 text-sky-700 border border-sky-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                  <span>Auto-Plan</span>
                </button>
                <span className="text-xs bg-slate-100 text-slate-700 font-mono font-bold px-2.5 py-1 rounded-full">
                  {filteredExports.length}
                </span>
              </div>
            </div>

            {/* Search bar with Search button, Filter dropdown, and 2-level Sort */}
            <div className="my-3 space-y-2.5">
              <div className="flex items-center gap-1.5 p-1 bg-slate-50 border border-slate-200 rounded-xl">
                <Search className="w-3.5 h-3.5 text-slate-400 ml-2 shrink-0" />
                <input
                  type="text"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setAppliedSearch(localSearch);
                  }}
                  placeholder="Search order, product, customer, sales person..."
                  className="flex-1 bg-transparent px-1 py-1 text-xs text-slate-800 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setAppliedSearch(localSearch)}
                  className="px-3 py-1 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  Search
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <div className="flex items-center gap-1 text-slate-400 font-bold uppercase text-[10px]">
                  <Filter className="w-3 h-3" />
                  <span>FILTER</span>
                </div>
                <select
                  value={orderFilter}
                  onChange={(e) => setOrderFilter(e.target.value as UnassignedFilterType)}
                  className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <option value="All Orders">All Orders</option>
                  <option value="Export Only">Export Only</option>
                  <option value="Completed">Completed</option>
                  <option value="Ready to Run">Ready to Run</option>
                  <option value="In Production">In Production</option>
                </select>
              </div>

              {/* Dual-level Sort Row */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <select
                  value={sortPrimary}
                  onChange={(e) => setSortPrimary(e.target.value as SortField)}
                  className="bg-blue-50/70 border border-blue-200 rounded-lg px-2 py-1 text-xs font-bold text-blue-700"
                >
                  <option value="Customer">Customer</option>
                  <option value="Deadline">Deadline</option>
                  <option value="Order Qty">Order Qty</option>
                  <option value="Phase">Phase</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSortPrimaryAsc(!sortPrimaryAsc)}
                  className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                  title="Toggle primary sort direction"
                >
                  {sortPrimaryAsc ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                </button>

                <span className="text-slate-400 text-[11px] font-medium px-1">then</span>

                <select
                  value={sortSecondary}
                  onChange={(e) => setSortSecondary(e.target.value as SortField)}
                  className="bg-emerald-50/70 border border-emerald-200 rounded-lg px-2 py-1 text-xs font-bold text-emerald-700"
                >
                  <option value="Deadline">Deadline</option>
                  <option value="Customer">Customer</option>
                  <option value="Order Qty">Order Qty</option>
                  <option value="Phase">Phase</option>
                </select>
                <button
                  type="button"
                  onClick={() => setSortSecondaryAsc(!sortSecondaryAsc)}
                  className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                  title="Toggle secondary sort direction"
                >
                  {sortSecondaryAsc ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                </button>
              </div>
            </div>

            {/* List of unassigned export cards */}
            <div className="space-y-3 min-h-[460px] max-h-[560px] overflow-y-auto pr-1">
              {filteredExports.length === 0 ? (
                <div className="py-16 text-center text-xs text-slate-400">
                  No unassigned orders available for container loading.
                </div>
              ) : (
                filteredExports.map((item) => (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={() => setDraggedOrderId(item.id)}
                    className="p-3.5 bg-white hover:bg-blue-50/30 rounded-2xl border border-slate-200/90 transition-all shadow-2xs group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-sm text-slate-900 group-hover:text-blue-600">
                        {item.id}
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-md font-bold border ${
                          item.status === 'Completed'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 mt-1 truncate">
                      <span className="font-semibold text-slate-800">{item.customer}</span>
                      {item.location && (
                        <span className="text-slate-400"> · {item.location}</span>
                      )}
                    </div>
                    <div className="text-xs font-medium text-slate-800 truncate mt-0.5">
                      {item.productDescription}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono mt-2">
                      <span className="bg-sky-50 text-sky-700 px-2 py-0.5 rounded border border-sky-200 font-semibold">
                        {item.poPi}
                      </span>
                      {item.erpId && (
                        <span className="bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded font-semibold">
                          ERP: {item.erpId}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-[11px] font-mono mt-2.5 p-2 rounded-xl bg-slate-50/80 border border-slate-100">
                      <div>
                        <span className="text-[9px] text-slate-400 block font-sans font-bold">PRODUCED</span>
                        <span className="font-bold text-blue-600">{item.producedQty.toLocaleString()}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-400 block font-sans font-bold">IN STOCK</span>
                        <span className="font-bold text-emerald-600">{item.inStock}</span>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-400 block font-sans font-bold">CURRENT PHASE</span>
                        <span className="inline-block w-full text-[10px] font-sans font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                          {item.currentPhase}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2.5">
                      <div className="inline-flex items-center gap-1 font-mono bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-md">
                        <Calendar className="w-3 h-3" />
                        <span>{item.deadline}</span>
                      </div>
                      <div className="flex items-center gap-1 truncate max-w-[150px]">
                        <User className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{item.salesRep}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-100 text-xs">
                      <div className="flex items-center gap-2 font-mono">
                        <span className="text-slate-400 text-[11px] font-sans">Not Allocated:</span>
                        <b className="text-rose-600">{item.notAllocatedQty.toLocaleString()}</b>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={containers.length === 0}
                          onClick={() => openSplitModal(item)}
                          className="inline-flex items-center gap-1 px-2 py-1 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          <Split className="w-3 h-3" />
                          <span>Split</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setHiddenOrderIds((prev) => [...prev, item.id])}
                          className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[11px] font-semibold cursor-pointer"
                        >
                          <EyeOff className="w-3 h-3" />
                          <span>Hide</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-400 text-center">
            Drag cards onto container bays on the right to plan loading
          </div>
        </div>

        {/* Right Side: Active Yard (col-span-7) */}
        <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
              <div className="flex items-center gap-2">
                <Warehouse className="w-4 h-4 text-indigo-600" />
                <h2 className="text-sm sm:text-base font-bold text-slate-900">Active Yard</h2>
                <span className="text-xs bg-indigo-50 text-indigo-700 font-mono font-bold px-2.5 py-0.5 rounded-full border border-indigo-200">
                  {visibleContainers.length} {visibleContainers.length === 1 ? 'container' : 'containers'}
                </span>
              </div>

              {/* Action Tabs: Customer | Sales | Delivered | Expected | + New */}
              <div className="flex flex-wrap items-center gap-1.5">
                <div
                  role="tablist"
                  aria-label="Yard Grouping Tabs"
                  className="inline-flex items-center gap-1.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeYardTab === 'Customer'}
                    onClick={() => {
                      setActiveYardTab('Customer');
                      setYardFilterEntity('ALL');
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      activeYardTab === 'Customer'
                        ? 'bg-sky-50 text-sky-700 border-sky-300 shadow-2xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5 text-sky-600" />
                    <span>Customer</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeYardTab === 'Sales'}
                    onClick={() => {
                      setActiveYardTab('Sales');
                      setYardFilterEntity('ALL');
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      activeYardTab === 'Sales'
                        ? 'bg-purple-50 text-purple-700 border-purple-300 shadow-2xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <User className="w-3.5 h-3.5 text-purple-600" />
                    <span>Sales</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setDelSelectedEntity('');
                    setIsDeliveredModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border bg-emerald-50/60 hover:bg-emerald-100/80 text-emerald-700 border-emerald-200 transition-colors cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Delivered</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setExpSelectedEntity('');
                    setIsExpectedModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border bg-amber-50/70 hover:bg-amber-100/80 text-amber-700 border-amber-200 transition-colors cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-amber-600" />
                  <span>Expected</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(true)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              </div>
            </div>

            {/* Active Tab Entity Filter Strip */}
            {containers.length > 0 && yardFilterOptions.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 px-3 py-2 rounded-xl border border-slate-100 text-xs">
                <span className="font-semibold text-slate-500">
                  {activeYardTab === 'Customer' ? 'Filter by Customer:' : 'Filter by Sales Person:'}
                </span>
                <select
                  value={yardFilterEntity}
                  onChange={(e) => setYardFilterEntity(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800 max-w-xs"
                >
                  <option value="ALL">
                    All {activeYardTab === 'Customer' ? 'Customers' : 'Sales Persons'} ({containers.length})
                  </option>
                  {yardFilterOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Container Cards Bay */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-4">
              {visibleContainers.length === 0 ? (
                <div className="xl:col-span-2 py-16 border-2 border-dashed border-slate-200 rounded-2xl text-center text-slate-400 space-y-2">
                  <PackageCheck className="w-8 h-8 text-slate-300 mx-auto" />
                  <div className="text-sm font-semibold text-slate-600">
                    No export containers in yard
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsNewModalOpen(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Export Container</span>
                  </button>
                </div>
              ) : (
                visibleContainers.map((container) => {
                  const pct = Math.min(
                    100,
                    Math.round((container.currentPallets / Math.max(1, container.maxPallets)) * 100)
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
                      className="p-4 bg-white rounded-2xl border border-slate-200 hover:border-indigo-400 transition-all shadow-xs flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-mono font-extrabold text-sm text-slate-900 block">
                              {container.id}
                            </span>
                            <div className="text-[11px] font-bold text-indigo-700 truncate mt-0.5">
                              {container.customer}
                            </div>
                            {container.portDescription && (
                              <div className="text-[10px] text-slate-400 truncate">
                                {container.portDescription}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1 text-slate-400 shrink-0">
                            <span className="text-[11px] bg-slate-100 text-slate-700 font-bold px-2 py-0.5 rounded-md">
                              {container.size}
                            </span>
                            <button
                              type="button"
                              onClick={() => window.print()}
                              className="p-1.5 text-sky-600 hover:bg-sky-50 rounded-lg cursor-pointer transition-colors"
                              title="Print Container Manifest"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteId === container.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await deleteExportContainer(container.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-1.5 py-0.5 bg-rose-600 text-white rounded text-[10px] font-bold cursor-pointer"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-bold cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(container.id)}
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                                title="Delete Container"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Packing Type & Active / Shipped Toggle */}
                        <div className="flex items-center justify-between gap-2 mt-3">
                          <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                            {container.packingType || 'Palletized'}
                          </span>

                          <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-full border border-slate-200 text-[10px] font-bold">
                            <button
                              type="button"
                              onClick={() => handleToggleContainerStatus(container, 'Active')}
                              className={`px-2.5 py-0.5 rounded-full transition-colors cursor-pointer ${
                                container.status !== 'Shipped'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Active
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleContainerStatus(container, 'Shipped')}
                              className={`px-2.5 py-0.5 rounded-full transition-colors cursor-pointer ${
                                container.status === 'Shipped'
                                  ? 'bg-emerald-600 text-white'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Shipped
                            </button>
                          </div>
                        </div>

                        {/* Inline Editable Max Pallets + Progress */}
                        <div className="mt-3.5">
                          <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                            <span className="text-slate-600 font-sans font-semibold">Pallets</span>
                            <div className="flex items-center gap-1.5 font-bold text-slate-900">
                              <span>{container.currentPallets.toFixed(1)} /</span>
                              <input
                                type="number"
                                min={1}
                                max={99}
                                value={container.maxPallets}
                                onChange={(e) =>
                                  handleUpdateMaxPallets(container, Number(e.target.value))
                                }
                                className="w-10 text-center bg-slate-50 border border-slate-200 rounded px-1 py-0.2 text-xs font-mono font-bold text-slate-800"
                              />
                              <span className="text-slate-400 font-normal font-sans text-[11px]">
                                Pallets
                              </span>
                              <span className="text-indigo-600 font-bold text-[11px] bg-indigo-50 px-1.5 py-0.2 rounded-full">
                                {pct}%
                              </span>
                            </div>
                          </div>

                          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className={`h-full transition-all duration-300 ${
                                pct >= 100
                                  ? 'bg-rose-500'
                                  : pct >= 75
                                  ? 'bg-amber-500'
                                  : 'bg-indigo-600'
                              }`}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Drop Zone / Loaded Orders */}
                      <div className="mt-4 pt-3 border-t border-slate-100">
                        {container.assignedOrders.length > 0 ? (
                          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                            {container.assignedOrders.map((ord) => (
                              <div
                                key={ord.orderId}
                                className="p-2 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between text-[11px]"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono font-bold text-blue-600">
                                      {ord.orderId}
                                    </span>
                                    <span className="font-semibold text-slate-800 truncate max-w-[110px]">
                                      {ord.customer}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-500 truncate max-w-[150px]">
                                    {ord.description}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <div className="text-right font-mono">
                                    <div className="font-bold text-slate-900">{ord.pallets} P</div>
                                    <div className="text-[9px] text-slate-400">
                                      {ord.pcs.toLocaleString()} pcs
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveFromContainer(container.id, ord.orderId)}
                                    className="text-slate-400 hover:text-rose-600 font-bold p-1 rounded hover:bg-rose-50 cursor-pointer"
                                    title="Unload order"
                                  >
                                    ✕
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="h-24 border-2 border-dashed border-slate-200 rounded-xl flex flex-col items-center justify-center text-slate-400 text-xs">
                            <PackageCheck className="w-5 h-5 text-slate-300 mb-1" />
                            <span>Drag orders here</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="pt-3 mt-4 border-t border-slate-100 text-xs text-slate-400 flex items-center justify-between">
            <span>Container Bay Capacity: 20ft / 40ft / 40ft High Cube</span>
            <span className="font-mono font-bold text-emerald-600">Live Export Yard</span>
          </div>
        </div>
      </div>

      {/* MODAL 1: New Container (Screenshots 3, 4, 7, 8, 9, 10, 11) */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between pb-2">
              <div className="flex items-center gap-2">
                <Plus className="w-5 h-5 text-indigo-600" />
                <h3 className="font-black text-slate-900 text-base">New Container</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNewModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateContainer} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Customer</label>
                <select
                  value={newContCustomer}
                  onChange={(e) => setNewContCustomer(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  required
                >
                  <option value="">Select Customer...</option>
                  {allCustomersList.map((cust) => (
                    <option key={cust} value={cust}>
                      {cust}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Enter New Customer Name...</option>
                </select>
                {newContCustomer === '__CUSTOM__' && (
                  <input
                    type="text"
                    value={newContCustomCustomer}
                    onChange={(e) => setNewContCustomCustomer(e.target.value)}
                    placeholder="Type customer name..."
                    className="mt-2 w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    required
                  />
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Description / Port (Optional)
                </label>
                <input
                  type="text"
                  value={newContPort}
                  onChange={(e) => setNewContPort(e.target.value)}
                  placeholder="e.g. Felixstowe Port"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Container Size</label>
                <select
                  value={newContSize}
                  onChange={(e) =>
                    setNewContSize(e.target.value as '40ft Hi' | '40ft Std' | '20ft Std')
                  }
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800"
                >
                  <option value="40ft Hi">40ft Hi</option>
                  <option value="40ft Std">40ft Standard</option>
                  <option value="20ft Std">20ft Standard</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Packing Type</label>
                <select
                  value={newContPackingType}
                  onChange={(e) =>
                    setNewContPackingType(e.target.value as 'Stuffing (Loose)' | 'Palletized')
                  }
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800"
                >
                  <option value="Stuffing (Loose)">Stuffing (Loose)</option>
                  <option value="Palletized">Palletized</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Expected Ship Date
                </label>
                <input
                  type="date"
                  value={newContExpectedDate}
                  onChange={(e) => setNewContExpectedDate(e.target.value)}
                  className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Create</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Expected Containers (Screenshot 1) */}
      {isExpectedModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-1">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-amber-500" />
                <h3 className="font-black text-slate-900 text-base">Expected Containers</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsExpectedModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-2">
                Expected Ship Date Range
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[11px] text-slate-400 block mb-1">From</span>
                  <input
                    type="date"
                    value={expFromDate}
                    onChange={(e) => setExpFromDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block mb-1">To</span>
                  <input
                    type="date"
                    value={expToDate}
                    onChange={(e) => setExpToDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-2">Report Type</label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setExpReportType('customer');
                    setExpSelectedEntity('');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-bold border transition-colors cursor-pointer ${
                    expReportType === 'customer'
                      ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                      : 'bg-white text-sky-700 border-sky-300 hover:bg-sky-50'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>By Customer</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExpReportType('sales');
                    setExpSelectedEntity('');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-bold border transition-colors cursor-pointer ${
                    expReportType === 'sales'
                      ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                      : 'bg-white text-purple-700 border-purple-300 hover:bg-purple-50'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>By Sales Person</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1.5">
                {expReportType === 'customer' ? 'Customer' : 'Sales Person'}
              </label>
              <select
                value={expSelectedEntity}
                onChange={(e) => setExpSelectedEntity(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800"
              >
                {expectedEntityOptions.length === 0 ? (
                  <option value="">No data</option>
                ) : (
                  <>
                    <option value="">
                      Select {expReportType === 'customer' ? 'Customer' : 'Sales Person'}...
                    </option>
                    {expectedEntityOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setIsExpectedModalOpen(false)}
                className="py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsExpectedModalOpen(false);
                  window.print();
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportContainersExcel(filterExpectedList(false), 'packtec_expected_containers')
                }
                className="inline-flex items-center justify-center gap-1.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
            </div>

            <div className="pt-3 border-t border-dashed border-slate-200 space-y-2.5">
              <span className="text-[11px] font-bold text-slate-500 block">
                All {expReportType === 'customer' ? 'Customers' : 'Sales Persons'}
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsExpectedModalOpen(false);
                    window.print();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>All — PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportContainersExcel(filterExpectedList(true), 'packtec_all_expected_containers')
                  }
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>All — Excel</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Delivered Report (Screenshot 6) */}
      {isDeliveredModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-1">
              <div className="flex items-center gap-2">
                <Ship className="w-5 h-5 text-emerald-600" />
                <h3 className="font-black text-slate-900 text-base">Delivered Report</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsDeliveredModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-2">
                Date Range (Ship Date)
              </label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[11px] text-slate-400 block mb-1">From</span>
                  <input
                    type="date"
                    value={delFromDate}
                    onChange={(e) => setDelFromDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 block mb-1">To</span>
                  <input
                    type="date"
                    value={delToDate}
                    onChange={(e) => setDelToDate(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-2">Report Type</label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setDelReportType('customer');
                    setDelSelectedEntity('');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-bold border transition-colors cursor-pointer ${
                    delReportType === 'customer'
                      ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                      : 'bg-white text-sky-700 border-sky-300 hover:bg-sky-50'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>By Customer</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDelReportType('sales');
                    setDelSelectedEntity('');
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl font-bold border transition-colors cursor-pointer ${
                    delReportType === 'sales'
                      ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                      : 'bg-white text-purple-700 border-purple-300 hover:bg-purple-50'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>By Sales Person</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1.5">
                {delReportType === 'customer' ? 'Customer' : 'Sales Person'}
              </label>
              <select
                value={delSelectedEntity}
                onChange={(e) => setDelSelectedEntity(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800"
              >
                {deliveredEntityOptions.length === 0 ? (
                  <option value="">No data</option>
                ) : (
                  <>
                    <option value="">
                      Select {delReportType === 'customer' ? 'Customer' : 'Sales Person'}...
                    </option>
                    {deliveredEntityOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setIsDeliveredModalOpen(false)}
                className="py-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsDeliveredModalOpen(false);
                  window.print();
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-xl font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportContainersExcel(filterDeliveredList(false), 'packtec_delivered_report')
                }
                className="inline-flex items-center justify-center gap-1.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
            </div>

            <div className="pt-3 border-t border-dashed border-slate-200 space-y-2.5">
              <span className="text-[11px] font-bold text-slate-500 block">
                Planning — All Containers
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsDeliveredModalOpen(false);
                    window.print();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-xl font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>All — PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportContainersExcel(filterDeliveredList(true), 'packtec_all_delivered_containers')
                  }
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>All — Excel</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Split Allocation */}
      {splitOrderId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl border border-slate-200 p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Split className="w-4 h-4 text-amber-600" />
                <h3 className="font-black text-slate-900 text-sm">
                  Split Order #{splitOrderId}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSplitOrderId(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmSplit} className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Target Container</label>
                <select
                  value={splitTargetContainerId}
                  onChange={(e) => setSplitTargetContainerId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold"
                  required
                >
                  {containers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id} — {c.customer} ({c.currentPallets}/{c.maxPallets} P)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Split Qty (Pcs)</label>
                  <input
                    type="number"
                    min={1}
                    value={splitQtyPcs}
                    onChange={(e) => setSplitQtyPcs(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pallets</label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={splitPallets}
                    onChange={(e) => setSplitPallets(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold"
                    required
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSplitOrderId(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  Load Split
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
