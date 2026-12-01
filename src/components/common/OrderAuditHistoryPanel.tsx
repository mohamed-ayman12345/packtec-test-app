import React, { useMemo, useState } from 'react';
import { History, Search, User as UserIcon, Clock, ArrowRight } from 'lucide-react';
import { OrderAuditEntry } from '../../types';

interface OrderAuditHistoryPanelProps {
  csTrail?: OrderAuditEntry[];
  jobTrail?: OrderAuditEntry[];
  compact?: boolean;
}

export const OrderAuditHistoryPanel: React.FC<OrderAuditHistoryPanelProps> = ({
  csTrail = [],
  jobTrail = [],
  compact = false,
}) => {
  const [filterText, setFilterText] = useState('');

  const entries = useMemo(() => {
    const map = new Map<string, OrderAuditEntry>();
    for (const item of [...csTrail, ...jobTrail]) {
      if (!item || !item.id) continue;
      map.set(item.id, item);
    }
    const list = Array.from(map.values());
    list.sort((a, b) => {
      if (a.isoTimestamp && b.isoTimestamp) {
        return b.isoTimestamp.localeCompare(a.isoTimestamp);
      }
      return b.id.localeCompare(a.id);
    });
    if (!filterText.trim()) return list;
    const q = filterText.toLowerCase();
    return list.filter(
      (e) =>
        e.user.toLowerCase().includes(q) ||
        (e.userEmail || '').toLowerCase().includes(q) ||
        e.field.toLowerCase().includes(q) ||
        e.oldValue.toLowerCase().includes(q) ||
        e.newValue.toLowerCase().includes(q) ||
        e.timestamp.toLowerCase().includes(q)
    );
  }, [csTrail, jobTrail, filterText]);

  return (
    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/90 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-indigo-600 shrink-0" />
          <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
            Order Edit History &amp; Audit Log ({entries.length})
          </span>
        </div>

        <div className="relative w-44 sm:w-56">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter user or field..."
            className="w-full pl-7 pr-2.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="py-6 text-center text-[11px] text-slate-400 italic bg-white rounded-lg border border-slate-200/70">
          No edits recorded for this order yet.
        </div>
      ) : (
        <div
          className={`bg-white border border-slate-200 rounded-xl overflow-hidden ${
            compact ? 'max-h-56 overflow-y-auto' : 'max-h-72 overflow-y-auto'
          }`}
        >
          <table className="w-full text-left text-[11px]">
            <thead className="bg-slate-100/80 text-[10px] font-bold text-slate-500 uppercase sticky top-0 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2">Date &amp; Time</th>
                <th className="px-3 py-2">Edited By</th>
                <th className="px-3 py-2">Field</th>
                <th className="px-3 py-2">Change (Old &rarr; New)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/90 align-top">
                  <td className="px-3 py-2 whitespace-nowrap font-mono text-slate-600">
                    <div className="flex items-center gap-1 font-semibold text-slate-800">
                      <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{log.date || log.timestamp.split('·')[0] || log.timestamp}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 pl-4">
                      {log.time || log.timestamp.split('·')[1] || ''}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1 font-bold text-slate-900">
                      <UserIcon className="w-3 h-3 text-indigo-500 shrink-0" />
                      <span>{log.user}</span>
                    </div>
                    {(log.userRole || log.userEmail) && (
                      <div className="text-[10px] text-slate-400 pl-4 truncate max-w-[160px]">
                        {log.userRole ? `${log.userRole}` : ''}
                        {log.userRole && log.userEmail ? ' · ' : ''}
                        {log.userEmail || ''}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 font-bold text-blue-700 whitespace-nowrap">
                    {log.field}
                  </td>
                  <td className="px-3 py-2 font-mono">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-1.5 py-0.5 bg-rose-50 text-rose-700 border border-rose-200/80 rounded line-through decoration-rose-400/70 max-w-[160px] truncate">
                        {log.oldValue}
                      </span>
                      <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="px-1.5 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded font-bold max-w-[180px] truncate">
                        {log.newValue}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
