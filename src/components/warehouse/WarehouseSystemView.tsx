import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Building2,
  ClipboardCheck,
  Cog,
  Headphones,
  History,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Package,
  PackageCheck,
  Printer,
  RotateCcw,
  Shield,
  ShieldCheck,
  Warehouse as WarehouseIcon,
  X,
  Globe,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useErpData } from '../../contexts/ErpDataContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { PackTecLogo } from '../common/PackTecLogo';
import { WarehouseDashboardTab } from './WarehouseDashboardTab';
import { WarehouseMasterTab } from './WarehouseMasterTab';
import { ItemMasterTab } from './ItemMasterTab';
import { OperationsTabs, PrintableWmsDoc } from './OperationsTabs';
import { PaperReelsTab } from './PaperReelsTab';
import { WipFinishedGoodsTab } from './WipFinishedGoodsTab';
import { WarehouseReportsTab } from './WarehouseReportsTab';
import { WarehouseAuditPermissionsTab } from './WarehouseAuditPermissionsTab';

export type WarehouseTabId =
  | 'dashboard'
  | 'warehouses'
  | 'items'
  | 'receiving'
  | 'issues'
  | 'returns'
  | 'transfers'
  | 'adjustments'
  | 'reels'
  | 'wip_fg'
  | 'ledger'
  | 'reports'
  | 'audit';

interface WarehouseSystemViewProps {
  initialTab?: WarehouseTabId;
  onConsumeInitialTab?: () => void;
  onBackToDashboard?: () => void;
  onNavigateToCS?: () => void;
  onNavigateToPlanning?: () => void;
  onNavigateToMRP?: () => void;
  onNavigateToQuality?: () => void;
}

