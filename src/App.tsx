/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LoginView } from './components/auth/LoginView';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { OverviewView } from './components/views/OverviewView';
import { SalesOrdersView } from './components/views/SalesOrdersView';
import { BacklogSummaryView } from './components/views/BacklogSummaryView';
import { SimpleModeView } from './components/views/SimpleModeView';
import { ProductionFollowUpView } from './components/views/ProductionFollowUpView';
import { MachinesPlansView } from './components/views/MachinesPlansView';
import { RequiredMaterialsView } from './components/views/RequiredMaterialsView';
import { CompletedOrdersView } from './components/views/CompletedOrdersView';
import { ExportContainersView } from './components/views/ExportContainersView';
import { CapacityAnalysisView } from './components/views/CapacityAnalysisView';
import { CSSystemView } from './components/views/CSSystemView';
import { PlanningSystemView } from './components/views/PlanningSystemView';
import { MRPMaterialsView } from './components/views/MRPMaterialsView';
import { WarehouseSystemView, WarehouseTabId } from './components/warehouse/WarehouseSystemView';
import { QualitySystemView } from './components/quality/QualitySystemView';
import { PacktecBagStudioView } from './components/studio3d/PacktecBagStudioView';
import { ContainerOptimizer } from './components/optimizer/ContainerOptimizer';
import { OrderItemSKU, PackedPlanResult } from './components/optimizer/types';
import { OrderDetailsModal } from './components/modals/OrderDetailsModal';
import { ActionModals } from './components/modals/ActionModals';
import { GlobalJobOrderSearchModal } from './components/common/GlobalJobOrderSearchModal';
import { TabType, Order } from './types';
import { RealtimeToastContainer } from './components/common/RealtimeToastContainer';
import { useAuth } from './contexts/AuthContext';
import { useErpData } from './contexts/ErpDataContext';
import { getDefaultLandingSystem } from './utils/rbac';
import { useGlobalKeyboardNavigation } from './hooks/useGlobalKeyboardNavigation';
import { useLanguage } from './i18n/LanguageContext';

