import { BOOTSTRAP_ADMIN_EMAIL } from '../lib/firebase';
import { TabType, User } from '../types';

export interface UserPermissions {
  isAdmin: boolean;
  isPlanningUser: boolean;
  isSalesOnly: boolean;
  isCSUser: boolean;
  canAccessDashboard: boolean;
  canAccessSimpleMode: boolean;
  canAccessPlanningSystem: boolean;
  canAccessCS: boolean;
  canAccessMRPMaterials: boolean;
  canAccessContainerOptimizer: boolean;
  canManageUsers: boolean;
  canUploadInventory: boolean;
  canEditPlanningJobs: boolean;
  allowedDashboardTabs: TabType[];
  roleLabel: string;
}

const ALL_DASHBOARD_TABS: TabType[] = [
  'overview',
  'sales',
  'backlog',
  'production',
  'machines',
  'materials',
  'warehouse',
  'completed',
  'yard',
  'capacity',
];

export function getUserPermissions(user: User | null, realIsAdmin = false): UserPermissions {
  if (!user) {
    return {
      isAdmin: false,
      isPlanningUser: false,
      isSalesOnly: false,
      isCSUser: false,
      canAccessDashboard: false,
      canAccessSimpleMode: false,
      canAccessPlanningSystem: false,
      canAccessCS: false,
      canAccessMRPMaterials: false,
      canAccessContainerOptimizer: false,
      canManageUsers: false,
      canUploadInventory: false,
      canEditPlanningJobs: false,
      allowedDashboardTabs: [],
      roleLabel: 'Guest',
    };
  }

  const emailLower = (user.email || '').toLowerCase();
  const deptLower = (user.department || '').toLowerCase();
  const pRole = user.planningRole || (user.role as User['planningRole']) || 'Viewer';
  const cRole = user.csRole || 'None (Planning Only)';

  const isAdmin =
    realIsAdmin ||
    emailLower === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() ||
    pRole === 'Admin' ||
    cRole === 'Admin' ||
    user.role === 'Admin';

  if (isAdmin) {
    return {
      isAdmin: true,
      isPlanningUser: true,
      isSalesOnly: false,
      isCSUser: true,
      canAccessDashboard: true,
      canAccessSimpleMode: true,
      canAccessPlanningSystem: true,
      canAccessCS: true,
      canAccessMRPMaterials: true,
      canAccessContainerOptimizer: true,
      canManageUsers: true,
      canUploadInventory: true,
      canEditPlanningJobs: true,
      allowedDashboardTabs: ALL_DASHBOARD_TABS,
      roleLabel: 'Admin',
    };
  }

  const isPlanningDept =
    deptLower.includes('planning') ||
    deptLower.includes('production') ||
    pRole === 'Manager' ||
    pRole === 'Plant Planner';

  const isSalesDept =
    pRole === 'Sales Rep' ||
    pRole === 'Sales Manager' ||
    deptLower.includes('sales');

  const hasCSAccess =
    (cRole !== 'None (Planning Only)' && cRole !== 'Viewer') ||
    deptLower.includes('customer service') ||
    deptLower.includes('artwork');

  // Planning department or Planning Manager/Planner -> full Dashboard + full Manufacturing Planning System
  if (isPlanningDept) {
    return {
      isAdmin: false,
      isPlanningUser: true,
      isSalesOnly: false,
      isCSUser: hasCSAccess,
      canAccessDashboard: true,
      canAccessSimpleMode: true,
      canAccessPlanningSystem: true,
      canAccessCS: hasCSAccess || cRole === 'Viewer',
      canAccessMRPMaterials: true,
      canAccessContainerOptimizer: true,
      canManageUsers: false,
      canUploadInventory: true,
      canEditPlanningJobs: true,
      allowedDashboardTabs: ALL_DASHBOARD_TABS,
      roleLabel: pRole || 'Planning',
    };
  }

  // Sales users -> Strictly Sales Orders module ONLY
  if (isSalesDept) {
    return {
      isAdmin: false,
      isPlanningUser: false,
      isSalesOnly: true,
      isCSUser: false,
      canAccessDashboard: true,
      canAccessSimpleMode: false,
      canAccessPlanningSystem: false,
      canAccessCS: false,
      canAccessMRPMaterials: false,
      canAccessContainerOptimizer: false,
      canManageUsers: false,
      canUploadInventory: false,
      canEditPlanningJobs: false,
      allowedDashboardTabs: ['sales', 'backlog'],
      roleLabel: pRole || 'Sales',
    };
  }

  // Customer Service / Artwork users
  if (hasCSAccess) {
    return {
      isAdmin: false,
      isPlanningUser: false,
      isSalesOnly: false,
      isCSUser: true,
      canAccessDashboard: true,
      canAccessSimpleMode: false,
      canAccessPlanningSystem: false,
      canAccessCS: true,
      canAccessMRPMaterials: true,
      canAccessContainerOptimizer: false,
      canManageUsers: false,
      canUploadInventory: false,
      canEditPlanningJobs: false,
      allowedDashboardTabs: ['overview', 'sales', 'backlog', 'completed'],
      roleLabel: cRole || 'CS',
    };
  }

  // Viewer / Logistics fallback
  const isLogistics = deptLower.includes('logistics') || deptLower.includes('warehouse');
  return {
    isAdmin: false,
    isPlanningUser: false,
    isSalesOnly: false,
    isCSUser: cRole === 'Viewer',
    canAccessDashboard: true,
    canAccessSimpleMode: false,
    canAccessPlanningSystem: false,
    canAccessCS: cRole === 'Viewer',
    canAccessMRPMaterials: isLogistics || cRole === 'Viewer',
    canAccessContainerOptimizer: isLogistics,
    canManageUsers: false,
    canUploadInventory: isLogistics,
    canEditPlanningJobs: false,
    allowedDashboardTabs: isLogistics
      ? ['overview', 'warehouse', 'yard', 'completed']
      : ['overview', 'sales', 'backlog', 'completed'],
    roleLabel: pRole || 'Viewer',
  };
}

export function getDefaultLandingSystem(
  perms: UserPermissions
): 'dashboard' | 'cs_system' | 'planning_system' | 'container_optimizer' | 'mrp_materials' {
  if (perms.isSalesOnly) return 'dashboard';
  if (perms.canAccessPlanningSystem) return 'planning_system';
  if (perms.canAccessCS) return 'cs_system';
  return 'dashboard';
}
