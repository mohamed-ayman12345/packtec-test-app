import React from 'react';
import {
  Search,
  UploadCloud,
  Users,
  Headphones,
  Cog,
  Sparkles,
  Command,
  Menu,
  Warehouse,
  Globe,
  Box,
  ShieldCheck,
} from 'lucide-react';
import { TabType } from '../../types';
import { RealtimeControlWidget } from '../common/RealtimeControlWidget';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../i18n/LanguageContext';

interface HeaderProps {
  activeTab: TabType;
  title: string;
  displayMode: 'full' | 'simple';
  onToggleDisplayMode: (mode: 'full' | 'simple') => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onOpenModal: (modal: 'upload' | 'users' | 'cs' | 'manufacturing') => void;
  onOpenGlobalSearch?: () => void;
  onNavigateToCS?: () => void;
  onNavigateToManufacturing?: () => void;
  onNavigateToWarehouse?: () => void;
  onNavigateToQuality?: () => void;
  onNavigateToBagStudio?: () => void;
  deliveryTypeFilter?: 'all' | 'direct' | 'scheduled';
  onDeliveryTypeChange?: (type: 'all' | 'direct' | 'scheduled') => void;
  onToggleSidebar?: () => void;
  isSidebarOpen?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  title,
  displayMode,
  onToggleDisplayMode,
  searchQuery,
  onSearchChange,
  onOpenModal,
  onOpenGlobalSearch,
  onNavigateToCS,
  onNavigateToManufacturing,
  onNavigateToWarehouse,
  onNavigateToQuality,
  onNavigateToBagStudio,
  deliveryTypeFilter,
  onDeliveryTypeChange,
  onToggleSidebar,
  isSidebarOpen,
}) => {
  const { permissions } = useAuth();
  const { language, toggleLanguage, t, isRTL } = useLanguage();
  const hasQuickActions =
    permissions.canUploadInventory ||
    permissions.canManageUsers ||
    permissions.canAccessCS ||
    permissions.canAccessWarehouseSystem ||
    permissions.canAccessQualitySystem ||
    permissions.canAccessPlanningSystem;

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-xl border-b border-slate-200/90 px-3 sm:px-6 py-3 transition-all shadow-xs">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        {/* Left Side: Hamburger, Title, and Mode Toggles */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-5">
          {onToggleSidebar && (
            <button
              onClick={onToggleSidebar}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
              title="Toggle Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}

          <div className="flex items-center gap-2 sm:gap-2.5">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50 shrink-0" />
            <h1 className="text-lg sm:text-2xl font-black text-slate-900 tracking-tight">
              {title}
            </h1>
          </div>

          {/* Mode Switcher */}
          {permissions.canAccessSimpleMode && (
            <div
              role="tablist"
              aria-label="Display Mode"
              className="inline-flex items-center p-1 bg-slate-100/90 rounded-xl border border-slate-200/80 shadow-inner"
            >
              <button
                type="button"
                role="tab"
                aria-selected={displayMode === 'full'}
                onClick={() => onToggleDisplayMode('full')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  displayMode === 'full'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('header.fullMode', 'Full Mode')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={displayMode === 'simple'}
                onClick={() => onToggleDisplayMode('simple')}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  displayMode === 'simple'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t('header.simpleMode', 'Simple Mode')}
              </button>
            </div>
          )}

          {/* Top Quick Actions (Upload On-Hand, Manage Users, CS System, Manufacturing) */}
          {hasQuickActions && (
            <div className={`hidden xl:flex items-center gap-2 border-slate-200 ${isRTL ? 'pr-3 border-r' : 'pl-3 border-l'}`}>
              {permissions.canUploadInventory && (
                <button
                  onClick={() => onOpenModal('upload')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80 rounded-xl text-xs font-bold transition-all hover:border-slate-300 cursor-pointer shadow-xs"
                >
                  <UploadCloud className="w-3.5 h-3.5 text-slate-600" />
                  <span>{t('header.uploadOnHand', 'Upload On-Hand')}</span>
                </button>
              )}

              {permissions.canManageUsers && (
                <button
                  onClick={() => onOpenModal('users')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80 rounded-xl text-xs font-bold transition-all hover:border-slate-300 cursor-pointer shadow-xs"
                >
                  <Users className="w-3.5 h-3.5 text-slate-600" />
                  <span>{t('header.manageUsers', 'Manage Users')}</span>
                </button>
              )}

              {/* CS System Button with Vibrant Emerald Gradient */}
              {permissions.canAccessCS && (
                <button
                  onClick={() => {
                    if (onNavigateToCS) {
                      onNavigateToCS();
                    } else {
                      onOpenModal('cs');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white rounded-xl text-xs font-extrabold transition-all shadow-md shadow-emerald-500/25 active:scale-[0.98] cursor-pointer"
                  title={t('nav.csSystem', 'Open full Customer Service Orders Management Module')}
                >
                  <Headphones className="w-3.5 h-3.5 text-emerald-100" />
                  <span>{t('header.csSystem', 'CS System')}</span>
                </button>
              )}

              {/* Manufacturing Button with Vibrant Electric Indigo Gradient */}
              {permissions.canAccessPlanningSystem && (
                <button
                  onClick={() => {
                    if (onNavigateToManufacturing) {
                      onNavigateToManufacturing();
                    } else {
                      onOpenModal('manufacturing');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-indigo-600 via-indigo-500 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white rounded-xl text-xs font-extrabold transition-all shadow-md shadow-indigo-500/25 active:scale-[0.98] cursor-pointer"
                  title={t('nav.planningSystem', 'Open full Packtec Manufacturing Planning & Scheduling Module')}
                >
                  <Cog className="w-3.5 h-3.5 text-indigo-100" />
                  <span>{t('header.manufacturing', 'Manufacturing')}</span>
                </button>
              )}

              {permissions.canAccessWarehouseSystem && onNavigateToWarehouse && (
                <button
                  onClick={onNavigateToWarehouse}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-500 hover:to-teal-500 text-white rounded-xl text-xs font-extrabold transition-all shadow-md shadow-sky-500/25 active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
                  title={t('nav.warehouseWms', 'Open full Warehouse Management System (WMS)')}
                >
                  <Warehouse className="w-3.5 h-3.5 text-sky-100" />
                  <span>{t('header.wms', 'WMS')}</span>
                </button>
              )}

              {permissions.canAccessQualitySystem && onNavigateToQuality && (
                <button
                  onClick={onNavigateToQuality}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-emerald-700 to-emerald-500 hover:from-emerald-600 hover:to-emerald-400 text-white rounded-xl text-xs font-extrabold transition-all shadow-md shadow-emerald-500/25 active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
                  title={t('nav.qualitySystem', 'Open Quality Management System (QMS)')}
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-100" />
                  <span>{t('header.quality', 'Quality (QMS)')}</span>
                </button>
              )}

              {permissions.canAccessBagStudio && onNavigateToBagStudio && (
                <button
                  onClick={onNavigateToBagStudio}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-amber-600 to-orange-500 hover:from-amber-500 hover:to-orange-400 text-white rounded-xl text-xs font-extrabold transition-all shadow-md shadow-amber-500/25 active:scale-[0.98] cursor-pointer"
                  title="Open PACKTEC 3D Bag Studio"
                >
                  <Box className="w-3.5 h-3.5 text-amber-100" />
                  <span>{t('nav.bagStudio3d', '3D Studio')}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right Side: Delivery Type filter & Global Search */}
        <div className="flex flex-wrap items-center gap-3">
          {activeTab === 'overview' && onDeliveryTypeChange && !permissions.isSalesOnly && (
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-500 font-semibold hidden sm:inline">
                {t('header.delivery', 'Delivery:')}
              </span>
              <div
                role="tablist"
                aria-label="Delivery Filter"
                className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={deliveryTypeFilter === 'all'}
                  onClick={() => onDeliveryTypeChange('all')}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    deliveryTypeFilter === 'all'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('header.allOrders', 'All Orders')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={deliveryTypeFilter === 'direct'}
                  onClick={() => onDeliveryTypeChange('direct')}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    deliveryTypeFilter === 'direct'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('header.direct', 'Direct')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={deliveryTypeFilter === 'scheduled'}
                  onClick={() => onDeliveryTypeChange('scheduled')}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                    deliveryTypeFilter === 'scheduled'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('header.scheduled', 'Scheduled')}
                </button>
              </div>
            </div>
          )}

          {/* Real-time Polling / WebSocket Control Widget */}
          <RealtimeControlWidget />

          {/* Language Switcher AR / EN */}
          <button
            type="button"
            onClick={toggleLanguage}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 cursor-pointer"
            title={t('common.language', 'Language')}
          >
            <Globe className="w-3.5 h-3.5 text-emerald-600" />
            <span>{language === 'ar' ? 'EN' : 'عربي'}</span>
          </button>

          {/* Global Job Order Search Trigger (Ctrl+K) */}
          {onOpenGlobalSearch && (
            <button
              type="button"
              onClick={onOpenGlobalSearch}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
              title={t('common.searchJobOrder', 'Search Job Order (Ctrl+K)')}
            >
              <Command className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">{t('common.jobOrder', 'Job #')}</span>
            </button>
          )}

          {/* Search Bar with clear indicator and shortcut hint */}
          <div className="relative min-w-[200px] sm:w-56 lg:w-64">
            <Search
              className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                isRTL ? 'right-3.5' : 'left-3.5'
              }`}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t('header.searchPlaceholder', 'Search orders, customers...')}
              className={`w-full py-2 bg-slate-50/90 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 font-medium placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all shadow-xs ${
                isRTL ? 'pr-10 pl-12' : 'pl-10 pr-12'
              }`}
            />
            {searchQuery ? (
              <button
                onClick={() => onSearchChange('')}
                className={`absolute top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs px-1.5 py-0.5 rounded cursor-pointer ${
                  isRTL ? 'left-2.5' : 'right-2.5'
                }`}
              >
                ✕
              </button>
            ) : (
              <span
                className={`hidden sm:inline absolute top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-400 border border-slate-200 bg-white px-1.5 py-0.5 rounded shadow-2xs ${
                  isRTL ? 'left-2.5' : 'right-2.5'
                }`}
              >
                ⌘K
              </span>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
