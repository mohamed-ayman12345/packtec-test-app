import { BOOTSTRAP_ADMIN_EMAIL } from '../lib/firebase';
import {
  ALL_QUALITY_PERMISSIONS,
  ALL_WAREHOUSE_PERMISSIONS,
  DEFAULT_QUALITY_ROLE_PERMISSIONS,
  DEFAULT_WAREHOUSE_ROLE_PERMISSIONS,
  QualityPermissionKey,
  QualityRoleType,
  TabType,
  User,
  WarehousePermissionKey,
  WarehouseRoleType,
} from '../types';

export interface UserPermissions {
  isAdmin: boolean;
  isPlanningUser: boolean;
  isSalesOnly: boolean;
  isCSUser: boolean;
  isWarehouseUser: boolean;
  isQualityUser: boolean;
  warehouseRole: WarehouseRoleType;
  warehousePermissions: WarehousePermissionKey[];
  qualityRole: QualityRoleType;
  qualityPermissions: QualityPermissionKey[];
  canAccessDashboard: boolean;
  canAccessSimpleMode: boolean;
  canAccessPlanningSystem: boolean;
  canAccessCS: boolean;
  canAccessMRPMaterials: boolean;
  canAccessWarehouseSystem: boolean;
  canAccessQualitySystem: boolean;
  canAccessBagStudio: boolean;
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
  'completed',
  'yard',
  'capacity',
];

export function resolveWarehouseRole(user: User | null, isAdmin: boolean): WarehouseRoleType {
  if (!user) return 'None';
  if (isAdmin) return 'ERP Administrator';
  if (user.warehouseRole && user.warehouseRole !== 'None') {
    return user.warehouseRole;
  }
  const deptLower = (user.department || '').toLowerCase();
  if (deptLower.includes('warehouse') || deptLower.includes('store') || deptLower.includes('inventory')) {
    return 'Warehouse Operator';
  }
  if (deptLower.includes('logistics')) {
    return 'Warehouse Operator';
  }
  if (deptLower.includes('planning') || deptLower.includes('production')) {
    return 'Warehouse Viewer';
  }
  return 'None';
}

export function resolveWarehousePermissions(
  user: User | null,
  warehouseRole: WarehouseRoleType,
  isAdmin: boolean
): WarehousePermissionKey[] {
  if (isAdmin || warehouseRole === 'ERP Administrator') {
    return [...ALL_WAREHOUSE_PERMISSIONS];
  }
  if (user?.warehousePermissions && user.warehousePermissions.length > 0) {
    return user.warehousePermissions;
  }
  return [...(DEFAULT_WAREHOUSE_ROLE_PERMISSIONS[warehouseRole] || [])];
}

export function hasWarehousePermission(
  perms: UserPermissions,
  permission: WarehousePermissionKey
): boolean {
  if (perms.isAdmin) return true;
  return perms.warehousePermissions.includes(permission);
}

export function resolveQualityRole(user: User | null, isAdmin: boolean): QualityRoleType {
  if (!user) return 'None';
  if (isAdmin) return 'QA Manager';
  if (user.qualityRole && user.qualityRole !== 'None') {
    return user.qualityRole;
  }
  const deptLower = (user.department || '').toLowerCase();
  if (deptLower.includes('qa manager') || deptLower.includes('quality manager')) {
    return 'QA Manager';
  }
  if (deptLower.includes('quality') || deptLower.includes('qc') || deptLower.includes('qa')) {
    return 'Quality Inspector';
  }
  if (deptLower.includes('planning') || deptLower.includes('production')) {
    return 'QC Viewer';
  }
  return 'None';
}

export function resolveQualityPermissions(
  user: User | null,
  qualityRole: QualityRoleType,
  isAdmin: boolean
): QualityPermissionKey[] {
  if (isAdmin || qualityRole === 'QA Manager') {
    return [...ALL_QUALITY_PERMISSIONS];
  }
  if (user?.qualityPermissions && user.qualityPermissions.length > 0) {
    return user.qualityPermissions;
  }
  return [...(DEFAULT_QUALITY_ROLE_PERMISSIONS[qualityRole] || [])];
}

export function hasQualityPermission(
  perms: UserPermissions,
  permission: QualityPermissionKey
): boolean {
  if (perms.isAdmin) return true;
  return perms.qualityPermissions.includes(permission);
}

