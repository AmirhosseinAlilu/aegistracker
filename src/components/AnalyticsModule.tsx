import React from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileText,
  Lock,
  TrendingUp,
} from 'lucide-react';
import {
  AuthenticatedUser,
  BugSeverity,
  ExecutiveAnalyticsData,
  PermissionSlug,
} from '../types/enterprise';
import { userHasPermission } from '../utils/formatting';

interface AnalyticsModuleProps {
  analytics: ExecutiveAnalyticsData | null;
  breachedSlaCount: number;
  criticalActiveCount: number;
  currentUser: AuthenticatedUser;
  exportingCsv: boolean;
  onExportCsv: () => void;
  onOpenPdfModal: () => void;
}

export const AnalyticsModule: React.FC<AnalyticsModuleProps> = ({
  analytics,
  breachedSlaCount,
  criticalActiveCount,
  currentUser,
  exportingCsv,
  onExportCsv,
  onOpenPdfModal,
}) => {
  const canExport = userHasPermission(
    currentUser,
    PermissionSlug.EXPORT_REPORTS
  );

  if (!canExport) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
        <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Executive Analytics &amp; Exports Restricted
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Your role does not hold the server-enforced <code className="font-mono-code">export_reports</code> permission.
        </p>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-10 text-center text-xs text-slate-500">
        Loading SLA analytics from server...
      </div>
    );
  }

  const maxTrendVal = Math.max(
    ...analytics.trend_6_months.flatMap((m) => [m.created_count, m.resolved_count]),
    10
  );

  const severityColors: Record<BugSeverity, string> = {
    [BugSeverity.CRITICAL]: 'bg-rose-600',
    [BugSeverity.HIGH]: 'bg-amber-500',
    [BugSeverity.MEDIUM]: 'bg-indigo-600',
    [BugSeverity.LOW]: 'bg-slate-500',
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            SLA Analytics &amp; Compliant Reporting Engine
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live metrics computed via <code className="font-mono-code">GET /api/v1/analytics/dashboard</code> with CWE-1236 formula-hardened CSV export
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onExportCsv}
            disabled={exportingCsv}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white shadow-xs cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{exportingCsv ? 'Exporting...' : 'Export CSV (Formula-Safe)'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenPdfModal}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            <span>Executive PDF View</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Active Open Issues</span>
            <AlertOctagon className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
            {analytics.summary.active_issues}{' '}
            <span className="text-xs font-normal text-slate-500">
              of {analytics.summary.total_issues} total
            </span>
          </div>
          <div className="text-[11px] text-rose-600 dark:text-rose-400 tabular-nums">
            Includes {criticalActiveCount} critical severity open issue(s)
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Resolution Rate</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {analytics.summary.resolution_rate}%
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {analytics.summary.resolved_issues} closed issues
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Mean Time To Resolve (MTTR)</span>
            <Clock className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
            {analytics.summary.average_mttr_hours}{' '}
            <span className="text-xs font-normal text-slate-500">hours</span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Calculated from resolved timestamps
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>SLA Compliance Rate</span>
            <TrendingUp className="w-4 h-4 text-violet-500" />
          </div>
          <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums">
            {analytics.summary.sla_compliance_rate}%
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {breachedSlaCount} active SLA breach(es) in queue
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                6-Month Reported vs. Resolved Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Server-aggregated issue intake and closure history
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-indigo-600 inline-block" />
                <span className="text-slate-600 dark:text-slate-300">Reported</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-emerald-500 inline-block" />
                <span className="text-slate-600 dark:text-slate-300">Resolved</span>
              </div>
            </div>
          </div>

          <div className="pt-4">
            <div className="grid grid-cols-6 gap-3 items-end h-56 pt-6 px-2 border-b border-slate-200 dark:border-slate-800">
              {analytics.trend_6_months.map((item) => {
                const repHeight = Math.round((item.created_count / maxTrendVal) * 160);
                const resHeight = Math.round((item.resolved_count / maxTrendVal) * 160);
                return (
                  <div
                    key={item.year_month}
                    className="flex flex-col items-center gap-2 group"
                  >
                    <div className="flex items-end justify-center gap-1.5 w-full h-44">
                      <div className="flex flex-col items-center gap-1">
                        <span className="text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                          {item.created_count}
                        </span>
                        <div
                          style={{ height: `${repHeight}px` }}
                          className="w-4 sm:w-6 rounded-t-md bg-indigo-600 dark:bg-indigo-500"
                        />
                      </div>

                      <div className="flex flex-col items-center gap-1">
                        <span className="text-[10px] tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                          {item.resolved_count}
                        </span>
                        <div
                          style={{ height: `${resHeight}px` }}
                          className="w-4 sm:w-6 rounded-t-md bg-emerald-500 dark:bg-emerald-400"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-6 gap-3 pt-2.5 text-center">
              {analytics.trend_6_months.map((item) => (
                <div
                  key={item.year_month}
                  className="text-[11px] font-mono-code text-slate-600 dark:text-slate-400 truncate"
                >
                  {item.year_month}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Severity &amp; Domain Breakdown
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live distribution across {analytics.summary.total_issues} database records
            </p>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
              1. By Severity Level
            </div>
            {analytics.breakdown_by_severity.map((item) => (
              <div key={item.severity} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {item.label}
                  </span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {item.count} ({item.percentage}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, item.percentage)}%` }}
                    className={`h-full rounded-full ${
                      severityColors[item.severity] ?? 'bg-indigo-600'
                    }`}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
              2. By Technical Domain
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {analytics.breakdown_by_category.map((cat) => (
                <div
                  key={cat.category}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs"
                >
                  <span className="text-slate-600 dark:text-slate-300">
                    {cat.label}
                  </span>
                  <span className="font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {cat.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
