import React from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Workflow,
  CalendarDays,
  Boxes,
  CheckCircle2,
  Truck,
  BarChart3,
  LogOut,
  Menu,
  Headphones,
  Cog,
  Layers,
  Warehouse,
  Box,
  ShieldCheck,
} from 'lucide-react';
import { TabType, User } from '../../types';
import { PackTecLogo } from '../common/PackTecLogo';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../i18n/LanguageContext';

interface SidebarProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  currentUser: User;
  onSignOut: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onNavigateSystem?: (system: 'dashboard' | 'cs_system' | 'planning_system' | 'container_optimizer' | 'mrp_materials' | 'warehouse_system' | 'bag_studio_3d' | 'quality_system') => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  currentUser,
  onSignOut,
  isCollapsed,
  onToggleCollapse,
  onNavigateSystem,
  isMobileOpen = false,
  onCloseMobile,
}) => {
  const { permissions } = useAuth();
  const { t, isRTL } = useLanguage();

  const allNavItems: Array<{ id: TabType; label: string; icon: React.ElementType }> = [
    { id: 'overview', label: t('nav.overview', 'Overview'), icon: LayoutDashboard },
    { id: 'sales', label: t('nav.sales', 'Sales Orders'), icon: ShoppingCart },
    { id: 'production', label: t('nav.production', 'Production FollowUp'), icon: Workflow },
    { id: 'machines', label: t('nav.machines', 'Machines Plans'), icon: CalendarDays },
    { id: 'materials', label: t('nav.materials', 'Required Materials'), icon: Boxes },
    { id: 'completed', label: t('nav.completed', 'Completed Orders'), icon: CheckCircle2 },
    { id: 'yard', label: t('nav.yard', 'Export Containers'), icon: Truck },
    { id: 'capacity', label: t('nav.capacity', 'Capacity Analysis'), icon: BarChart3 },
  ];

  const navItems = allNavItems.filter((item) =>
    permissions.allowedDashboardTabs.includes(item.id)
  );

  const hasAnyPortalAccess =
    permissions.canAccessCS ||
    permissions.canAccessPlanningSystem ||
    permissions.canAccessMRPMaterials ||
    permissions.canAccessWarehouseSystem ||
    permissions.canAccessQualitySystem ||
    permissions.canAccessBagStudio ||
    permissions.canAccessContainerOptimizer;

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-xs lg:hidden animate-in fade-in duration-200"
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 ${isRTL ? 'right-0 border-l' : 'left-0 border-r'} z-50 h-screen transition-all duration-300 ease-in-out flex flex-col justify-between bg-[#0B1120] text-slate-300 border-slate-800/80 shadow-2xl ${
          isMobileOpen
            ? 'translate-x-0 w-64'
            : isRTL
            ? 'translate-x-full lg:translate-x-0'
            : '-translate-x-full lg:translate-x-0'
        } ${isCollapsed ? 'lg:w-20' : 'lg:w-64'}`}
      >
      {/* Brand Header */}
      <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800/80 bg-slate-900/40">
          {!isCollapsed ? (
            <PackTecLogo size="sm" variant="dark" />
          ) : (
            <div className="mx-auto flex items-center justify-center">
              <PackTecLogo size="sm" variant="dark" emblemOnly={true} />
            </div>
          )}

          <button
            onClick={onToggleCollapse}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        {/* Dedicated Portals Section */}
        {onNavigateSystem && hasAnyPortalAccess && (
          <div className="px-3 pt-4 pb-2 border-b border-slate-800/60">
            {!isCollapsed && (
              <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Layers className="w-3 h-3 text-emerald-400" />
                <span>{t('nav.dedicatedPortals', 'Dedicated Portals')}</span>
              </div>
            )}
            <div className="space-y-1.5">
              {permissions.canAccessCS && (
                <button
                  onClick={() => onNavigateSystem('cs_system')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-500/30 hover:border-emerald-400/60 ${
                    isCollapsed ? 'justify-center px-0' : ''
                  }`}
                  title={t('nav.csSystem', 'Customer Service Orders Management')}
                >
                  <Headphones className="w-4 h-4 text-emerald-400 shrink-0" />
                  {!isCollapsed && (
                    <div className={`flex-1 flex items-center justify-between ${isRTL ? 'text-right' : 'text-left'}`}>
                      <span className="truncate">{t('nav.csClassic', 'CS Classic')}</span>
                      <span className="text-[9px] bg-emerald-500 text-slate-950 font-black px-1.5 py-0.2 rounded-full">
                        Live
                      </span>
                    </div>
                  )}
                </button>
              )}

              {permissions.canAccessPlanningSystem && (
                <button
                  onClick={() => onNavigateSystem('planning_system')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-indigo-950/40 hover:bg-indigo-900/60 text-indigo-300 border border-indigo-500/30 hover:border-indigo-400/60 ${
                    isCollapsed ? 'justify-center px-0' : ''
                  }`}
                  title={t('nav.planningSystem', 'Packtec Production Planning & Scheduling')}
                >
                  <Cog className="w-4 h-4 text-indigo-400 shrink-0" />
                  {!isCollapsed && (
                    <div className={`flex-1 flex items-center justify-between ${isRTL ? 'text-right' : 'text-left'}`}>
                      <span className="truncate">{t('nav.manufacturing', 'Manufacturing')}</span>
                      <span className="text-[9px] bg-indigo-500 text-white font-black px-1.5 py-0.2 rounded-full">
                        Lines
                      </span>
                    </div>
                  )}
                </button>
              )}

              {permissions.canAccessMRPMaterials && (
                <button
                  onClick={() => onNavigateSystem('mrp_materials')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-teal-950/40 hover:bg-teal-900/60 text-teal-300 border border-teal-500/30 hover:border-teal-400/60 ${
                    isCollapsed ? 'justify-center px-0' : ''
                  }`}
                  title={t('nav.mrpMaterials', 'MRP Materials Tracking & Daily ERP Warehouse Sync')}
                >
                  <Warehouse className="w-4 h-4 text-teal-400 shrink-0" />
                  {!isCollapsed && (
                    <div className={`flex-1 flex items-center justify-between ${isRTL ? 'text-right' : 'text-left'}`}>
                      <span className="truncate">{t('nav.materials', 'MRP Materials')}</span>
                      <span className="text-[9px] bg-teal-500 text-slate-950 font-black px-1.5 py-0.2 rounded-full">
                        Stock
                      </span>
                    </div>
                  )}
                </button>
              )}

              {permissions.canAccessWarehouseSystem && (
                <button
                  onClick={() => onNavigateSystem('warehouse_system')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-sky-950/40 hover:bg-sky-900/60 text-sky-300 border border-sky-500/30 hover:border-sky-400/60 ${
                    isCollapsed ? 'justify-center px-0' : ''
                  }`}
                  title="Official Warehouse Management System (Single Source of Truth)"
                >
                  <Warehouse className="w-4 h-4 text-sky-400 shrink-0" />
                  {!isCollapsed && (
                    <div className={`flex-1 flex items-center justify-between ${isRTL ? 'text-right' : 'text-left'}`}>
                      <span className="truncate">{t('nav.warehouseWms', 'Warehouse WMS')}</span>
                      <span className="text-[9px] bg-sky-500 text-slate-950 font-black px-1.5 py-0.2 rounded-full">
                        WMS
                      </span>
                    </div>
                  )}
                </button>
              )}

              {permissions.canAccessQualitySystem && (
                <button
                  onClick={() => onNavigateSystem('quality_system')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-500/30 hover:border-emerald-400/60 ${
                    isCollapsed ? 'justify-center px-0' : ''
                  }`}
                  title={t('nav.qualitySystem', 'Quality Management System (QMS)')}
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  {!isCollapsed && (
                    <div className={`flex-1 flex items-center justify-between ${isRTL ? 'text-right' : 'text-left'}`}>
                      <span className="truncate">{t('nav.qualitySystem', 'Quality QMS')}</span>
                      <span className="text-[9px] bg-emerald-500 text-slate-950 font-black px-1.5 py-0.2 rounded-full">
                        QMS
                      </span>
                    </div>
                  )}
                </button>
              )}

              {permissions.canAccessBagStudio && (
                <button
                  onClick={() => onNavigateSystem('bag_studio_3d')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-amber-950/40 hover:bg-amber-900/60 text-amber-300 border border-amber-500/30 hover:border-amber-400/60 ${
                    isCollapsed ? 'justify-center px-0' : ''
                  }`}
                  title="PACKTEC 3D Bag Studio"
                >
                  <Box className="w-4 h-4 text-amber-400 shrink-0" />
                  {!isCollapsed && (
                    <div className={`flex-1 flex items-center justify-between ${isRTL ? 'text-right' : 'text-left'}`}>
                      <span className="truncate">{t('nav.bagStudio3d', '3D Bag Studio')}</span>
                      <span className="text-[9px] bg-amber-500 text-slate-950 font-black px-1.5 py-0.2 rounded-full">
                        3D
                      </span>
                    </div>
                  )}
                </button>
              )}

              {permissions.canAccessContainerOptimizer && (
                <button
                  onClick={() => onNavigateSystem('container_optimizer')}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-amber-950/40 hover:bg-amber-900/60 text-amber-300 border border-amber-500/30 hover:border-amber-400/60 ${
                    isCollapsed ? 'justify-center px-0' : ''
                  }`}
                  title="3D Container Loading & CoG Optimizer"
                >
                  <Boxes className="w-4 h-4 text-amber-400 shrink-0" />
                  {!isCollapsed && (
                    <div className={`flex-1 flex items-center justify-between ${isRTL ? 'text-right' : 'text-left'}`}>
                      <span className="truncate">{t('nav.containerOptimizer', '3D Optimizer')}</span>
                      <span className="text-[9px] bg-amber-500 text-slate-950 font-black px-1.5 py-0.2 rounded-full">
                        Load
                      </span>
                    </div>
                  )}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Core Operations Nav Links */}
        <div className="p-3">
          {!isCollapsed && (
            <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {permissions.isSalesOnly
                ? t('nav.salesWorkspace', 'Sales Workspace')
                : t('nav.operationsHub', 'Operations Hub')}
            </div>
          )}
          <nav
            role="tablist"
            aria-orientation="vertical"
            aria-label="Dashboard Sections"
            className="space-y-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    if (onNavigateSystem) onNavigateSystem('dashboard');
                    onTabChange(item.id);
                    if (onCloseMobile) onCloseMobile();
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all duration-200 cursor-pointer relative group ${
                    isActive
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-900/50'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                  } ${isCollapsed ? 'justify-center px-0' : ''}`}
                  title={isCollapsed ? item.label : undefined}
                >
                  {/* Subtle active bar indicator */}
                  {isActive && !isCollapsed && (
                    <span
                      className={`absolute w-1 h-5 bg-emerald-400 ${
                        isRTL ? '-right-3 rounded-l-full' : '-left-3 rounded-r-full'
                      }`}
                    />
                  )}
                  <Icon
                    className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 transition-colors ${
                      isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                    }`}
                  />
                  {!isCollapsed && (
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* User Profile Footer Card */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-900/50">
        {!isCollapsed ? (
          <div className="bg-[#090E17] rounded-2xl p-3 border border-slate-800/80 flex flex-col gap-2.5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-md shadow-emerald-900/30">
                {currentUser.initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <div className="text-xs font-bold text-white truncate">{currentUser.name}</div>
                  <span className="text-[10px] text-emerald-400 font-semibold px-1.5 py-0.2 bg-emerald-950/60 border border-emerald-500/30 rounded shrink-0">
                    {permissions.roleLabel}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 truncate font-mono">
                  {currentUser.email}
                </div>
              </div>
            </div>

            <button
              onClick={onSignOut}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-slate-800/60 hover:bg-red-500/10 text-slate-300 hover:text-red-400 border border-slate-700/50 hover:border-red-500/30 text-xs font-medium transition-all cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t('nav.signOut', 'Sign Out')}</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div
              className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white font-bold text-xs shadow-md"
              title={`${currentUser.name} (${currentUser.role})`}
            >
              {currentUser.initials}
            </div>
            <button
              onClick={onSignOut}
              className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              title={t('nav.signOut', 'Sign Out')}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </aside>
    </>
  );
};
