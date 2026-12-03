import React, { useMemo, useState } from 'react';
import { Search, PlusCircle, Edit3, ArrowRight, ClipboardList } from 'lucide-react';
import { CSOrder, OrderAuditEntry } from '../../types';
import { buildCSOrderCreationSnapshotEntries, formatAuditVal } from '../../utils/auditDiff';

interface OrderAuditHistoryPanelProps {
  csTrail?: OrderAuditEntry[];
  jobTrail?: OrderAuditEntry[];
  csOrder?: CSOrder;
  compact?: boolean;
}

interface AuditGroup {
  groupId: string;
  actionType: 'create' | 'edit';
  user: string;
  userRole: string;
  timestampDisplay: string;
  isoSortKey: string;
  entries: OrderAuditEntry[];
}

function formatGroupTimestamp(entry: OrderAuditEntry): string {
  if (entry.isoTimestamp) {
    const parsed = new Date(entry.isoTimestamp);
    if (!Number.isNaN(parsed.getTime())) {
      const datePart = parsed.toLocaleDateString('en-US', {
        month: 'numeric',
        day: 'numeric',
        year: 'numeric',
      });
      const timePart = parsed.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      });
      return `${datePart}, ${timePart}`;
    }
  }
  return entry.timestamp;
}

function sanitizeDisplayValue(val: string): string {
  if (!val) return '∅';
  if (val.startsWith('data:') || (val.length > 260 && val.includes(';base64,'))) {
    return 'ATTACHED';
  }
  return val;
}

