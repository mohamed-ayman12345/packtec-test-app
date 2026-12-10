import React, { useState } from 'react';
import {
  X,
  UserPlus,
  Pencil,
  Ban,
  CheckCircle2,
  Trash2,
  Search,
  Shield,
  AlertCircle,
  Users,
  Eye,
  EyeOff,
  LogIn,
  KeyRound,
  Mail,
} from 'lucide-react';
import {
  ALL_QUALITY_PERMISSIONS,
  ALL_WAREHOUSE_PERMISSIONS,
  CSRoleType,
  DEFAULT_QUALITY_ROLE_PERMISSIONS,
  DEFAULT_WAREHOUSE_ROLE_PERMISSIONS,
  PlanningRoleType,
  QUALITY_PERMISSION_LABELS,
  QUALITY_ROLE_TYPES,
  QualityPermissionKey,
  QualityRoleType,
  User,
  WAREHOUSE_PERMISSION_LABELS,
  WAREHOUSE_ROLE_TYPES,
  WarehousePermissionKey,
  WarehouseRoleType,
} from '../../types';
import { TeamMember, useErpData } from '../../contexts/ErpDataContext';
import { resolveLoginEmail, useAuth } from '../../contexts/AuthContext';

interface UserManagementModalProps {
  onClose: () => void;
  currentUser?: User;
  onSwitchUser?: (user: User) => void;
}

