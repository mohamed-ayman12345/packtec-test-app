import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Boxes,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderUp,
  Layers,
  LogOut,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
  Zap,
  Warehouse,
  BookmarkCheck,
  ShoppingBag,
  Globe,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  useErpData,
  isCSOrderCsApproved,
  isCSOrderArtworkApproved,
  isCSOrderPlateApproved,
  isCSOrderMrpApproved,
  isCSOrderReadyForManufacturing,
} from '../../contexts/ErpDataContext';
import {
  CSOrder,
  MRPMaterialItem,
  MRPMaterialType,
  MRPPurchaseOrder,
} from '../../types';
import { PackTecLogo } from '../common/PackTecLogo';
import { exportToCsv } from '../../utils/exportCsv';
import {
  buildMergedMaterialDocs,
  extractMaterialSpecs,
  getWarehouseLabel,
  normalizeCartonDims,
  parseWarehouseExcelFiles,
  sanitizeMaterialDocId,
  WarehouseSheetCode,
} from '../../utils/mrpWarehouseParser';
import { formatAuditTimestamp } from '../../utils/auditDiff';
import { computeMrpItemAvailability } from '../../services/erpIntegrationService';
import { makeDocNumber, reserveStock } from '../../services/inventoryEngine';

interface MRPMaterialsViewProps {
  onNavigateToCS: () => void;
  onNavigateToPlanning: () => void;
  onNavigateToWarehouse?: (tab?: string) => void;
  onOpenOrderInCS: (orderId: string) => void;
}

type MRPTabKey =
  | 'pending'
  | 'onhand'
  | 'paper_stock'
  | 'allocation'
  | 'temp_allowance'
  | 'pipeline';

const PAPER_SUBTYPES = ['Flour', 'GreaseProof', 'Thermal', 'WTK', 'coated', 'kraft', 'liner'];
const MATERIAL_TYPES: MRPMaterialType[] = ['PAPER', 'CARTON', 'ADHESIVE', 'PATCH', 'HANDLE', 'OTHER'];

