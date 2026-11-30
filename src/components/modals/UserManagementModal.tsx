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
} from 'lucide-react';
import { User } from '../../types';
import { TeamMember, useErpData } from '../../contexts/ErpDataContext';

interface UserManagementModalProps {
  onClose: () => void;
  currentUser?: User;
  onSwitchUser?: (user: User) => void;
}

export const UserManagementModal: React.FC<UserManagementModalProps> = ({
  onClose,
}) => {
  const {
    teamMembers: users,
    createTeamMember,
    updateTeamMember,
    deleteTeamMember,
  } = useErpData();
  const [activeTab, setActiveTab] = useState<'list' | 'add'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPlanningRole, setNewUserPlanningRole] = useState<TeamMember['planningRole']>('Viewer');
  const [newUserCsRole, setNewUserCsRole] = useState<TeamMember['csRole']>('None (Planning Only)');
  const [newUserDepartment, setNewUserDepartment] = useState('Planning & Production');
  const [formError, setFormError] = useState<string | null>(null);

  const [editingUser, setEditingUser] = useState<TeamMember | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPlanningRole, setEditPlanningRole] = useState<TeamMember['planningRole']>('Viewer');
  const [editCsRole, setEditCsRole] = useState<TeamMember['csRole']>('None (Planning Only)');
  const [editStatus, setEditStatus] = useState<'Active' | 'Inactive'>('Active');
  const [editDepartment, setEditDepartment] = useState('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Handle Create User
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserEmail.trim()) {
      setFormError('Please fill out email field.');
      return;
    }
    if (!newUserName.trim()) {
      setFormError('Please fill out display name.');
      return;
    }

    const createdUser: TeamMember = {
      id: `USR-${Date.now()}`,
      name: newUserName.trim(),
      email: newUserEmail.trim().toLowerCase(),
      planningRole: newUserPlanningRole,
      csRole: newUserCsRole,
      status: 'Active',
      department: newUserDepartment,
    };

    await createTeamMember(createdUser);
    showToast(`Team member "${createdUser.name}" saved to Firestore.`);

    setNewUserEmail('');
    setNewUserName('');
    setFormError(null);
    setActiveTab('list');
  };

  // Start Editing User
  const handleStartEdit = (user: TeamMember) => {
    setEditingUser(user);
    setEditName(user.name);
    setEditEmail(user.email);
    setEditPlanningRole(user.planningRole);
    setEditCsRole(user.csRole);
    setEditStatus(user.status);
    setEditDepartment(user.department);
  };

  // Save Edited User
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    await updateTeamMember({
      ...editingUser,
      name: editName.trim() || editingUser.name,
      email: editEmail.trim().toLowerCase() || editingUser.email,
      planningRole: editPlanningRole,
      csRole: editCsRole,
      status: editStatus,
      department: editDepartment.trim() || editingUser.department,
    });

    showToast(`Member "${editName}" roles updated.`);
    setEditingUser(null);
  };

  // Toggle User Active / Inactive Status
  const handleToggleStatus = async (id: string) => {
    const target = users.find((u) => u.id === id);
    if (!target) return;
    const newStatus = target.status === 'Active' ? 'Inactive' : 'Active';
    await updateTeamMember({ ...target, status: newStatus });
    showToast(`Status for ${target.name} changed to ${newStatus}`);
  };

  // Delete User
  const handleDeleteUser = async (id: string, name: string) => {
    await deleteTeamMember(id);
    setConfirmDeleteId(null);
    showToast(`Member "${name}" has been removed.`);
  };

  // Change Role Directly from Dropdown in Table
  const handleRoleChange = async (
    id: string,
    type: 'planning' | 'cs',
    value: string
  ) => {
    const target = users.find((u) => u.id === id);
    if (!target) return;
    if (type === 'planning') {
      await updateTeamMember({ ...target, planningRole: value as TeamMember['planningRole'] });
    } else {
      await updateTeamMember({ ...target, csRole: value as TeamMember['csRole'] });
    }
    showToast(`Role updated successfully for ${target.name}.`);
  };

  // Filtered Users List
  const filteredUsers = users.filter(
    (u) =>
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.department.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] overflow-hidden">
        {/* Modal Header matching Screenshot 1 & 2 */}
        <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              User Management
            </h2>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation matching Screenshot 1 & 2 */}
        <div className="px-6 pt-4 pb-2 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setActiveTab('list');
                setEditingUser(null);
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
              onClick={() => {
                setActiveTab('add');
                setEditingUser(null);
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'add'
                  ? 'bg-sky-100 text-sky-800 shadow-2xs font-extrabold'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Add New User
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
                placeholder="Search users..."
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
                  <th className="py-3 px-3">User &amp; Department</th>
                  <th className="py-3 px-3">Planning App Role</th>
                  <th className="py-3 px-3">CS System Role</th>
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
                    {/* User Name & Email */}
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900 text-sm group-hover:text-blue-600 transition-colors">
                        {u.name}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {u.email}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 font-medium">
                        {u.department}
                      </div>
                    </td>

                    {/* Planning App Role Dropdown matching Screenshot 1 */}
                    <td className="py-3 px-3">
                      <select
                        value={u.planningRole}
                        onChange={(e) => handleRoleChange(u.id, 'planning', e.target.value)}
                        className="w-full max-w-[160px] py-1.5 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer shadow-2xs"
                      >
                        <option value="Sales Manager">Sales Manager</option>
                        <option value="Sales Rep">Sales Rep</option>
                        <option value="Manager">Manager</option>
                        <option value="Viewer">Viewer</option>
                        <option value="Plant Planner">Plant Planner</option>
                        <option value="Admin">Admin</option>
                      </select>
                    </td>

                    {/* CS System Role Dropdown matching Screenshot 1 */}
                    <td className="py-3 px-3">
                      <select
                        value={u.csRole}
                        onChange={(e) => handleRoleChange(u.id, 'cs', e.target.value)}
                        className="w-full max-w-[160px] py-1.5 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer shadow-2xs"
                      >
                        <option value="None (Planning Only)">None (Planning Only)</option>
                        <option value="Viewer">Viewer</option>
                        <option value="ArtWork">ArtWork</option>
                        <option value="CS Agent">CS Agent</option>
                        <option value="Admin">Admin</option>
                        <option value="Manager">Manager</option>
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
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            u.status === 'Active' ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        />
                        <span>{u.status}</span>
                      </button>
                    </td>

                    {/* Action Icons matching Screenshot 1: Edit, Ban, Impersonate, Delete */}
                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {/* Edit Pencil Icon (purple/blue) */}
                        <button
                          onClick={() => handleStartEdit(u)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                          title="Edit user details & password"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>

                        {/* Ban / Deactivate Icon (red/orange) */}
                        <button
                          onClick={() => handleToggleStatus(u.id)}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            u.status === 'Active'
                              ? 'text-rose-500 hover:bg-rose-50'
                              : 'text-emerald-600 hover:bg-emerald-50'
                          }`}
                          title={u.status === 'Active' ? 'Deactivate user' : 'Activate user'}
                        >
                          <Ban className="w-4 h-4" />
                        </button>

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

        {/* TAB 2: Add New User Form matching Screenshot 2 */}
        {activeTab === 'add' && !editingUser && (
          <div className="flex-1 overflow-y-auto p-6 sm:p-10 max-w-2xl mx-auto w-full">
            <form onSubmit={handleCreateUser} className="space-y-5">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Email */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Google Workspace Email
                </label>
                <input
                  type="email"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="user@packtec-eg.com"
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-medium"
                  required
                />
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
                  placeholder="e.g. Amr Abdelwahab or Mohamed Ayman"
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
                  <option value="IT & Systems">IT &amp; Systems</option>
                </select>
              </div>

              {/* Planning App Role */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Planning App Role
                </label>
                <select
                  value={newUserPlanningRole}
                  onChange={(e) => setNewUserPlanningRole(e.target.value as any)}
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
                  onChange={(e) => setNewUserCsRole(e.target.value as any)}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer"
                >
                  <option value="None (Planning Only)">None (Planning Only)</option>
                  <option value="Viewer">Viewer</option>
                  <option value="ArtWork">ArtWork</option>
                  <option value="CS Agent">CS Agent</option>
                  <option value="Admin">Admin</option>
                  <option value="Manager">Manager</option>
                </select>
              </div>

              {/* Create User Button matching Screenshot 2 */}
              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-bold rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 text-sm"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Create User</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* EDIT USER FORM: When user clicks Edit (Pencil) */}
        {editingUser && (
          <div className="flex-1 overflow-y-auto p-6 sm:p-10 max-w-2xl mx-auto w-full">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
              <div>
                <h3 className="font-bold text-slate-900 text-lg">
                  Edit User: {editingUser.name}
                </h3>
                <p className="text-xs text-slate-500 font-mono">{editingUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 px-3 py-1.5 bg-slate-100 rounded-lg cursor-pointer"
              >
                Back to List
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-5">
              {/* Name */}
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

              {/* Email */}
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

              {/* Department */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Department
                </label>
                <input
                  type="text"
                  value={editDepartment}
                  onChange={(e) => setEditDepartment(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 font-medium"
                />
              </div>

              {/* Roles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">
                    Planning App Role
                  </label>
                  <select
                    value={editPlanningRole}
                    onChange={(e) => setEditPlanningRole(e.target.value as any)}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer"
                  >
                    <option value="Sales Manager">Sales Manager</option>
                    <option value="Sales Rep">Sales Rep</option>
                    <option value="Manager">Manager</option>
                    <option value="Viewer">Viewer</option>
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
                    onChange={(e) => setEditCsRole(e.target.value as any)}
                    className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 cursor-pointer"
                  >
                    <option value="None (Planning Only)">None (Planning Only)</option>
                    <option value="Viewer">Viewer</option>
                    <option value="ArtWork">ArtWork</option>
                    <option value="CS Agent">CS Agent</option>
                    <option value="Admin">Admin</option>
                    <option value="Manager">Manager</option>
                  </select>
                </div>
              </div>

              {/* Status */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Account Status
                </label>
                <div className="flex items-center gap-3">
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
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-md transition-all cursor-pointer"
                >
                  Save Changes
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