export default function App() {
  useGlobalKeyboardNavigation();
  const {
    user,
    isAuthReady,
    signOut,
    setActiveDisplayUser,
    permissions,
    isImpersonating,
  } = useAuth();
  const { orders, planningJobs, saveContainerPlan } = useErpData();
  const { t, isRTL } = useLanguage();

  // System routing: Main ERP Dashboard, CS System, Manufacturing Planning, MRP Materials, Warehouse WMS, Quality QMS, 3D Bag Studio, or 3D Container Optimizer
  const [currentSystem, setCurrentSystem] = useState<
    'dashboard' | 'cs_system' | 'planning_system' | 'container_optimizer' | 'mrp_materials' | 'warehouse_system' | 'bag_studio_3d' | 'quality_system'
  >('planning_system');
  const [pendingOpenOrderId, setPendingOpenOrderId] = useState<string | null>(null);
  const [pendingBagStudioJobOrder, setPendingBagStudioJobOrder] = useState<string | null>(null);
  const [pendingWarehouseTab, setPendingWarehouseTab] = useState<WarehouseTabId | undefined>(undefined);
  const [pendingQualityJobOrder, setPendingQualityJobOrder] = useState<string | undefined>(undefined);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);

  // Navigation & View state
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [isBacklogSubView, setIsBacklogSubView] = useState<boolean>(false);
  const [displayMode, setDisplayMode] = useState<'full' | 'simple'>('full');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [deliveryTypeFilter, setDeliveryTypeFilter] = useState<'all' | 'direct' | 'scheduled'>('all');

  // Modals state
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [activeModal, setActiveModal] = useState<'upload' | 'users' | 'cs' | 'manufacturing' | null>(null);

  const lastIdentityKeyRef = useRef<string>('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsGlobalSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape' && isGlobalSearchOpen) {
        setIsGlobalSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isGlobalSearchOpen]);

  // Enforce RBAC routing whenever the authenticated or impersonated user changes
  useEffect(() => {
    if (!user) {
      lastIdentityKeyRef.current = '';
      return;
    }

    const identityKey = `${user.uid || ''}:${user.email}:${user.planningRole || ''}:${user.csRole || ''}:${user.department || ''}:${isImpersonating}`;
    const defaultSys = getDefaultLandingSystem(permissions);

    if (lastIdentityKeyRef.current !== identityKey) {
      lastIdentityKeyRef.current = identityKey;
      setCurrentSystem(defaultSys);
      setDisplayMode('full');
      setIsBacklogSubView(false);
      if (permissions.allowedDashboardTabs.length > 0) {
        setActiveTab(permissions.allowedDashboardTabs[0]);
      }
      return;
    }

    if (currentSystem === 'cs_system' && !permissions.canAccessCS) {
      setCurrentSystem(defaultSys);
    } else if (currentSystem === 'planning_system' && !permissions.canAccessPlanningSystem) {
      setCurrentSystem(defaultSys);
    } else if (currentSystem === 'mrp_materials' && !permissions.canAccessMRPMaterials) {
      setCurrentSystem(defaultSys);
    } else if (currentSystem === 'warehouse_system' && !permissions.canAccessWarehouseSystem) {
      setCurrentSystem(defaultSys);
    } else if (currentSystem === 'quality_system' && !permissions.canAccessQualitySystem) {
      setCurrentSystem(defaultSys);
    } else if (currentSystem === 'bag_studio_3d' && !permissions.canAccessBagStudio) {
      setCurrentSystem(defaultSys);
    } else if (
      currentSystem === 'container_optimizer' &&
      !permissions.canAccessContainerOptimizer
    ) {
      setCurrentSystem(defaultSys);
    } else if (permissions.isSalesOnly && currentSystem !== 'dashboard') {
      setCurrentSystem('dashboard');
    }

    if (!permissions.canAccessSimpleMode && displayMode === 'simple') {
      setDisplayMode('full');
    }

    if (
      permissions.allowedDashboardTabs.length > 0 &&
      !permissions.allowedDashboardTabs.includes(activeTab)
    ) {
      setActiveTab(permissions.allowedDashboardTabs[0]);
    }
  }, [
    user,
    permissions,
    isImpersonating,
    currentSystem,
    displayMode,
    activeTab,
  ]);

  const optimizerOrderItems: OrderItemSKU[] = useMemo(() => {
    return planningJobs
      .filter((j) => j.cartonsNeeded > 0 && j.status !== 'Completed')
      .slice(0, 12)
      .map((j) => ({
        id: j.id,
        name: `${j.customer} - ${j.bagDescription}`,
        l: j.cartonLength || 50,
        w: j.cartonWidth || 40,
        h: j.cartonHeight || 35,
        weight: 12,
        qty: j.cartonsNeeded,
        allowedRots: [true, true, false, false, false, false],
        lock: 'none',
        lockQty: 0,
      }));
  }, [planningJobs]);

  const getTitle = () => {
    if (isBacklogSubView) return t('nav.backlog', 'Backlog Summary');
    switch (activeTab) {
      case 'overview':
        return t('nav.overview', 'Dashboard Overview');
      case 'sales':
        return t('nav.sales', 'Sales Orders');
      case 'production':
        return t('nav.production', 'Production FollowUp');
      case 'machines':
        return t('nav.machines', 'Machines Plans');
      case 'materials':
        return t('nav.materials', 'Required Materials');
      case 'completed':
        return t('nav.completed', 'Completed Orders');
      case 'yard':
        return t('nav.yard', 'Export Containers Yard');
      case 'capacity':
        return t('nav.capacity', 'Capacity Analysis');
      default:
        return t('nav.dashboard', 'Operations Dashboard');
    }
  };

  const handleToastOrderSelect = (orderId: string) => {
    const match = orders.find((o) => o.id === orderId);
    if (match) {
      setSelectedOrder(match);
      setCurrentSystem('dashboard');
    }
  };

  const handleToastMachineNavigate = () => {
    if (!permissions.allowedDashboardTabs.includes('machines')) return;
    setCurrentSystem('dashboard');
    setActiveTab('machines');
  };

  const handleSaveContainerPlan = async (plan: PackedPlanResult) => {
    await saveContainerPlan({
      id: `PLAN-${Date.now()}`,
      containerName: plan.container.name,
      totalCartons: plan.totalPlaced,
      totalWeightKg: Math.round(plan.totalWeightKg),
      volumeUtilizationPct: Number(plan.utilizationPct.toFixed(1)),
      cogStatus: `${plan.cog.lrStatus} / ${plan.cog.fbStatus}`,
      totalCostUsd: Number(plan.financials.freightCost.toFixed(2)),
    });
    setCurrentSystem('dashboard');
  };

  if (!isAuthReady) {
    return (
      <div dir={isRTL ? 'rtl' : 'ltr'} className="min-h-screen bg-[#070B14] flex flex-col items-center justify-center text-slate-200 gap-4">
        <div className="w-10 h-10 border-4 border-emerald-500/30 border-t-emerald-400 rounded-full animate-spin" />
        <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">
          {t('app.connecting', 'Connecting Pack-tec Live ERP...')}
        </p>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  const impersonationBanner = isImpersonating ? (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="bg-amber-500 text-slate-950 px-4 py-1.5 text-xs font-bold flex items-center justify-between gap-3 z-50 sticky top-0 shadow-sm">
      <div className="flex items-center gap-2 truncate">
        <span className="px-2 py-0.5 bg-slate-950 text-amber-400 rounded text-[10px] font-black uppercase">
          {t('app.previewMode', 'Preview Mode')}
        </span>
        <span className="truncate">
          {t('app.viewingAs', 'Viewing system as')} <strong>{user.name}</strong> ({permissions.roleLabel} · {user.department || 'General'})
        </span>
      </div>
      <button
        type="button"
        onClick={() => setActiveDisplayUser(null)}
        className="px-3 py-1 bg-slate-950 hover:bg-slate-800 text-white rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
      >
        {t('app.exitPreview', 'Exit Preview')}
      </button>
    </div>
  ) : null;

  const globalSearchModal = (
    <GlobalJobOrderSearchModal
      isOpen={isGlobalSearchOpen}
      onClose={() => setIsGlobalSearchOpen(false)}
      onNavigateToOrder={(hit, target) => {
        if (target === 'cs_system' && permissions.canAccessCS && hit.csOrder) {
          setPendingOpenOrderId(hit.csOrder.id);
          setCurrentSystem('cs_system');
        } else if (target === 'bag_studio_3d' && permissions.canAccessBagStudio) {
          setPendingBagStudioJobOrder(hit.csOrder?.id || hit.jobOrderNumber);
          setCurrentSystem('bag_studio_3d');
        } else if (target === 'planning_system' && permissions.canAccessPlanningSystem) {
          setCurrentSystem('planning_system');
        } else if (target === 'warehouse_system' && permissions.canAccessWarehouseSystem) {
          setCurrentSystem('warehouse_system');
        } else if (target === 'quality_system' && permissions.canAccessQualitySystem) {
          setPendingQualityJobOrder(hit.jobOrderNumber);
          setCurrentSystem('quality_system');
        }
      }}
    />
  );

  // 1. Dedicated Customer Service (CS System) Module
  if (currentSystem === 'cs_system' && permissions.canAccessCS) {
    return (
      <>
        {impersonationBanner}
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <CSSystemView
          onBackToDashboard={() => setCurrentSystem('dashboard')}
          onNavigateToPlanning={() => {
            if (permissions.canAccessPlanningSystem) {
              setCurrentSystem('planning_system');
            }
          }}
          onNavigateToMRP={() => {
            if (permissions.canAccessMRPMaterials) {
              setCurrentSystem('mrp_materials');
            }
          }}
          onNavigateToWarehouse={(tab) => {
            if (permissions.canAccessWarehouseSystem) {
              if (tab) setPendingWarehouseTab(tab as WarehouseTabId);
              setCurrentSystem('warehouse_system');
            }
          }}
          onNavigateToQuality={(jobOrderNumber) => {
            if (permissions.canAccessQualitySystem) {
              setPendingQualityJobOrder(jobOrderNumber);
              setCurrentSystem('quality_system');
            }
          }}
          onNavigateToBagStudio={(jobOrderNumber) => {
            if (permissions.canAccessBagStudio) {
              setPendingBagStudioJobOrder(jobOrderNumber || null);
              setCurrentSystem('bag_studio_3d');
            }
          }}
          onOpenGlobalSearch={() => setIsGlobalSearchOpen(true)}
          initialOrderId={pendingOpenOrderId}
          onConsumeInitialOrderId={() => setPendingOpenOrderId(null)}
        />
        {globalSearchModal}
      </>
    );
  }

  // 2. Dedicated MRP Materials Tracking & Warehouse Hub Module
  if (currentSystem === 'mrp_materials' && permissions.canAccessMRPMaterials) {
    return (
      <>
        {impersonationBanner}
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <MRPMaterialsView
          onNavigateToCS={() => {
            if (permissions.canAccessCS) {
              setCurrentSystem('cs_system');
            }
          }}
          onNavigateToPlanning={() => {
            if (permissions.canAccessPlanningSystem) {
              setCurrentSystem('planning_system');
            }
          }}
          onNavigateToWarehouse={(tab) => {
            if (permissions.canAccessWarehouseSystem) {
              if (tab) setPendingWarehouseTab(tab as WarehouseTabId);
              setCurrentSystem('warehouse_system');
            }
          }}
          onOpenOrderInCS={(orderId) => {
            if (permissions.canAccessCS) {
              setPendingOpenOrderId(orderId);
              setCurrentSystem('cs_system');
            }
          }}
        />
        {globalSearchModal}
      </>
    );
  }

  // 2B. Dedicated Warehouse Management System (WMS) Module
  if (currentSystem === 'warehouse_system' && permissions.canAccessWarehouseSystem) {
    return (
      <>
        {impersonationBanner}
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <WarehouseSystemView
          initialTab={pendingWarehouseTab}
          onConsumeInitialTab={() => setPendingWarehouseTab(undefined)}
          onBackToDashboard={() => setCurrentSystem('dashboard')}
          onNavigateToCS={() => {
            if (permissions.canAccessCS) setCurrentSystem('cs_system');
          }}
          onNavigateToMRP={() => {
            if (permissions.canAccessMRPMaterials) setCurrentSystem('mrp_materials');
          }}
          onNavigateToPlanning={() => {
            if (permissions.canAccessPlanningSystem) setCurrentSystem('planning_system');
          }}
          onNavigateToQuality={() => {
            if (permissions.canAccessQualitySystem) setCurrentSystem('quality_system');
          }}
        />
        {globalSearchModal}
      </>
    );
  }

  // 2C. Dedicated Quality Management System (QMS) Module
  if (currentSystem === 'quality_system' && permissions.canAccessQualitySystem) {
    return (
      <>
        {impersonationBanner}
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <QualitySystemView
          initialJobOrderFilter={pendingQualityJobOrder}
          onConsumeInitialParams={() => setPendingQualityJobOrder(undefined)}
          onBackToDashboard={() => setCurrentSystem('dashboard')}
          onNavigateToCS={() => {
            if (permissions.canAccessCS) setCurrentSystem('cs_system');
          }}
          onNavigateToPlanning={() => {
            if (permissions.canAccessPlanningSystem) setCurrentSystem('planning_system');
          }}
          onNavigateToWarehouse={() => {
            if (permissions.canAccessWarehouseSystem) setCurrentSystem('warehouse_system');
          }}
          onOpenGlobalSearch={() => setIsGlobalSearchOpen(true)}
        />
        {globalSearchModal}
      </>
    );
  }

  // 3. Dedicated Manufacturing Production Planning & Scheduling Module
  if (currentSystem === 'planning_system' && permissions.canAccessPlanningSystem) {
    return (
      <>
        {impersonationBanner}
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <PlanningSystemView
          onBackToDashboard={() => setCurrentSystem('dashboard')}
          onNavigateToCS={() => {
            if (permissions.canAccessCS) {
              setCurrentSystem('cs_system');
            }
          }}
          onNavigateToMRP={() => {
            if (permissions.canAccessMRPMaterials) {
              setCurrentSystem('mrp_materials');
            }
          }}
          onNavigateToWarehouse={(tab) => {
            if (permissions.canAccessWarehouseSystem) {
              if (tab) setPendingWarehouseTab(tab as WarehouseTabId);
              setCurrentSystem('warehouse_system');
            }
          }}
          onNavigateToQuality={() => {
            if (permissions.canAccessQualitySystem) {
              setCurrentSystem('quality_system');
            }
          }}
          onNavigateToContainerOptimizer={() => {
            if (permissions.canAccessContainerOptimizer) {
              setCurrentSystem('container_optimizer');
            }
          }}
        />
        {globalSearchModal}
      </>
    );
  }

  // 3. Dedicated 3D Container Loading & CoG Optimizer Module
  if (currentSystem === 'container_optimizer' && permissions.canAccessContainerOptimizer) {
    return (
      <>
        {impersonationBanner}
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <ContainerOptimizer
          orderItems={optimizerOrderItems}
          onBack={() => setCurrentSystem('dashboard')}
          onSavePlan={handleSaveContainerPlan}
        />
        {globalSearchModal}
      </>
    );
  }

  // 3B. Dedicated PACKTEC 3D Bag Studio Module
  if (currentSystem === 'bag_studio_3d' && permissions.canAccessBagStudio) {
    return (
      <>
        {impersonationBanner}
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <PacktecBagStudioView
          initialJobOrderNumber={pendingBagStudioJobOrder}
          onBackToDashboard={() => setCurrentSystem('dashboard')}
          onNavigateToCS={(orderId) => {
            if (permissions.canAccessCS) {
              if (orderId) setPendingOpenOrderId(orderId);
              setCurrentSystem('cs_system');
            }
          }}
        />
        {globalSearchModal}
      </>
    );
  }

  // 4. Simple Mode Executive Backlog Workspace
  if (displayMode === 'simple' && permissions.canAccessSimpleMode) {
    return (
      <>
        {impersonationBanner}
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <SimpleModeView
          onSwitchToFullMode={() => setDisplayMode('full')}
          onSelectOrder={setSelectedOrder}
        />
        <OrderDetailsModal
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
        />
        {globalSearchModal}
      </>
    );
  }

  const canShowTab = (tab: TabType) => permissions.allowedDashboardTabs.includes(tab);

  // 5. Main Dashboard Operations Suite (Full Mode)
  return (
    <div dir={isRTL ? 'rtl' : 'ltr'} className="min-h-screen bg-slate-50 flex flex-col antialiased text-slate-800">
      {impersonationBanner}
      <div className="flex-1 flex flex-col lg:flex-row min-w-0">
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <Sidebar
          activeTab={activeTab}
          onTabChange={(tab) => {
            if (!canShowTab(tab)) return;
            setActiveTab(tab);
            setIsBacklogSubView(false);
            setIsMobileSidebarOpen(false);
          }}
          currentUser={user}
          onSignOut={signOut}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          onNavigateSystem={setCurrentSystem}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <Header
            activeTab={activeTab}
            title={getTitle()}
            displayMode={displayMode}
            onToggleDisplayMode={setDisplayMode}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onOpenModal={setActiveModal}
            onOpenGlobalSearch={() => setIsGlobalSearchOpen(true)}
            onNavigateToCS={() => {
              if (permissions.canAccessCS) setCurrentSystem('cs_system');
            }}
            onNavigateToManufacturing={() => {
              if (permissions.canAccessPlanningSystem) setCurrentSystem('planning_system');
            }}
            onNavigateToWarehouse={() => {
              if (permissions.canAccessWarehouseSystem) setCurrentSystem('warehouse_system');
            }}
            onNavigateToQuality={() => {
              if (permissions.canAccessQualitySystem) setCurrentSystem('quality_system');
            }}
            onNavigateToBagStudio={() => {
              if (permissions.canAccessBagStudio) setCurrentSystem('bag_studio_3d');
            }}
            deliveryTypeFilter={deliveryTypeFilter}
            onDeliveryTypeChange={setDeliveryTypeFilter}
            onToggleSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
            isSidebarOpen={isMobileSidebarOpen}
          />

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {isBacklogSubView ? (
            <BacklogSummaryView
              onBack={() => setIsBacklogSubView(false)}
              onSelectOrder={setSelectedOrder}
            />
          ) : (
            <>
              {activeTab === 'overview' && canShowTab('overview') && (
                <OverviewView
                  onSelectOrder={setSelectedOrder}
                  onNavigateToTab={setActiveTab}
                  onNavigateToSystem={setCurrentSystem}
                  searchQuery={searchQuery}
                />
              )}

              {activeTab === 'sales' && canShowTab('sales') && (
                <SalesOrdersView
                  onSelectOrder={setSelectedOrder}
                  onNavigateToBacklog={() => setIsBacklogSubView(true)}
                  searchQuery={searchQuery}
                />
              )}

              {activeTab === 'production' && canShowTab('production') && (
                <ProductionFollowUpView
                  onSelectOrder={setSelectedOrder}
                  searchQuery={searchQuery}
                />
              )}

              {activeTab === 'machines' && canShowTab('machines') && (
                <MachinesPlansView searchQuery={searchQuery} />
              )}

              {activeTab === 'materials' && canShowTab('materials') && (
                <RequiredMaterialsView
                  onSelectOrder={setSelectedOrder}
                  searchQuery={searchQuery}
                />
              )}

              {activeTab === 'completed' && canShowTab('completed') && (
                <CompletedOrdersView searchQuery={searchQuery} />
              )}

              {activeTab === 'yard' && canShowTab('yard') && (
                <ExportContainersView
                  searchQuery={searchQuery}
                  onLaunch3DOptimizer={() => setCurrentSystem('container_optimizer')}
                />
              )}

              {activeTab === 'capacity' && canShowTab('capacity') && (
                <CapacityAnalysisView searchQuery={searchQuery} />
              )}
            </>
          )}
        </main>
        </div>
      </div>

      <OrderDetailsModal
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
      />

      {globalSearchModal}

      {permissions.canManageUsers || activeModal === 'upload' ? (
        <ActionModals
          activeModal={activeModal}
          onClose={() => setActiveModal(null)}
          currentUser={user}
          onSwitchUser={setActiveDisplayUser}
        />
      ) : null}
    </div>
  );
}
