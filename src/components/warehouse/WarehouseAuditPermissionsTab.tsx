import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileCheck2, Lock, Search, Shield, XCircle } from 'lucide-react';
import { useErpData } from '../../contexts/ErpDataContext';
import {
  ALL_WAREHOUSE_PERMISSIONS,
  WAREHOUSE_PERMISSION_LABELS,
} from '../../types/warehouse';
import { hasWarehousePermission } from '../../utils/rbac';

export const WarehouseAuditPermissionsTab: React.FC = () => {
  const { inventoryAuditLogs, engineActor } = useErpData();
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<string>('ALL');

  const modules = useMemo(() => {
    return Array.from(new Set(inventoryAuditLogs.map((l) => l.module))).sort();
  }, [inventoryAuditLogs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventoryAuditLogs
      .filter((l) => {
        if (moduleFilter !== 'ALL' && l.module !== moduleFilter) return false;
        if (q) {
          const hay = `${l.action} ${l.module} ${l.entityNumber || ''} ${l.actorName} ${l.actorRole || ''} ${l.details}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  }, [inventoryAuditLogs, moduleFilter, search]);

  return (
    <div className="space-y-5">
      {/* Current User RBAC Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-600" />
              <span>Your Active Warehouse Role & Granular Permissions</span>
            </h3>
            <p className="text-xs text-slate-500">
              Enforced in both UI controls, InventoryEngine atomic methods, and Firestore Security Rules
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-bold">
              {engineActor.permissions.warehouseRole}
            </span>
            <span className="text-xs text-slate-500 font-mono">{engineActor.email}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {ALL_WAREHOUSE_PERMISSIONS.map((perm) => {
            const granted = hasWarehousePermission(engineActor.permissions, perm);
            return (
              <div
                key={perm}
                className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between ${
                  granted
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                <span className="font-medium">{WAREHOUSE_PERMISSION_LABELS[perm]}</span>
                {granted ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Audit Log Viewer */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-slate-700" />
              <span>Inventory Audit Trail ({filteredLogs.length})</span>
            </h3>
            <p className="text-xs text-slate-500">Every posted, approved, reversed, or rejected stock operation</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search logs, user, doc..."
                className="pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
            >
              <option value="ALL">All Modules</option>
              {modules.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[500px]">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
              <tr>
                <th className="px-3 py-2.5">Timestamp</th>
                <th className="px-3 py-2.5">Module</th>
                <th className="px-3 py-2.5">Action</th>
                <th className="px-3 py-2.5">Document</th>
                <th className="px-3 py-2.5">User & Role</th>
                <th className="px-3 py-2.5">Details</th>
                <th className="px-3 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    No inventory audit events recorded yet.
                  </td>
                </tr>
              ) : (
                filteredLogs.slice(0, 300).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {log.timestampDisplay}
                    </td>
                    <td className="px-3 py-2 font-semibold text-slate-700">{log.module}</td>
                    <td className="px-3 py-2 font-bold text-slate-900">{log.action}</td>
                    <td className="px-3 py-2 font-mono text-emerald-700">{log.entityNumber || '-'}</td>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-800">{log.actorName}</div>
                      <div className="text-[10px] text-slate-400">{log.actorRole || '-'}</div>
                    </td>
                    <td className="px-3 py-2 text-slate-600 max-w-md">{log.details}</td>
                    <td className="px-3 py-2">
                      {log.status === 'Success' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                          <CheckCircle2 className="w-3 h-3" /> Success
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                          <XCircle className="w-3 h-3" /> {log.status}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