export function getUserPermissions(user: User | null, realIsAdmin = false): UserPermissions {
  if (!user) {
    return {
      isAdmin: false,
      isPlanningUser: false,
      isSalesOnly: false,
      isCSUser: false,
      isWarehouseUser: false,
      isQualityUser: false,
      warehouseRole: 'None',
      warehousePermissions: [],
      qualityRole: 'None',
      qualityPermissions: [],
      canAccessDashboard: false,
      canAccessSimpleMode: false,
      canAccessPlanningSystem: false,
      canAccessCS: false,
      canAccessMRPMaterials: false,
      canAccessWarehouseSystem: false,
      canAccessQualitySystem: false,
      canAccessBagStudio: false,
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
    user.warehouseRole === 'ERP Administrator' ||
    user.role === 'Admin';

  if (isAdmin) {
    return {
      isAdmin: true,
      isPlanningUser: true,
      isSalesOnly: false,
      isCSUser: true,
      isWarehouseUser: true,
      isQualityUser: true,
      warehouseRole: 'ERP Administrator',
      warehousePermissions: [...ALL_WAREHOUSE_PERMISSIONS],
      qualityRole: 'QA Manager',
      qualityPermissions: [...ALL_QUALITY_PERMISSIONS],
      canAccessDashboard: true,
      canAccessSimpleMode: true,
      canAccessPlanningSystem: true,
      canAccessCS: true,
      canAccessMRPMaterials: true,
      canAccessWarehouseSystem: true,
      canAccessQualitySystem: true,
      canAccessBagStudio: true,
      canAccessContainerOptimizer: true,
      canManageUsers: true,
      canUploadInventory: true,
      canEditPlanningJobs: true,
      allowedDashboardTabs: ALL_DASHBOARD_TABS,
      roleLabel: 'Admin',
    };
  }

  const warehouseRole = resolveWarehouseRole(user, false);
  const warehousePermissions = resolveWarehousePermissions(user, warehouseRole, false);
  const isWarehouseUser = warehouseRole !== 'None' && warehousePermissions.includes('view_warehouse');

  const qualityRole = resolveQualityRole(user, false);
  const qualityPermissions = resolveQualityPermissions(user, qualityRole, false);
  const isQualityUser = qualityRole !== 'None' && qualityPermissions.includes('view_quality');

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

  const isPrimaryQualityDept =
    deptLower.includes('quality') ||
    deptLower.includes('qc') ||
    deptLower.includes('qa') ||
    (qualityRole !== 'None' && qualityRole !== 'QC Viewer' && !isPlanningDept && !hasCSAccess);

  // Dedicated Warehouse role when user is primarily Warehouse/Logistics
  const isPrimaryWarehouseDept =
    deptLower.includes('warehouse') ||
    deptLower.includes('store') ||
    deptLower.includes('inventory') ||
    (warehouseRole !== 'None' && warehouseRole !== 'Warehouse Viewer' && !isPlanningDept && !hasCSAccess);

  // Primary Quality Assurance / QC users
  if (isPrimaryQualityDept) {
    return {
      isAdmin: false,
      isPlanningUser: false,
      isSalesOnly: false,
      isCSUser: false,
      isWarehouseUser: isWarehouseUser,
      isQualityUser: true,
      warehouseRole: warehouseRole === 'None' ? 'Warehouse Viewer' : warehouseRole,
      warehousePermissions:
        warehousePermissions.length > 0 ? warehousePermissions : ['view_warehouse', 'view_warehouse_reports'],
      qualityRole,
      qualityPermissions,
      canAccessDashboard: true,
      canAccessSimpleMode: false,
      canAccessPlanningSystem: true,
      canAccessCS: true,
      canAccessMRPMaterials: true,
      canAccessWarehouseSystem: true,
      canAccessQualitySystem: true,
      canAccessBagStudio: true,
      canAccessContainerOptimizer: false,
      canManageUsers: false,
      canUploadInventory: false,
      canEditPlanningJobs: false,
      allowedDashboardTabs: ['overview', 'production', 'materials', 'completed'],
      roleLabel: qualityRole,
    };
  }

  // Planning department or Planning Manager/Planner
  if (isPlanningDept) {
    const planningWarehousePerms: WarehousePermissionKey[] =
      warehousePermissions.length > 0
        ? warehousePermissions
        : ['view_warehouse', 'create_material_issue', 'create_material_return', 'manage_finished_goods', 'view_warehouse_reports'];
    return {
      isAdmin: false,
      isPlanningUser: true,
      isSalesOnly: false,
      isCSUser: hasCSAccess,
      isWarehouseUser: true,
      isQualityUser: true,
      warehouseRole: warehouseRole === 'None' ? 'Warehouse Viewer' : warehouseRole,
      warehousePermissions: planningWarehousePerms,
      qualityRole: qualityRole === 'None' ? 'QC Viewer' : qualityRole,
      qualityPermissions: qualityPermissions.length > 0 ? qualityPermissions : DEFAULT_QUALITY_ROLE_PERMISSIONS['QC Viewer'],
      canAccessDashboard: true,
      canAccessSimpleMode: true,
      canAccessPlanningSystem: true,
      canAccessCS: hasCSAccess || cRole === 'Viewer',
      canAccessMRPMaterials: true,
      canAccessWarehouseSystem: true,
      canAccessQualitySystem: true,
      canAccessBagStudio: true,
      canAccessContainerOptimizer: true,
      canManageUsers: false,
      canUploadInventory: true,
      canEditPlanningJobs: true,
      allowedDashboardTabs: ALL_DASHBOARD_TABS,
      roleLabel: pRole || 'Planning',
    };
  }

  // Primary Warehouse users
  if (isPrimaryWarehouseDept) {
    return {
      isAdmin: false,
      isPlanningUser: false,
      isSalesOnly: false,
      isCSUser: cRole === 'Viewer',
      isWarehouseUser: true,
      isQualityUser,
      warehouseRole,
      warehousePermissions,
      qualityRole: qualityRole === 'None' ? 'QC Viewer' : qualityRole,
      qualityPermissions: qualityPermissions.length > 0 ? qualityPermissions : DEFAULT_QUALITY_ROLE_PERMISSIONS['QC Viewer'],
      canAccessDashboard: true,
      canAccessSimpleMode: false,
      canAccessPlanningSystem: false,
      canAccessCS: cRole === 'Viewer',
      canAccessMRPMaterials: true,
      canAccessWarehouseSystem: true,
      canAccessQualitySystem: true,
      canAccessBagStudio: false,
      canAccessContainerOptimizer: true,
      canManageUsers: false,
      canUploadInventory: true,
      canEditPlanningJobs: false,
      allowedDashboardTabs: ['overview', 'materials', 'yard', 'completed'],
      roleLabel: warehouseRole,
    };
  }

  // Sales users -> Strictly Sales Orders module ONLY
  if (isSalesDept) {
    return {
      isAdmin: false,
      isPlanningUser: false,
      isSalesOnly: true,
      isCSUser: false,
      isWarehouseUser: false,
      isQualityUser: false,
      warehouseRole: 'None',
      warehousePermissions: [],
      qualityRole: 'None',
      qualityPermissions: [],
      canAccessDashboard: true,
      canAccessSimpleMode: false,
      canAccessPlanningSystem: false,
      canAccessCS: false,
      canAccessMRPMaterials: false,
      canAccessWarehouseSystem: false,
      canAccessQualitySystem: false,
      canAccessBagStudio: false,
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
      isWarehouseUser,
      isQualityUser,
      warehouseRole: warehouseRole === 'None' ? 'Warehouse Viewer' : warehouseRole,
      warehousePermissions:
        warehousePermissions.length > 0 ? warehousePermissions : ['view_warehouse', 'view_warehouse_reports'],
      qualityRole: qualityRole === 'None' ? 'QC Viewer' : qualityRole,
      qualityPermissions: qualityPermissions.length > 0 ? qualityPermissions : DEFAULT_QUALITY_ROLE_PERMISSIONS['QC Viewer'],
      canAccessDashboard: true,
      canAccessSimpleMode: false,
      canAccessPlanningSystem: false,
      canAccessCS: true,
      canAccessMRPMaterials: true,
      canAccessWarehouseSystem: true,
      canAccessQualitySystem: isQualityUser,
      canAccessBagStudio: true,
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
    isWarehouseUser: isLogistics || isWarehouseUser,
    isQualityUser,
    warehouseRole: isLogistics && warehouseRole === 'None' ? 'Warehouse Operator' : warehouseRole,
    warehousePermissions:
      isLogistics && warehousePermissions.length === 0
        ? DEFAULT_WAREHOUSE_ROLE_PERMISSIONS['Warehouse Operator']
        : warehousePermissions,
    qualityRole,
    qualityPermissions,
    canAccessDashboard: true,
    canAccessSimpleMode: false,
    canAccessPlanningSystem: false,
    canAccessCS: cRole === 'Viewer',
    canAccessMRPMaterials: isLogistics || cRole === 'Viewer',
    canAccessWarehouseSystem: isLogistics || isWarehouseUser,
    canAccessQualitySystem: isQualityUser,
    canAccessBagStudio: cRole === 'Viewer',
    canAccessContainerOptimizer: isLogistics,
    canManageUsers: false,
    canUploadInventory: isLogistics,
    canEditPlanningJobs: false,
    allowedDashboardTabs: isLogistics
      ? ['overview', 'yard', 'completed']
      : ['overview', 'sales', 'backlog', 'completed'],
    roleLabel: pRole || 'Viewer',
  };
}

export function getDefaultLandingSystem(
  perms: UserPermissions
): 'dashboard' | 'cs_system' | 'planning_system' | 'container_optimizer' | 'mrp_materials' | 'warehouse_system' | 'quality_system' | 'bag_studio_3d' {
  if (perms.isSalesOnly) return 'dashboard';
  if (perms.isQualityUser && perms.qualityRole !== 'QC Viewer' && !perms.canAccessPlanningSystem && !perms.canManageUsers) {
    return 'quality_system';
  }
  if (perms.canAccessPlanningSystem) return 'planning_system';
  if (perms.isWarehouseUser && perms.warehouseRole !== 'Warehouse Viewer' && !perms.canAccessCS) {
    return 'warehouse_system';
  }
  if (perms.canAccessCS) return 'cs_system';
  return 'dashboard';
}