function computeInitials(name: string, email: string): string {
  const source = (name || email || 'PT').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export const UserManagementModal: React.FC<UserManagementModalProps> = ({
  onClose,
  onSwitchUser,
}) => {
  const {
    teamMembers: users,
    createTeamMember,
    updateTeamMember,
    deleteTeamMember,
  } = useErpData();

  const {
    realUser,
    adminCreateAuthUser,
    adminSyncUserRecord,
    requestPasswordReset,
    updateOwnPassword,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'list' | 'add' | 'my_password'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [ownNewPassword, setOwnNewPassword] = useState('');
  const [ownConfirmPassword, setOwnConfirmPassword] = useState('');
  const [showOwnPassword, setShowOwnPassword] = useState(false);

  // Add New User state (matching screenshots 121834, 121841, 121906, 121915)
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserPlanningRole, setNewUserPlanningRole] = useState<PlanningRoleType>('Viewer');
  const [newUserCsRole, setNewUserCsRole] = useState<CSRoleType>('None (Planning Only)');
  const [newUserWarehouseRole, setNewUserWarehouseRole] = useState<WarehouseRoleType>('None');
  const [newUserQualityRole, setNewUserQualityRole] = useState<QualityRoleType>('None');
  const [newUserDepartment, setNewUserDepartment] = useState('Planning & Production');
  const [formError, setFormError] = useState<string | null>(null);

  // Edit User state
  const [editingUser, setEditingUser] = useState<TeamMember | null>(null);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editPlanningRole, setEditPlanningRole] = useState<PlanningRoleType>('Viewer');
  const [editCsRole, setEditCsRole] = useState<CSRoleType>('None (Planning Only)');
  const [editWarehouseRole, setEditWarehouseRole] = useState<WarehouseRoleType>('None');
  const [editWarehousePerms, setEditWarehousePerms] = useState<WarehousePermissionKey[]>([]);
  const [editQualityRole, setEditQualityRole] = useState<QualityRoleType>('None');
  const [editQualityPerms, setEditQualityPerms] = useState<QualityPermissionKey[]>([]);
  const [editStatus, setEditStatus] = useState<'Active' | 'Inactive'>('Active');
  const [editDepartment, setEditDepartment] = useState('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 4500);
  };

  const handleUsernameInput = (val: string) => {
    setNewUsername(val);
    if (!newUserEmail && val.trim() && !val.includes('@')) {
      setNewUserEmail(`${val.trim().toLowerCase()}@packtec-eg.com`);
    }
  };

  const handleEmailInput = (val: string) => {
    setNewUserEmail(val);
    if (!newUsername && val.includes('@')) {
      setNewUsername(val.split('@')[0].trim().toLowerCase());
    }
  };

  // Create User (Real Firebase Auth + Firestore users/{uid} + admins/{uid} + teamMembers)
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const resolvedEmail = newUserEmail.trim()
      ? newUserEmail.trim().toLowerCase()
      : resolveLoginEmail(newUsername);

    if (!resolvedEmail || !resolvedEmail.includes('@')) {
      setFormError('Please enter a valid Email or Username.');
      return;
    }
    if (!newUserPassword || newUserPassword.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }
    if (!newUserName.trim()) {
      setFormError('Please enter a Display Name.');
      return;
    }

    const resolvedUsername = (newUsername.trim() || resolvedEmail.split('@')[0]).toLowerCase();

    setIsSubmitting(true);
    try {
      const authResult = await adminCreateAuthUser(
        resolvedEmail,
        newUserPassword,
        newUserName.trim()
      );

      const defaultWhPerms = [...(DEFAULT_WAREHOUSE_ROLE_PERMISSIONS[newUserWarehouseRole] || [])];
      const defaultQmsPerms = [...(DEFAULT_QUALITY_ROLE_PERMISSIONS[newUserQualityRole] || [])];
      const createdUser: TeamMember = {
        id: `USR-${Date.now()}`,
        authUid: authResult.uid || undefined,
        username: resolvedUsername,
        name: newUserName.trim(),
        email: resolvedEmail,
        planningRole: newUserPlanningRole,
        csRole: newUserCsRole,
        warehouseRole: newUserWarehouseRole,
        warehousePermissions: defaultWhPerms,
        qualityRole: newUserQualityRole,
        qualityPermissions: defaultQmsPerms,
        status: 'Active',
        department: newUserDepartment,
      };

      await createTeamMember(createdUser);

      if (authResult.uid) {
        await adminSyncUserRecord({
          uid: authResult.uid,
          name: createdUser.name,
          username: resolvedUsername,
          email: resolvedEmail,
          department: createdUser.department,
          planningRole: createdUser.planningRole,
          csRole: createdUser.csRole,
          warehouseRole: newUserWarehouseRole,
          warehousePermissions: defaultWhPerms,
          qualityRole: newUserQualityRole,
          qualityPermissions: defaultQmsPerms,
          status: createdUser.status,
        });
      }

      showToast(
        authResult.warning
          ? `${createdUser.name} saved. Note: ${authResult.warning}`
          : `User "${createdUser.name}" (${resolvedUsername}) created with login credentials & RBAC permissions.`
      );

      setNewUserEmail('');
      setNewUsername('');
      setNewUserPassword('');
      setNewUserName('');
      setNewUserPlanningRole('Viewer');
      setNewUserCsRole('None (Planning Only)');
      setNewUserWarehouseRole('None');
      setNewUserQualityRole('None');
      setFormError(null);
      setActiveTab('list');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create user.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Start Editing User
  const handleStartEdit = (member: TeamMember) => {
    setEditingUser(member);
    setEditName(member.name);
    setEditUsername(member.username || member.email.split('@')[0] || '');
    setEditEmail(member.email);
    setEditPassword('');
    setShowEditPassword(false);
    setEditPlanningRole(member.planningRole);
    setEditCsRole(member.csRole);
    const whRole = member.warehouseRole || 'None';
    setEditWarehouseRole(whRole);
    setEditWarehousePerms(
      member.warehousePermissions && member.warehousePermissions.length > 0
        ? member.warehousePermissions
        : [...(DEFAULT_WAREHOUSE_ROLE_PERMISSIONS[whRole] || [])]
    );
    const qmsRole = member.qualityRole || 'None';
    setEditQualityRole(qmsRole);
    setEditQualityPerms(
      member.qualityPermissions && member.qualityPermissions.length > 0
        ? member.qualityPermissions
        : [...(DEFAULT_QUALITY_ROLE_PERMISSIONS[qmsRole] || [])]
    );
    setEditStatus(member.status);
    setEditDepartment(member.department);
    setFormError(null);
  };

  // Save Edited User
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setFormError(null);
    setIsSubmitting(true);

    const updatedEmail = (editEmail.trim() || editingUser.email).toLowerCase();
    const updatedUsername = (editUsername.trim() || updatedEmail.split('@')[0]).toLowerCase();
    const updatedName = editName.trim() || editingUser.name;
    const updatedDept = editDepartment.trim() || editingUser.department;

    try {
      let resolvedAuthUid = editingUser.authUid;

      // If admin entered a new password in Edit User:
      if (editPassword.trim()) {
        if (editPassword.trim().length < 6) {
          setFormError('Password must be at least 6 characters.');
          setIsSubmitting(false);
          return;
        }

        const isEditingSelf =
          realUser &&
          (realUser.uid === editingUser.authUid ||
            realUser.email.toLowerCase() === editingUser.email.toLowerCase());

        if (isEditingSelf) {
          await updateOwnPassword(editPassword.trim());
        } else if (!resolvedAuthUid) {
          // User previously didn't have an Auth account — create it now with this password
          const res = await adminCreateAuthUser(updatedEmail, editPassword.trim(), updatedName);
          if (res.uid) resolvedAuthUid = res.uid;
        } else {
          // Client Firebase Auth cannot directly overwrite another user's password without Admin IAM;
          // trigger a secure Firebase password reset email automatically.
          await requestPasswordReset(updatedEmail);
        }
      }

      const updatedMember: TeamMember = {
        ...editingUser,
        authUid: resolvedAuthUid,
        username: updatedUsername,
        name: updatedName,
        email: updatedEmail,
        planningRole: editPlanningRole,
        csRole: editCsRole,
        warehouseRole: editWarehouseRole,
        warehousePermissions: editWarehousePerms,
        qualityRole: editQualityRole,
        qualityPermissions: editQualityPerms,
        status: editStatus,
        department: updatedDept,
      };

      await updateTeamMember(updatedMember);

      if (resolvedAuthUid) {
        await adminSyncUserRecord({
          uid: resolvedAuthUid,
          name: updatedName,
          username: updatedUsername,
          email: updatedEmail,
          department: updatedDept,
          planningRole: editPlanningRole,
          csRole: editCsRole,
          warehouseRole: editWarehouseRole,
          warehousePermissions: editWarehousePerms,
          qualityRole: editQualityRole,
          qualityPermissions: editQualityPerms,
          status: editStatus,
        });
      }

      showToast(
        editPassword.trim() &&
          !(realUser && realUser.email.toLowerCase() === editingUser.email.toLowerCase()) &&
          editingUser.authUid
          ? `Member "${updatedName}" updated & password reset link sent to ${updatedEmail}.`
          : `Member "${updatedName}" updated successfully.`
      );
      setEditingUser(null);
      setEditPassword('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update user.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Toggle User Active / Inactive Status
  const handleToggleStatus = async (id: string) => {
    const target = users.find((u) => u.id === id);
    if (!target) return;
    const newStatus = target.status === 'Active' ? 'Inactive' : 'Active';
    await updateTeamMember({ ...target, status: newStatus });
    if (target.authUid) {
      await adminSyncUserRecord({
        uid: target.authUid,
        name: target.name,
        username: target.username,
        email: target.email,
        department: target.department,
        planningRole: target.planningRole,
        csRole: target.csRole,
        warehouseRole: target.warehouseRole,
        warehousePermissions: target.warehousePermissions,
        qualityRole: target.qualityRole,
        qualityPermissions: target.qualityPermissions,
        status: newStatus,
      });
    }
    showToast(`Status for ${target.name} changed to ${newStatus}`);
  };

  // Delete User
  const handleDeleteUser = async (id: string, name: string) => {
    await deleteTeamMember(id);
    setConfirmDeleteId(null);
    showToast(`Member "${name}" removed from directory.`);
  };

  // Change Role Directly from Dropdown in Table
  const handleRoleChange = async (
    id: string,
    type: 'planning' | 'cs' | 'warehouse' | 'quality',
    value: string
  ) => {
    const target = users.find((u) => u.id === id);
    if (!target) return;
    const updated: TeamMember =
      type === 'planning'
        ? { ...target, planningRole: value as PlanningRoleType }
        : type === 'cs'
        ? { ...target, csRole: value as CSRoleType }
        : type === 'warehouse'
        ? {
            ...target,
            warehouseRole: value as WarehouseRoleType,
            warehousePermissions: [...(DEFAULT_WAREHOUSE_ROLE_PERMISSIONS[value as WarehouseRoleType] || [])],
          }
        : {
            ...target,
            qualityRole: value as QualityRoleType,
            qualityPermissions: [...(DEFAULT_QUALITY_ROLE_PERMISSIONS[value as QualityRoleType] || [])],
          };

    await updateTeamMember(updated);
    if (updated.authUid) {
      await adminSyncUserRecord({
        uid: updated.authUid,
        name: updated.name,
        username: updated.username,
        email: updated.email,
        department: updated.department,
        planningRole: updated.planningRole,
        csRole: updated.csRole,
        warehouseRole: updated.warehouseRole,
        warehousePermissions: updated.warehousePermissions,
        qualityRole: updated.qualityRole,
        qualityPermissions: updated.qualityPermissions,
        status: updated.status,
      });
    }
    showToast(`Role updated for ${target.name}.`);
  };

  // Impersonate / Preview User Role
  const handleImpersonate = (member: TeamMember) => {
    if (!onSwitchUser) return;
    onSwitchUser({
      uid: member.authUid,
      name: member.name,
      username: member.username || member.email.split('@')[0],
      email: member.email,
      role: member.planningRole,
      planningRole: member.planningRole,
      csRole: member.csRole,
      warehouseRole: member.warehouseRole,
      warehousePermissions: member.warehousePermissions,
      qualityRole: member.qualityRole,
      qualityPermissions: member.qualityPermissions,
      department: member.department,
      status: member.status,
      initials: computeInitials(member.name, member.email),
    });
    onClose();
  };

  const filteredUsers = users.filter(
    (u) =>
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.username || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.department.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] overflow-hidden">
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              User Management
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Create accounts with Username/Email &amp; Password and manage Planning, Sales, CS &amp; Admin access
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="px-6 pt-4 pb-2 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50">
          <div
            role="tablist"
            aria-label="User Management Tabs"
            className="flex items-center gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'list' && !editingUser}
              onClick={() => {
                setActiveTab('list');
                setEditingUser(null);
                setFormError(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'list' && !editingUser
                  ? 'bg-sky-100 text-sky-800 shadow-2xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              User List ({users.length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'add'}
              onClick={() => {
                setActiveTab('add');
                setEditingUser(null);
                setFormError(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'add'
                  ? 'bg-sky-100 text-sky-800 shadow-2xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Add New User
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'my_password'}
              onClick={() => {
                setActiveTab('my_password');
                setEditingUser(null);
                setFormError(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'my_password'
                  ? 'bg-emerald-100 text-emerald-800 shadow-2xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>My Password</span>
            </button>

            {editingUser && (
              <span className="px-3 py-1 bg-amber-100 text-amber-900 rounded-lg text-xs font-bold border border-amber-200 animate-in fade-in">
                Editing: {editingUser.name}
              </span>
            )}
          </div>

          {activeTab === 'list' && !editingUser && (
            <div className="relative w-48 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search users, @username..."
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 font-medium"
              />
            </div>
          )}
        </div>

        {/* Toast Alert */}
        {toastMessage && (
          <div className="mx-6 mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800 flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* TAB: Set / Update Own Admin Password */}
        {activeTab === 'my_password' && !editingUser && (
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 flex justify-center">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setFormError(null);
                if (ownNewPassword.length < 6) {
                  setFormError('Password must be at least 6 characters.');
                  return;
                }
                if (ownNewPassword !== ownConfirmPassword) {
                  setFormError('Passwords do not match.');
                  return;
                }
                setIsSubmitting(true);
                try {
                  await updateOwnPassword(ownNewPassword);
                  setOwnNewPassword('');
                  setOwnConfirmPassword('');
                  showToast('Password saved! You can now sign in with your username/email and this password.');
                } catch (err) {
                  setFormError(err instanceof Error ? err.message : 'Failed to update password.');
                } finally {
                  setIsSubmitting(false);
                }
              }}
              className="w-full max-w-md space-y-5"
            >
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-1">
                <div className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-emerald-600" />
                  <span>Set / Change Admin Login Password</span>
                </div>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  Account: <span className="font-mono font-bold">{realUser?.email}</span> (Username:{' '}
                  <span className="font-mono font-bold">
                    {realUser?.username || realUser?.email?.split('@')[0]}
                  </span>
                  )
                </p>
              </div>

              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showOwnPassword ? 'text' : 'password'}
                    value={ownNewPassword}
                    onChange={(e) => setOwnNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    required
                    minLength={6}
                    className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOwnPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showOwnPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Confirm New Password
                </label>
                <input
                  type={showOwnPassword ? 'text' : 'password'}
                  value={ownConfirmPassword}
                  onChange={(e) => setOwnConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  required
                  minLength={6}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                {isSubmitting ? 'Saving Password...' : 'Save Password for My Account'}
              </button>
            </form>
          </div>
        )}

        {/* TAB 1: User List */}
        {activeTab === 'list' && !editingUser && (
          <div className="flex-1 overflow-x-auto overflow-y-auto p-4 sm:p-6">
            {filteredUsers.length === 0 ? (
              <div className="py-16 text-center text-slate-400 space-y-2">
                <Users className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="text-sm font-semibold text-slate-600">No team members added yet</div>
                <button
                  onClick={() => setActiveTab('add')}
                  className="inline-flex items-center gap-1 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add First Team Member</span>
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-3">User</th>
                    <th className="py-3 px-3">Planning App Role</th>
                    <th className="py-3 px-3">CS System Role</th>
                    <th className="py-3 px-3">Warehouse Role</th>
                    <th className="py-3 px-3">Quality (QMS)</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => (
                    <tr
                      key={u.id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      {/* User Name, Email, Username & Department */}
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900 text-sm group-hover:text-blue-600 transition-colors">
                          {u.name}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {u.email}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 font-medium flex items-center gap-1.5">
                          <span className="font-mono text-sky-600">@{u.username || u.email.split('@')[0]}</span>
                          <span>&middot;</span>
                          <span>{u.department}</span>
                        </div>
                      </td>

                      {/* Planning App Role Dropdown */}
                      <td className="py-3 px-3">
                        <select
                          value={u.planningRole}
                          onChange={(e) => handleRoleChange(u.id, 'planning', e.target.value)}
                          className="w-full max-w-[165px] py-1.5 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer shadow-2xs"
                        >
                          <option value="Viewer">Viewer</option>
                          <option value="Sales Rep">Sales Rep</option>
                          <option value="Sales Manager">Sales Manager</option>
                          <option value="Manager">Manager</option>
                          <option value="Plant Planner">Plant Planner</option>
                          <option value="Admin">Admin</option>
                        </select>
                      </td>

                      {/* CS System Role Dropdown */}
                      <td className="py-3 px-3">
                        <select
                          value={u.csRole}
                          onChange={(e) => handleRoleChange(u.id, 'cs', e.target.value)}
                          className="w-full max-w-[180px] py-1.5 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer shadow-2xs"
                        >
                          <option value="None (Planning Only)">None (Planning Only)</option>
                          <option value="CS Agent">CS Agent (Data Entry)</option>
                          <option value="ArtWork">ArtWork (Approval Only)</option>
                          <option value="Manager">CS Manager</option>
                          <option value="Viewer">Viewer</option>
                          <option value="Admin">Admin</option>
                        </select>
                      </td>

                      {/* Warehouse Role Dropdown */}
                      <td className="py-3 px-3">
                        <select
                          value={u.warehouseRole || 'None'}
                          onChange={(e) => handleRoleChange(u.id, 'warehouse', e.target.value)}
                          className="w-full max-w-[170px] py-1.5 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer shadow-2xs"
                        >
                          {WAREHOUSE_ROLE_TYPES.map((roleOpt) => (
                            <option key={roleOpt} value={roleOpt}>
                              {roleOpt}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Quality Role Dropdown */}
                      <td className="py-3 px-3">
                        <select
                          value={u.qualityRole || 'None'}
                          onChange={(e) => handleRoleChange(u.id, 'quality', e.target.value)}
                          className="w-full max-w-[170px] py-1.5 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer shadow-2xs"
                        >
                          {QUALITY_ROLE_TYPES.map((roleOpt) => (
                            <option key={roleOpt} value={roleOpt}>
                              {roleOpt}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Status Badge Toggle */}
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => handleToggleStatus(u.id)}
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                            u.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                          }`}
                          title="Click to toggle status"
                        >
                          <span>{u.status}</span>
                        </button>
                      </td>

                      {/* Actions: Edit, Ban/Suspend, Impersonate/Switch, Delete */}
                      <td className="py-3 px-3 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => handleStartEdit(u)}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                            title="Edit user, username, department & password"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => handleToggleStatus(u.id)}
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              u.status === 'Active'
                                ? 'text-rose-500 hover:bg-rose-50'
                                : 'text-emerald-600 hover:bg-emerald-50'
                            }`}
                            title={u.status === 'Active' ? 'Suspend user' : 'Activate user'}
                          >
                            <Ban className="w-4 h-4" />
                          </button>

                          {onSwitchUser && (
                            <button
                              onClick={() => handleImpersonate(u)}
                              className="p-1.5 text-amber-500 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                              title={`Preview / Switch view as ${u.name}`}
                            >
                              <LogIn className="w-4 h-4" />
                            </button>
                          )}

                          {confirmDeleteId === u.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => handleDeleteUser(u.id, u.name)}
                                className="px-2 py-1 bg-rose-600 text-white rounded text-[10px] font-bold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 bg-slate-200 text-slate-700 rounded text-[10px] font-bold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setConfirmDeleteId(u.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete user"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* TAB 2: Add New User Form */}
        {activeTab === 'add' && !editingUser && (
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 max-w-xl mx-auto w-full">
            <form onSubmit={handleCreateUser} className="space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Email */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Email
                </label>
                <input
                  type="email"
                  value={newUserEmail}
                  onChange={(e) => handleEmailInput(e.target.value)}
                  placeholder="amr.abdelwahab@packtec-eg.com"
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-medium"
                  required
                />
              </div>

              {/* Username */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Username (for quick login)
                </label>
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => handleUsernameInput(e.target.value)}
                  placeholder="amr.abdelwahab"
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-mono"
                />
              </div>

              {/* Password */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    minLength={6}
                    required
                    className="w-full px-4 pr-10 py-2.5 bg-blue-50/50 border border-blue-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Display Name */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Display Name
                </label>
                <input
                  type="text"
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="Amr Abdelwahab"
                  className="w-full px-4 py-2.5 bg-blue-50/50 border border-blue-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-medium"
                  required
                />
              </div>

              {/* Department */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Department / Section
                </label>
                <select
                  value={newUserDepartment}
                  onChange={(e) => setNewUserDepartment(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer"
                >
                  <option value="Planning & Production">Planning &amp; Production</option>
                  <option value="Sales & Key Accounts">Sales &amp; Key Accounts</option>
                  <option value="Customer Service (CS)">Customer Service (CS)</option>
                  <option value="Prepress & Flexo Artwork">Prepress &amp; Flexo Artwork</option>
                  <option value="Logistics & Warehousing">Logistics &amp; Warehousing</option>
                  <option value="Admin / Management">Admin / Management</option>
                </select>
              </div>

              {/* Planning App Role */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Planning App Role
                </label>
                <select
                  value={newUserPlanningRole}
                  onChange={(e) => setNewUserPlanningRole(e.target.value as PlanningRoleType)}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer"
                >
                  <option value="Viewer">Viewer</option>
                  <option value="Sales Rep">Sales Rep</option>
                  <option value="Sales Manager">Sales Manager</option>
                  <option value="Manager">Manager</option>
                  <option value="Plant Planner">Plant Planner</option>
                  <option value="Admin">Admin</option>
                </select>
              </div>

              {/* CS System Role */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  CS System Role
                </label>
                <select
                  value={newUserCsRole}
                  onChange={(e) => setNewUserCsRole(e.target.value as CSRoleType)}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer"
                >
                  <option value="None (Planning Only)">None (Planning Only)</option>
                  <option value="CS Agent">CS Agent (Data Entry)</option>
                  <option value="ArtWork">ArtWork (Approval Only)</option>
                  <option value="Manager">CS Manager</option>
                  <option value="Viewer">Viewer</option>
                  <option value="Admin">Admin</option>
                </select>
              </div>

              {/* Warehouse WMS Role */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Warehouse System Role (WMS)
                </label>
                <select
                  value={newUserWarehouseRole}
                  onChange={(e) => setNewUserWarehouseRole(e.target.value as WarehouseRoleType)}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer"
                >
                  {WAREHOUSE_ROLE_TYPES.map((roleOpt) => (
                    <option key={roleOpt} value={roleOpt}>
                      {roleOpt}
                    </option>
                  ))}
                </select>
              </div>

              {/* Quality QMS Role */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Quality Management Role (QMS)
                </label>
                <select
                  value={newUserQualityRole}
                  onChange={(e) => setNewUserQualityRole(e.target.value as QualityRoleType)}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 cursor-pointer"
                >
                  {QUALITY_ROLE_TYPES.map((roleOpt) => (
                    <option key={roleOpt} value={roleOpt}>
                      {roleOpt}
                    </option>
                  ))}
                </select>
              </div>

              {/* Create User Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-bold rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 text-sm disabled:opacity-60"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{isSubmitting ? 'Creating User...' : 'Create User'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* EDIT USER FORM */}
        {editingUser && (
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 max-w-2xl mx-auto w-full">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
              <div>
                <h3 className="font-bold text-slate-900 text-lg">
                  Edit User: {editingUser.name}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  @{editingUser.username || editingUser.email.split('@')[0]} &middot; {editingUser.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 px-3 py-1.5 bg-slate-100 rounded-lg cursor-pointer"
              >
                Back to List
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Username
                  </label>
                  <input
                    type="text"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-mono"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Work Email Address
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Department / Section
                  </label>
                  <select
                    value={editDepartment}
                    onChange={(e) => setEditDepartment(e.target.value)}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer"
                  >
                    <option value="Planning & Production">Planning &amp; Production</option>
                    <option value="Sales & Key Accounts">Sales &amp; Key Accounts</option>
                    <option value="Customer Service (CS)">Customer Service (CS)</option>
                    <option value="Prepress & Flexo Artwork">Prepress &amp; Flexo Artwork</option>
                    <option value="Logistics & Warehousing">Logistics &amp; Warehousing</option>
                    <option value="Admin / Management">Admin / Management</option>
                    {![
                      'Planning & Production',
                      'Sales & Key Accounts',
                      'Customer Service (CS)',
                      'Prepress & Flexo Artwork',
                      'Logistics & Warehousing',
                      'Admin / Management',
                    ].includes(editDepartment) && (
                      <option value={editDepartment}>{editDepartment}</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Password Management */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                    <span>Password Control</span>
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      await requestPasswordReset(editEmail || editingUser.email);
                      showToast(`Password reset email sent to ${editEmail || editingUser.email}.`);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    <Mail className="w-3 h-3" />
                    <span>Send Password Reset Link</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showEditPassword ? 'text' : 'password'}
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="Leave blank to keep existing, or enter new password (min 6 chars)"
                    className="w-full px-4 pr-10 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showEditPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  For your own account, password updates immediately. For other accounts, entering a password triggers a secure reset email or creates their Auth login if unlinked.
                </p>
              </div>

              {/* Roles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Planning App Role
                  </label>
                  <select
                    value={editPlanningRole}
                    onChange={(e) => setEditPlanningRole(e.target.value as PlanningRoleType)}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer"
                  >
                    <option value="Viewer">Viewer</option>
                    <option value="Sales Rep">Sales Rep</option>
                    <option value="Sales Manager">Sales Manager</option>
                    <option value="Manager">Manager</option>
                    <option value="Plant Planner">Plant Planner</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    CS System Role
                  </label>
                  <select
                    value={editCsRole}
                    onChange={(e) => setEditCsRole(e.target.value as CSRoleType)}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer"
                  >
                  <option value="None (Planning Only)">None (Planning Only)</option>
                    <option value="CS Agent">CS Agent (Data Entry)</option>
                    <option value="ArtWork">ArtWork (Approval Only)</option>
                    <option value="Manager">CS Manager</option>
                    <option value="Viewer">Viewer</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>
              </div>

              {/* Warehouse Role & Granular Permissions */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Warehouse System Role (WMS)
                  </label>
                  <select
                    value={editWarehouseRole}
                    onChange={(e) => {
                      const nextRole = e.target.value as WarehouseRoleType;
                      setEditWarehouseRole(nextRole);
                      setEditWarehousePerms([...(DEFAULT_WAREHOUSE_ROLE_PERMISSIONS[nextRole] || [])]);
                    }}
                    className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    {WAREHOUSE_ROLE_TYPES.map((roleOpt) => (
                      <option key={roleOpt} value={roleOpt}>
                        {roleOpt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-slate-700 mb-1.5">
                    Granular Warehouse Permissions ({editWarehousePerms.length}/{ALL_WAREHOUSE_PERMISSIONS.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto p-1">
                    {ALL_WAREHOUSE_PERMISSIONS.map((perm) => {
                      const checked = editWarehousePerms.includes(perm);
                      return (
                        <label
                          key={perm}
                          className="flex items-center gap-2 text-[11px] text-slate-700 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setEditWarehousePerms((prev) =>
                                e.target.checked
                                  ? Array.from(new Set([...prev, perm]))
                                  : prev.filter((p) => p !== perm)
                              )
                            }
                            className="accent-emerald-600"
                          />
                          <span>{WAREHOUSE_PERMISSION_LABELS[perm]}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Quality Role & Granular Permissions */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Quality Management System Role (QMS)
                  </label>
                  <select
                    value={editQualityRole}
                    onChange={(e) => {
                      const nextRole = e.target.value as QualityRoleType;
                      setEditQualityRole(nextRole);
                      setEditQualityPerms([...(DEFAULT_QUALITY_ROLE_PERMISSIONS[nextRole] || [])]);
                    }}
                    className="w-full px-4 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    {QUALITY_ROLE_TYPES.map((roleOpt) => (
                      <option key={roleOpt} value={roleOpt}>
                        {roleOpt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-slate-700 mb-1.5">
                    Granular Quality Permissions ({editQualityPerms.length}/{ALL_QUALITY_PERMISSIONS.length})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto p-1">
                    {ALL_QUALITY_PERMISSIONS.map((perm) => {
                      const checked = editQualityPerms.includes(perm);
                      return (
                        <label
                          key={perm}
                          className="flex items-center gap-2 text-[11px] text-slate-700 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setEditQualityPerms((prev) =>
                                e.target.checked
                                  ? Array.from(new Set([...prev, perm]))
                                  : prev.filter((p) => p !== perm)
                              )
                            }
                            className="accent-emerald-600"
                          />
                          <span>{QUALITY_PERMISSION_LABELS[perm]}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Status */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Account Status
                </label>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                    <input
                      type="radio"
                      name="status"
                      checked={editStatus === 'Active'}
                      onChange={() => setEditStatus('Active')}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Active Account</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                    <input
                      type="radio"
                      name="status"
                      checked={editStatus === 'Inactive'}
                      onChange={() => setEditStatus('Inactive')}
                      className="text-rose-600 focus:ring-rose-500"
                    />
                    <span>Inactive (Suspended)</span>
                  </label>
                </div>
              </div>

              {/* Actions */}
              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-5 py-2.5 border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-md transition-all cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-sky-600" />
            <span>Pack-tec Enterprise RBAC Security</span>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-xs cursor-pointer transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
