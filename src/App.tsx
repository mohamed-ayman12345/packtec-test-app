/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { LoginView } from './components/auth/LoginView';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { OverviewView } from './components/views/OverviewView';
import { SalesOrdersView } from './components/views/SalesOrdersView';
import { BacklogSummaryView } from './components/views/BacklogSummaryView';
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
import { AppSheetCSView } from './components/appsheet/AppSheetCSView';
import { OrderDetailsModal } from './components/modals/OrderDetailsModal';
import { ActionModals } from './components/modals/ActionModals';
import { TabType, User, Order } from './types';
import { currentUser, ACTIVE_ORDERS_MOCK } from './data/mockData';
import { RealtimeToastContainer } from './components/common/RealtimeToastContainer';

export default function App() {
  // Authentication state - Starts authenticated as Mohamed Ayman for instant execution!
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(true);
  const [user, setUser] = useState<User>(currentUser);

  // System routing: Main ERP Dashboard, CS System, Manufacturing Planning, 3D Container Optimizer, or AppSheet CS
  const [currentSystem, setCurrentSystem] = useState<
    'dashboard' | 'cs_system' | 'planning_system' | 'container_optimizer' | 'appsheet_cs'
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

  const handleLogin = (authenticatedUser: User) => {
    setUser(authenticatedUser);
    setIsAuthenticated(true);
  };

  const handleSignOut = () => {
    setIsAuthenticated(false);
  };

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
    const match = ACTIVE_ORDERS_MOCK.find((o) => o.id === orderId);
    if (match) {
      setSelectedOrder(match);
      setCurrentSystem('dashboard');
    }
  };

  const handleToastMachineNavigate = () => {
    setCurrentSystem('dashboard');
    setActiveTab('machines');
  };

  // If user is not authenticated, render Login Page
  if (!isAuthenticated) {
    return <LoginView onLogin={handleLogin} />;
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
          onNavigateToAppSheet={() => setCurrentSystem('appsheet_cs')}
        />
      </>
    );
  }

  // 2. Dedicated AppSheet Customer Service Alternative Module
  if (currentSystem === 'appsheet_cs') {
    return (
      <>
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <AppSheetCSView
          onBackToDashboard={() => setCurrentSystem('dashboard')}
          onNavigateToClassicCS={() => setCurrentSystem('cs_system')}
        />
      </>
    );
  }

  // 3. Dedicated Manufacturing Production Planning & Scheduling Module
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
          onNavigateToAppSheetCS={() => setCurrentSystem('appsheet_cs')}
          onNavigateToContainerOptimizer={() => setCurrentSystem('container_optimizer')}
        />
      </>
    );
  }

  // 4. Dedicated 3D Container Loading & CoG Optimizer Module
  if (currentSystem === 'container_optimizer') {
    return (
      <>
        <RealtimeToastContainer
          onSelectOrder={handleToastOrderSelect}
          onNavigateToMachines={handleToastMachineNavigate}
        />
        <ContainerOptimizer
          onBack={() => setCurrentSystem('dashboard')}
          onSavePlan={(plan) => {
            console.log('Exported packed plan to ERP:', plan);
            setCurrentSystem('dashboard');
          }}
        />
      </>
    );
  }

  // 5. Main Dashboard Operations Suite
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row antialiased text-slate-800">
      <RealtimeToastContainer
        onSelectOrder={handleToastOrderSelect}
        onNavigateToMachines={handleToastMachineNavigate}
      />
      {/* Dark Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setIsBacklogSubView(false);
          setIsMobileSidebarOpen(false);
        }}
        currentUser={user}
        onSignOut={handleSignOut}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        onNavigateSystem={setCurrentSystem}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <Header
          activeTab={activeTab}
          title={getTitle()}
          displayMode={displayMode}
          onToggleDisplayMode={setDisplayMode}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenModal={setActiveModal}
          onNavigateToCS={() => setCurrentSystem('cs_system')}
          onNavigateToAppSheetCS={() => setCurrentSystem('appsheet_cs')}
          onNavigateToManufacturing={() => setCurrentSystem('planning_system')}
          deliveryTypeFilter={deliveryTypeFilter}
          onDeliveryTypeChange={setDeliveryTypeFilter}
          onToggleSidebar={() => setIsMobileSidebarOpen(!isMobileSidebarOpen)}
          isSidebarOpen={isMobileSidebarOpen}
        />

        {/* Viewport Content */}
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

      {/* Order Details Drawer / Modal */}
      <OrderDetailsModal
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
      />

      {/* Quick Action Modals */}
      <ActionModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        currentUser={user}
        onSwitchUser={setUser}
      />
    </div>
  );
};
