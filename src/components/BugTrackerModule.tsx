import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  Kanban,
  Lock,
  Plus,
  RotateCcw,
  ShieldAlert,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  AssignableUser,
  AuthenticatedUser,
  BugCategory,
  BugIssue,
  BugSeverity,
  BugStatus,
  PermissionSlug,
  RoleSlug,
} from '../types/enterprise';
import {
  CATEGORY_LABELS,
  filterBugs,
  formatSlaCountdown,
  getInitials,
  SEVERITY_LABELS,
  STATUS_LABELS,
  userCanUpdateIssueMetadata,
  userHasPermission,
} from '../utils/formatting';

interface BugTrackerModuleProps {
  bugs: BugIssue[];
  assignees: AssignableUser[];
  currentUser: AuthenticatedUser;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onStatusChange: (bugId: number, newStatus: BugStatus) => Promise<void>;
  onSeverityChange: (bugId: number, newSeverity: BugSeverity) => Promise<void>;
  onAssigneeChange: (bugId: number, newAssigneeId: number | null) => Promise<void>;
  onUpdateRootCause: (bugId: number, newRca: string) => Promise<void>;
  onDeleteBug: (bugId: number) => Promise<void>;
  onOpenCreateModal: () => void;
}

export const BugTrackerModule: React.FC<BugTrackerModuleProps> = ({
  bugs,
  assignees,
  currentUser,
  searchQuery,
  onSearchChange,
  onStatusChange,
  onSeverityChange,
  onAssigneeChange,
  onUpdateRootCause,
  onDeleteBug,
  onOpenCreateModal,
}) => {
  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [statusFilter, setStatusFilter] = useState<BugStatus | 'ALL'>('ALL');
  const [severityFilter, setSeverityFilter] = useState<BugSeverity | 'ALL'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<BugCategory | 'ALL'>('ALL');
  const [onlyMyReported, setOnlyMyReported] = useState<boolean>(false);
  const [selectedBug, setSelectedBug] = useState<BugIssue | null>(null);
  const [rcaDraft, setRcaDraft] = useState<string>('');
  const [savingRca, setSavingRca] = useState<boolean>(false);

  const canCreate = userHasPermission(currentUser, PermissionSlug.CREATE_ISSUE);
  const canChangeStatus = userHasPermission(
    currentUser,
    PermissionSlug.UPDATE_ISSUE_STATUS
  );
  const canUpdateMetadata = userCanUpdateIssueMetadata(currentUser);
  const canDelete = userHasPermission(currentUser, PermissionSlug.DELETE_ISSUE);

  const filteredBugs = filterBugs(bugs, {
    searchQuery,
    statusFilter,
    severityFilter,
    categoryFilter,
    onlyReporterUserId: onlyMyReported ? currentUser.id : undefined,
  });

  const resetFilters = () => {
    onSearchChange('');
    setStatusFilter('ALL');
    setSeverityFilter('ALL');
    setCategoryFilter('ALL');
    setOnlyMyReported(false);
  };

  const renderSeverityIndicator = (sev: BugSeverity, label?: string) => {
    const styles: Record<BugSeverity, string> = {
      [BugSeverity.CRITICAL]: 'text-rose-700 dark:text-rose-300 font-semibold',
      [BugSeverity.HIGH]: 'text-amber-700 dark:text-amber-300 font-semibold',
      [BugSeverity.MEDIUM]: 'text-indigo-700 dark:text-indigo-300 font-medium',
      [BugSeverity.LOW]: 'text-slate-600 dark:text-slate-400 font-normal',
    };
    return (
      <span className={`text-xs ${styles[sev]}`}>
        {label || SEVERITY_LABELS[sev]}
      </span>
    );
  };

  const renderSlaText = (bug: BugIssue) => {
    const sla = formatSlaCountdown(bug.slaRemainingHours, bug.status, bug.slaStatus);
    if (sla.tone === 'breached') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>{sla.label}</span>
        </span>
      );
    }
    if (sla.tone === 'warning') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{sla.label}</span>
        </span>
      );
    }
    if (sla.tone === 'resolved') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{sla.label}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{sla.label}</span>
      </span>
    );
  };

  const kanbanColumns: Array<{
    status: BugStatus;
    title: string;
    subtitle: string;
    accentColor: string;
  }> = [
    {
      status: BugStatus.OPEN,
      title: 'Open',
      subtitle: 'Awaiting initial triage',
      accentColor: 'border-t-2 border-t-rose-500',
    },
    {
      status: BugStatus.IN_PROGRESS,
      title: 'In Progress',
      subtitle: 'Active engineering investigation',
      accentColor: 'border-t-2 border-t-amber-500',
    },
    {
      status: BugStatus.QA_REVIEW,
      title: 'QA Review',
      subtitle: 'Verification & security testing',
      accentColor: 'border-t-2 border-t-indigo-500',
    },
    {
      status: BugStatus.RESOLVED,
      title: 'Resolved',
      subtitle: 'Verified fix & SLA closed',
      accentColor: 'border-t-2 border-t-emerald-500',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Issue Tracker &amp; SLA Compliance Board
            </h1>
            <span className="text-xs text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Showing {filteredBugs.length} of {bugs.length} issues
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Active Role: <strong className="text-slate-700 dark:text-slate-200">{currentUser.role?.name}</strong> —{' '}
            {canChangeStatus ? 'Workflow updates enabled' : 'Read-only status view'} ·{' '}
            {canDelete ? 'Delete enabled' : 'Delete locked'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Issue display mode"
            className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
          >
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Table View</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Kanban Board</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenCreateModal}
            disabled={!canCreate}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              canCreate
                ? 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Submit Issue</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <Filter className="w-3.5 h-3.5 text-indigo-500" />
            <span>Quick Filters:</span>
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as BugStatus | 'ALL')}
            className="text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Statuses</option>
            {Object.values(BugStatus).map((st) => (
              <option key={st} value={st}>
                {STATUS_LABELS[st]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as BugSeverity | 'ALL')}
            className="text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Severities</option>
            {Object.values(BugSeverity).map((sev) => (
              <option key={sev} value={sev}>
                {SEVERITY_LABELS[sev]}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as BugCategory | 'ALL')}
            className="text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Categories</option>
            {Object.values(BugCategory).map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>

          {currentUser.role?.slug !== RoleSlug.REPORTER && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer px-2 py-1 rounded bg-slate-100 dark:bg-slate-800">
              <input
                type="checkbox"
                checked={onlyMyReported}
                onChange={(e) => setOnlyMyReported(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Only My Submitted Issues</span>
            </label>
          )}
        </div>

        {(statusFilter !== 'ALL' ||
          severityFilter !== 'ALL' ||
          categoryFilter !== 'ALL' ||
          searchQuery ||
          onlyMyReported) && (
          <button
            type="button"
            onClick={resetFilters}
            className="flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filters</span>
          </button>
        )}
      </div>

      {/* Empty State */}
      {filteredBugs.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-3">
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
            No matching issues found
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Try clearing active search or filter criteria, or submit a new issue.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 cursor-pointer"
            >
              Clear Filters
            </button>
          </div>
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-3 whitespace-nowrap">Code</th>
                  <th className="py-3 px-3">Title &amp; Service</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">Category</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">Severity</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">Status</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">Assignee</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">SLA Countdown</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80 text-xs">
                {filteredBugs.map((bug) => (
                  <tr
                    key={bug.id}
                    className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-3 font-mono-code font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                      {bug.code}
                    </td>

                    <td className="py-3 px-3 max-w-xs">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {bug.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {bug.affectedService && (
                          <>
                            <span className="font-mono-code whitespace-nowrap">
                              {bug.affectedService}
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="whitespace-nowrap">
                          {bug.createdAtFormatted}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="whitespace-nowrap">
                          Reporter: {bug.reporter?.name ?? 'Unknown'}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-2.5 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {bug.categoryLabel || CATEGORY_LABELS[bug.category]}
                    </td>

                    <td className="py-3 px-2.5 whitespace-nowrap">
                      {canUpdateMetadata ? (
                        <select
                          aria-label={`Change severity for ${bug.code}`}
                          value={bug.severity}
                          onChange={(e) =>
                            onSeverityChange(bug.id, e.target.value as BugSeverity)
                          }
                          className="text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md px-2 py-1 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                        >
                          {Object.values(BugSeverity).map((sev) => (
                            <option key={sev} value={sev}>
                              {SEVERITY_LABELS[sev]}
                            </option>
                          ))}
                        </select>
                      ) : (
                        renderSeverityIndicator(bug.severity, bug.severityLabel)
                      )}
                    </td>

                    <td className="py-3 px-2.5 whitespace-nowrap">
                      {canChangeStatus ? (
                        <select
                          aria-label={`Change status for ${bug.code}`}
                          value={bug.status}
                          onChange={(e) =>
                            onStatusChange(bug.id, e.target.value as BugStatus)
                          }
                          className="text-xs font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-md px-2 py-1 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                        >
                          {Object.values(BugStatus).map((st) => (
                            <option key={st} value={st}>
                              {STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                          <Lock className="w-3 h-3 text-slate-400" />
                          <span>{bug.statusLabel || STATUS_LABELS[bug.status]}</span>
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 bg-indigo-600/15 text-indigo-700 dark:text-indigo-300">
                          {bug.assignee ? getInitials(bug.assignee.name) : '—'}
                        </span>
                        {canChangeStatus && assignees.length > 0 ? (
                          <select
                            aria-label={`Change assignee for ${bug.code}`}
                            value={bug.assignee?.id ?? ''}
                            onChange={(e) =>
                              onAssigneeChange(
                                bug.id,
                                e.target.value ? Number(e.target.value) : null
                              )
                            }
                            className="text-xs bg-transparent border border-transparent hover:border-slate-200 dark:hover:border-slate-700 rounded px-1 py-0.5 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
                          >
                            <option value="" className="bg-white dark:bg-slate-900">
                              Unassigned
                            </option>
                            {assignees.map((m) => (
                              <option
                                key={m.id}
                                value={m.id}
                                className="bg-white dark:bg-slate-900"
                              >
                                {m.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-slate-700 dark:text-slate-300">
                            {bug.assignee?.name ?? 'Unassigned'}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-2.5 whitespace-nowrap">{renderSlaText(bug)}</td>

                    <td className="py-3 px-3 whitespace-nowrap text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBug(bug);
                            setRcaDraft(bug.technicalRootCause ?? '');
                          }}
                          aria-label={`Inspect ${bug.code}`}
                          title="View details & Root Cause Analysis (RCA)"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {canDelete ? (
                          <button
                            type="button"
                            onClick={() => onDeleteBug(bug.id)}
                            aria-label={`Delete ${bug.code}`}
                            title="Delete issue"
                            className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <span
                            title="Insufficient permissions to delete issues"
                            className="p-1.5 text-slate-300 dark:text-slate-700 cursor-not-allowed"
                          >
                            <Trash2 className="w-4 h-4" />
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {kanbanColumns.map((col) => {
            const colBugs = filteredBugs.filter((b) => b.status === col.status);
            return (
              <div
                key={col.status}
                className={`rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 ${col.accentColor} flex flex-col`}
              >
                <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {col.title}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {col.subtitle}
                    </p>
                  </div>
                  <span className="text-xs font-bold tabular-nums text-slate-600 dark:text-slate-300">
                    {colBugs.length}
                  </span>
                </div>

                <div className="p-3 space-y-3 flex-1">
                  {colBugs.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                      No issues in this column
                    </div>
                  ) : (
                    colBugs.map((bug) => (
                      <div
                        key={bug.id}
                        className="p-3.5 rounded-lg bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800/80 space-y-2.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono-code font-bold text-indigo-600 dark:text-indigo-400">
                            {bug.code}
                          </span>
                          {renderSeverityIndicator(bug.severity, bug.severityLabel)}
                        </div>

                        <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-relaxed">
                          {bug.title}
                        </h4>

                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <span>{bug.categoryLabel || CATEGORY_LABELS[bug.category]}</span>
                          {bug.affectedService && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-code truncate">
                                {bug.affectedService}
                              </span>
                            </>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 bg-indigo-600/15 text-indigo-700 dark:text-indigo-300">
                              {bug.assignee ? getInitials(bug.assignee.name) : '—'}
                            </span>
                            <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                              {bug.assignee?.name ?? 'Unassigned'}
                            </span>
                          </div>
                          {renderSlaText(bug)}
                        </div>

                        <div className="pt-2 flex items-center justify-between gap-2">
                          <select
                            aria-label={`Card status for ${bug.code}`}
                            disabled={!canChangeStatus}
                            value={bug.status}
                            onChange={(e) =>
                              onStatusChange(bug.id, e.target.value as BugStatus)
                            }
                            className="flex-1 text-[11px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-1 text-slate-800 dark:text-slate-200 disabled:opacity-50"
                          >
                            {Object.values(BugStatus).map((st) => (
                              <option key={st} value={st}>
                                {STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteBug(bug.id)}
                              aria-label={`Delete card ${bug.code}`}
                              className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Details & Technical Root Cause (RCA) Modal */}
      {selectedBug && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="font-mono-code text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  {selectedBug.code}
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {selectedBug.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBug(null)}
                aria-label="Close issue details"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="space-y-1">
                <div className="font-bold text-slate-700 dark:text-slate-300">
                  Technical Description:
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                  {selectedBug.description}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-slate-600 dark:text-slate-400">
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Affected Service:{' '}
                  </span>
                  <span className="font-mono-code">
                    {selectedBug.affectedService || 'Not specified'}
                  </span>
                </div>
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Reporter:{' '}
                  </span>
                  <span>{selectedBug.reporter?.name ?? 'Unknown'}</span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="rca-edit-input"
                  className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Technical Root Cause Analysis (RCA):
                </label>
                <textarea
                  id="rca-edit-input"
                  rows={3}
                  disabled={!canChangeStatus || savingRca}
                  value={rcaDraft}
                  onChange={(e) => setRcaDraft(e.target.value)}
                  className="w-full p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedBug(null)}
                  className="px-4 py-1.5 rounded-lg font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Close
                </button>
                {canChangeStatus && (
                  <button
                    type="button"
                    disabled={savingRca}
                    onClick={async () => {
                      setSavingRca(true);
                      try {
                        await onUpdateRootCause(selectedBug.id, rcaDraft);
                        setSelectedBug(null);
                      } finally {
                        setSavingRca(false);
                      }
                    }}
                    className="px-4 py-1.5 rounded-lg font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white cursor-pointer"
                  >
                    {savingRca ? 'Saving...' : 'Save Root Cause Analysis'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