export const WarehouseSystemView: React.FC<WarehouseSystemViewProps> = ({
  initialTab,
  onConsumeInitialTab,
  onBackToDashboard,
  onNavigateToCS,
  onNavigateToPlanning,
  onNavigateToMRP,
  onNavigateToQuality,
}) => {
  const { user, permissions, signOut } = useAuth();
  const { language, toggleLanguage, t, isRTL } = useLanguage();
  const {
    goodsReceipts,
    materialIssues,
    stockTransfers,
    inventoryBalances,
  } = useErpData();

  const [activeTab, setActiveTab] = useState<WarehouseTabId>(initialTab || 'dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [printableDoc, setPrintableDoc] = useState<PrintableWmsDoc | null>(null);

  React.useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
      if (onConsumeInitialTab) onConsumeInitialTab();
    }
  }, [initialTab, onConsumeInitialTab]);

  const badges = useMemo(() => {
    const pendingQcGrns = goodsReceipts.filter(
      (g) => g.status === 'Pending QC' || g.status === 'Draft' || g.qcStatus === 'Pending QC'
    ).length;
    const pendingIssues = materialIssues.filter(
      (i) => i.status === 'Draft' || i.status === 'Pending Approval'
    ).length;
    const activeTransfers = stockTransfers.filter(
      (t) => t.status !== 'Completed' && t.status !== 'Cancelled'
    ).length;
    const lowStock = inventoryBalances.filter(
      (b) => b.onHandQty <= 0 || (b.reorderLevel > 0 && b.availableQty <= b.reorderLevel)
    ).length;
    return { pendingQcGrns, pendingIssues, activeTransfers, lowStock };
  }, [goodsReceipts, materialIssues, stockTransfers, inventoryBalances]);

  const navGroups: Array<{
    title: string;
    items: Array<{ id: WarehouseTabId; label: string; icon: React.ElementType; badge?: number }>;
  }> = [
    {
      title: t('wms.group.overview', 'Overview & Master'),
      items: [
        { id: 'dashboard', label: t('wms.tab.dashboard', 'Warehouse Dashboard'), icon: LayoutDashboard, badge: badges.lowStock },
        { id: 'warehouses', label: t('wms.tab.warehouses', 'Warehouses & Locations'), icon: Building2 },
        { id: 'items', label: t('wms.tab.items', 'Item Master & UOMs'), icon: Package },
      ],
    },
    {
      title: t('wms.group.ops', 'Stock Operations'),
      items: [
        { id: 'receiving', label: t('wms.tab.receiving', 'Goods Receiving (GRN)'), icon: ArrowDownLeft, badge: badges.pendingQcGrns },
        { id: 'issues', label: t('wms.tab.issues', 'Material Issues & Res.'), icon: ArrowUpRight, badge: badges.pendingIssues },
        { id: 'returns', label: t('wms.tab.returns', 'Material Returns'), icon: RotateCcw },
        { id: 'transfers', label: t('wms.tab.transfers', 'Stock Transfers'), icon: ArrowLeftRight, badge: badges.activeTransfers },
        { id: 'adjustments', label: t('wms.tab.adjustments', 'Adjustments & Count'), icon: ClipboardCheck },
      ],
    },
    {
      title: t('wms.group.tracking', 'Specialized Tracking'),
      items: [
        { id: 'reels', label: t('wms.tab.reels', 'Paper Reels Tracking'), icon: Layers },
        { id: 'wip_fg', label: t('wms.tab.wip_fg', 'WIP & Finished Goods'), icon: PackageCheck },
        { id: 'ledger', label: t('wms.tab.ledger', 'Stock Ledger'), icon: History },
      ],
    },
    {
      title: t('wms.group.governance', 'Intelligence & Governance'),
      items: [
        { id: 'reports', label: t('wms.tab.reports', '16 Warehouse Reports'), icon: BarChart3 },
        { id: 'audit', label: t('wms.tab.audit', 'Audit Logs & RBAC'), icon: Shield },
      ],
    },
  ];

  const activeTitle =
    navGroups.flatMap((g) => g.items).find((i) => i.id === activeTab)?.label ||
    t('wms.title', 'Warehouse Management System');

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="min-h-screen bg-slate-100 flex flex-col lg:flex-row antialiased text-slate-800">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Dark Sidebar matching PackTec Planning / CS aesthetic */}
      <aside
        className={`fixed lg:sticky top-0 ${isRTL ? 'right-0 border-l' : 'left-0 border-r'} z-50 h-screen w-68 bg-[#0B1120] text-slate-300 border-slate-800 flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen
            ? 'translate-x-0'
            : isRTL
            ? 'translate-x-full lg:translate-x-0'
            : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
          <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800 bg-slate-900/60">
            <PackTecLogo size="sm" variant="dark" />
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-black">
              WMS
            </span>
          </div>

          <div className="p-3 space-y-4">
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-1">
                <div className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {group.title}
                </div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge && item.badge > 0 ? (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-black font-mono ${
                            isActive
                              ? 'bg-white text-emerald-700'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* User Footer */}
        <div className="p-3 border-t border-slate-800 bg-slate-900/50 space-y-2">
          <div className="px-2.5 py-2 rounded-xl bg-slate-950/70 border border-slate-800">
            <div className="text-xs font-bold text-white truncate">{user?.name}</div>
            <div className="text-[10px] text-emerald-400 font-semibold truncate">
              {permissions.warehouseRole}
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-800/70 hover:bg-rose-500/15 text-slate-300 hover:text-rose-400 text-xs font-semibold cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t('nav.signOut', 'Sign Out')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <WarehouseIcon className="w-4 h-4 text-emerald-600" />
                <h1 className="text-base sm:text-lg font-black text-slate-900">{activeTitle}</h1>
              </div>
              <p className="text-[11px] text-slate-500">
                Atomic Firestore InventoryEngine · Multi-Warehouse · Full Batch/Reel Traceability
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span>{language === 'ar' ? 'EN' : 'عربي'}</span>
            </button>
            {onBackToDashboard && (
              <button
                type="button"
                onClick={onBackToDashboard}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                {t('nav.dashboard', 'ERP Dashboard')}
              </button>
            )}
            {permissions.canAccessCS && onNavigateToCS && (
              <button
                type="button"
                onClick={onNavigateToCS}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>{t('header.csSystem', 'CS Orders')}</span>
              </button>
            )}
            {permissions.canAccessMRPMaterials && onNavigateToMRP && (
              <button
                type="button"
                onClick={onNavigateToMRP}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
              >
                <Boxes className="w-3.5 h-3.5" />
                <span>{t('nav.materials', 'MRP Materials')}</span>
              </button>
            )}
            {permissions.canAccessPlanningSystem && onNavigateToPlanning && (
              <button
                type="button"
                onClick={onNavigateToPlanning}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
              >
                <Cog className="w-3.5 h-3.5" />
                <span>{t('nav.manufacturing', 'Manufacturing')}</span>
              </button>
            )}
            {permissions.canAccessQualitySystem && onNavigateToQuality && (
              <button
                type="button"
                onClick={onNavigateToQuality}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{t('header.quality', 'Quality QMS')}</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <WarehouseDashboardTab onNavigateTab={(tab) => setActiveTab(tab as WarehouseTabId)} />
          )}
          {activeTab === 'warehouses' && <WarehouseMasterTab />}
          {activeTab === 'items' && <ItemMasterTab />}
          {(activeTab === 'receiving' ||
            activeTab === 'issues' ||
            activeTab === 'returns' ||
            activeTab === 'transfers' ||
            activeTab === 'adjustments' ||
            activeTab === 'ledger') && (
            <OperationsTabs mode={activeTab} onPrintDocument={setPrintableDoc} />
          )}
          {activeTab === 'reels' && <PaperReelsTab onPrintDocument={setPrintableDoc} />}
          {activeTab === 'wip_fg' && <WipFinishedGoodsTab onPrintDocument={setPrintableDoc} />}
          {activeTab === 'reports' && <WarehouseReportsTab onPrintDocument={setPrintableDoc} />}
          {activeTab === 'audit' && <WarehouseAuditPermissionsTab />}
        </main>
      </div>

      {/* Safe In-App Print Preview Modal */}
      {printableDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between print:hidden">
              <div className="text-sm font-bold text-slate-900">Print Document Preview</div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Now</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintableDoc(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-slate-900">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                    Pack-Tec Packaging · Warehouse Management System
                  </div>
                  <h2 className="text-xl font-black text-slate-950 mt-1">{printableDoc.title}</h2>
                  <p className="text-xs text-slate-500">{printableDoc.subtitle}</p>
                </div>
                <div className="text-right">
                  <div className="font-mono font-black text-base text-slate-900">
                    {printableDoc.docNumber}
                  </div>
                  <div className="text-xs text-slate-500">{printableDoc.date}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                {printableDoc.meta.map((m) => (
                  <div key={m.label}>
                    <div className="text-[10px] uppercase font-semibold text-slate-500">{m.label}</div>
                    <div className="text-xs font-bold text-slate-900">{m.value}</div>
                  </div>
                ))}
              </div>

              <table className="w-full text-xs text-left border-collapse border border-slate-200">
                <thead className="bg-slate-100">
                  <tr>
                    {printableDoc.columns.map((c) => (
                      <th key={c} className="px-3 py-2 border border-slate-200 font-bold text-slate-800">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {printableDoc.rows.map((r, i) => (
                    <tr key={i}>
                      {r.map((cell, j) => (
                        <td key={j} className="px-3 py-2 border border-slate-200 text-slate-700">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>

              {printableDoc.notes && (
                <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200">
                  <span className="font-bold">Notes:</span> {printableDoc.notes}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
