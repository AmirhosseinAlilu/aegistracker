import React, { useMemo, useState } from 'react';
import { Activity, ArrowRight, Code2, Filter, Lock } from 'lucide-react';
import {
  AuditLogEntry,
  AuthenticatedUser,
  PermissionSlug,
} from '../types/enterprise';
import { ACTION_TYPE_LABELS, userHasPermission } from '../utils/formatting';

interface ActivityLogModuleProps {
  logs: AuditLogEntry[];
  currentUser: AuthenticatedUser;
}

export const ActivityLogModule: React.FC<ActivityLogModuleProps> = ({
  logs,
  currentUser,
}) => {
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [subjectQuery, setSubjectQuery] = useState<string>('');
  const [showServerJson, setShowServerJson] = useState(false);

  const canViewAudit = userHasPermission(
    currentUser,
    PermissionSlug.VIEW_AUDIT_LOGS
  );

  const availableActionTypes = useMemo(() => {
    const unique = new Set<string>(logs.map((l) => l.actionType));
    return Array.from(unique);
  }, [logs]);

  const filteredLogs = logs.filter((log) => {
    if (actionFilter !== 'ALL' && log.actionType !== actionFilter) return false;
    if (subjectQuery.trim()) {
      const q = subjectQuery.trim().toLowerCase();
      const target = `${log.subjectCode ?? ''} ${log.summary} ${log.actorName}`.toLowerCase();
      if (!target.includes(q)) return false;
    }
    return true;
  });

  if (!canViewAudit) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
        <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Security Audit Trail Restricted
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Your role ({currentUser.role?.name ?? 'Unknown'}) does not hold the server-enforced{' '}
          <code className="font-mono-code">view_audit_logs</code> permission.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Security Monitoring &amp; Activity Audit Trail
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Captures failed logins, 403/429 blocks, RBAC permission changes, CSV exports, and issue mutations with IP privacy masking for non-admins.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <Filter className="w-3.5 h-3.5 text-indigo-500" />
            <span>Filter:</span>
          </div>

          <input
            type="text"
            value={subjectQuery}
            onChange={(e) => setSubjectQuery(e.target.value)}
            placeholder="Code or keyword..."
            aria-label="Filter audit logs by subject or actor"
            className="text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 w-36"
          />

          <select
            aria-label="Filter by event type"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
          >
            <option value="ALL">All Events ({logs.length})</option>
            {availableActionTypes.map((act) => (
              <option key={act} value={act}>
                {ACTION_TYPE_LABELS[act] ?? act}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowServerJson((prev) => !prev)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-indigo-500" />
            <span>{showServerJson ? 'Hide Server JSON' : 'Inspect Server JSON'}</span>
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 whitespace-nowrap">Actor &amp; Role</th>
                <th className="py-3 px-4 whitespace-nowrap">Timestamp &amp; IP</th>
                <th className="py-3 px-4 whitespace-nowrap">Event Type</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4 whitespace-nowrap">Before / After Diff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 text-xs">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No matching audit events found.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-bold text-slate-900 dark:text-slate-100">
                        {log.actorName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {log.actorRoleLabel}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="tabular-nums font-medium text-slate-800 dark:text-slate-200">
                        {log.timestampFormatted}
                      </div>
                      <div className="font-mono-code text-[11px] text-slate-400">
                        IP: {log.ipAddress ?? 'masked'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-indigo-600 dark:text-indigo-400">
                        {ACTION_TYPE_LABELS[log.actionType] ?? log.actionType}
                      </div>
                      {log.subjectCode && (
                        <div className="font-mono-code text-[11px] text-slate-400">
                          {log.subjectCode}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 min-w-[220px] text-slate-700 dark:text-slate-300">
                      {log.summary}
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100/90 dark:bg-slate-950 border border-slate-200/90 dark:border-slate-800 text-[11px]">
                        <span className="font-bold text-slate-700 dark:text-slate-300">
                          {log.diff.fieldLabel}:
                        </span>
                        <span className="text-rose-600 dark:text-rose-400 line-through">
                          {log.diff.oldValue}
                        </span>
                        <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {log.diff.newValue}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showServerJson && (
        <div className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>GET /api/v1/audit-logs — Live Server Sample</span>
            <span className="font-mono-code text-emerald-400">Protected &amp; IP-Masked</span>
          </div>
          <pre className="text-left font-mono-code text-xs text-indigo-200 overflow-x-auto p-3 rounded-lg bg-slate-950 border border-slate-800 max-h-80">
            {JSON.stringify(filteredLogs.slice(0, 3), null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
};
