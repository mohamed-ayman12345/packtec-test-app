import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Cog,
  Command,
  FileCheck,
  FileSpreadsheet,
  Globe,
  Headphones,
  LayoutDashboard,
  Layers,
  Lock,
  LogOut,
  Menu,
  MessageSquareWarning,
  PackageCheck,
  Printer,
  RotateCcw,
  Scissors,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Warehouse,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useErpData } from '../../contexts/ErpDataContext';
import { useLanguage } from '../../i18n/LanguageContext';
import { detectOverdueCapas } from '../../services/qualityEngine';
import { QualityStage } from '../../types';
import { PackTecLogo } from '../common/PackTecLogo';
import { QualityHoldReleasePanels } from './QualityHoldReleasePanels';
import { QualityInspectionPanels } from './QualityInspectionPanels';
import { QualityNcrCapaPanels } from './QualityNcrCapaPanels';
import { QualityReportsAndSettings } from './QualityReportsAndSettings';
import { QualityGlobalFilters, QualityScreenId } from './qualityUiHelpers';

interface QualitySystemViewProps {
  initialScreen?: QualityScreenId;
  initialJobOrderFilter?: string;
  onConsumeInitialParams?: () => void;
  onBackToDashboard?: () => void;
  onNavigateToCS?: () => void;
  onNavigateToPlanning?: () => void;
  onNavigateToWarehouse?: () => void;
  onOpenGlobalSearch?: () => void;
}