export const OrderAuditHistoryPanel: React.FC<OrderAuditHistoryPanelProps> = ({
  csTrail = [],
  jobTrail = [],
  csOrder,
  compact = false,
}) => {
  const [filterText, setFilterText] = useState('');

  const allEntries = useMemo(() => {
    const map = new Map<string, OrderAuditEntry>();
    for (const item of [...csTrail, ...jobTrail]) {
      if (!item || !item.id) continue;
      map.set(item.id, item);
    }

    const list = Array.from(map.values());

    // If a legacy order has no full creation snapshot entries, synthesize one read-only creation snapshot card if csOrder is passed
    const hasCreateSnapshot = list.some(
      (e) => e.actionType === 'create' || (e.eventGroupId && e.eventGroupId.startsWith('GRP-CREATE'))
    );
    if (!hasCreateSnapshot && csOrder && csOrder.client) {
      const legacyActor = {
        name: csOrder.createdBy || csOrder.preparedBy || 'Customer Service',
        role: csOrder.createdByRole || 'csagent',
      };
      const synth = buildCSOrderCreationSnapshotEntries(csOrder as any, legacyActor).map((e) => ({
        ...e,
        timestamp: csOrder.createdAtDisplay || csOrder.csEntryDate || csOrder.date || e.timestamp,
        isoTimestamp: csOrder.date ? `${csOrder.date}T08:00:00.000Z` : e.isoTimestamp,
        eventGroupId: 'GRP-CREATE-LEGACY',
      }));
      for (const item of synth) {
        if (!map.has(item.id)) list.push(item);
      }
    }

    return list;
  }, [csTrail, jobTrail, csOrder]);

  const groups = useMemo<AuditGroup[]>(() => {
    const q = filterText.trim().toLowerCase();
    const filtered = !q
      ? allEntries
      : allEntries.filter(
          (e) =>
            e.user.toLowerCase().includes(q) ||
            (e.userRole || '').toLowerCase().includes(q) ||
            (e.userEmail || '').toLowerCase().includes(q) ||
            e.field.toLowerCase().includes(q) ||
            sanitizeDisplayValue(e.oldValue).toLowerCase().includes(q) ||
            sanitizeDisplayValue(e.newValue).toLowerCase().includes(q) ||
            e.timestamp.toLowerCase().includes(q)
        );

    const groupMap = new Map<string, AuditGroup>();
    for (const entry of filtered) {
      const isCreate =
        entry.actionType === 'create' ||
        entry.field === 'Order Created' ||
        entry.field === 'Order Created (CS)' ||
        entry.field === 'Order Draft Saved (CS)' ||
        Boolean(entry.eventGroupId?.startsWith('GRP-CREATE'));

      const key =
        entry.eventGroupId ||
        `${isCreate ? 'CREATE' : 'EDIT'}__${entry.isoTimestamp || entry.timestamp}__${entry.user}`;

      const existing = groupMap.get(key);
      if (existing) {
        existing.entries.push(entry);
      } else {
        groupMap.set(key, {
          groupId: key,
          actionType: isCreate ? 'create' : 'edit',
          user: entry.user || 'System User',
          userRole: entry.userRole || 'user',
          timestampDisplay: formatGroupTimestamp(entry),
          isoSortKey: entry.isoTimestamp || entry.id || '',
          entries: [entry],
        });
      }
    }

    const result = Array.from(groupMap.values());
    result.forEach((grp) => {
      grp.entries.sort((a, b) => a.field.localeCompare(b.field));
    });
    result.sort((a, b) => {
      if (a.actionType === 'create' && b.actionType !== 'create') return 1;
      if (b.actionType === 'create' && a.actionType !== 'create') return -1;
      return b.isoSortKey.localeCompare(a.isoSortKey);
    });
    return result;
  }, [allEntries, filterText]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
          <ClipboardList className="w-4 h-4 text-[#2E7D32]" />
          <span>
            {groups.length} Forensic Event Group{groups.length === 1 ? '' : 's'} · {allEntries.length} Field Log
            {allEntries.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="relative w-52 sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter by user, field, or value..."
            className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2E7D32]/20"
          />
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400 italic bg-slate-50 rounded-2xl border border-slate-200/80">
          No audit events recorded for this order yet.
        </div>
      ) : (
        <div className={`space-y-4 ${compact ? 'max-h-[420px] overflow-y-auto pr-1' : ''}`}>
          {groups.map((grp) => {
            const isCreate = grp.actionType === 'create';
            return (
              <div
                key={grp.groupId}
                className={`bg-white rounded-2xl border border-slate-200/90 border-l-4 shadow-2xs overflow-hidden ${
                  isCreate ? 'border-l-emerald-500' : 'border-l-blue-500'
                }`}
              >
                {/* Card Header matching Forensic Audit Screenshots */}
                <div className="px-5 py-3.5 bg-slate-50/50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    {isCreate ? (
                      <PlusCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Edit3 className="w-4 h-4 text-blue-600 shrink-0" />
                    )}
                    <span className={`font-extrabold ${isCreate ? 'text-emerald-700' : 'text-blue-600'}`}>
                      {isCreate ? 'Created' : 'Edited'}
                    </span>
                    <span className="text-slate-700 font-medium">
                      by <span className="font-bold text-slate-900">{grp.user}</span>{' '}
                      <span className="text-slate-400 font-normal">({grp.userRole})</span>
                    </span>
                  </div>

                  <span className="text-[11px] font-mono font-medium text-slate-400">
                    {grp.timestampDisplay}
                  </span>
                </div>

                {/* Forensic Field Diff Table */}
                <div className="px-5 py-3 divide-y divide-slate-100/80">
                  {grp.entries.map((entry) => {
                    const cleanOld = sanitizeDisplayValue(formatAuditVal(entry.oldValue, '∅'));
                    const cleanNew = sanitizeDisplayValue(formatAuditVal(entry.newValue, '-'));
                    const isEmptyOld = !cleanOld || cleanOld === '∅' || cleanOld === '—' || cleanOld === '-';
                    return (
                      <div
                        key={entry.id}
                        className="py-1.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-start text-xs"
                      >
                        <div className="sm:col-span-4 font-bold text-slate-800 break-words">
                          {entry.field}
                        </div>

                        <div className="sm:col-span-4 font-mono break-all">
                          {isCreate || isEmptyOld ? (
                            <span className="text-rose-500 font-semibold">∅</span>
                          ) : (
                            <span className="text-rose-600 line-through decoration-rose-400/80">
                              {cleanOld}
                            </span>
                          )}
                        </div>

                        <div className="sm:col-span-4 flex items-start gap-2 font-mono break-all">
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span
                            className={`font-bold ${
                              isCreate ? 'text-emerald-600' : 'text-slate-800'
                            }`}
                          >
                            {cleanNew}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