function fmtNum(val: number, maxDecimals = 1): string {
  if (!Number.isFinite(val)) return '0';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

function formatDateDdMmYyyy(iso?: string): string {
  if (!iso || iso === 'No Date') return 'No Date';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export const MRPMaterialsView: React.FC<MRPMaterialsViewProps> = ({
  onNavigateToCS,
  onNavigateToPlanning,
  onNavigateToWarehouse,
  onOpenOrderInCS,
}) => {
  const { user, permissions, signOut } = useAuth();
  const { language, toggleLanguage, t, isRTL, formatNumber, formatDate, translateStatus } = useLanguage();
  const {
    csOrders,
    planningJobs,
    mrpMaterials,
    mrpPurchaseOrders,
    warehouses,
    warehouseItems,
    inventoryBalances,
    materialPurchaseRequests,
    engineActor,
    upsertPurchaseRequest,
    updateCSOrder,
    upsertMRPMaterial,
    bulkUpsertMRPMaterials,
    deleteMRPMaterial,
    initMRPSnapshots,
    createMRPPO,
    updateMRPPO,
    deleteMRPPO,
    upsertMRPUploadLog,
  } = useErpData();

  const [activeTab, setActiveTab] = useState<MRPTabKey>('pending');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [prBusyKey, setPrBusyKey] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((cur) => (cur === msg ? null : cur)), 3800);
  };

  const todayIso = useMemo(() => new Date().toISOString().split('T')[0], []);
  const canEditStock = permissions.canUploadInventory || permissions.isPlanningUser || permissions.isAdmin;

  // --- Tab 1: Pending Materials State ---
  const [pendingFromDate, setPendingFromDate] = useState('');
  const [pendingToDate, setPendingToDate] = useState('');
  const [pendingShowAllDates, setPendingShowAllDates] = useState(true);
  const [selectedPaperIds, setSelectedPaperIds] = useState<Record<string, boolean>>({});
  const [selectedCartonIds, setSelectedCartonIds] = useState<Record<string, boolean>>({});
  const [pushDateModal, setPushDateModal] = useState<{
    kind: 'paper' | 'carton';
    orderIds: string[];
    currentDate: string;
  } | null>(null);
  const [pushDateValue, setPushDateValue] = useState('');
  const [isUpdatingOrders, setIsUpdatingOrders] = useState(false);

  // --- Tab 2: Current On-Hand + Direct 3-Sheet Upload ---
  const [onHandSearch, setOnHandSearch] = useState('');
  const [onHandPage, setOnHandPage] = useState(0);
  const [onHandShowAll, setOnHandShowAll] = useState(false);
  const [isUploadingInventory, setIsUploadingInventory] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [materialModal, setMaterialModal] = useState<{
    mode: 'add' | 'edit';
    draft: MRPMaterialItem;
    erpCode: string;
    normalizedSku: string;
    qtyInput: string;
    isTempAllowance: boolean;
  } | null>(null);

  // --- Tab 3: Paper Stock Filters ---
  const [psGsms, setPsGsms] = useState<number[]>([]);
  const [psWidthRange, setPsWidthRange] = useState<[number, number] | null>(null);
  const [draggingWidthThumb, setDraggingWidthThumb] = useState<'min' | 'max' | null>(null);
  const widthTrackRef = useRef<HTMLDivElement | null>(null);
  const [psQuality, setPsQuality] = useState<'All' | 'Virgin' | 'Recycled'>('All');
  const [psSubTypes, setPsSubTypes] = useState<string[]>([]);
  const [psColor, setPsColor] = useState<'all' | 'brown' | 'white'>('all');
  const [psSearch, setPsSearch] = useState('');
  const [psSortKey, setPsSortKey] = useState<'sku' | 'description' | 'gsm' | 'widthCm' | 'onHand'>('gsm');
  const [psSortDir, setPsSortDir] = useState<'asc' | 'desc'>('asc');

  // --- Tab 4: Allocation Report State ---
  const [allocSearch, setAllocSearch] = useState('');
  const [allocTypeFilter, setAllocTypeFilter] = useState<'ALL' | MRPMaterialType>('ALL');
  const [allocShortageOnly, setAllocShortageOnly] = useState(false);
  const [isSeedingSnapshots, setIsSeedingSnapshots] = useState(false);
  const [allocDetailModal, setAllocDetailModal] = useState<{
    materialName: string;
    sku: string;
    metric: 'SNAPSHOT' | 'ALLOCATED' | 'DEMAND' | 'INCOMING PO';
    rows: Array<{ orderId: string; customer: string; qty: number; unit: string; status: string; date?: string }>;
  } | null>(null);
  const [poListModalOpen, setPoListModalOpen] = useState(false);

  // --- Tab 5: Temp Allowance State ---
  const [taViewMode, setTaViewMode] = useState<'by_order' | 'by_material'>('by_order');
  const [taSearch, setTaSearch] = useState('');
  const [taTypeFilter, setTaTypeFilter] = useState<'all' | 'Local' | 'Export'>('all');
  const [taOverrideOnly, setTaOverrideOnly] = useState(false);
  const [expandedTaOrders, setExpandedTaOrders] = useState<Record<string, boolean>>({});

  // --- Tab 6: Pipeline State ---
  const [pipeKind, setPipeKind] = useState<'Paper' | 'Carton'>('Paper');
  const [pipePosFilter, setPipePosFilter] = useState<'All' | 'with_pos' | 'without_pos'>('All');
  const [pipeSearch, setPipeSearch] = useState('');
  const [pipeGsm, setPipeGsm] = useState<number | null>(null);
  const [pipeQuality, setPipeQuality] = useState<'All' | 'Virgin' | 'Recycled'>('All');
  const [pipeSubType, setPipeSubType] = useState<string | null>(null);
  const [pipeColor, setPipeColor] = useState<'all' | 'brown' | 'white'>('all');
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poDraft, setPoDraft] = useState<MRPPurchaseOrder>({
    id: `PO-${Date.now()}`,
    poNumber: '',
    kind: 'Paper',
    origin: 'Local',
    supplier: '',
    gsm: undefined,
    widthCm: undefined,
    color: '',
    quality: 'Virgin',
    tempAllowance: false,
    dimensions: '',
    quantity: 0,
    unit: 'kg',
    expectedDate: todayIso,
    status: 'Open',
    notes: '',
  });
  const [poCatalogQuery, setPoCatalogQuery] = useState('');

  // Quick lookup maps
  const planningJobById = useMemo(() => {
    const map = new Map<string, (typeof planningJobs)[number]>();
    planningJobs.forEach((j) => map.set(j.id, j));
    return map;
  }, [planningJobs]);

  const materialsById = useMemo(() => {
    const map = new Map<string, MRPMaterialItem>();
    mrpMaterials.forEach((m) => map.set(m.id, m));
    return map;
  }, [mrpMaterials]);

  const materialsBySku = useMemo(() => {
    const map = new Map<string, MRPMaterialItem>();
    mrpMaterials.forEach((m) => map.set(m.sku.trim().toLowerCase(), m));
    return map;
  }, [mrpMaterials]);

  // Helper to resolve BOM line -> MRPMaterialItem
  const resolveBomLineMaterial = (line: NonNullable<CSOrder['bomLines']>[number]): MRPMaterialItem | undefined => {
    if (line.stockId && materialsById.has(line.stockId)) {
      return materialsById.get(line.stockId);
    }
    if (line.itemCode) {
      const bySku = materialsBySku.get(line.itemCode.trim().toLowerCase());
      if (bySku) return bySku;
    }
    const nameLower = (line.itemName || '').trim().toLowerCase();
    if (!nameLower) return undefined;
    // Try code inside itemName e.g. "110100390 — White Paper"
    const codeMatch = line.itemName.match(/\b(11\d{6,})\b/);
    if (codeMatch && materialsBySku.has(codeMatch[1].toLowerCase())) {
      return materialsBySku.get(codeMatch[1].toLowerCase());
    }
    return mrpMaterials.find((m) => m.description.trim().toLowerCase() === nameLower);
  };

  // =========================================================================
  // TAB 1: PENDING MATERIALS COMPUTATION
  // =========================================================================
  const pendingData = useMemo(() => {
    const activeOrders = csOrders.filter((o) => !o.isCancelled && !o.isDraft);
    const inDateWindow = (dateStr?: string) => {
      if (pendingShowAllDates) return true;
      if (!dateStr) return false;
      if (pendingFromDate && dateStr < pendingFromDate) return false;
      if (pendingToDate && dateStr > pendingToDate) return false;
      return true;
    };

    const paperPending = activeOrders.filter((o) => {
      const ready = o.mrp || o.paperMaterialStatus === 'Available In Stock';
      if (ready) return false;
      const exp = o.paperAvailableDate || o.deliveryDate || '';
      return inDateWindow(exp);
    });

    const cartonPending = activeOrders.filter((o) => {
      const ready = o.mrp || o.cartonBoxStatus === 'Ready in warehouse';
      if (ready) return false;
      const exp = o.cartonAvailableDate || o.deliveryDate || '';
      return inDateWindow(exp);
    });

    const groupByDate = (list: CSOrder[], getExp: (o: CSOrder) => string) => {
      const map = new Map<string, CSOrder[]>();
      list.forEach((o) => {
        const key = getExp(o) || 'No Date';
        const arr = map.get(key) || [];
        arr.push(o);
        map.set(key, arr);
      });
      return Array.from(map.entries())
        .sort(([a], [b]) => {
          if (a === 'No Date') return 1;
          if (b === 'No Date') return -1;
          return a.localeCompare(b);
        })
        .map(([dateKey, items]) => ({
          dateKey,
          items: items.sort((x, y) => x.id.localeCompare(y.id)),
          isOverdue: dateKey !== 'No Date' && dateKey < todayIso,
          isToday: dateKey === todayIso,
        }));
    };

    const paperGroups = groupByDate(paperPending, (o) => o.paperAvailableDate || o.deliveryDate || '');
    const cartonGroups = groupByDate(cartonPending, (o) => o.cartonAvailableDate || o.deliveryDate || '');

    let overdueCount = 0;
    let dueTodayCount = 0;
    paperPending.forEach((o) => {
      const d = o.paperAvailableDate || o.deliveryDate || '';
      if (d && d < todayIso) overdueCount++;
      else if (d === todayIso) dueTodayCount++;
    });
    cartonPending.forEach((o) => {
      const d = o.cartonAvailableDate || o.deliveryDate || '';
      if (d && d < todayIso) overdueCount++;
      else if (d === todayIso) dueTodayCount++;
    });

    const mrpApprovalPending = activeOrders
      .filter((o) => !isCSOrderMrpApproved(o))
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));

    return {
      paperPending,
      cartonPending,
      mrpApprovalPending,
      paperGroups,
      cartonGroups,
      overdueCount,
      dueTodayCount,
    };
  }, [csOrders, pendingFromDate, pendingToDate, pendingShowAllDates, todayIso]);

  const handleApproveMrpOrders = async (orderIds: string[], markMaterialsReady = false) => {
    if (orderIds.length === 0 || isUpdatingOrders) return;
    setIsUpdatingOrders(true);
    const ts = formatAuditTimestamp();
    const actorName = user?.name || 'MRP';
    const actorLabel = `${actorName} (${permissions.roleLabel})`;
    let updated = 0;
    let transferred = 0;
    try {
      for (const id of orderIds) {
        const order = csOrders.find((o) => o.id === id);
        if (!order) continue;
        const nextOrder: CSOrder = {
          ...order,
          mrp: true,
          mrpApprovedBy: actorName,
          mrpApprovalDate: todayIso,
          mrpApprovedAt: ts.usDisplay,
          ...(markMaterialsReady
            ? {
                paperMaterialStatus: 'Available In Stock',
                paperAvailableDate: order.paperAvailableDate || todayIso,
                cartonBoxStatus: 'Ready in warehouse',
                cartonAvailableDate: order.cartonAvailableDate || todayIso,
              }
            : {}),
          timelineEvents: [
            ...(order.timelineEvents || []),
            {
              id: `time-mrp-approve-${Date.now()}-${id}`,
              step: 'MRP Approved',
              timestamp: ts.usDisplay,
              user: actorLabel,
              status: 'completed',
            },
          ],
        };
        await updateCSOrder(nextOrder);
        updated++;
        if (isCSOrderReadyForManufacturing(nextOrder)) {
          transferred++;
        }
      }
      showToast(
        transferred > 0
          ? `Approved MRP for ${updated} order(s) — ${transferred} transferred to Manufacturing (All 4 approvals Done)!`
          : `Approved MRP for ${updated} order(s). Awaiting CS / ArtWork / Plate approval(s) before Manufacturing transfer.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to approve MRP.');
    } finally {
      setIsUpdatingOrders(false);
    }
  };

  const handleMarkOrdersAvailable = async (kind: 'paper' | 'carton', orderIds: string[]) => {
    if (orderIds.length === 0 || isUpdatingOrders) return;
    setIsUpdatingOrders(true);
    const ts = formatAuditTimestamp();
    const actorName = user?.name || 'MRP';
    const actorLabel = `${actorName} (${permissions.roleLabel})`;
    let updated = 0;
    let transferred = 0;
    try {
      for (const id of orderIds) {
        const order = csOrders.find((o) => o.id === id);
        if (!order) continue;
        const willApproveMrp =
          kind === 'paper'
            ? order.cartonBoxStatus === 'Ready in warehouse' || Boolean(order.mrp)
            : order.paperMaterialStatus === 'Available In Stock' || Boolean(order.mrp);

        const mrpFields = willApproveMrp
          ? {
              mrp: true,
              mrpApprovedBy: order.mrpApprovedBy || actorName,
              mrpApprovalDate: order.mrpApprovalDate || todayIso,
              mrpApprovedAt: order.mrpApprovedAt || ts.usDisplay,
            }
          : { mrp: Boolean(order.mrp) };

        const nextOrder: CSOrder =
          kind === 'paper'
            ? {
                ...order,
                paperMaterialStatus: 'Available In Stock',
                paperAvailableDate: todayIso,
                ...mrpFields,
                timelineEvents: [
                  ...(order.timelineEvents || []),
                  {
                    id: `time-paper-avail-${Date.now()}-${id}`,
                    step: willApproveMrp
                      ? 'Paper Available & MRP Approved'
                      : 'Paper Material Marked Available (MRP)',
                    timestamp: ts.usDisplay,
                    user: actorLabel,
                    status: 'completed',
                  },
                ],
              }
            : {
                ...order,
                cartonBoxStatus: 'Ready in warehouse',
                cartonAvailableDate: todayIso,
                ...mrpFields,
                timelineEvents: [
                  ...(order.timelineEvents || []),
                  {
                    id: `time-carton-avail-${Date.now()}-${id}`,
                    step: willApproveMrp
                      ? 'Carton Ready & MRP Approved'
                      : 'Carton Boxes Marked Ready (MRP)',
                    timestamp: ts.usDisplay,
                    user: actorLabel,
                    status: 'completed',
                  },
                ],
              };
        await updateCSOrder(nextOrder);
        updated++;
        if (isCSOrderReadyForManufacturing(nextOrder)) {
          transferred++;
        }
      }
      if (kind === 'paper') setSelectedPaperIds({});
      else setSelectedCartonIds({});
      showToast(
        transferred > 0
          ? `Marked ${updated} order(s) ${kind === 'paper' ? 'Paper Available' : 'Carton Ready'} — ${transferred} transferred to Manufacturing!`
          : `Marked ${updated} order(s) ${kind === 'paper' ? 'Paper Available' : 'Carton Ready'}.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update orders.');
    } finally {
      setIsUpdatingOrders(false);
    }
  };

  const handleConfirmPushDate = async () => {
    if (!pushDateModal || !pushDateValue || isUpdatingOrders) return;
    setIsUpdatingOrders(true);
    const ts = formatAuditTimestamp();
    const actorLabel = `${user?.name || 'MRP'} (${permissions.roleLabel})`;
    let updated = 0;
    try {
      for (const id of pushDateModal.orderIds) {
        const order = csOrders.find((o) => o.id === id);
        if (!order) continue;
        const nextOrder: CSOrder =
          pushDateModal.kind === 'paper'
            ? {
                ...order,
                paperAvailableDate: pushDateValue,
                paperMaterialStatus: order.paperMaterialStatus || 'Ordered Awaiting Delivery',
                timelineEvents: [
                  ...(order.timelineEvents || []),
                  {
                    id: `time-paper-push-${Date.now()}-${id}`,
                    step: `Paper Expected Date pushed to ${formatDateDdMmYyyy(pushDateValue)}`,
                    timestamp: ts.usDisplay,
                    user: actorLabel,
                    status: 'in_progress',
                  },
                ],
              }
            : {
                ...order,
                cartonAvailableDate: pushDateValue,
                cartonBoxStatus: order.cartonBoxStatus || 'Supplier purchase needed',
                timelineEvents: [
                  ...(order.timelineEvents || []),
                  {
                    id: `time-carton-push-${Date.now()}-${id}`,
                    step: `Carton Expected Date pushed to ${formatDateDdMmYyyy(pushDateValue)}`,
                    timestamp: ts.usDisplay,
                    user: actorLabel,
                    status: 'in_progress',
                  },
                ],
              };
        await updateCSOrder(nextOrder);
        updated++;
      }
      if (pushDateModal.kind === 'paper') setSelectedPaperIds({});
      else setSelectedCartonIds({});
      setPushDateModal(null);
      showToast(`Updated expected date to ${formatDateDdMmYyyy(pushDateValue)} for ${updated} order(s).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to push date.');
    } finally {
      setIsUpdatingOrders(false);
    }
  };

  // =========================================================================
  // TAB 2: CURRENT ON-HAND + 3-SHEET UPLOAD HANDLERS
  // =========================================================================

  const filteredOnHand = useMemo(() => {
    const q = onHandSearch.trim().toLowerCase();
    const list = q
      ? mrpMaterials.filter(
          (m) =>
            m.sku.toLowerCase().includes(q) ||
            m.description.toLowerCase().includes(q) ||
            m.type.toLowerCase().includes(q)
        )
      : mrpMaterials;
    return [...list].sort((a, b) => {
      if (a.type !== b.type) return a.type.localeCompare(b.type);
      return a.sku.localeCompare(b.sku);
    });
  }, [mrpMaterials, onHandSearch]);

  const PAGE_SIZE = 100;
  const displayedOnHand = useMemo(() => {
    if (onHandShowAll) return filteredOnHand;
    const start = onHandPage * PAGE_SIZE;
    return filteredOnHand.slice(start, start + PAGE_SIZE);
  }, [filteredOnHand, onHandPage, onHandShowAll]);

  const handleDirectUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0 || isUploadingInventory) return;
    setIsUploadingInventory(true);
    try {
      const sheets = await parseWarehouseExcelFiles(files);
      if (sheets.length === 0) {
        showToast('Could not detect Item Code / Item Name headers in the selected Excel file(s).');
        return;
      }

      const { upserts, touchedWarehouses, unchangedSkipped } = buildMergedMaterialDocs(
        sheets,
        mrpMaterials,
        'replace_warehouse'
      );
      const written = await bulkUpsertMRPMaterials(upserts);

      const ts = formatAuditTimestamp();
      for (const code of touchedWarehouses) {
        const codeSheets = sheets.filter((s) => s.warehouseCode === code);
        const totalItems = codeSheets.reduce((s, sh) => s + sh.rows.length, 0);
        const totalQty = Number(codeSheets.reduce((s, sh) => s + sh.totalQty, 0).toFixed(2));
        const latestDate = codeSheets[codeSheets.length - 1]?.sheetDate || todayIso;
        const fileNames = Array.from(new Set(codeSheets.map((s) => s.fileName))).join(', ');
        await upsertMRPUploadLog({
          id: `WH-${code}-LATEST`,
          warehouseCode: code,
          warehouseName: getWarehouseLabel(code),
          sheetDate: latestDate,
          fileName: fileNames,
          itemCount: totalItems,
          totalQty,
          uploadedBy: user?.name || 'ERP User',
          uploadedAtDisplay: ts.usDisplay,
        });
      }

      const totalRows = sheets.reduce((s, sh) => s + sh.rows.length, 0);
      showToast(
        `Distributed ${totalRows} item(s) across filters & tabs from sheet(s) ${touchedWarehouses.join(
          ', '
        )} (${written} saved${unchangedSkipped > 0 ? `, ${unchangedSkipped} unchanged` : ''}).`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to process warehouse Excel file.');
    } finally {
      setIsUploadingInventory(false);
    }
  };

  const deriveNormalizedPaperSku = (description: string): string => {
    const specs = extractMaterialSpecs(description, '', '11');
    const parts: string[] = [];
    if (specs.gsm) parts.push(`${specs.gsm}G`);
    if (specs.widthCm) parts.push(`${specs.widthCm}W`);
    if (specs.color) parts.push(specs.color.toUpperCase());
    if (specs.quality === 'Recycled') parts.push('REC');
    if (specs.paperSubTypes && specs.paperSubTypes.length > 0) {
      parts.push(specs.paperSubTypes[0].toUpperCase());
    }
    if (parts.length >= 2) return `PAPER-${parts.join('-')}`;
    const cleaned = description
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    return cleaned || `PAPER-${Date.now()}`;
  };

  const handleSaveMaterialModal = async () => {
    if (!materialModal) return;
    const { draft, erpCode, normalizedSku, qtyInput, isTempAllowance, mode } = materialModal;
    const desc = draft.description.trim();
    if (!desc) {
      showToast('Description is required.');
      return;
    }
    if (draft.type !== 'PAPER' && !erpCode.trim()) {
      showToast('ERP Code is required for non-paper materials.');
      return;
    }

    const finalSku =
      erpCode.trim() ||
      (draft.type === 'PAPER'
        ? normalizedSku.trim() || deriveNormalizedPaperSku(desc)
        : '');
    if (!finalSku) {
      showToast('SKU / ERP Code is required.');
      return;
    }

    const total = Math.max(0, Number(Number(qtyInput || 0).toFixed(3)));
    const whCode: WarehouseSheetCode = isTempAllowance
      ? '33'
      : draft.type === 'PAPER'
      ? '11'
      : '12';
    const wh11 = whCode === '11' ? total : 0;
    const wh12 = whCode === '12' ? total : 0;
    const wh33 = whCode === '33' ? total : 0;
    const specs = extractMaterialSpecs(desc, finalSku, whCode);

    const payload: MRPMaterialItem = {
      ...draft,
      id: mode === 'add' ? sanitizeMaterialDocId(finalSku) : draft.id,
      sku: finalSku,
      description: desc,
      onHandWh11: wh11,
      onHandWh12: wh12,
      onHandWh33: wh33,
      onHand: total,
      warehouseCodes: [whCode],
      gsm: specs.gsm ?? draft.gsm,
      widthCm: specs.widthCm ?? draft.widthCm,
      color: specs.color ?? draft.color,
      quality: specs.quality ?? draft.quality,
      paperSubTypes: specs.paperSubTypes ?? draft.paperSubTypes,
      dimensions: specs.dimensions ?? draft.dimensions,
      cartonW: specs.cartonW ?? draft.cartonW,
      cartonL: specs.cartonL ?? draft.cartonL,
      cartonH: specs.cartonH ?? draft.cartonH,
      source: draft.source || 'Manual',
    };
    await upsertMRPMaterial(payload);
    setMaterialModal(null);
    showToast(`Saved ${payload.sku} (${fmtNum(total)} ${payload.unit}).`);
  };

  // =========================================================================
  // TAB 3: PAPER STOCK COMPUTATION
  // =========================================================================
  const paperCatalogMeta = useMemo(() => {
    const papers = mrpMaterials.filter((m) => m.type === 'PAPER');
    const gsms = Array.from(
      new Set(papers.map((p) => p.gsm).filter((g): g is number => typeof g === 'number' && g > 0))
    ).sort((a, b) => a - b);
    const widths = papers.map((p) => p.widthCm).filter((w): w is number => typeof w === 'number' && w > 0);
    const minW = widths.length > 0 ? Math.floor(Math.min(...widths)) : 23;
    const maxW = widths.length > 0 ? Math.ceil(Math.max(...widths)) : 225;
    const extraSubTypes = Array.from(
      new Set(
        papers.flatMap((p) => p.paperSubTypes || []).filter((st) => Boolean(st))
      )
    );
    const subTypes = Array.from(new Set([...PAPER_SUBTYPES, ...extraSubTypes]));
    return { papers, gsms, minW, maxW, subTypes };
  }, [mrpMaterials]);

  const effectiveWidthMin = psWidthRange
    ? Math.max(paperCatalogMeta.minW, Math.min(psWidthRange[0], paperCatalogMeta.maxW))
    : paperCatalogMeta.minW;
  const effectiveWidthMax = psWidthRange
    ? Math.max(effectiveWidthMin, Math.min(psWidthRange[1], paperCatalogMeta.maxW))
    : paperCatalogMeta.maxW;

  useEffect(() => {
    if (!draggingWidthThumb) return;
    const updateFromClientX = (clientX: number) => {
      const track = widthTrackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const span = Math.max(1, paperCatalogMeta.maxW - paperCatalogMeta.minW);
      const val = Math.round(paperCatalogMeta.minW + ratio * span);
      setPsWidthRange((prev) => {
        const curMin = prev ? prev[0] : paperCatalogMeta.minW;
        const curMax = prev ? prev[1] : paperCatalogMeta.maxW;
        if (draggingWidthThumb === 'min') {
          return [Math.min(val, curMax), curMax];
        }
        return [curMin, Math.max(val, curMin)];
      });
    };
    const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
    const onUp = () => setDraggingWidthThumb(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [draggingWidthThumb, paperCatalogMeta.minW, paperCatalogMeta.maxW]);

  const filteredPaperStock = useMemo(() => {
    const q = psSearch.trim().toLowerCase();
    const isWidthFiltered =
      psWidthRange !== null &&
      (effectiveWidthMin > paperCatalogMeta.minW || effectiveWidthMax < paperCatalogMeta.maxW);

    const list = paperCatalogMeta.papers.filter((p) => {
      if (psGsms.length > 0 && (p.gsm === undefined || !psGsms.includes(p.gsm))) return false;
      if (isWidthFiltered) {
        if (p.widthCm === undefined || p.widthCm < effectiveWidthMin || p.widthCm > effectiveWidthMax) {
          return false;
        }
      }
      if (psQuality !== 'All' && (p.quality || 'Virgin') !== psQuality) return false;
      if (psSubTypes.length > 0) {
        const subs = p.paperSubTypes || [];
        const hasMatch = psSubTypes.some(
          (st) =>
            subs.some((s) => s.toLowerCase() === st.toLowerCase()) ||
            p.description.toLowerCase().includes(st.toLowerCase())
        );
        if (!hasMatch) return false;
      }
      if (psColor !== 'all' && (p.color || '').toLowerCase() !== psColor) return false;
      if (q && !p.sku.toLowerCase().includes(q) && !p.description.toLowerCase().includes(q)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (psSortKey === 'sku') cmp = a.sku.localeCompare(b.sku);
      else if (psSortKey === 'description') cmp = a.description.localeCompare(b.description);
      else if (psSortKey === 'gsm') cmp = (a.gsm || 0) - (b.gsm || 0);
      else if (psSortKey === 'widthCm') cmp = (a.widthCm || 0) - (b.widthCm || 0);
      else cmp = (a.onHand || 0) - (b.onHand || 0);
      return psSortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    paperCatalogMeta.papers,
    paperCatalogMeta.minW,
    paperCatalogMeta.maxW,
    psGsms,
    psWidthRange,
    effectiveWidthMin,
    effectiveWidthMax,
    psQuality,
    psSubTypes,
    psColor,
    psSearch,
    psSortKey,
    psSortDir,
  ]);

  const paperStockSummary = useMemo(() => {
    const totalKg = filteredPaperStock.reduce((s, p) => s + (p.onHand || 0), 0);
    const outOfStock = filteredPaperStock.filter((p) => (p.onHand || 0) <= 0).length;
    return {
      skus: filteredPaperStock.length,
      totalKg,
      outOfStock,
    };
  }, [filteredPaperStock]);

  // =========================================================================
  // TAB 4: ALLOCATION REPORT COMPUTATION
  // =========================================================================
  const allocationReport = useMemo(() => {
    const openOrders = csOrders.filter((o) => {
      if (o.isCancelled) return false;
      const pj = planningJobById.get(o.id);
      if (pj && (pj.status === 'Completed' || pj.productionStatus === 'Completed')) return false;
      return true;
    });

    type OrderContrib = {
      orderId: string;
      customer: string;
      qty: number;
      unit: string;
      status: string;
      date?: string;
      isAllocated: boolean;
    };

    const demandByMatId = new Map<string, { totalDemand: number; totalAllocated: number; contribs: OrderContrib[] }>();
    const virtualOrdersByKey = new Map<
      string,
      {
        id: string;
        type: MRPMaterialType;
        sku: string;
        description: string;
        unit: string;
        totalDemand: number;
        totalAllocated: number;
        contribs: OrderContrib[];
      }
    >();

    for (const o of openOrders) {
      const lines = o.bomLines || [];
      const orderIsAllocated = Boolean(
        o.mrp || o.bomStatus === 'Saved' || o.paperMaterialStatus === 'Available In Stock'
      );
      for (const line of lines) {
        const qty = Number(line.qty) || 0;
        if (qty <= 0) continue;
        const matched = resolveBomLineMaterial(line);
        const contrib: OrderContrib = {
          orderId: o.id,
          customer: o.client || o.clientName || 'Client',
          qty,
          unit: line.unit || matched?.unit || 'kg',
          status: o.mrp ? 'MRP Approved' : o.bomStatus || 'Draft',
          date: o.deliveryDate,
          isAllocated: orderIsAllocated,
        };
        if (matched) {
          const prev = demandByMatId.get(matched.id) || { totalDemand: 0, totalAllocated: 0, contribs: [] };
          prev.totalDemand += qty;
          if (orderIsAllocated) prev.totalAllocated += qty;
          prev.contribs.push(contrib);
          demandByMatId.set(matched.id, prev);
        } else {
          const catType: MRPMaterialType =
            line.category === 'Paper'
              ? 'PAPER'
              : line.category === 'Carton'
              ? 'CARTON'
              : line.category === 'Patch'
              ? 'PATCH'
              : line.category === 'Handle'
              ? 'HANDLE'
              : 'OTHER';
          const vKey = `${catType}::${(line.itemCode || line.itemName || 'need').toLowerCase()}`;
          const prev = virtualOrdersByKey.get(vKey) || {
            id: `VIRTUAL-${vKey}`,
            type: catType,
            sku: line.itemCode || 'need',
            description: line.itemName || 'New Material',
            unit: line.unit || (catType === 'PAPER' ? 'kg' : 'pcs'),
            totalDemand: 0,
            totalAllocated: 0,
            contribs: [],
          };
          prev.totalDemand += qty;
          if (orderIsAllocated) prev.totalAllocated += qty;
          prev.contribs.push(contrib);
          virtualOrdersByKey.set(vKey, prev);
        }
      }
    }

    // Incoming open POs mapped by materialId / sku
    const openPOs = mrpPurchaseOrders.filter((p) => p.status === 'Open' || p.status === 'Partial');
    const poQtyByMatId = new Map<string, { qty: number; pos: MRPPurchaseOrder[] }>();
    openPOs.forEach((po) => {
      const rem = Math.max(0, (po.quantity || 0) - (po.receivedQuantity || 0));
      if (rem <= 0) return;
      const mat =
        (po.materialId && materialsById.get(po.materialId)) ||
        (po.sku && materialsBySku.get(po.sku.trim().toLowerCase()));
      if (mat) {
        const prev = poQtyByMatId.get(mat.id) || { qty: 0, pos: [] };
        prev.qty += rem;
        prev.pos.push(po);
        poQtyByMatId.set(mat.id, prev);
      }
    });

    const unseededCount = mrpMaterials.filter(
      (m) => m.snapshotQty === undefined || m.snapshotQty === null
    ).length;

    type AllocRow = {
      id: string;
      type: MRPMaterialType;
      sku: string;
      description: string;
      unit: string;
      snapshot: number;
      taSnapshot: number;
      actual: number;
      allocated: number;
      free: number;
      incomingPo: number;
      demand: number;
      net: number;
      orderCount: number;
      contribs: OrderContrib[];
      pos: MRPPurchaseOrder[];
    };

    const rows: AllocRow[] = [];

    for (const m of mrpMaterials) {
      const dm = demandByMatId.get(m.id);
      const poInfo = poQtyByMatId.get(m.id);
      const demand = Number((dm?.totalDemand || 0).toFixed(1));
      const incomingPo = Number((poInfo?.qty || 0).toFixed(1));
      // Show rows that have snapshot > 0, actual > 0, incoming PO > 0, or demand > 0
      if ((m.snapshotQty || 0) === 0 && (m.onHand || 0) === 0 && demand === 0 && incomingPo === 0) {
        continue;
      }
      const snapshot = m.snapshotQty !== undefined && m.snapshotQty !== null ? m.snapshotQty : m.onHand;
      const taSnapshot =
        m.snapshotTaQty !== undefined && m.snapshotTaQty !== null ? m.snapshotTaQty : m.onHandWh33 || 0;
      const rawAlloc = dm ? dm.totalAllocated : 0;
      const allocated = Number(rawAlloc.toFixed(1));
      const free = Number((snapshot - allocated).toFixed(1));
      const net = Number((snapshot + incomingPo - demand).toFixed(1));

      rows.push({
        id: m.id,
        type: m.type,
        sku: m.sku,
        description: m.description,
        unit: m.unit,
        snapshot,
        taSnapshot,
        actual: m.onHand,
        allocated,
        free,
        incomingPo,
        demand,
        net,
        orderCount: dm?.contribs.length || 0,
        contribs: dm?.contribs || [],
        pos: poInfo?.pos || [],
      });
    }

    for (const v of virtualOrdersByKey.values()) {
      const demand = Number(v.totalDemand.toFixed(1));
      const allocated = Number(v.totalAllocated.toFixed(1));
      const free = Number((-allocated).toFixed(1));
      const net = Number((-demand).toFixed(1));
      rows.push({
        id: v.id,
        type: v.type,
        sku: v.sku,
        description: v.description,
        unit: v.unit,
        snapshot: 0,
        taSnapshot: 0,
        actual: 0,
        allocated,
        free,
        incomingPo: 0,
        demand,
        net,
        orderCount: v.contribs.length,
        contribs: v.contribs,
        pos: [],
      });
    }

    rows.sort((a, b) => a.net - b.net);
    return { rows, unseededCount };
  }, [csOrders, planningJobById, mrpMaterials, mrpPurchaseOrders, materialsById, materialsBySku]);

  const filteredAllocationRows = useMemo(() => {
    const q = allocSearch.trim().toLowerCase();
    return allocationReport.rows.filter((r) => {
      if (allocTypeFilter !== 'ALL' && r.type !== allocTypeFilter) return false;
      if (allocShortageOnly && r.net >= 0) return false;
      if (q && !r.sku.toLowerCase().includes(q) && !r.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allocationReport.rows, allocSearch, allocTypeFilter, allocShortageOnly]);

  // =========================================================================
  // TAB 5: TEMP ALLOWANCE (WAREHOUSE 33) COMPUTATION
  // =========================================================================
  const tempAllowanceData = useMemo(() => {
    const taMaterials = mrpMaterials.filter((m) => (m.onHandWh33 || 0) > 0);
    const taMatIds = new Set(taMaterials.map((m) => m.id));
    const totalTaStock = Number(taMaterials.reduce((s, m) => s + (m.onHandWh33 || 0), 0).toFixed(1));

    type TaOrderRow = {
      order: CSOrder;
      isLocal: boolean;
      isOverride: boolean;
      taLines: Array<{ lineId: string; sku: string; description: string; qty: number; unit: string; wh33OnHand: number }>;
      totalTaQty: number;
      bomStatus: string;
      convStatus: string;
      producedQty: number;
      actualEnd: string;
    };

    const byOrderRows: TaOrderRow[] = [];
    const committedByMatId = new Map<string, { committed: number; localOverrides: number; exportOrders: number }>();

    csOrders
      .filter((o) => !o.isCancelled)
      .forEach((o) => {
        const lines = o.bomLines || [];
        const matchedTaLines: TaOrderRow['taLines'] = [];

        lines.forEach((l) => {
          const mat = resolveBomLineMaterial(l);
          const isTaLine = (mat && taMatIds.has(mat.id)) || (l.notes || '').toLowerCase().includes('ta');
          if (!isTaLine) return;
          const qty = Number(l.qty) || 0;
          matchedTaLines.push({
            lineId: l.id,
            sku: mat?.sku || l.itemCode || 'TA',
            description: mat?.description || l.itemName,
            qty,
            unit: l.unit || mat?.unit || 'kg',
            wh33OnHand: mat?.onHandWh33 || 0,
          });
          if (mat) {
            const prev = committedByMatId.get(mat.id) || { committed: 0, localOverrides: 0, exportOrders: 0 };
            prev.committed += qty;
            if (o.deliveryType !== 'Export') prev.localOverrides += 1;
            else prev.exportOrders += 1;
            committedByMatId.set(mat.id, prev);
          }
        });

        if (matchedTaLines.length === 0) return;

        const isLocal = o.deliveryType !== 'Export';
        const pj = planningJobById.get(o.id);
        const totalTaQty = Number(matchedTaLines.reduce((s, l) => s + l.qty, 0).toFixed(1));
        byOrderRows.push({
          order: o,
          isLocal,
          isOverride: isLocal,
          taLines: matchedTaLines,
          totalTaQty,
          bomStatus: o.mrp ? 'approved' : o.bomStatus?.toLowerCase() || 'draft',
          convStatus: pj?.productionStatus || pj?.status || 'Planned',
          producedQty: pj?.producedQty || 0,
          actualEnd: pj?.convActualEnd || '—',
        });
      });

    const committedBoms = Number(byOrderRows.reduce((s, r) => s + r.totalTaQty, 0).toFixed(1));
    const freeTa = Number((totalTaStock - committedBoms).toFixed(1));
    const localOverrideCount = byOrderRows.filter((r) => r.isLocal).length;

    const byMaterialRows = taMaterials.map((m) => {
      const stats = committedByMatId.get(m.id) || { committed: 0, localOverrides: 0, exportOrders: 0 };
      const committed = Number(stats.committed.toFixed(1));
      return {
        material: m,
        committed,
        freeTa: Number(((m.onHandWh33 || 0) - committed).toFixed(1)),
        localOverrides: stats.localOverrides,
        exportOrders: stats.exportOrders,
      };
    });

    return {
      totalTaStock,
      committedBoms,
      freeTa,
      localOverrideCount,
      byOrderRows,
      byMaterialRows,
    };
  }, [mrpMaterials, csOrders, planningJobById]);

  const filteredTaOrders = useMemo(() => {
    const q = taSearch.trim().toLowerCase();
    return tempAllowanceData.byOrderRows.filter((r) => {
      if (taTypeFilter === 'Local' && !r.isLocal) return false;
      if (taTypeFilter === 'Export' && r.isLocal) return false;
      if (taOverrideOnly && !r.isOverride) return false;
      if (q) {
        const hit =
          r.order.id.toLowerCase().includes(q) ||
          (r.order.client || '').toLowerCase().includes(q) ||
          r.taLines.some(
            (l) => l.sku.toLowerCase().includes(q) || l.description.toLowerCase().includes(q)
          );
        if (!hit) return false;
      }
      return true;
    });
  }, [tempAllowanceData.byOrderRows, taSearch, taTypeFilter, taOverrideOnly]);

  // =========================================================================
  // TAB 6: PIPELINE COMPUTATION (PAPER & CARTON + NEEDS REVIEW)
  // =========================================================================
  const pipelineData = useMemo(() => {
    const openOrders = csOrders.filter((o) => {
      if (o.isCancelled) return false;
      const pj = planningJobById.get(o.id);
      if (pj && (pj.status === 'Completed' || pj.productionStatus === 'Completed')) return false;
      return true;
    });

    const openPOs = mrpPurchaseOrders.filter((p) => p.status === 'Open' || p.status === 'Partial');

    // --- 1. PAPER PIPELINE ---
    type PaperPipeGroup = {
      specKey: string;
      label: string;
      quality: 'Virgin' | 'Recycled';
      color: 'Brown' | 'White';
      gsm: number;
      widthCm: number;
      subTypes: string[];
      requiredKg: number;
      reqCount: number;
      stockKg: number;
      promisedKg: number;
      incomingPos: MRPPurchaseOrder[];
      deltaNow: number;
      finalBalance: number;
    };

    const paperGroupMap = new Map<string, PaperPipeGroup>();
    const ensurePaperGroup = (
      quality: 'Virgin' | 'Recycled',
      colorRaw: string | undefined,
      gsm: number,
      widthCm: number,
      subTypes?: string[]
    ) => {
      const color: 'Brown' | 'White' =
        (colorRaw || '').toLowerCase().includes('brown') ? 'Brown' : 'White';
      const specKey = `${quality}::${color}::${widthCm}::${gsm}`;
      if (!paperGroupMap.has(specKey)) {
        paperGroupMap.set(specKey, {
          specKey,
          label: `${widthCm} cm · ${gsm} gsm`,
          quality,
          color,
          gsm,
          widthCm,
          subTypes: subTypes ? [...subTypes] : [],
          requiredKg: 0,
          reqCount: 0,
          stockKg: 0,
          promisedKg: 0,
          incomingPos: [],
          deltaNow: 0,
          finalBalance: 0,
        });
      } else if (subTypes && subTypes.length > 0) {
        const g = paperGroupMap.get(specKey)!;
        subTypes.forEach((st) => {
          if (!g.subTypes.includes(st)) g.subTypes.push(st);
        });
      }
      return paperGroupMap.get(specKey)!;
    };

    mrpMaterials
      .filter((m) => m.type === 'PAPER' && m.gsm && m.widthCm)
      .forEach((m) => {
        const g = ensurePaperGroup(
          m.quality || 'Virgin',
          m.color,
          m.gsm!,
          m.widthCm!,
          m.paperSubTypes
        );
        g.stockKg += m.onHand || 0;
      });

    openOrders.forEach((o) => {
      const paperBom = (o.bomLines || []).filter((l) => l.category === 'Paper' && l.qty > 0);
      if (paperBom.length > 0) {
        paperBom.forEach((l) => {
          const mat = resolveBomLineMaterial(l);
          const specs = mat
            ? {
                gsm: mat.gsm,
                widthCm: mat.widthCm,
                color: mat.color,
                quality: mat.quality,
                paperSubTypes: mat.paperSubTypes,
              }
            : extractMaterialSpecs(l.itemName, l.itemCode || '', '11');
          const gsm = specs.gsm || Number(o.gmm2) || 0;
          const widthCm = specs.widthCm || Number(o.paperWidth) || 0;
          if (gsm > 0 && widthCm > 0) {
            const g = ensurePaperGroup(
              specs.quality || 'Virgin',
              specs.color || o.paperColor,
              gsm,
              widthCm,
              specs.paperSubTypes
            );
            g.requiredKg += Number(l.qty) || 0;
            g.reqCount += 1;
          }
        });
      } else {
        const gsm = Number(o.gmm2) || 0;
        const widthCm = Number(o.paperWidth) || 0;
        const pj = planningJobById.get(o.id);
        const estKg = pj?.weightKg || 0;
        if (gsm > 0 && widthCm > 0 && estKg > 0) {
          const isRec = (o.paperType || '').toLowerCase().includes('recycled');
          const g = ensurePaperGroup(
            isRec ? 'Recycled' : 'Virgin',
            o.paperColor,
            gsm,
            widthCm
          );
          g.requiredKg += estKg;
          g.reqCount += 1;
        }
      }
    });

    openPOs
      .filter((po) => po.kind === 'Paper')
      .forEach((po) => {
        const rem = Math.max(0, (po.quantity || 0) - (po.receivedQuantity || 0));
        if (rem <= 0) return;
        const gsm = po.gsm || 0;
        const widthCm = po.widthCm || 0;
        if (gsm > 0 && widthCm > 0) {
          const g = ensurePaperGroup(
            po.quality || 'Virgin',
            po.color,
            gsm,
            widthCm,
            po.paperSubType ? [po.paperSubType] : undefined
          );
          g.promisedKg += rem;
          g.incomingPos.push(po);
        }
      });

    const paperGroups = Array.from(paperGroupMap.values()).map((g) => {
      const stockKg = Number(g.stockKg.toFixed(1));
      const requiredKg = Number(g.requiredKg.toFixed(1));
      const promisedKg = Number(g.promisedKg.toFixed(1));
      const deltaNow = Number((stockKg - requiredKg).toFixed(1));
      const finalBalance = Number((stockKg + promisedKg - requiredKg).toFixed(1));
      return { ...g, stockKg, requiredKg, promisedKg, deltaNow, finalBalance };
    });

    // --- 2. CARTON PIPELINE + NEEDS REVIEW ---
    type CartonPipeGroup = {
      dimKey: string;
      requiredPcs: number;
      reqCount: number;
      stockPcs: number;
      promisedPcs: number;
      incomingPos: MRPPurchaseOrder[];
      deltaNow: number;
      finalBalance: number;
    };

    const cartonGroupMap = new Map<string, CartonPipeGroup>();
    const ensureCartonGroup = (dimKey: string) => {
      if (!cartonGroupMap.has(dimKey)) {
        cartonGroupMap.set(dimKey, {
          dimKey,
          requiredPcs: 0,
          reqCount: 0,
          stockPcs: 0,
          promisedPcs: 0,
          incomingPos: [],
          deltaNow: 0,
          finalBalance: 0,
        });
      }
      return cartonGroupMap.get(dimKey)!;
    };

    mrpMaterials
      .filter((m) => m.type === 'CARTON')
      .forEach((m) => {
        const dim = m.dimensions || normalizeCartonDims(m.description).dimensions;
        if (!dim) return;
        const g = ensureCartonGroup(dim);
        g.stockPcs += m.onHand || 0;
      });

    const cartonNeedsReview: Array<{
      source: string;
      ref: string;
      description: string;
      qty: number;
      reason: string;
    }> = [];

    openOrders.forEach((o) => {
      const cartonLines = (o.bomLines || []).filter((l) => l.category === 'Carton');
      if (cartonLines.length > 0) {
        cartonLines.forEach((l) => {
          const mat = resolveBomLineMaterial(l);
          const parsedDim =
            mat?.dimensions ||
            normalizeCartonDims(mat?.description || '').dimensions ||
            normalizeCartonDims(l.itemName || '').dimensions;
          if (parsedDim) {
            const g = ensureCartonGroup(parsedDim);
            g.requiredPcs += Math.max(0, Number(l.qty) || 0);
            g.reqCount += 1;
          } else {
            cartonNeedsReview.push({
              source: 'BOM',
              ref: o.id,
              description: l.itemName || 'Carton unknown dims',
              qty: Number(l.qty) || 0,
              reason: 'Neither linked material nor line description has parseable dimensions',
            });
          }
        });
      } else {
        const pj = planningJobById.get(o.id);
        const reqPcs = pj?.cartonsNeeded || 0;
        const orderDimStr =
          o.cartonDimensionsLinked ||
          o.cartonDimension ||
          (o.cartonWidth && o.cartonLength && o.cartonHeight
            ? `${o.cartonWidth}x${o.cartonLength}x${o.cartonHeight}`
            : '');
        const parsed = normalizeCartonDims(orderDimStr).dimensions;
        if (parsed && reqPcs > 0) {
          const g = ensureCartonGroup(parsed);
          g.requiredPcs += reqPcs;
          g.reqCount += 1;
        }
      }
    });

    openPOs
      .filter((po) => po.kind === 'Carton')
      .forEach((po) => {
        const rem = Math.max(0, (po.quantity || 0) - (po.receivedQuantity || 0));
        if (rem <= 0) return;
        const parsed = normalizeCartonDims(po.dimensions || po.description || '').dimensions;
        if (parsed) {
          const g = ensureCartonGroup(parsed);
          g.promisedPcs += rem;
          g.incomingPos.push(po);
        }
      });

    const cartonGroups = Array.from(cartonGroupMap.values()).map((g) => {
      const stockPcs = Math.round(g.stockPcs);
      const requiredPcs = Math.round(g.requiredPcs);
      const promisedPcs = Math.round(g.promisedPcs);
      const deltaNow = stockPcs - requiredPcs;
      const finalBalance = stockPcs + promisedPcs - requiredPcs;
      return { ...g, stockPcs, requiredPcs, promisedPcs, deltaNow, finalBalance };
    });

    return { paperGroups, cartonGroups, cartonNeedsReview };
  }, [csOrders, planningJobById, mrpMaterials, mrpPurchaseOrders]);

  const filteredPaperPipeline = useMemo(() => {
    const q = pipeSearch.trim().toLowerCase();
    return pipelineData.paperGroups
      .filter((g) => {
        if (pipePosFilter === 'with_pos' && g.incomingPos.length === 0) return false;
        if (pipePosFilter === 'without_pos' && g.incomingPos.length > 0) return false;
        if (pipeGsm !== null && g.gsm !== pipeGsm) return false;
        if (pipeQuality !== 'All' && g.quality !== pipeQuality) return false;
        if (pipeColor !== 'all' && g.color.toLowerCase() !== pipeColor) return false;
        if (pipeSubType && !g.subTypes.some((s) => s.toLowerCase() === pipeSubType.toLowerCase())) return false;
        if (q && !g.label.toLowerCase().includes(q) && !g.color.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.gsm - b.gsm || a.widthCm - b.widthCm);
  }, [pipelineData.paperGroups, pipePosFilter, pipeGsm, pipeQuality, pipeColor, pipeSubType, pipeSearch]);

  const filteredCartonPipeline = useMemo(() => {
    const q = pipeSearch.trim().toLowerCase();
    return pipelineData.cartonGroups
      .filter((g) => {
        if (pipePosFilter === 'with_pos' && g.incomingPos.length === 0) return false;
        if (pipePosFilter === 'without_pos' && g.incomingPos.length > 0) return false;
        if (q && !g.dimKey.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.requiredPcs - a.requiredPcs);
  }, [pipelineData.cartonGroups, pipePosFilter, pipeSearch]);

  const openCreatePoModal = (kind: 'Paper' | 'Carton') => {
    setPoCatalogQuery('');
    setPoDraft({
      id: `PO-${Date.now()}`,
      poNumber: '',
      kind,
      origin: 'Local',
      supplier: '',
      gsm: undefined,
      widthCm: undefined,
      color: '',
      quality: 'Virgin',
      tempAllowance: false,
      dimensions: '',
      quantity: 0,
      unit: kind === 'Carton' ? 'pcs' : 'kg',
      expectedDate: todayIso,
      status: 'Open',
      notes: '',
    });
    setPoModalOpen(true);
  };

  const handleSavePO = async () => {
    if (!poDraft.poNumber.trim()) {
      showToast('PO # is required.');
      return;
    }
    if (!poDraft.quantity || poDraft.quantity <= 0) {
      showToast('Quantity must be greater than 0.');
      return;
    }
    const payload: MRPPurchaseOrder = {
      ...poDraft,
      id: poDraft.id || `PO-${Date.now()}`,
      poNumber: poDraft.poNumber.trim(),
      unit: poDraft.kind === 'Carton' ? 'pcs' : 'kg',
      dimensions:
        poDraft.kind === 'Carton'
          ? normalizeCartonDims(poDraft.dimensions || '').dimensions || poDraft.dimensions?.trim()
          : undefined,
      createdBy: user?.name || 'MRP',
    };
    await createMRPPO(payload);
    setPoModalOpen(false);
    showToast(`Created ${payload.kind} PO ${payload.poNumber}.`);
  };

  // =========================================================================
  // RENDER
  // =========================================================================
  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F5F7FA] text-slate-800 flex flex-col antialiased">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP HEADER BAR */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sticky top-0 z-30">
        <div className="max-w-[1560px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <PackTecLogo size="sm" showText />
            <div className="h-6 w-px bg-slate-200 hidden sm:block" />
            <div>
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                {t('mrp.title', 'MRP Materials Tracking')}
              </h1>
              <p className="text-[11px] text-slate-500 font-medium">
                {activeTab === 'pending'
                  ? t('mrp.subtitle.pending', 'Pending Arrivals')
                  : activeTab === 'onhand'
                  ? t('mrp.subtitle.onhand', 'Daily 3-Warehouse ERP Stock')
                  : activeTab === 'paper_stock'
                  ? t('mrp.subtitle.paper_stock', 'Paper Reels Catalog & Specs')
                  : activeTab === 'allocation'
                  ? t('mrp.subtitle.allocation', 'Snapshot & Demand Allocation')
                  : activeTab === 'temp_allowance'
                  ? t('mrp.subtitle.temp_allowance', 'Warehouse 33 — Temp Allowance (Drawback)')
                  : t('mrp.subtitle.pipeline', 'Supply Pipeline & Purchase Orders')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200 rounded-lg text-xs font-bold cursor-pointer"
              title={t('common.language', 'Language')}
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span>{language === 'ar' ? 'EN' : 'عربي'}</span>
            </button>

            {permissions.canAccessCS && (
              <button
                type="button"
                onClick={onNavigateToCS}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
              >
                <ClipboardList className="w-3.5 h-3.5 text-slate-500" />
                <span>{t('header.csSystem', 'CS Orders')}</span>
              </button>
            )}

            {permissions.canAccessPlanningSystem && (
              <button
                type="button"
                onClick={onNavigateToPlanning}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
              >
                <Layers className="w-3.5 h-3.5 text-slate-500" />
                <span>{t('nav.planningSystem', 'Planning System')}</span>
              </button>
            )}

            {permissions.canAccessWarehouseSystem && onNavigateToWarehouse && (
              <button
                type="button"
                onClick={() => onNavigateToWarehouse()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-lg text-xs font-bold cursor-pointer transition-colors"
              >
                <Warehouse className="w-3.5 h-3.5 text-sky-600" />
                <span>{t('nav.warehouseWms', 'Warehouse (WMS)')}</span>
              </button>
            )}

            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-semibold text-emerald-800">
              <span className="font-mono">{user?.initials || 'IT'}</span>
              <span className="bg-[#2E7D32] text-white text-[10px] px-1.5 py-0.5 rounded font-bold uppercase">
                {permissions.roleLabel}
              </span>
            </div>

            <button
              type="button"
              onClick={signOut}
              title={t('nav.signOut', 'Sign Out')}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT CONTAINER */}
      <main className="flex-1 max-w-[1560px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* 6 SUB-TABS NAVIGATION */}
        <div
          role="tablist"
          aria-label="MRP Materials Sections"
          className="flex items-center gap-6 border-b border-slate-200 overflow-x-auto"
        >
          {(
            [
              { id: 'pending', label: t('mrp.tab.pending', 'Pending Materials') },
              { id: 'onhand', label: t('mrp.tab.onhand', 'Current On-Hand') },
              { id: 'paper_stock', label: t('mrp.tab.paper_stock', 'Paper Stock') },
              { id: 'allocation', label: t('mrp.tab.allocation', 'Allocation Report') },
              { id: 'temp_allowance', label: t('mrp.tab.temp_allowance', 'Temp Allowance'), badge: true },
              { id: 'pipeline', label: t('mrp.tab.pipeline', 'Pipeline') },
            ] as Array<{
              id: 'pending' | 'onhand' | 'paper_stock' | 'allocation' | 'temp_allowance' | 'pipeline';
              label: string;
              badge?: boolean;
            }>
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`pb-3 pt-1 text-xs sm:text-sm font-bold whitespace-nowrap border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'border-[#2E7D32] text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.badge && (
                  <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-700 text-[9px] font-black uppercase">
                    TA
                  </span>
                )}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* =============================================================== */}
        {/* TAB 1: PENDING MATERIALS                                        */}
        {/* =============================================================== */}
        {activeTab === 'pending' && (
          <div className="space-y-5">
            {/* Date Filter Bar */}
            <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="text-slate-500 font-semibold">{t('common.from', 'From')}</span>
                <input
                  type="date"
                  value={pendingFromDate}
                  onChange={(e) => {
                    setPendingFromDate(e.target.value);
                    if (e.target.value) setPendingShowAllDates(false);
                  }}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                />
                <span className="text-slate-500 font-semibold">{t('common.to', 'To')}</span>
                <input
                  type="date"
                  value={pendingToDate}
                  onChange={(e) => {
                    setPendingToDate(e.target.value);
                    if (e.target.value) setPendingShowAllDates(false);
                  }}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pendingShowAllDates}
                  onChange={(e) => setPendingShowAllDates(e.target.checked)}
                  className="w-4 h-4 rounded text-[#2E7D32]"
                />
                <span>{t('mrp.showAllDates', 'Show all (no date filter)')}</span>
              </label>
            </div>

            {/* 4 KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-2xs">
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t('mrp.kpi.pendingPaper', 'PENDING PAPER')}
                  </div>
                  <div className="text-2xl font-black text-blue-600 leading-tight">
                    {formatNumber(pendingData.paperPending.length, 0)}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-2xs">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t('mrp.kpi.pendingCarton', 'PENDING CARTON')}
                  </div>
                  <div className="text-2xl font-black text-amber-500 leading-tight">
                    {formatNumber(pendingData.cartonPending.length, 0)}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-2xs">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t('mrp.kpi.overdue', 'OVERDUE')}
                  </div>
                  <div className="text-2xl font-black text-rose-600 leading-tight">
                    {formatNumber(pendingData.overdueCount, 0)}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3.5 shadow-2xs">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {t('mrp.kpi.dueToday', 'DUE TODAY')}
                  </div>
                  <div className="text-2xl font-black text-emerald-600 leading-tight">
                    {formatNumber(pendingData.dueTodayCount, 0)}
                  </div>
                </div>
              </div>
            </div>

            {/* Pending MRP Approval Queue -> Manufacturing Transfer Gate */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#2E7D32]" />
                  <h2 className="text-sm font-extrabold text-slate-900">
                    {t('mrp.queueTitle', 'MRP Approvals Queue (Transfers to Manufacturing when CS + ArtWork + Plate + MRP are Done)')}
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                  {formatNumber(pendingData.mrpApprovalPending.length, 0)} {t('common.pending', 'Pending')}
                </span>
              </div>

              {pendingData.mrpApprovalPending.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center text-xs text-slate-500">
                  {t('mrp.allApprovedNotice', 'All active orders already have MRP approved.')}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="py-2.5 px-4">JOB ORDER</th>
                          <th className="py-2.5 px-3">CLIENT</th>
                          <th className="py-2.5 px-3">BAG DESCRIPTION</th>
                          <th className="py-2.5 px-3 text-center">CS</th>
                          <th className="py-2.5 px-3 text-center">ARTWORK</th>
                          <th className="py-2.5 px-3 text-center">PLATE</th>
                          <th className="py-2.5 px-3 text-center">MATERIALS</th>
                          <th className="py-2.5 px-4 text-right">MRP ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {pendingData.mrpApprovalPending.slice(0, 25).map((o) => {
                          const csOk = isCSOrderCsApproved(o);
                          const artOk = isCSOrderArtworkApproved(o);
                          const plateOk = isCSOrderPlateApproved(o);
                          const paperOk = o.paperMaterialStatus === 'Available In Stock';
                          const cartonOk = o.cartonBoxStatus === 'Ready in warehouse';
                          const willTransfer = csOk && artOk && plateOk;
                          return (
                            <tr key={`mrp-q-${o.id}`} className="hover:bg-emerald-50/35 transition-colors">
                              <td className="py-2.5 px-4 font-mono font-bold text-[#2E7D32] whitespace-nowrap">
                                {o.id}
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-800 max-w-[180px] truncate">
                                {o.client || o.clientName}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600 max-w-[240px] truncate font-mono text-[11px]">
                                {o.bagDescription}
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${csOk ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-50 text-rose-600'}`}>
                                  {csOk ? '✓ Done' : '✕ Pending'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${artOk ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-50 text-rose-600'}`}>
                                  {artOk ? '✓ Done' : '✕ Pending'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${plateOk ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-50 text-rose-600'}`}>
                                  {plateOk ? '✓ Done' : '✕ Pending'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap text-[10px] font-semibold">
                                <span className={paperOk ? 'text-emerald-700' : 'text-amber-700'}>
                                  Paper {paperOk ? '✓' : 'Pending'}
                                </span>
                                {' · '}
                                <span className={cartonOk ? 'text-emerald-700' : 'text-amber-700'}>
                                  Carton {cartonOk ? '✓' : 'Pending'}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onOpenOrderInCS(o.id)}
                                    title="Open order in CS Orders"
                                    className="p-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-600 cursor-pointer"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isUpdatingOrders}
                                    onClick={() => handleApproveMrpOrders([o.id], true)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2E7D32] hover:bg-[#256828] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>{willTransfer ? 'Approve MRP → Mfg' : 'Approve MRP'}</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Paper Materials Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-blue-600" />
                  <h2 className="text-sm font-extrabold text-slate-900">Paper Materials</h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">
                  {pendingData.paperPending.length} pending
                </span>
              </div>

              {pendingData.paperGroups.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  All active orders have Paper materials available.
                </div>
              ) : (
                pendingData.paperGroups.map((group) => {
                  const groupIds = group.items.map((o) => o.id);
                  const selectedInGroup = groupIds.filter((id) => selectedPaperIds[id]);
                  const allGroupSelected =
                    groupIds.length > 0 && selectedInGroup.length === groupIds.length;
                  const targetIds = selectedInGroup.length > 0 ? selectedInGroup : groupIds;

                  return (
                    <div
                      key={`paper-${group.dateKey}`}
                      className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs"
                    >
                      <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                          <Calendar className="w-4 h-4 text-amber-500" />
                          <span>Expected: {formatDateDdMmYyyy(group.dateKey)}</span>
                          {group.isOverdue && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-600 border border-rose-200 text-[10px] font-bold">
                              Overdue
                            </span>
                          )}
                          {group.isToday && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              ✓ Today
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const next = { ...selectedPaperIds };
                              groupIds.forEach((id) => {
                                next[id] = !allGroupSelected;
                              });
                              setSelectedPaperIds(next);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              readOnly
                              checked={allGroupSelected}
                              className="w-3.5 h-3.5 rounded pointer-events-none"
                            />
                            <span>Select All ({groupIds.length})</span>
                          </button>

                          <button
                            type="button"
                            disabled={isUpdatingOrders}
                            onClick={() => handleMarkOrdersAvailable('paper', targetIds)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#1B7A43] hover:bg-[#156235] text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              Mark Available
                              {selectedInGroup.length > 0 ? ` (${selectedInGroup.length})` : ''}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isUpdatingOrders}
                            onClick={() => {
                              setPushDateValue(group.dateKey !== 'No Date' ? group.dateKey : todayIso);
                              setPushDateModal({
                                kind: 'paper',
                                orderIds: targetIds,
                                currentDate: group.dateKey,
                              });
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#B45309] hover:bg-[#92400E] text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            <span>Push Date</span>
                          </button>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              <th className="py-2.5 px-4 w-10"></th>
                              <th className="py-2.5 px-3">JOB ORDER</th>
                              <th className="py-2.5 px-3">CLIENT</th>
                              <th className="py-2.5 px-3">BAG DESCRIPTION</th>
                              <th className="py-2.5 px-3">PAPER SPECS</th>
                              <th className="py-2.5 px-4 text-right">ACTIONS</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {group.items.map((o) => {
                              const checked = Boolean(selectedPaperIds[o.id]);
                              const specText =
                                o.paperMaterialSpecs ||
                                `${o.paperColor || ''} ${o.paperType || ''} ${o.gmm2 ? `${o.gmm2}gsm` : ''} ${
                                  o.paperWidth ? `${o.paperWidth}cm` : ''
                                }`.trim() ||
                                o.paperMaterialStatus ||
                                'Pending specification';

                              return (
                                <tr
                                  key={o.id}
                                  className={`hover:bg-emerald-50/40 transition-colors ${
                                    checked ? 'bg-emerald-50/60' : ''
                                  }`}
                                >
                                  <td className="py-3 px-4">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) =>
                                        setSelectedPaperIds((prev) => ({
                                          ...prev,
                                          [o.id]: e.target.checked,
                                        }))
                                      }
                                      className="w-4 h-4 rounded text-[#2E7D32]"
                                    />
                                  </td>
                                  <td className="py-3 px-3 font-mono font-bold text-[#2E7D32] whitespace-nowrap">
                                    {o.id}
                                  </td>
                                  <td className="py-3 px-3 text-slate-800 font-medium max-w-[200px]">
                                    {o.client || o.clientName}
                                  </td>
                                  <td className="py-3 px-3 text-slate-600 max-w-[260px]">
                                    {o.bagDescription}
                                  </td>
                                  <td className="py-3 px-3 text-slate-700 font-medium max-w-[300px]">
                                    {specText}
                                  </td>
                                  <td className="py-3 px-4">
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => onOpenOrderInCS(o.id)}
                                        title="Open order in CS Orders"
                                        className="p-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-600 cursor-pointer"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isUpdatingOrders}
                                        onClick={() => handleMarkOrdersAvailable('paper', [o.id])}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold cursor-pointer"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Available</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPushDateValue(
                                            o.paperAvailableDate || o.deliveryDate || todayIso
                                          );
                                          setPushDateModal({
                                            kind: 'paper',
                                            orderIds: [o.id],
                                            currentDate: o.paperAvailableDate || o.deliveryDate || '',
                                          });
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold cursor-pointer"
                                      >
                                        <Calendar className="w-3.5 h-3.5" />
                                        <span>Push Date</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Carton Materials Section */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-500" />
                  <h2 className="text-sm font-extrabold text-slate-900">Carton Materials</h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">
                  {pendingData.cartonPending.length} pending
                </span>
              </div>

              {pendingData.cartonGroups.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  All active orders have Carton boxes ready in warehouse.
                </div>
              ) : (
                pendingData.cartonGroups.map((group) => {
                  const groupIds = group.items.map((o) => o.id);
                  const selectedInGroup = groupIds.filter((id) => selectedCartonIds[id]);
                  const allGroupSelected =
                    groupIds.length > 0 && selectedInGroup.length === groupIds.length;
                  const targetIds = selectedInGroup.length > 0 ? selectedInGroup : groupIds;

                  return (
                    <div
                      key={`carton-${group.dateKey}`}
                      className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs"
                    >
                      <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                          <Calendar className="w-4 h-4 text-amber-500" />
                          <span>Expected: {formatDateDdMmYyyy(group.dateKey)}</span>
                          {group.isOverdue && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-600 border border-rose-200 text-[10px] font-bold">
                              Overdue
                            </span>
                          )}
                          {group.isToday && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              ✓ Today
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const next = { ...selectedCartonIds };
                              groupIds.forEach((id) => {
                                next[id] = !allGroupSelected;
                              });
                              setSelectedCartonIds(next);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              readOnly
                              checked={allGroupSelected}
                              className="w-3.5 h-3.5 rounded pointer-events-none"
                            />
                            <span>Select All ({groupIds.length})</span>
                          </button>

                          <button
                            type="button"
                            disabled={isUpdatingOrders}
                            onClick={() => handleMarkOrdersAvailable('carton', targetIds)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#1B7A43] hover:bg-[#156235] text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              Mark Available
                              {selectedInGroup.length > 0 ? ` (${selectedInGroup.length})` : ''}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isUpdatingOrders}
                            onClick={() => {
                              setPushDateValue(group.dateKey !== 'No Date' ? group.dateKey : todayIso);
                              setPushDateModal({
                                kind: 'carton',
                                orderIds: targetIds,
                                currentDate: group.dateKey,
                              });
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#B45309] hover:bg-[#92400E] text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            <span>Push Date</span>
                          </button>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              <th className="py-2.5 px-4 w-10"></th>
                              <th className="py-2.5 px-3">JOB ORDER</th>
                              <th className="py-2.5 px-3">CLIENT</th>
                              <th className="py-2.5 px-3">BAG DESCRIPTION</th>
                              <th className="py-2.5 px-3">CARTON SPECS</th>
                              <th className="py-2.5 px-4 text-right">ACTIONS</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {group.items.map((o) => {
                              const checked = Boolean(selectedCartonIds[o.id]);
                              const dim =
                                o.cartonDimensionsLinked ||
                                o.cartonDimension ||
                                (o.cartonWidth && o.cartonLength && o.cartonHeight
                                  ? `${o.cartonWidth}x${o.cartonLength}x${o.cartonHeight} cm`
                                  : 'Carton pending');

                              return (
                                <tr
                                  key={o.id}
                                  className={`hover:bg-amber-50/40 transition-colors ${
                                    checked ? 'bg-amber-50/60' : ''
                                  }`}
                                >
                                  <td className="py-3 px-4">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) =>
                                        setSelectedCartonIds((prev) => ({
                                          ...prev,
                                          [o.id]: e.target.checked,
                                        }))
                                      }
                                      className="w-4 h-4 rounded text-[#2E7D32]"
                                    />
                                  </td>
                                  <td className="py-3 px-3 font-mono font-bold text-[#2E7D32] whitespace-nowrap">
                                    {o.id}
                                  </td>
                                  <td className="py-3 px-3 text-slate-800 font-medium max-w-[200px]">
                                    {o.client || o.clientName}
                                  </td>
                                  <td className="py-3 px-3 text-slate-600 max-w-[260px]">
                                    {o.bagDescription}
                                  </td>
                                  <td className="py-3 px-3 text-slate-700 font-medium max-w-[300px]">
                                    <div>{dim}</div>
                                    {o.cartonComment && (
                                      <div className="text-[11px] text-slate-500">{o.cartonComment}</div>
                                    )}
                                  </td>
                                  <td className="py-3 px-4">
                                    <div className="flex items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => onOpenOrderInCS(o.id)}
                                        title="Open order in CS Orders"
                                        className="p-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-600 cursor-pointer"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isUpdatingOrders}
                                        onClick={() => handleMarkOrdersAvailable('carton', [o.id])}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold cursor-pointer"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Available</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPushDateValue(
                                            o.cartonAvailableDate || o.deliveryDate || todayIso
                                          );
                                          setPushDateModal({
                                            kind: 'carton',
                                            orderIds: [o.id],
                                            currentDate: o.cartonAvailableDate || o.deliveryDate || '',
                                          });
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold cursor-pointer"
                                      >
                                        <Calendar className="w-3.5 h-3.5" />
                                        <span>Push Date</span>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 2: CURRENT ON-HAND                                          */}
        {/* =============================================================== */}
        {activeTab === 'onhand' && (
          <div className="space-y-4">
            {/* Toolbar + 3-Sheet Sync Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-extrabold text-slate-900">Current On-Hand</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
                  {fmtNum(filteredOnHand.length, 0)} SKUs
                </span>
              </div>

              <div className="relative flex-1 max-w-md min-w-[240px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={onHandSearch}
                  onChange={(e) => {
                    setOnHandSearch(e.target.value);
                    setOnHandPage(0);
                  }}
                  placeholder="Search description / ERP / SKU..."
                  className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#2E7D32]"
                />
              </div>

              <div className="flex items-center gap-2">
                {canEditStock && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      multiple
                      onChange={handleDirectUploadFiles}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={isUploadingInventory}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 cursor-pointer shadow-2xs disabled:opacity-60"
                    >
                      <FolderUp className="w-4 h-4 text-amber-500" />
                      <span>{isUploadingInventory ? 'Uploading...' : 'Upload Inventory'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setMaterialModal({
                          mode: 'add',
                          draft: {
                            id: '',
                            sku: '',
                            description: '',
                            type: 'PAPER',
                            unit: 'kg',
                            onHand: 0,
                            onHandWh11: 0,
                            onHandWh12: 0,
                            onHandWh33: 0,
                            source: 'Manual',
                          },
                          erpCode: '',
                          normalizedSku: '',
                          qtyInput: '0',
                          isTempAllowance: false,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Material</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">TYPE</th>
                      <th className="py-3 px-4">SKU / ERP</th>
                      <th className="py-3 px-4">DESCRIPTION</th>
                      <th className="py-3 px-4">UNIT</th>
                      <th className="py-3 px-4 text-right">ON HAND</th>
                      {canEditStock && <th className="py-3 px-4 text-right">ACTIONS</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedOnHand.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500">
                          No materials found. Click <strong>Upload Inventory</strong> to upload your 3 daily warehouse Excel sheets (11, 12, 33).
                        </td>
                      </tr>
                    ) : (
                      displayedOnHand.map((m) => (
                        <tr key={m.id} className="hover:bg-emerald-50/40 transition-colors">
                          <td className="py-3 px-4 font-bold text-slate-500 uppercase whitespace-nowrap">
                            {m.type}
                          </td>
                          <td className="py-3 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {m.sku}
                          </td>
                          <td className="py-3 px-4 text-slate-800 font-medium">{m.description}</td>
                          <td className="py-3 px-4 text-slate-600">{m.unit}</td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                            <div>{fmtNum(m.onHand, 1)}</div>
                            {(m.onHandWh33 || 0) > 0 && (
                              <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-sans font-bold">
                                WH33 TA: {fmtNum(m.onHandWh33, 1)}
                              </span>
                            )}
                          </td>
                          {canEditStock && (
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMaterialModal({
                                      mode: 'edit',
                                      draft: { ...m },
                                      erpCode: m.sku,
                                      normalizedSku: m.type === 'PAPER' && !/^\d+$/.test(m.sku) ? m.sku : '',
                                      qtyInput: String(m.onHand ?? 0),
                                      isTempAllowance:
                                        (m.onHandWh33 || 0) > 0 &&
                                        (m.onHandWh11 || 0) === 0 &&
                                        (m.onHandWh12 || 0) === 0,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    deleteMRPMaterial(m.id);
                                    showToast(`Deleted ${m.sku}.`);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {filteredOnHand.length > PAGE_SIZE && (
                <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600">
                    Showing{' '}
                    <strong>
                      {onHandShowAll ? filteredOnHand.length : `${onHandPage * PAGE_SIZE + 1}–${Math.min((onHandPage + 1) * PAGE_SIZE, filteredOnHand.length)}`}
                    </strong>{' '}
                    of <strong>{filteredOnHand.length}</strong> materials
                  </span>
                  <div className="flex items-center gap-2">
                    {!onHandShowAll && (
                      <>
                        <button
                          type="button"
                          disabled={onHandPage === 0}
                          onClick={() => setOnHandPage((p) => Math.max(0, p - 1))}
                          className="px-3 py-1 rounded-lg bg-white border border-slate-200 font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Prev
                        </button>
                        <button
                          type="button"
                          disabled={(onHandPage + 1) * PAGE_SIZE >= filteredOnHand.length}
                          onClick={() => setOnHandPage((p) => p + 1)}
                          className="px-3 py-1 rounded-lg bg-white border border-slate-200 font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setOnHandShowAll((v) => !v)}
                      className="px-3 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-[#2E7D32] cursor-pointer"
                    >
                      {onHandShowAll ? 'Paginate (100/page)' : 'Show all'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 3: PAPER STOCK                                              */}
        {/* =============================================================== */}
        {activeTab === 'paper_stock' && (
          <div className="space-y-4">
            {/* Multi-Filter Panel */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden divide-y divide-slate-100">
              {/* Top Bar */}
              <div className="px-5 py-3 flex items-center justify-between bg-slate-50/40">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#2E7D32]" />
                  <span>FILTERS</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPsGsms([]);
                    setPsWidthRange(null);
                    setPsQuality('All');
                    setPsSubTypes([]);
                    setPsColor('all');
                    setPsSearch('');
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Clear all</span>
                </button>
              </div>

              {/* Row 1: GSM Chips */}
              <div className="px-5 py-3 flex items-center gap-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 w-16 shrink-0">
                  GSM
                </span>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 flex-1">
                  {paperCatalogMeta.gsms.length === 0 ? (
                    <span className="text-xs text-slate-400">No GSM specs found yet</span>
                  ) : (
                    paperCatalogMeta.gsms.map((g) => {
                      const active = psGsms.includes(g);
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() =>
                            setPsGsms((cur) =>
                              cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg border text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                            active
                              ? 'bg-emerald-50 border-[#2E7D32] text-[#2E7D32]'
                              : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Row 2: WIDTH Dual-Thumb Range Slider */}
              <div className="px-5 py-3 flex items-center gap-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 w-16 shrink-0">
                  WIDTH
                </span>
                <div className="flex-1 flex items-center gap-3">
                  <input
                    type="number"
                    min={paperCatalogMeta.minW}
                    max={effectiveWidthMax}
                    value={effectiveWidthMin}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      if (!Number.isFinite(raw)) return;
                      const clamped = Math.max(
                        paperCatalogMeta.minW,
                        Math.min(raw, effectiveWidthMax)
                      );
                      setPsWidthRange([clamped, effectiveWidthMax]);
                    }}
                    className="w-16 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-extrabold text-slate-800 text-center focus:outline-none focus:border-[#2E7D32]"
                  />

                  {/* Dual-handle continuous slider track */}
                  {(() => {
                    const span = Math.max(1, paperCatalogMeta.maxW - paperCatalogMeta.minW);
                    const leftPct = Math.max(
                      0,
                      Math.min(100, ((effectiveWidthMin - paperCatalogMeta.minW) / span) * 100)
                    );
                    const rightPct = Math.max(
                      leftPct,
                      Math.min(100, ((effectiveWidthMax - paperCatalogMeta.minW) / span) * 100)
                    );
                    return (
                      <div
                        ref={widthTrackRef}
                        onPointerDown={(e) => {
                          const track = widthTrackRef.current;
                          if (!track) return;
                          const rect = track.getBoundingClientRect();
                          const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                          const clickedVal = Math.round(paperCatalogMeta.minW + ratio * span);
                          const distToMin = Math.abs(clickedVal - effectiveWidthMin);
                          const distToMax = Math.abs(clickedVal - effectiveWidthMax);
                          if (distToMin <= distToMax) {
                            const nextMin = Math.min(clickedVal, effectiveWidthMax);
                            setPsWidthRange([nextMin, effectiveWidthMax]);
                            setDraggingWidthThumb('min');
                          } else {
                            const nextMax = Math.max(clickedVal, effectiveWidthMin);
                            setPsWidthRange([effectiveWidthMin, nextMax]);
                            setDraggingWidthThumb('max');
                          }
                        }}
                        className="relative flex-1 h-6 flex items-center cursor-pointer select-none touch-none"
                      >
                        <div className="w-full h-1.5 rounded-full bg-slate-200 relative">
                          <div
                            className="absolute top-0 bottom-0 rounded-full bg-[#389e3c]"
                            style={{ left: `${leftPct}%`, width: `${rightPct - leftPct}%` }}
                          />
                        </div>
                        <button
                          type="button"
                          aria-label="Minimum width cm"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setDraggingWidthThumb('min');
                          }}
                          style={{ left: `${leftPct}%` }}
                          className="absolute -translate-x-1/2 w-4 h-4 rounded-full bg-white border-2 border-[#389e3c] shadow-sm hover:scale-110 transition-transform cursor-grab active:cursor-grabbing"
                        />
                        <button
                          type="button"
                          aria-label="Maximum width cm"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setDraggingWidthThumb('max');
                          }}
                          style={{ left: `${rightPct}%` }}
                          className="absolute -translate-x-1/2 w-4 h-4 rounded-full bg-white border-2 border-[#389e3c] shadow-sm hover:scale-110 transition-transform cursor-grab active:cursor-grabbing"
                        />
                      </div>
                    );
                  })()}

                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min={effectiveWidthMin}
                      max={paperCatalogMeta.maxW}
                      value={effectiveWidthMax}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        if (!Number.isFinite(raw)) return;
                        const clamped = Math.min(
                          paperCatalogMeta.maxW,
                          Math.max(raw, effectiveWidthMin)
                        );
                        setPsWidthRange([effectiveWidthMin, clamped]);
                      }}
                      className="w-16 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-extrabold text-slate-800 text-center focus:outline-none focus:border-[#2E7D32]"
                    />
                    <span className="text-xs font-semibold text-slate-400">cm</span>
                  </div>
                </div>
              </div>

              {/* Row 3: QUALITY | TYPE | COLOR */}
              <div className="px-5 py-3 flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 w-16 shrink-0">
                    QUALITY
                  </span>
                  <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-white divide-x divide-slate-200">
                    {(['All', 'Virgin', 'Recycled'] as const).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setPsQuality(q)}
                        className={`px-3 py-1 text-xs font-bold cursor-pointer transition-colors ${
                          psQuality === q
                            ? 'bg-[#389e3c] text-white'
                            : 'bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="h-5 w-px bg-slate-200 hidden sm:block" />

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1.5">
                    TYPE
                  </span>
                  {paperCatalogMeta.subTypes.map((st) => {
                    const active = psSubTypes.includes(st);
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() =>
                          setPsSubTypes((cur) =>
                            cur.includes(st) ? cur.filter((x) => x !== st) : [...cur, st]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-emerald-50 border-[#2E7D32] text-[#2E7D32]'
                            : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>

                <div className="h-5 w-px bg-slate-200 hidden sm:block" />

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                    COLOR
                  </span>
                  <button
                    type="button"
                    onClick={() => setPsColor((c) => (c === 'brown' ? 'all' : 'brown'))}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      psColor === 'brown'
                        ? 'bg-amber-50 border-amber-700 text-amber-950'
                        : 'bg-white border-amber-700/40 text-amber-950 hover:bg-amber-50/40'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-800 inline-block" />
                    <span>brown</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPsColor((c) => (c === 'white' ? 'all' : 'white'))}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      psColor === 'white'
                        ? 'bg-slate-100 border-slate-500 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full border border-slate-300 bg-white inline-block" />
                    <span>white</span>
                  </button>
                </div>
              </div>

              {/* Row 4: Search Bar */}
              <div className="px-5 py-2.5 flex items-center gap-2.5 bg-white">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={psSearch}
                  onChange={(e) => setPsSearch(e.target.value)}
                  placeholder="Search description or ERP code..."
                  className="w-full py-1 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Summary Pills */}
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <div className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-800">
                {fmtNum(paperStockSummary.skus, 0)} <span className="font-normal text-slate-500">SKUs</span>
              </div>
              <div className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-800">
                {fmtNum(paperStockSummary.totalKg, 0)}{' '}
                <span className="font-normal text-slate-500">kg on hand</span>
              </div>
              <div className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl font-bold text-rose-600">
                {fmtNum(paperStockSummary.outOfStock, 0)}{' '}
                <span className="font-normal text-slate-500">out of stock</span>
              </div>
            </div>

            {/* Paper Stock Table */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {(
                        [
                          { k: 'sku', label: 'ERP CODE', right: false },
                          { k: 'description', label: 'DESCRIPTION', right: false },
                          { k: 'gsm', label: 'GSM', right: true },
                          { k: 'widthCm', label: 'WIDTH (CM)', right: true },
                        ] as const
                      ).map((col) => (
                        <th
                          key={col.k}
                          onClick={() => {
                            if (psSortKey === col.k) setPsSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                            else {
                              setPsSortKey(col.k);
                              setPsSortDir('asc');
                            }
                          }}
                          className={`py-3 px-4 cursor-pointer select-none hover:text-slate-800 ${
                            col.right ? 'text-right' : ''
                          }`}
                        >
                          <span className="inline-flex items-center gap-1">
                            {col.label}
                            {psSortKey === col.k &&
                              (psSortDir === 'asc' ? (
                                <ArrowUp className="w-3 h-3" />
                              ) : (
                                <ArrowDown className="w-3 h-3" />
                              ))}
                          </span>
                        </th>
                      ))}
                      <th className="py-3 px-4">TYPE</th>
                      <th className="py-3 px-4">COLOR</th>
                      <th className="py-3 px-4">VIRGIN/RECYCLED</th>
                      <th
                        onClick={() => {
                          if (psSortKey === 'onHand') setPsSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                          else {
                            setPsSortKey('onHand');
                            setPsSortDir('desc');
                          }
                        }}
                        className="py-3 px-4 text-right cursor-pointer select-none hover:text-slate-800"
                      >
                        <span className="inline-flex items-center gap-1">
                          ON HAND (KG)
                          {psSortKey === 'onHand' &&
                            (psSortDir === 'asc' ? (
                              <ArrowUp className="w-3 h-3" />
                            ) : (
                              <ArrowDown className="w-3 h-3" />
                            ))}
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPaperStock.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-500">
                          No paper stock items match the selected filters.
                        </td>
                      </tr>
                    ) : (
                      filteredPaperStock.map((p) => {
                        const isZero = (p.onHand || 0) <= 0;
                        return (
                          <tr
                            key={p.id}
                            className={
                              isZero ? 'bg-rose-50/70 hover:bg-rose-100/60' : 'hover:bg-slate-50'
                            }
                          >
                            <td className="py-3 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                              {p.sku}
                            </td>
                            <td className="py-3 px-4 text-slate-800 font-medium">{p.description}</td>
                            <td className="py-3 px-4 text-right font-bold text-slate-800">
                              {p.gsm ?? '—'}
                            </td>
                            <td className="py-3 px-4 text-right font-semibold text-slate-700">
                              {p.widthCm ?? '—'}
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              {p.paperSubTypes?.join(', ') || '—'}
                            </td>
                            <td className="py-3 px-4 uppercase font-bold text-slate-700 text-[11px]">
                              {p.color || '—'}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  p.quality === 'Recycled'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                {p.quality || 'Virgin'}
                              </span>
                            </td>
                            <td
                              className={`py-3 px-4 text-right font-mono font-extrabold ${
                                isZero ? 'text-rose-600' : 'text-slate-900'
                              }`}
                            >
                              {fmtNum(p.onHand, 0)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 4: ALLOCATION REPORT                                        */}
        {/* =============================================================== */}
        {activeTab === 'allocation' && (
          <div className="space-y-4">
            {/* Controls Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <input
                  type="text"
                  value={allocSearch}
                  onChange={(e) => setAllocSearch(e.target.value)}
                  placeholder="Search SKU/desc..."
                  className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs w-60 focus:outline-none focus:border-[#2E7D32]"
                />

                <select
                  value={allocTypeFilter}
                  onChange={(e) => setAllocTypeFilter(e.target.value as 'ALL' | MRPMaterialType)}
                  className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold"
                >
                  <option value="ALL">All types</option>
                  {MATERIAL_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>

                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allocShortageOnly}
                    onChange={(e) => setAllocShortageOnly(e.target.checked)}
                    className="w-4 h-4 rounded text-[#2E7D32]"
                  />
                  <span>Shortage only</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportToCsv(
                      `mrp-allocations-${todayIso}.csv`,
                      filteredAllocationRows.map((r) => ({
                        Type: r.type,
                        SKU: r.sku,
                        Description: r.description,
                        Unit: r.unit,
                        Snapshot: r.snapshot,
                        Actual: r.actual,
                        Allocated: r.allocated,
                        Free: r.free,
                        IncomingPO: r.incomingPo,
                        Demand: r.demand,
                        Net: r.net,
                        Orders: r.orderCount,
                      }))
                    );
                    showToast('Exported Allocation Report CSV.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-slate-600" />
                  <span>Export Allocations</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPoListModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 cursor-pointer"
                >
                  <ClipboardList className="w-3.5 h-3.5 text-amber-600" />
                  <span>PO List ({mrpPurchaseOrders.length})</span>
                </button>

                <button
                  type="button"
                  disabled={isSeedingSnapshots || mrpMaterials.length === 0}
                  onClick={async () => {
                    setIsSeedingSnapshots(true);
                    try {
                      const mode = allocationReport.unseededCount > 0 ? 'missing' : 'all';
                      const count = await initMRPSnapshots(mode);
                      showToast(
                        `Initialized stock snapshots for ${count} material(s).`
                      );
                    } finally {
                      setIsSeedingSnapshots(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-amber-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 cursor-pointer disabled:opacity-50"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  <span>Init Snapshots</span>
                </button>
              </div>
            </div>

            {/* Unseeded Snapshots Banner */}
            {allocationReport.unseededCount > 0 && (
              <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    <strong>{allocationReport.unseededCount} material(s)</strong> have no snapshot yet — calculations use Actual On Hand. Click{' '}
                    <button
                      type="button"
                      onClick={async () => {
                        setIsSeedingSnapshots(true);
                        try {
                          const count = await initMRPSnapshots('missing');
                          showToast(`Seeded snapshots for ${count} material(s).`);
                        } finally {
                          setIsSeedingSnapshots(false);
                        }
                      }}
                      className="font-extrabold underline cursor-pointer"
                    >
                      ⚡ Init Snapshots
                    </button>{' '}
                    to seed.
                  </span>
                </div>
              </div>
            )}

            {/* Allocation Report Table */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">TYPE</th>
                      <th className="py-3 px-3">SKU / ERP</th>
                      <th className="py-3 px-3">DESCRIPTION</th>
                      <th className="py-3 px-3 text-right">SNAPSHOT</th>
                      <th className="py-3 px-3 text-right">ACTUAL</th>
                      <th className="py-3 px-3 text-right">ALLOCATED</th>
                      <th className="py-3 px-3 text-right">FREE</th>
                      <th className="py-3 px-3 text-right">INCOMING PO</th>
                      <th className="py-3 px-3 text-right">DEMAND</th>
                      <th className="py-3 px-3 text-right">WMS AVAIL</th>
                      <th className="py-3 px-3 text-right">NET</th>
                      <th className="py-3 px-3 text-right"># ORDERS</th>
                      <th className="py-3 px-4 text-right">WMS / PR ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAllocationRows.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="py-10 text-center text-slate-500">
                          No allocation records match your filters.
                        </td>
                      </tr>
                    ) : (
                      filteredAllocationRows.map((r) => {
                        const wmsCheck = computeMrpItemAvailability({
                          itemCode: r.sku,
                          grossRequirement: r.demand,
                          warehouseItems,
                          inventoryBalances,
                          mrpMaterials,
                          mrpPurchaseOrders,
                          purchaseRequests: materialPurchaseRequests,
                        });
                        const wmsBal = wmsCheck.matchedItem
                          ? inventoryBalances.find((b) => b.itemId === wmsCheck.matchedItem!.id && b.availableQty > 0)
                          : undefined;
                        return (
                        <tr
                          key={r.id}
                          className={`hover:bg-slate-50 transition-colors ${
                            r.net < 0 ? 'bg-rose-50/35' : ''
                          }`}
                        >
                          <td className="py-3 px-4 font-bold text-slate-500 uppercase">{r.type}</td>
                          <td className="py-3 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {r.sku}
                          </td>
                          <td className="py-3 px-3 text-slate-800 font-medium">{r.description}</td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                setAllocDetailModal({
                                  materialName: r.description,
                                  sku: r.sku,
                                  metric: 'SNAPSHOT',
                                  rows: r.contribs,
                                })
                              }
                              className="text-blue-600 underline font-mono font-bold cursor-pointer"
                            >
                              {fmtNum(r.snapshot)}
                            </button>
                            {r.taSnapshot > 0 && (
                              <div className="mt-0.5">
                                <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                                  TA {fmtNum(r.taSnapshot)}
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-600">
                            {fmtNum(r.actual)}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setAllocDetailModal({
                                  materialName: r.description,
                                  sku: r.sku,
                                  metric: 'ALLOCATED',
                                  rows: r.contribs.filter((c) => c.isAllocated),
                                })
                              }
                              className="text-blue-600 underline font-mono font-bold cursor-pointer"
                            >
                              {fmtNum(r.allocated)}
                            </button>
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-mono font-bold ${
                              r.free < 0 ? 'text-rose-600' : 'text-emerald-700'
                            }`}
                          >
                            {fmtNum(r.free)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-700">
                            {r.incomingPo > 0 ? (
                              <button
                                type="button"
                                onClick={() => setPoListModalOpen(true)}
                                className="text-blue-600 underline font-bold cursor-pointer"
                              >
                                {fmtNum(r.incomingPo)}
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setAllocDetailModal({
                                  materialName: r.description,
                                  sku: r.sku,
                                  metric: 'DEMAND',
                                  rows: r.contribs,
                                })
                              }
                              className="text-blue-600 underline font-mono font-bold cursor-pointer"
                            >
                              {fmtNum(r.demand)}
                            </button>
                          </td>
                          <td className="py-3 px-3 text-right font-mono">
                            {wmsCheck.source === 'WMS' ? (
                              <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 font-bold border border-sky-200">
                                {fmtNum(wmsCheck.available)}
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10px]">—</span>
                            )}
                          </td>
                          <td
                            className={`py-3 px-3 text-right font-mono font-extrabold ${
                              r.net < 0 ? 'text-rose-600' : 'text-emerald-700'
                            }`}
                          >
                            {fmtNum(r.net)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                            {r.orderCount}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                            {wmsCheck.matchedItem && wmsBal && r.demand > 0 && r.contribs[0] && (
                              <button
                                type="button"
                                disabled={prBusyKey === `res-${r.id}`}
                                onClick={async () => {
                                  setPrBusyKey(`res-${r.id}`);
                                  try {
                                    const targetSo = r.contribs[0].orderId;
                                    const wh = warehouses.find((w) => w.id === wmsBal.warehouseId) || {
                                      id: wmsBal.warehouseId,
                                      code: wmsBal.warehouseCode || wmsBal.warehouseId,
                                      name: wmsBal.warehouseName || wmsBal.warehouseId,
                                      type: 'Raw Material' as const,
                                      managerName: 'Warehouse Manager',
                                      isActive: true,
                                    };
                                    const qtyToRes = Math.min(wmsBal.availableQty, r.demand);
                                    await reserveStock({
                                      actor: engineActor,
                                      salesOrderId: targetSo,
                                      manufacturingOrderId: targetSo,
                                      item: wmsCheck.matchedItem!,
                                      warehouse: wh,
                                      qty: qtyToRes,
                                      unit: wmsCheck.matchedItem!.baseUnit,
                                      notes: 'Reserved from MRP Allocation Report',
                                    });
                                    showToast(`Reserved ${fmtNum(qtyToRes)} ${wmsCheck.matchedItem!.baseUnit} for SO #${targetSo} in WMS.`);
                                  } catch (err) {
                                    showToast(err instanceof Error ? err.message : 'Reservation failed');
                                  } finally {
                                    setPrBusyKey(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                title="Reserve available WMS stock against first contributing Sales Order"
                              >
                                <BookmarkCheck className="w-3 h-3" />
                                <span>Reserve</span>
                              </button>
                            )}
                            {r.net < 0 && (
                              <button
                                type="button"
                                disabled={prBusyKey === `pr-${r.id}`}
                                onClick={async () => {
                                  setPrBusyKey(`pr-${r.id}`);
                                  try {
                                    const qty = Math.abs(r.net);
                                    await upsertPurchaseRequest({
                                      id: `PR-${Date.now()}-${r.sku}`,
                                      requestNumber: makeDocNumber('PR'),
                                      salesOrderId: r.contribs[0]?.orderId,
                                      itemId: wmsCheck.matchedItem?.id || r.id,
                                      itemCode: r.sku,
                                      itemName: r.description,
                                      category: wmsCheck.matchedItem?.category || 'Raw Materials',
                                      requiredQty: wmsCheck.grossRequirement,
                                      availableQtySnapshot: wmsCheck.available,
                                      incomingQtySnapshot: wmsCheck.incomingQty,
                                      shortageQty: wmsCheck.shortage || qty,
                                      requestedQty: qty,
                                      unit: (wmsCheck.matchedItem?.baseUnit || (r.unit?.toUpperCase() === 'PCS' ? 'PCS' : 'KG')) as any,
                                      priority: 'Normal',
                                      expectedDate: r.contribs[0]?.date || todayIso,
                                      status: 'Open',
                                      requestedBy: user?.name || 'MRP Planner',
                                      notes: `Auto-generated from MRP net deficit (${fmtNum(r.net)})`,
                                      createdAtDisplay: formatAuditTimestamp().timestamp,
                                      createdAtMs: Date.now(),
                                    });
                                    showToast(`Generated Purchase Request for ${fmtNum(qty)} ${r.unit} of ${r.sku}.`);
                                  } finally {
                                    setPrBusyKey(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                                title="Create Purchase Request for net shortage (incoming only — does not increase On-Hand)"
                              >
                                <ShoppingBag className="w-3 h-3" />
                                <span>+ PR</span>
                              </button>
                            )}
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 5: TEMP ALLOWANCE (WAREHOUSE 33)                            */}
        {/* =============================================================== */}
        {activeTab === 'temp_allowance' && (
          <div className="space-y-4">
            {/* 4 KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  TOTAL TA STOCK
                </div>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {fmtNum(tempAllowanceData.totalTaStock)}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  COMMITTED (BOMS)
                </div>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {fmtNum(tempAllowanceData.committedBoms)}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  FREE TA
                </div>
                <div
                  className={`text-2xl font-black mt-1 ${
                    tempAllowanceData.freeTa < 0 ? 'text-rose-600' : 'text-emerald-600'
                  }`}
                >
                  {fmtNum(tempAllowanceData.freeTa)}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-rose-200 p-4 shadow-2xs">
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-500">
                  ON LOCAL ORDERS
                </div>
                <div className="text-2xl font-black text-slate-900 mt-1">
                  {tempAllowanceData.localOverrideCount} order(s)
                </div>
              </div>
            </div>

            {/* Filter & View Mode Toolbar */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setTaViewMode('by_order')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    taViewMode === 'by_order' ? 'bg-blue-600 text-white' : 'text-slate-600'
                  }`}
                >
                  By Order
                </button>
                <button
                  type="button"
                  onClick={() => setTaViewMode('by_material')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    taViewMode === 'by_material' ? 'bg-blue-600 text-white' : 'text-slate-600'
                  }`}
                >
                  By Material
                </button>
              </div>

              <input
                type="text"
                value={taSearch}
                onChange={(e) => setTaSearch(e.target.value)}
                placeholder="Search job order / customer / material..."
                className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs w-64 focus:outline-none focus:border-[#2E7D32]"
              />

              <select
                value={taTypeFilter}
                onChange={(e) => setTaTypeFilter(e.target.value as 'all' | 'Local' | 'Export')}
                className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold"
              >
                <option value="all">All types</option>
                <option value="Local">Local</option>
                <option value="Export">Export</option>
              </select>

              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={taOverrideOnly}
                  onChange={(e) => setTaOverrideOnly(e.target.checked)}
                  className="w-4 h-4 rounded text-[#2E7D32]"
                />
                <span>Override only</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  exportToCsv(
                    `temp-allowance-${todayIso}.csv`,
                    filteredTaOrders.map((r) => ({
                      JobOrder: r.order.id,
                      Customer: r.order.client,
                      Type: r.isLocal ? 'Local' : 'Export',
                      Delivery: r.order.deliveryDate,
                      TaLines: r.taLines.length,
                      TotalTaQty: r.totalTaQty,
                      BomStatus: r.bomStatus,
                      ConvertingStatus: r.convStatus,
                      ProducedQty: r.producedQty,
                      OverrideFlag: r.isOverride ? 'Override' : 'OK',
                    }))
                  );
                  showToast('Exported Temp Allowance CSV.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-600" />
                <span>Export</span>
              </button>
            </div>

            {taViewMode === 'by_order' ? (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-3 w-8"></th>
                        <th className="py-3 px-3">JOB ORDER</th>
                        <th className="py-3 px-3">CUSTOMER</th>
                        <th className="py-3 px-3">TYPE</th>
                        <th className="py-3 px-3">DELIVERY</th>
                        <th className="py-3 px-3 text-right">TA LINES</th>
                        <th className="py-3 px-3 text-right">TOTAL TA QTY</th>
                        <th className="py-3 px-3">BOM STATUS</th>
                        <th className="py-3 px-3">CONVERTING STATUS</th>
                        <th className="py-3 px-3 text-right">PRODUCED QTY</th>
                        <th className="py-3 px-3">ACTUAL END</th>
                        <th className="py-3 px-4">FLAGS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTaOrders.length === 0 ? (
                        <tr>
                          <td colSpan={12} className="py-10 text-center text-slate-500">
                            No orders using Warehouse 33 Temp Allowance stock found.
                          </td>
                        </tr>
                      ) : (
                        filteredTaOrders.map((r) => {
                          const expanded = Boolean(expandedTaOrders[r.order.id]);
                          return (
                            <React.Fragment key={r.order.id}>
                              <tr
                                className={
                                  r.isLocal
                                    ? 'bg-rose-50/60 hover:bg-rose-100/50'
                                    : 'hover:bg-slate-50'
                                }
                              >
                                <td className="py-3 px-3">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedTaOrders((prev) => ({
                                        ...prev,
                                        [r.order.id]: !expanded,
                                      }))
                                    }
                                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                  >
                                    {expanded ? (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </td>
                                <td className="py-3 px-3 font-mono font-bold text-slate-900">
                                  <button
                                    type="button"
                                    onClick={() => onOpenOrderInCS(r.order.id)}
                                    className="hover:text-[#2E7D32] hover:underline cursor-pointer"
                                  >
                                    {r.order.id}
                                  </button>
                                </td>
                                <td className="py-3 px-3 text-slate-800 font-medium max-w-[180px]">
                                  {r.order.client || r.order.clientName}
                                </td>
                                <td className="py-3 px-3">
                                  {r.isLocal ? (
                                    <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                                      <AlertTriangle className="w-3 h-3" />
                                      <span>Local</span>
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                                      Export
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-3 font-mono text-slate-700">
                                  {r.order.deliveryDate || '—'}
                                </td>
                                <td className="py-3 px-3 text-right font-mono font-bold">
                                  {r.taLines.length}
                                </td>
                                <td className="py-3 px-3 text-right font-mono font-extrabold text-slate-900">
                                  {fmtNum(r.totalTaQty)}
                                </td>
                                <td className="py-3 px-3">
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                    {r.bomStatus}
                                  </span>
                                </td>
                                <td className="py-3 px-3">
                                  <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                                    {r.convStatus}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-right font-mono">
                                  {fmtNum(r.producedQty, 0)}
                                </td>
                                <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                                  {r.actualEnd}
                                </td>
                                <td className="py-3 px-4">
                                  {r.isOverride ? (
                                    <span className="px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 text-[10px] font-bold">
                                      Override
                                    </span>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                              </tr>
                              {expanded && (
                                <tr className="bg-slate-50/70">
                                  <td colSpan={12} className="px-10 py-3">
                                    <div className="space-y-1.5">
                                      {r.taLines.map((tl) => (
                                        <div
                                          key={tl.lineId}
                                          className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5"
                                        >
                                          <div>
                                            <span className="font-mono font-bold text-slate-900 mr-2">
                                              {tl.sku}
                                            </span>
                                            <span className="text-slate-700">{tl.description}</span>
                                          </div>
                                          <div className="flex items-center gap-3 font-mono">
                                            <span className="font-bold text-slate-900">
                                              {fmtNum(tl.qty)} {tl.unit}
                                            </span>
                                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-sans font-bold">
                                              WH33 On-Hand: {fmtNum(tl.wh33OnHand)} {tl.unit}
                                            </span>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">SKU / ERP</th>
                        <th className="py-3 px-4">DESCRIPTION</th>
                        <th className="py-3 px-4 text-right">WH33 TA STOCK</th>
                        <th className="py-3 px-4 text-right">WH11 REGULAR</th>
                        <th className="py-3 px-4 text-right">COMMITTED</th>
                        <th className="py-3 px-4 text-right">FREE TA</th>
                        <th className="py-3 px-4 text-right">LOCAL OVERRIDES</th>
                        <th className="py-3 px-4 text-right">EXPORT ORDERS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {tempAllowanceData.byMaterialRows.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-10 text-center text-slate-500">
                            No Warehouse 33 (خامات سماح مؤقت) stock uploaded yet.
                          </td>
                        </tr>
                      ) : (
                        tempAllowanceData.byMaterialRows.map((row) => (
                          <tr key={row.material.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono font-bold text-slate-900">
                              {row.material.sku}
                            </td>
                            <td className="py-3 px-4 text-slate-800 font-medium">
                              {row.material.description}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-amber-700">
                              {fmtNum(row.material.onHandWh33)} {row.material.unit}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-slate-600">
                              {fmtNum(row.material.onHandWh11)} {row.material.unit}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-slate-800">
                              {fmtNum(row.committed)}
                            </td>
                            <td
                              className={`py-3 px-4 text-right font-mono font-extrabold ${
                                row.freeTa < 0 ? 'text-rose-600' : 'text-emerald-700'
                              }`}
                            >
                              {fmtNum(row.freeTa)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">
                              {row.localOverrides}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                              {row.exportOrders}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 6: PIPELINE                                                 */}
        {/* =============================================================== */}
        {activeTab === 'pipeline' && (
          <div className="space-y-4">
            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setPipeKind('Paper')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    pipeKind === 'Paper' ? 'bg-[#2E7D32] text-white' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  📄 Paper
                </button>
                <button
                  type="button"
                  onClick={() => setPipeKind('Carton')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    pipeKind === 'Carton' ? 'bg-[#2E7D32] text-white' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  📦 Carton
                </button>
              </div>

              <div className="flex items-center gap-2.5 flex-1 justify-end">
                <input
                  type="text"
                  value={pipeSearch}
                  onChange={(e) => setPipeSearch(e.target.value)}
                  placeholder="Search spec..."
                  className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs w-56 focus:outline-none focus:border-[#2E7D32]"
                />
                <button
                  type="button"
                  onClick={() => openCreatePoModal(pipeKind)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add {pipeKind} PO</span>
                </button>
              </div>
            </div>

            {/* Paper Filters */}
            {pipeKind === 'Paper' ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5 shadow-2xs">
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-bold text-slate-400 w-12 shrink-0">GSM</span>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {paperCatalogMeta.gsms.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setPipeGsm((cur) => (cur === g ? null : g))}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-bold shrink-0 cursor-pointer ${
                          pipeGsm === g
                            ? 'bg-emerald-50 border-[#2E7D32] text-[#2E7D32]'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-400">QUALITY</span>
                    {(['All', 'Virgin', 'Recycled'] as const).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setPipeQuality(q)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                          pipeQuality === q
                            ? 'bg-[#2E7D32] border-[#2E7D32] text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[11px] font-bold text-slate-400 mr-1">TYPE</span>
                    {PAPER_SUBTYPES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setPipeSubType((cur) => (cur === st ? null : st))}
                        className={`px-2 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                          pipeSubType === st
                            ? 'bg-emerald-50 border-[#2E7D32] text-[#2E7D32]'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-400">COLOR</span>
                    <button
                      type="button"
                      onClick={() => setPipeColor((c) => (c === 'brown' ? 'all' : 'brown'))}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                        pipeColor === 'brown'
                          ? 'bg-amber-50 border-amber-600 text-amber-900'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full bg-amber-800 inline-block" />
                      <span>brown</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPipeColor((c) => (c === 'white' ? 'all' : 'white'))}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                        pipeColor === 'white'
                          ? 'bg-slate-100 border-slate-500 text-slate-900'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <span className="w-2 h-2 rounded-full border border-slate-400 bg-white inline-block" />
                      <span>white</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-400">POS</span>
                    {(
                      [
                        { id: 'All', label: 'All' },
                        { id: 'with_pos', label: 'With Open POs' },
                        { id: 'without_pos', label: 'Without Open POs' },
                      ] as const
                    ).map((pf) => (
                      <button
                        key={pf.id}
                        type="button"
                        onClick={() => setPipePosFilter(pf.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                          pipePosFilter === pf.id
                            ? 'bg-[#2E7D32] border-[#2E7D32] text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {pf.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-white rounded-xl border border-slate-200 px-3.5 py-2">
                <span className="text-[11px] font-bold text-slate-400">POS</span>
                {(
                  [
                    { id: 'All', label: 'All' },
                    { id: 'with_pos', label: 'With Open POs' },
                    { id: 'without_pos', label: 'Without Open POs' },
                  ] as const
                ).map((pf) => (
                  <button
                    key={pf.id}
                    type="button"
                    onClick={() => setPipePosFilter(pf.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                      pipePosFilter === pf.id
                        ? 'bg-[#2E7D32] border-[#2E7D32] text-white'
                        : 'bg-white border-slate-200 text-slate-700'
                    }`}
                  >
                    {pf.label}
                  </button>
                ))}
              </div>
            )}

            {/* Pipeline Table */}
            {pipeKind === 'Paper' ? (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">SPEC</th>
                        <th className="py-3 px-3 text-right">REQUIRED (KG)</th>
                        <th className="py-3 px-3 text-right">STOCK</th>
                        <th className="py-3 px-3 text-right">Δ NOW</th>
                        <th className="py-3 px-3 text-right">PROMISED</th>
                        <th className="py-3 px-3">← INCOMING POS →</th>
                        <th className="py-3 px-4 text-right">FINAL BALANCE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredPaperPipeline.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-500">
                            No paper pipeline groups match your filters.
                          </td>
                        </tr>
                      ) : (
                        (['Virgin', 'Recycled'] as const).map((qual) => {
                          const qItems = filteredPaperPipeline.filter((g) => g.quality === qual);
                          if (qItems.length === 0) return null;
                          return (
                            <React.Fragment key={qual}>
                              <tr className="bg-slate-100/90">
                                <td
                                  colSpan={7}
                                  className="py-2 px-4 text-[11px] font-extrabold uppercase tracking-wider text-slate-700"
                                >
                                  🌿 {qual.toUpperCase()}
                                </td>
                              </tr>
                              {(['Brown', 'White'] as const).map((col) => {
                                const cItems = qItems.filter((g) => g.color === col);
                                if (cItems.length === 0) return null;
                                return (
                                  <React.Fragment key={`${qual}-${col}`}>
                                    <tr className="bg-slate-50/80">
                                      <td
                                        colSpan={7}
                                        className="py-1.5 px-6 text-[11px] font-bold text-slate-500"
                                      >
                                        {col}
                                      </td>
                                    </tr>
                                    {cItems.map((g) => (
                                      <tr key={g.specKey} className="hover:bg-slate-50">
                                        <td className="py-3 px-6 font-bold text-slate-900">
                                          {g.label}
                                        </td>
                                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                                          {fmtNum(g.requiredKg)}
                                        </td>
                                        <td className="py-3 px-3 text-right font-mono text-slate-700">
                                          {fmtNum(g.stockKg)}
                                        </td>
                                        <td
                                          className={`py-3 px-3 text-right font-mono font-bold ${
                                            g.deltaNow < 0 ? 'text-rose-600' : 'text-emerald-700'
                                          }`}
                                        >
                                          {fmtNum(g.deltaNow)}
                                        </td>
                                        <td className="py-3 px-3 text-right font-mono">
                                          {g.promisedKg > 0 ? (
                                            <span className="font-bold text-emerald-700">
                                              +{fmtNum(g.promisedKg)}
                                            </span>
                                          ) : (
                                            <span className="text-slate-400">—</span>
                                          )}
                                          {g.reqCount > 0 && (
                                            <div className="text-[10px] text-rose-500 font-semibold">
                                              {g.reqCount} req
                                            </div>
                                          )}
                                        </td>
                                        <td className="py-3 px-3">
                                          {g.incomingPos.length === 0 ? (
                                            <span className="italic text-slate-400">
                                              No incoming POs
                                            </span>
                                          ) : (
                                            <div className="flex flex-wrap gap-1.5">
                                              {g.incomingPos.map((po) => (
                                                <span
                                                  key={po.id}
                                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-bold"
                                                >
                                                  {po.poNumber}: +{fmtNum(po.quantity - (po.receivedQuantity || 0))}{' '}
                                                  ({formatDateDdMmYyyy(po.expectedDate)})
                                                </span>
                                              ))}
                                            </div>
                                          )}
                                        </td>
                                        <td
                                          className={`py-3 px-4 text-right font-mono font-extrabold ${
                                            g.finalBalance < 0 ? 'text-rose-600' : 'text-emerald-700'
                                          }`}
                                        >
                                          {fmtNum(g.finalBalance)}
                                        </td>
                                      </tr>
                                    ))}
                                  </React.Fragment>
                                );
                              })}
                            </React.Fragment>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
                  {filteredCartonPipeline.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No carton groups found. Add a PO or save a BOM that uses carton materials.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            <th className="py-3 px-4">SPEC</th>
                            <th className="py-3 px-3 text-right">REQUIRED (PCS)</th>
                            <th className="py-3 px-3 text-right">STOCK</th>
                            <th className="py-3 px-3 text-right">Δ NOW</th>
                            <th className="py-3 px-3 text-right">PROMISED</th>
                            <th className="py-3 px-3">← INCOMING POS →</th>
                            <th className="py-3 px-4 text-right">FINAL BALANCE</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredCartonPipeline.map((g) => (
                            <tr key={g.dimKey} className="hover:bg-slate-50">
                              <td className="py-3 px-4 font-bold text-slate-900">{g.dimKey}</td>
                              <td className="py-3 px-3 text-right font-mono font-bold text-slate-800">
                                {fmtNum(g.requiredPcs, 0)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono text-slate-700">
                                {fmtNum(g.stockPcs, 0)}
                              </td>
                              <td
                                className={`py-3 px-3 text-right font-mono font-bold ${
                                  g.deltaNow < 0 ? 'text-rose-600' : 'text-emerald-700'
                                }`}
                              >
                                {fmtNum(g.deltaNow, 0)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono">
                                {g.promisedPcs > 0 ? (
                                  <span className="font-bold text-emerald-700">
                                    +{fmtNum(g.promisedPcs, 0)}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="py-3 px-3">
                                {g.incomingPos.length === 0 ? (
                                  <span className="italic text-slate-400">No incoming POs</span>
                                ) : (
                                  <div className="flex flex-wrap gap-1.5">
                                    {g.incomingPos.map((po) => (
                                      <span
                                        key={po.id}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-[11px] font-bold"
                                      >
                                        {po.poNumber}: +{fmtNum(po.quantity - (po.receivedQuantity || 0), 0)}{' '}
                                        ({formatDateDdMmYyyy(po.expectedDate)})
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td
                                className={`py-3 px-4 text-right font-mono font-extrabold ${
                                  g.finalBalance < 0 ? 'text-rose-600' : 'text-emerald-700'
                                }`}
                              >
                                {fmtNum(g.finalBalance, 0)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Needs Review Unparsed Carton BOMs */}
                {pipelineData.cartonNeedsReview.length > 0 && (
                  <div className="bg-white rounded-2xl border border-amber-300 overflow-hidden shadow-2xs">
                    <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex items-center gap-2 text-xs font-extrabold text-amber-900">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <span>
                        Needs Review — {pipelineData.cartonNeedsReview.length} item(s) couldn&apos;t be grouped into the pipeline above
                      </span>
                    </div>
                    <div className="overflow-x-auto max-h-96 overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            <th className="py-2.5 px-4">SOURCE</th>
                            <th className="py-2.5 px-3">REF</th>
                            <th className="py-2.5 px-3">DESCRIPTION</th>
                            <th className="py-2.5 px-3 text-right">QTY</th>
                            <th className="py-2.5 px-4">REASON</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {pipelineData.cartonNeedsReview.map((nr, idx) => (
                            <tr key={`${nr.ref}-${idx}`} className="hover:bg-amber-50/40">
                              <td className="py-2.5 px-4 font-bold text-amber-700">{nr.source}</td>
                              <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                                <button
                                  type="button"
                                  onClick={() => onOpenOrderInCS(nr.ref)}
                                  className="hover:text-[#2E7D32] hover:underline cursor-pointer"
                                >
                                  {nr.ref}
                                </button>
                              </td>
                              <td className="py-2.5 px-3 text-slate-800">{nr.description}</td>
                              <td className="py-2.5 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                                <strong>{fmtNum(nr.qty, 0)}</strong>{' '}
                                <span className="text-slate-400">pcs required</span>
                              </td>
                              <td className="py-2.5 px-4 text-slate-500">{nr.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* ================================================================= */}
      {/* MODAL: PUSH DATE (TAB 1)                                          */}
      {/* ================================================================= */}
      {pushDateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                Push Expected {pushDateModal.kind === 'paper' ? 'Paper' : 'Carton'} Date
              </h3>
              <button
                type="button"
                onClick={() => setPushDateModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Updating expected arrival date for <strong>{pushDateModal.orderIds.length}</strong> order(s).
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">New Expected Date</label>
              <input
                type="date"
                value={pushDateValue}
                onChange={(e) => setPushDateValue(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPushDateModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!pushDateValue || isUpdatingOrders}
                onClick={handleConfirmPushDate}
                className="px-4 py-2 bg-[#B45309] hover:bg-[#92400E] text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {isUpdatingOrders ? 'Saving...' : 'Update Date'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ADD / EDIT MATERIAL (TAB 2)                                */}
      {/* ================================================================= */}
      {materialModal && (
        <div
          onClick={() => setMaterialModal(null)}
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-3.5"
          >
            <h3 className="text-base font-extrabold text-slate-900">
              {materialModal.mode === 'add' ? 'Add Material' : `Edit Material — ${materialModal.draft.sku}`}
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Type</label>
                <select
                  value={materialModal.draft.type}
                  onChange={(e) => {
                    const nextType = e.target.value as MRPMaterialType;
                    const defaultUnit =
                      nextType === 'PAPER' || nextType === 'ADHESIVE' ? 'kg' : 'pcs';
                    setMaterialModal((m) =>
                      m
                        ? {
                            ...m,
                            draft: {
                              ...m.draft,
                              type: nextType,
                              unit: m.mode === 'add' ? defaultUnit : m.draft.unit,
                            },
                          }
                        : null
                    );
                  }}
                  className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 focus:outline-none focus:border-[#2E7D32]"
                >
                  {MATERIAL_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.toLowerCase()}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">Description</label>
                <input
                  type="text"
                  value={materialModal.draft.description}
                  onChange={(e) =>
                    setMaterialModal((m) =>
                      m ? { ...m, draft: { ...m.draft, description: e.target.value } } : null
                    )
                  }
                  className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-[#2E7D32]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  ERP Code (required for non-paper)
                </label>
                <input
                  type="text"
                  disabled={materialModal.mode === 'edit'}
                  value={materialModal.erpCode}
                  onChange={(e) =>
                    setMaterialModal((m) => (m ? { ...m, erpCode: e.target.value } : null))
                  }
                  className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl font-mono text-slate-800 disabled:bg-slate-50 disabled:opacity-60 focus:outline-none focus:border-[#2E7D32]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Normalized SKU (paper only — auto-derived if blank)
                </label>
                <input
                  type="text"
                  disabled={materialModal.draft.type !== 'PAPER'}
                  value={materialModal.normalizedSku}
                  onChange={(e) =>
                    setMaterialModal((m) =>
                      m ? { ...m, normalizedSku: e.target.value } : null
                    )
                  }
                  className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl font-mono text-slate-800 disabled:bg-slate-50 disabled:opacity-60 focus:outline-none focus:border-[#2E7D32]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">Unit</label>
                <select
                  value={materialModal.draft.unit}
                  onChange={(e) =>
                    setMaterialModal((m) =>
                      m ? { ...m, draft: { ...m.draft, unit: e.target.value } } : null
                    )
                  }
                  className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 focus:outline-none focus:border-[#2E7D32]"
                >
                  {['kg', 'pcs', 'L', 'm', 'reels'].map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 mb-1">On-Hand Qty</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={materialModal.qtyInput}
                  onChange={(e) =>
                    setMaterialModal((m) => (m ? { ...m, qtyInput: e.target.value } : null))
                  }
                  className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-slate-800 focus:outline-none focus:border-[#2E7D32]"
                />
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={materialModal.isTempAllowance}
                  onChange={(e) =>
                    setMaterialModal((m) =>
                      m ? { ...m, isTempAllowance: e.target.checked } : null
                    )
                  }
                  className="w-4 h-4 rounded border-slate-300 accent-[#2E7D32] cursor-pointer"
                />
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <span className="px-1 py-0.5 rounded bg-sky-100 text-sky-700 text-[9px] font-black">
                    TA
                  </span>
                  <span>Temp Allowance material (خامات سماح مؤقت)</span>
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMaterialModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveMaterialModal}
                className="px-4 py-2 bg-[#389e3c] hover:bg-[#2E7D32] text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ALLOCATION BREAKDOWN (TAB 4)                               */}
      {/* ================================================================= */}
      {allocDetailModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {allocDetailModal.sku} — {allocDetailModal.metric} Breakdown
                </h3>
                <p className="text-xs text-slate-500">{allocDetailModal.materialName}</p>
              </div>
              <button
                type="button"
                onClick={() => setAllocDetailModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {allocDetailModal.rows.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No open order lines contributing to this metric.
                </div>
              ) : (
                allocDetailModal.rows.map((row, idx) => (
                  <div
                    key={`${row.orderId}-${idx}`}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-slate-50"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setAllocDetailModal(null);
                          onOpenOrderInCS(row.orderId);
                        }}
                        className="font-mono font-bold text-[#2E7D32] hover:underline cursor-pointer"
                      >
                        {row.orderId}
                      </button>
                      <span className="text-slate-600 ml-2">{row.customer}</span>
                      <div className="text-[10px] text-slate-400">
                        {row.status} {row.date ? `· Delivery ${row.date}` : ''}
                      </div>
                    </div>
                    <div className="font-mono font-bold text-slate-900">
                      {fmtNum(row.qty)} {row.unit}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: PO LIST MANAGEMENT (TAB 4)                                 */}
      {/* ================================================================= */}
      {poListModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Purchase Orders List ({mrpPurchaseOrders.length})
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPoListModalOpen(false);
                    openCreatePoModal('Paper');
                  }}
                  className="px-3 py-1.5 bg-[#2E7D32] text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  + Add PO
                </button>
                <button
                  type="button"
                  onClick={() => setPoListModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="max-h-96 overflow-y-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                    <th className="py-2.5 px-3">PO #</th>
                    <th className="py-2.5 px-3">KIND</th>
                    <th className="py-2.5 px-3">SPEC / SUPPLIER</th>
                    <th className="py-2.5 px-3 text-right">QTY</th>
                    <th className="py-2.5 px-3">EXPECTED</th>
                    <th className="py-2.5 px-3">STATUS</th>
                    <th className="py-2.5 px-3 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mrpPurchaseOrders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        No purchase orders recorded yet.
                      </td>
                    </tr>
                  ) : (
                    mrpPurchaseOrders.map((po) => (
                      <tr key={po.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                          {po.poNumber}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                            {po.kind} · {po.origin}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">
                          {po.kind === 'Paper'
                            ? `${po.widthCm || ''}cm · ${po.gsm || ''}gsm · ${po.color || ''} (${po.quality || 'Virgin'})`
                            : po.dimensions || po.description || 'Carton'}
                          {po.supplier ? ` — ${po.supplier}` : ''}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold">
                          {fmtNum(po.quantity)} {po.unit}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600">
                          {formatDateDdMmYyyy(po.expectedDate)}
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={po.status}
                            onChange={(e) =>
                              updateMRPPO({
                                ...po,
                                status: e.target.value as MRPPurchaseOrder['status'],
                              })
                            }
                            className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold"
                          >
                            <option value="Open">Open</option>
                            <option value="Partial">Partial</option>
                            <option value="Received">Received</option>
                            <option value="Cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              deleteMRPPO(po.id);
                              showToast(`Deleted PO ${po.poNumber}.`);
                            }}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ADD PAPER / CARTON PO (TAB 6)                              */}
      {/* ================================================================= */}
      {poModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 shadow-2xl space-y-3.5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-1">
              <h3 className="text-base font-extrabold text-slate-900">
                Add {poDraft.kind} PO
              </h3>
              <button
                type="button"
                onClick={() => setPoModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-3 items-center gap-3">
                <span className="font-bold text-slate-600">Kind:</span>
                <div className="col-span-2 flex items-center gap-4">
                  {(['Paper', 'Carton'] as const).map((k) => (
                    <label key={k} className="flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="radio"
                        checked={poDraft.kind === k}
                        onChange={() =>
                          setPoDraft((d) => ({
                            ...d,
                            kind: k,
                            unit: k === 'Carton' ? 'pcs' : 'kg',
                          }))
                        }
                      />
                      <span>{k}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 items-center gap-3">
                <label className="font-bold text-slate-600">PO #:</label>
                <input
                  type="text"
                  value={poDraft.poNumber}
                  onChange={(e) => setPoDraft((d) => ({ ...d, poNumber: e.target.value }))}
                  placeholder="e.g. PO-2026-0042"
                  className="col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl"
                />
              </div>

              {poDraft.kind === 'Paper' && (
                <div className="grid grid-cols-3 items-center gap-3">
                  <label className="font-bold text-slate-600">Supplier:</label>
                  <input
                    type="text"
                    value={poDraft.supplier || ''}
                    onChange={(e) => setPoDraft((d) => ({ ...d, supplier: e.target.value }))}
                    placeholder="e.g. Navigator"
                    className="col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl"
                  />
                </div>
              )}

              <div className="grid grid-cols-3 items-center gap-3">
                <span className="font-bold text-slate-600">Origin:</span>
                <div className="col-span-2 flex items-center gap-4">
                  {(['Local', 'Foreign'] as const).map((org) => (
                    <label key={org} className="flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="radio"
                        checked={poDraft.origin === org}
                        onChange={() => setPoDraft((d) => ({ ...d, origin: org }))}
                      />
                      <span>{org}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 items-start gap-3">
                <label className="font-bold text-slate-600 pt-2">Pick from catalog:</label>
                <div className="col-span-2 space-y-1">
                  <input
                    type="text"
                    value={poCatalogQuery}
                    onChange={(e) => setPoCatalogQuery(e.target.value)}
                    placeholder="— search catalog —"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl"
                  />
                  {poCatalogQuery.trim().length > 0 && (
                    <div className="max-h-32 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50">
                      {mrpMaterials
                        .filter(
                          (m) =>
                            m.type === (poDraft.kind === 'Paper' ? 'PAPER' : 'CARTON') &&
                            (m.sku.toLowerCase().includes(poCatalogQuery.toLowerCase()) ||
                              m.description.toLowerCase().includes(poCatalogQuery.toLowerCase()))
                        )
                        .slice(0, 10)
                        .map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setPoDraft((d) => ({
                                ...d,
                                materialId: m.id,
                                sku: m.sku,
                                description: m.description,
                                gsm: m.gsm ?? d.gsm,
                                widthCm: m.widthCm ?? d.widthCm,
                                color: m.color ?? d.color,
                                quality: m.quality ?? d.quality,
                                dimensions: m.dimensions ?? d.dimensions,
                              }));
                              setPoCatalogQuery('');
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-emerald-50 text-xs cursor-pointer"
                          >
                            <span className="font-mono font-bold mr-1.5">{m.sku}</span>
                            <span className="text-slate-700">{m.description}</span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              </div>

              {poDraft.kind === 'Paper' ? (
                <>
                  <div className="grid grid-cols-3 items-center gap-3">
                    <label className="font-bold text-slate-600">GSM:</label>
                    <input
                      type="number"
                      value={poDraft.gsm ?? ''}
                      onChange={(e) =>
                        setPoDraft((d) => ({ ...d, gsm: Number(e.target.value) || undefined }))
                      }
                      className="col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div className="grid grid-cols-3 items-center gap-3">
                    <label className="font-bold text-slate-600">Width (cm):</label>
                    <input
                      type="number"
                      value={poDraft.widthCm ?? ''}
                      onChange={(e) =>
                        setPoDraft((d) => ({ ...d, widthCm: Number(e.target.value) || undefined }))
                      }
                      className="col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div className="grid grid-cols-3 items-center gap-3">
                    <label className="font-bold text-slate-600">Color:</label>
                    <input
                      type="text"
                      value={poDraft.color || ''}
                      onChange={(e) => setPoDraft((d) => ({ ...d, color: e.target.value }))}
                      placeholder="e.g. brown, white"
                      className="col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div className="grid grid-cols-3 items-center gap-3">
                    <label className="font-bold text-slate-600">Quality:</label>
                    <select
                      value={poDraft.quality || 'Virgin'}
                      onChange={(e) =>
                        setPoDraft((d) => ({
                          ...d,
                          quality: e.target.value as 'Virgin' | 'Recycled',
                        }))
                      }
                      className="col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl"
                    >
                      <option value="Virgin">Virgin</option>
                      <option value="Recycled">Recycled</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-3 items-center gap-3">
                    <label className="font-bold text-slate-600">Temp Allowance:</label>
                    <select
                      value={poDraft.tempAllowance ? 'yes' : 'no'}
                      onChange={(e) =>
                        setPoDraft((d) => ({ ...d, tempAllowance: e.target.value === 'yes' }))
                      }
                      className="col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl"
                    >
                      <option value="no">No — Regular stock</option>
                      <option value="yes">Yes — Temp Allowance (WH 33)</option>
                    </select>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-3 items-center gap-3">
                  <label className="font-bold text-slate-600">Dimensions:</label>
                  <input
                    type="text"
                    value={poDraft.dimensions || ''}
                    onChange={(e) => setPoDraft((d) => ({ ...d, dimensions: e.target.value }))}
                    placeholder="e.g. 20x40x34 or 20W*40L*34H"
                    className="col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl"
                  />
                </div>
              )}

              <div className="grid grid-cols-3 items-center gap-3">
                <label className="font-bold text-slate-600">Quantity:</label>
                <div className="col-span-2 flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    value={poDraft.quantity || ''}
                    onChange={(e) =>
                      setPoDraft((d) => ({ ...d, quantity: Number(e.target.value) || 0 }))
                    }
                    className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono"
                  />
                  <span className="text-slate-500 font-semibold">{poDraft.unit}</span>
                </div>
              </div>

              <div className="grid grid-cols-3 items-center gap-3">
                <label className="font-bold text-slate-600">Expected date:</label>
                <input
                  type="date"
                  value={poDraft.expectedDate}
                  onChange={(e) => setPoDraft((d) => ({ ...d, expectedDate: e.target.value }))}
                  className="col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl font-mono"
                />
              </div>

              <div className="grid grid-cols-3 items-center gap-3">
                <label className="font-bold text-slate-600">Notes:</label>
                <input
                  type="text"
                  value={poDraft.notes || ''}
                  onChange={(e) => setPoDraft((d) => ({ ...d, notes: e.target.value }))}
                  className="col-span-2 px-3 py-2 bg-white border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setPoModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePO}
                className="px-4 py-2 bg-[#2E7D32] hover:bg-[#256828] text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Create PO
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