export const QualitySystemView: React.FC<QualitySystemViewProps> = ({
  initialScreen,
  initialJobOrderFilter,
  onConsumeInitialParams,
  onBackToDashboard,
  onNavigateToCS,
  onNavigateToPlanning,
  onNavigateToWarehouse,
  onOpenGlobalSearch,
}) => {
  const { user, permissions, signOut } = useAuth();
  const { language, toggleLanguage, t, isRTL } = useLanguage();
  const {
    csOrders,
    allMachineDefinitions,
    qualityNonconformances,
    qualityHolds,
    qualityCapas,
    qualityReleases,
  } = useErpData();

  const [activeScreen, setActiveScreen] = useState<QualityScreenId>(initialScreen || 'overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [filters, setFilters] = useState<QualityGlobalFilters>({
    search: '',
    jobOrderNumber: initialJobOrderFilter || '',
    stage: 'ALL',
    machine: '',
    shift: '',
    dateFrom: '',
    dateTo: '',
  });

  React.useEffect(() => {
    if (initialScreen || initialJobOrderFilter) {
      if (initialScreen) setActiveScreen(initialScreen);
      if (initialJobOrderFilter) {
        setFilters((prev) => ({ ...prev, jobOrderNumber: initialJobOrderFilter }));
      }
      if (onConsumeInitialParams) onConsumeInitialParams();
    }
  }, [initialScreen, initialJobOrderFilter, onConsumeInitialParams]);

  const showFeedback = (msg: string, type: 'success' | 'error' = 'success') => {
    setFeedback({ msg, type });
    setTimeout(() => {
      setFeedback((cur) => (cur?.msg === msg ? null : cur));
    }, 5000);
  };

  const alerts = useMemo(() => {
    const openNcrs = qualityNonconformances.filter((n) => n.status !== 'Closed').length;
    const activeHolds = qualityHolds.filter(
      (h) => h.status === 'Active' || h.status === 'Partially Released'
    ).length;
    const pendingReleases = qualityReleases.filter((r) => r.status === 'Pending').length;
    const overdueCapas = detectOverdueCapas(qualityCapas).length;
    return { openNcrs, activeHolds, pendingReleases, overdueCapas };
  }, [qualityNonconformances, qualityHolds, qualityReleases, qualityCapas]);

  const navGroups: Array<{
    title: string;
    items: Array<{ id: QualityScreenId; label: string; icon: React.ElementType; badge?: number }>;
  }> = [
    {
      title: t('qms.group.overview', 'Executive Quality'),
      items: [{ id: 'overview', label: t('qms.screen.overview', '1. Quality Overview Dashboard'), icon: LayoutDashboard }],
    },
    {
      title: t('qms.group.inspections', 'Stage Inspections (7 Gates)'),
      items: [
        { id: 'incoming', label: t('qms.screen.incoming', '2. Incoming Material QC (IQC)'), icon: PackageCheck },
        { id: 'pre_production', label: t('qms.screen.preProduction', '3. Pre-Production QC Readiness'), icon: ShieldCheck },
        { id: 'printing', label: t('qms.screen.printing', '4. Printing Quality Control'), icon: Printer },
        { id: 'slitting', label: t('qms.screen.slitting', '5. Slitting & Reel QC'), icon: Scissors },
        { id: 'converting', label: t('qms.screen.converting', '6. Converting & Bag QC'), icon: Cog },
        { id: 'final', label: t('qms.screen.final', '7. Final Inspection & AQL (FQC)'), icon: FileCheck },
      ],
    },
    {
      title: t('qms.group.specs', 'Standards, Plans & Results'),
      items: [
        { id: 'plans', label: t('qms.screen.plans', '8. Standards & Inspection Plans'), icon: Sliders },
        { id: 'results', label: t('qms.screen.results', '9. Inspection Results & Evidence'), icon: ClipboardCheck },
      ],
    },
    {
      title: t('qms.group.governance', 'NCR, CAPA & Disposition'),
      items: [
        { id: 'defects', label: t('qms.screen.defects', '10. Defect Categories & Pareto'), icon: BarChart3 },
        { id: 'ncr', label: t('qms.screen.ncr', '11. Nonconformance Reports (NCR)'), icon: ShieldAlert, badge: alerts.openNcrs },
        { id: 'capa', label: t('qms.screen.capa', '12. CAPA (5 Whys & Fishbone)'), icon: Layers, badge: alerts.overdueCapas },
        { id: 'holds', label: t('qms.screen.holds', '13. Quarantine & Quality Holds'), icon: Lock, badge: alerts.activeHolds },
        { id: 'rework', label: t('qms.screen.rework', '14. Rework Orders'), icon: RotateCcw },
      ],
    },
    {
      title: t('qms.group.release', 'Release, Suppliers & Voice'),
      items: [
        { id: 'releases', label: t('qms.screen.releases', '15. Quality Releases & CoA'), icon: CheckCircle2, badge: alerts.pendingReleases },
        { id: 'suppliers', label: t('qms.screen.suppliers', '16. Supplier Quality Ratings'), icon: Award },
        { id: 'complaints', label: t('qms.screen.complaints', '17. Customer Quality Complaints'), icon: MessageSquareWarning },
      ],
    },
    {
      title: t('qms.group.analytics', 'Reports & Governance'),
      items: [
        { id: 'reports', label: t('qms.screen.reports', '18. Quality Reports & Integrity Audit'), icon: FileSpreadsheet },
        { id: 'settings', label: t('qms.screen.settings', '19. QMS Rules, AQL & Permissions'), icon: Settings },
      ],
    },
  ];

  const renderActiveScreen = () => {
    if (
      activeScreen === 'overview' ||
      activeScreen === 'incoming' ||
      activeScreen === 'pre_production' ||
      activeScreen === 'printing' ||
      activeScreen === 'slitting' ||
      activeScreen === 'converting' ||
      activeScreen === 'final' ||
      activeScreen === 'plans' ||
      activeScreen === 'results'
    ) {
      return (
        <QualityInspectionPanels
          activeScreen={activeScreen}
          filters={filters}
          onSelectScreen={setActiveScreen}
          onFeedback={showFeedback}
        />
      );
    }
    if (activeScreen === 'defects' || activeScreen === 'ncr' || activeScreen === 'capa') {
      return (
        <QualityNcrCapaPanels
          activeScreen={activeScreen}
          filters={filters}
          onFeedback={showFeedback}
        />
      );
    }
    if (
      activeScreen === 'holds' ||
      activeScreen === 'rework' ||
      activeScreen === 'releases' ||
      activeScreen === 'suppliers' ||
      activeScreen === 'complaints'
    ) {
      return (
        <QualityHoldReleasePanels
          activeScreen={activeScreen}
          filters={filters}
          onFeedback={showFeedback}
        />
      );
    }
    return (
      <QualityReportsAndSettings
        activeScreen={activeScreen}
        filters={filters}
        onFeedback={showFeedback}
      />
    );
  };

  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="min-h-screen bg-slate-50 flex flex-col lg:flex-row text-slate-800">
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/70 lg:hidden"
        />
      )}

      {/* Left / Right Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 ${isRTL ? 'right-0 border-l' : 'left-0 border-r'} z-50 h-screen w-72 bg-[#0B1120] text-slate-300 border-slate-800 flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : isRTL ? 'translate-x-full lg:translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
          <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800">
            <PackTecLogo size="sm" variant="dark" />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 space-y-4">
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-1">
                <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {group.title}
                </div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeScreen === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveScreen(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        active ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums shrink-0 ${
                          active ? 'bg-white text-emerald-800' : 'bg-amber-500/20 text-amber-300'
                        }`}>
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="p-3 border-t border-slate-800 bg-slate-900/50 text-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-white truncate">{user?.name}</span>
            <span className="font-mono text-[10px] text-emerald-400 shrink-0">{permissions.qualityRole}</span>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="w-full py-1.5 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t('nav.signOut', 'Sign Out')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 border border-slate-200 rounded-lg text-slate-600 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900">
                {t('qms.title', 'Quality Management System (QMS)')}
              </h1>
              <p className="text-xs text-slate-500">
                {t('qms.subtitle', 'ISO 2859-1 Inspection, Nonconformance, CAPA & Release Governance')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenGlobalSearch && (
              <button
                type="button"
                onClick={onOpenGlobalSearch}
                className="px-2.5 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Command className="w-3.5 h-3.5 text-emerald-400" />
                <span>{t('common.jobOrder', 'Job #')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleLanguage}
              className="px-2.5 py-1.5 border border-slate-200 bg-slate-50 hover:bg-slate-100 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              <span>{language === 'ar' ? 'EN' : 'عربي'}</span>
            </button>
            {onBackToDashboard && (
              <button
                type="button"
                onClick={onBackToDashboard}
                className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {t('nav.dashboard', 'Dashboard')}
              </button>
            )}
            {onNavigateToCS && permissions.canAccessCS && (
              <button
                type="button"
                onClick={onNavigateToCS}
                className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Headphones className="w-3.5 h-3.5 text-emerald-600" />
                <span>CS</span>
              </button>
            )}
            {onNavigateToPlanning && permissions.canAccessPlanningSystem && (
              <button
                type="button"
                onClick={onNavigateToPlanning}
                className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Cog className="w-3.5 h-3.5 text-indigo-600" />
                <span>Planning</span>
              </button>
            )}
            {onNavigateToWarehouse && permissions.canAccessWarehouseSystem && (
              <button
                type="button"
                onClick={onNavigateToWarehouse}
                className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Warehouse className="w-3.5 h-3.5 text-sky-600" />
                <span>WMS</span>
              </button>
            )}
          </div>
        </header>

        {/* Global Cross-Module QMS Filter Bar */}
        <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center gap-2 text-xs">
          <div className="relative min-w-[180px] flex-1 max-w-xs">
            <Search className={`w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 ${isRTL ? 'right-2.5' : 'left-2.5'}`} />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
              placeholder={isRTL ? 'بحث في الفحوص، NCR، الرولات...' : 'Search inspections, NCRs, reels...'}
              className={`w-full py-1.5 border border-slate-200 rounded-lg bg-slate-50 ${isRTL ? 'pr-8 pl-2.5' : 'pl-8 pr-2.5'}`}
            />
          </div>
          <select
            value={filters.jobOrderNumber}
            onChange={(e) => setFilters((f) => ({ ...f, jobOrderNumber: e.target.value }))}
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
          >
            <option value="">{isRTL ? 'كل أوامر الشغل' : 'All Job Orders'}</option>
            {csOrders.map((o) => {
              const jn = o.jobOrderNumber || o.id;
              return <option key={o.id} value={jn}>{jn} — {o.clientName || o.client}</option>;
            })}
          </select>
          <select
            value={filters.stage}
            onChange={(e) => setFilters((f) => ({ ...f, stage: e.target.value as QualityStage | 'ALL' }))}
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">{isRTL ? 'كل المراحل' : 'All Stages'}</option>
            <option value="IQC">IQC</option>
            <option value="PRE_PRODUCTION">PRE_PRODUCTION</option>
            <option value="PRINTING">PRINTING</option>
            <option value="SLITTING">SLITTING</option>
            <option value="CONVERTING">CONVERTING</option>
            <option value="FQC">FQC</option>
          </select>
          <select
            value={filters.machine}
            onChange={(e) => setFilters((f) => ({ ...f, machine: e.target.value }))}
            className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
          >
            <option value="">{t('common.allMachines', 'All Machines')}</option>
            {allMachineDefinitions.map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}
          </select>
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
            className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white font-mono"
            title={t('qms.filter.from', 'From')}
          />
          <input
            type="date"
            value={filters.dateTo}
            onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
            className="px-2 py-1.5 border border-slate-200 rounded-lg bg-white font-mono"
            title={t('qms.filter.to', 'To')}
          />
          <button
            type="button"
            onClick={() =>
              setFilters({
                search: '',
                jobOrderNumber: '',
                stage: 'ALL',
                machine: '',
                shift: '',
                dateFrom: '',
                dateTo: '',
              })
            }
            className="px-2.5 py-1.5 text-slate-600 hover:text-slate-900 font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            {t('common.resetFilters', 'Clear Filters')}
          </button>
        </div>

        {/* Inline Action Feedback Banner */}
        {feedback && (
          <div className={`mx-4 sm:mx-6 mt-4 p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}>
            {feedback.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>{feedback.msg}</span>
          </div>
        )}

        {/* Active QMS Screen Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {renderActiveScreen()}
        </main>
      </div>
    </div>
  );
};
