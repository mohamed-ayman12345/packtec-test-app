/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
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
import { WarehouseView } from './components/views/WarehouseView';
import { CompletedOrdersView } from './components/views/CompletedOrdersView';
import { ExportContainersView } from './components/views/ExportContainersView';
import { CapacityAnalysisView } from './components/views/CapacityAnalysisView';
import { CSSystemView } from './components/views/CSSystemView';
import { PlanningSystemView } from './components/views/PlanningSystemView';
import { ContainerOptimizer } from './components/optimizer/ContainerOptimizer';
import { OrderItemSKU, PackedPlanResult } from './components/optimizer/types';
import { OrderDetailsModal } from './components/modals/OrderDetailsModal';
import { ActionModals } from './components/modals/ActionModals';
import { TabType, Order } from './types';
import { RealtimeToastContainer } from './components/common/RealtimeToastContainer';
import { useAuth } from './contexts/AuthContext';
import { useErpData } from './contexts/ErpDataContext';

export default function App() {
  const { user, isAuthReady, signOut, setActiveDisplayUser } = useAuth();
  const { orders, planningJobs, saveContainerPlan } = useErpData();

  // System routing: Main ERP Dashboard, CS System, Manufacturing Planning, or 3D Container Optimizer
  const [currentSystem, setCurrentSystem] = useState<
    'dashboard' | 'cs_system' | 'planning_system' | 'container_optimizer'
  >('planning_system');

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
    if (isBacklogSubView) return 'Backlog Summary';
    switch (activeTab) {
      case 'overview':
        return 'Dashboard Overview';
      case 'sales':
        return 'Sales Orders';
      case 'production':
        return 'Production FollowUp';
      case 'machines':
        return 'Machines Plans';
      case 'materials':
        return 'Required Materials';
      case 'warehouse':
        return 'Warehouse & Inventory';
      case 'completed':
        return 'Completed Orders';
      case 'yard':
        return 'Export Containers Yard';
      case 'capacity':
        return 'Capacity Analysis';
      default:
        return 'Operations Dashboard';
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
      <div className="min-h-screen bg-[#070B14] flex flex-col items-center justify-center text-slate-200 gap-4">
        <div className="w-10 h-10 border-4 border-emerald-500/30 border-t-emerald-400 rounded-full animate-spin" />
        <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">
          Connecting Pack-tec Live ERP...
        </p>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  // 1. Dedicated Customer Service (CS System) Module
  if (currentSystem === 'cs_system') {
    return (
      <>
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <CSSystemView
          onBackToDashboard={() => setCurrentSystem('dashboard')}
          onNavigateToPlanning={() => setCurrentSystem('planning_system')}
        />
      </>
    );
  }

  // 2. Dedicated Manufacturing Production Planning & Scheduling Module
  if (currentSystem === 'planning_system') {
    return (
      <>
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <PlanningSystemView
          onBackToDashboard={() => setCurrentSystem('dashboard')}
          onNavigateToCS={() => setCurrentSystem('cs_system')}
          onNavigateToContainerOptimizer={() => setCurrentSystem('container_optimizer')}
        />
      </>
    );
  }

  // 3. Dedicated 3D Container Loading & CoG Optimizer Module
  if (currentSystem === 'container_optimizer') {
    return (
      <>
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <ContainerOptimizer
          orderItems={optimizerOrderItems}
          onBack={() => setCurrentSystem('dashboard')}
          onSavePlan={handleSaveContainerPlan}
        />
      </>
    );
  }

  // 4. Simple Mode Executive Backlog Workspace
  if (displayMode === 'simple') {
    return (
      <>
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
      </>
    );
  }

  // 5. Main Dashboard Operations Suite (Full Mode)
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row antialiased text-slate-800">
      <RealtimeToastContainer
        onSelectOrder={handleToastOrderSelect}
        onNavigateToMachines={handleToastMachineNavigate}
      />
      <Sidebar
        activeTab={activeTab}
        onTabChange={(tab) => {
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
          onNavigateToCS={() => setCurrentSystem('cs_system')}
          onNavigateToManufacturing={() => setCurrentSystem('planning_system')}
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
              {activeTab === 'overview' && (
                <OverviewView
                  onSelectOrder={setSelectedOrder}
                  onNavigateToTab={setActiveTab}
                  searchQuery={searchQuery}
                />
              )}

              {activeTab === 'sales' && (
                <SalesOrdersView
                  onSelectOrder={setSelectedOrder}
                  onNavigateToBacklog={() => setIsBacklogSubView(true)}
                  searchQuery={searchQuery}
                />
              )}

              {activeTab === 'production' && (
                <ProductionFollowUpView
                  onSelectOrder={setSelectedOrder}
                  searchQuery={searchQuery}
                />
              )}

              {activeTab === 'machines' && (
                <MachinesPlansView searchQuery={searchQuery} />
              )}

              {activeTab === 'materials' && (
                <RequiredMaterialsView
                  onSelectOrder={setSelectedOrder}
                  searchQuery={searchQuery}
                />
              )}

              {activeTab === 'warehouse' && (
                <WarehouseView searchQuery={searchQuery} />
              )}

              {activeTab === 'completed' && (
                <CompletedOrdersView searchQuery={searchQuery} />
              )}

              {activeTab === 'yard' && (
                <ExportContainersView
                  searchQuery={searchQuery}
                  onLaunch3DOptimizer={() => setCurrentSystem('container_optimizer')}
                />
              )}

              {activeTab === 'capacity' && (
                <CapacityAnalysisView searchQuery={searchQuery} />
              )}
            </>
          )}
        </main>
      </div>

      <OrderDetailsModal
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
      />

      <ActionModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        currentUser={user}
        onSwitchUser={setActiveDisplayUser}
      />
    </div>
  );
}
