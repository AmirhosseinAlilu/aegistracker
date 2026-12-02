import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileText,
  Lock,
  ShieldCheck,
  Terminal,
  TrendingUp,
} from 'lucide-react';
import {
  ActiveTabId,
  AssignableUser,
  AuditLogEntry,
  AuthenticatedUser,
  BugCategory,
  BugIssue,
  BugSeverity,
  BugStatus,
  ExecutiveAnalyticsData,
  KpiMetrics,
  PermissionSlug,
  RbacMatrixData,
} from './types/enterprise';
import {
  calculateKpiMetrics,
  CATEGORY_LABELS,
  formatSlaCountdown,
  STATUS_LABELS,
  userHasPermission,
} from './utils/formatting';
import {
  configureLaravelApiClient,
  createIssueApi,
  deleteIssueApi,
  downloadIssuesCsvExportApi,
  fetchAssigneesApi,
  fetchAuditLogsApi,
  fetchAuthSessionApi,
  fetchCurrentUserApi,
  fetchExecutiveDashboardApi,
  fetchIssuesApi,
  fetchRbacMatrixApi,
  LaravelApiError,
  logoutApi,
  toggleRbacPermissionApi,
  updateIssueApi,
} from './services/api';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { BugTrackerModule } from './components/BugTrackerModule';
import { RbacMatrixModule } from './components/RbacMatrixModule';
import { AnalyticsModule } from './components/AnalyticsModule';
import { ActivityLogModule } from './components/ActivityLogModule';
import { SecuritySettingsModule } from './components/SecuritySettingsModule';
import { CreateBugModal } from './components/CreateBugModal';
import { PdfReportModal } from './components/PdfReportModal';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTabId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [isDark, setIsDark] = useState<boolean>(true);

  // Stateful HttpOnly Cookie SPA Authentication State (zero tokens stored in Web Storage)
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [demoSwitchEnabled, setDemoSwitchEnabled] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  // Live Backend Data State
  const [bugs, setBugs] = useState<BugIssue[]>([]);
  const [assignees, setAssignees] = useState<AssignableUser[]>([]);
  const [matrixData, setMatrixData] = useState<RbacMatrixData | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [analytics, setAnalytics] = useState<ExecutiveAnalyticsData | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // UI Feedback
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [exportingCsv, setExportingCsv] = useState<boolean>(false);
  const [pendingToggleKey, setPendingToggleKey] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<{
    message: string;
    tone: 'success' | 'error';
  } | null>(null);

  const showToast = useCallback(
    (message: string, tone: 'success' | 'error' = 'success') => {
      setToast({ message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  const handleForceUnauthenticated = useCallback(() => {
    configureLaravelApiClient({ authToken: null });
    setCurrentUser(null);
    setBugs([]);
    setAssignees([]);
    setMatrixData(null);
    setAuditLogs([]);
    setAnalytics(null);
    setSessionNotice('Your session expired or was revoked. Please sign in again.');
  }, []);

  const loadAuthorizedData = useCallback(
    async (user: AuthenticatedUser) => {
      setIsRefreshing(true);
      try {
        const tasks: Array<Promise<void>> = [
          fetchIssuesApi({ per_page: 100 }).then((list) => setBugs(list)),
        ];

        if (
          userHasPermission(user, PermissionSlug.CREATE_ISSUE) ||
          userHasPermission(user, PermissionSlug.UPDATE_ISSUE_STATUS) ||
          userHasPermission(user, PermissionSlug.MANAGE_PERMISSIONS)
        ) {
          tasks.push(fetchAssigneesApi().then((items) => setAssignees(items)));
        } else {
          setAssignees([]);
        }

        if (userHasPermission(user, PermissionSlug.MANAGE_PERMISSIONS)) {
          tasks.push(fetchRbacMatrixApi().then((m) => setMatrixData(m)));
        } else {
          setMatrixData(null);
        }

        if (userHasPermission(user, PermissionSlug.VIEW_AUDIT_LOGS)) {
          tasks.push(
            fetchAuditLogsApi({ per_page: 50 }).then((logs) => setAuditLogs(logs))
          );
        } else {
          setAuditLogs([]);
        }

        if (userHasPermission(user, PermissionSlug.EXPORT_REPORTS)) {
          tasks.push(
            fetchExecutiveDashboardApi().then((data) => setAnalytics(data))
          );
        } else {
          setAnalytics(null);
        }

        await Promise.all(tasks);
      } catch (err) {
        showToast(
          err instanceof LaravelApiError
            ? err.message
            : 'Failed to load data from server.',
          'error'
        );
      } finally {
        setIsRefreshing(false);
      }
    },
    [showToast]
  );

  // Restore encrypted HttpOnly SPA cookie session transparently across browser reloads
  useEffect(() => {
    let active = true;
    configureLaravelApiClient({ onUnauthorized: handleForceUnauthenticated });

    fetchAuthSessionApi()
      .then(async (sessionState) => {
        if (!active) return;
        setDemoSwitchEnabled(Boolean(sessionState.demo_switch_enabled));
        if (sessionState.authenticated && sessionState.user) {
          setCurrentUser(sessionState.user);
          await loadAuthorizedData(sessionState.user);
        }
      })
      .catch(() => {
        if (active) setDemoSwitchEnabled(false);
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });

    return () => {
      active = false;
    };
  }, [handleForceUnauthenticated, loadAuthorizedData]);

  const handleAuthenticated = useCallback(
    async (user: AuthenticatedUser, bearerToken?: string) => {
      configureLaravelApiClient({
        authToken: bearerToken ?? null,
        onUnauthorized: handleForceUnauthenticated,
      });
      setSessionNotice(null);
      setCurrentUser(user);
      setActiveTab('dashboard');
      await loadAuthorizedData(user);
    },
    [handleForceUnauthenticated, loadAuthorizedData]
  );

  const refreshCurrentUser = useCallback(async () => {
    const freshUser = await fetchCurrentUserApi();
    setCurrentUser(freshUser);
    return freshUser;
  }, []);

  const handleLogout = async () => {
    try {
      await logoutApi();
    } finally {
      setCurrentUser(null);
      setBugs([]);
      setAssignees([]);
      setMatrixData(null);
      setAuditLogs([]);
      setAnalytics(null);
      setSessionNotice(null);
    }
  };

  const refreshAuditAndAnalytics = useCallback(
    async (user: AuthenticatedUser) => {
      const followUps: Array<Promise<void>> = [];
      if (userHasPermission(user, PermissionSlug.VIEW_AUDIT_LOGS)) {
        followUps.push(
          fetchAuditLogsApi({ per_page: 50 }).then((logs) => setAuditLogs(logs))
        );
      }
      if (userHasPermission(user, PermissionSlug.EXPORT_REPORTS)) {
        followUps.push(
          fetchExecutiveDashboardApi().then((data) => setAnalytics(data))
        );
      }
      await Promise.allSettled(followUps);
    },
    []
  );

  const handleCreateBug = async (newBugData: {
    title: string;
    description: string;
    affected_service?: string | null;
    technical_root_cause?: string | null;
    category: BugCategory;
    severity: BugSeverity;
    assignee_id?: number | null;
  }) => {
    if (!currentUser) return;
    const res = await createIssueApi(newBugData);
    setBugs((prev) => [res.data, ...prev]);
    showToast(res.message);
    await refreshAuditAndAnalytics(currentUser);
  };

  const handleStatusChange = async (bugId: number, newStatus: BugStatus) => {
    if (!currentUser) return;
    try {
      const res = await updateIssueApi(bugId, { status: newStatus });
      setBugs((prev) => prev.map((b) => (b.id === bugId ? res.data : b)));
      showToast(res.message);
      await refreshAuditAndAnalytics(currentUser);
    } catch (err) {
      showToast(
        err instanceof LaravelApiError ? err.message : 'Status update failed.',
        'error'
      );
    }
  };

  const handleSeverityChange = async (bugId: number, newSeverity: BugSeverity) => {
    if (!currentUser) return;
    try {
      const res = await updateIssueApi(bugId, { severity: newSeverity });
      setBugs((prev) => prev.map((b) => (b.id === bugId ? res.data : b)));
      showToast(res.message);
      await refreshAuditAndAnalytics(currentUser);
    } catch (err) {
      showToast(
        err instanceof LaravelApiError ? err.message : 'Severity change denied.',
        'error'
      );
    }
  };

  const handleAssigneeChange = async (
    bugId: number,
    newAssigneeId: number | null
  ) => {
    if (!currentUser) return;
    try {
      const res = await updateIssueApi(bugId, { assignee_id: newAssigneeId });
      setBugs((prev) => prev.map((b) => (b.id === bugId ? res.data : b)));
      showToast(res.message);
      await refreshAuditAndAnalytics(currentUser);
    } catch (err) {
      showToast(
        err instanceof LaravelApiError ? err.message : 'Assignee update failed.',
        'error'
      );
    }
  };

  const handleUpdateRootCause = async (bugId: number, newRca: string) => {
    if (!currentUser) return;
    try {
      const res = await updateIssueApi(bugId, { technical_root_cause: newRca });
      setBugs((prev) => prev.map((b) => (b.id === bugId ? res.data : b)));
      showToast(res.message);
      await refreshAuditAndAnalytics(currentUser);
    } catch (err) {
      showToast(
        err instanceof LaravelApiError ? err.message : 'Unable to save RCA.',
        'error'
      );
      throw err;
    }
  };

  const handleDeleteBug = async (bugId: number) => {
    if (!currentUser) return;
    try {
      const res = await deleteIssueApi(bugId);
      setBugs((prev) => prev.filter((b) => b.id !== bugId));
      showToast(res.message);
      await refreshAuditAndAnalytics(currentUser);
    } catch (err) {
      showToast(
        err instanceof LaravelApiError ? err.message : 'Issue deletion denied.',
        'error'
      );
    }
  };

  const handleTogglePermission = async (roleId: number, permissionId: number) => {
    if (!currentUser) return;
    const key = `${roleId}:${permissionId}`;
    setPendingToggleKey(key);
    try {
      const res = await toggleRbacPermissionApi(roleId, permissionId);
      showToast(res.message);
      const updatedUser = await refreshCurrentUser();
      await loadAuthorizedData(updatedUser);
    } catch (err) {
      showToast(
        err instanceof LaravelApiError ? err.message : 'Permission update failed.',
        'error'
      );
    } finally {
      setPendingToggleKey(null);
    }
  };

  const handleExportCsv = async () => {
    if (!currentUser) return;
    if (!userHasPermission(currentUser, PermissionSlug.EXPORT_REPORTS)) {
      showToast('Your role lacks export_reports permission.', 'error');
      return;
    }
    setExportingCsv(true);
    try {
      const filename = await downloadIssuesCsvExportApi();
      showToast(`Exported sanitized CSV report (${filename}) from server.`);
      await refreshAuditAndAnalytics(currentUser);
    } catch (err) {
      showToast(
        err instanceof LaravelApiError ? err.message : 'CSV export failed.',
        'error'
      );
    } finally {
      setExportingCsv(false);
    }
  };

  const handleOpenPdfModal = () => {
    if (!currentUser) return;
    if (!userHasPermission(currentUser, PermissionSlug.EXPORT_REPORTS)) {
      showToast('Your role lacks export_reports permission.', 'error');
      return;
    }
    setIsPdfModalOpen(true);
  };

  const scopedKpi = useMemo(() => calculateKpiMetrics(bugs), [bugs]);

  const kpi: KpiMetrics = useMemo(() => {
    if (analytics) {
      return {
        totalIssues: analytics.summary.total_issues,
        activeIssues: analytics.summary.active_issues,
        resolvedIssues: analytics.summary.resolved_issues,
        criticalActiveCount: scopedKpi.criticalActiveCount,
        resolutionRatePercent: analytics.summary.resolution_rate,
        mttrHours: analytics.summary.average_mttr_hours,
        slaCompliancePercent: analytics.summary.sla_compliance_rate,
        breachedSlaCount: scopedKpi.breachedSlaCount,
      };
    }
    return scopedKpi;
  }, [analytics, scopedKpi]);

  if (authChecking) {
    return (
      <div
        dir="ltr"
        className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4"
      >
        <div className="flex flex-col items-center gap-3 text-xs text-slate-500">
          <div className="w-10 h-10 rounded-xl bg-indigo-600/15 text-indigo-500 flex items-center justify-center animate-pulse">
            <Terminal className="w-5 h-5" />
          </div>
          <span>Checking active session...</span>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthScreen
        demoSwitchEnabled={demoSwitchEnabled}
        onAuthenticated={handleAuthenticated}
        sessionNotice={sessionNotice}
      />
    );
  }

  const canCreate = userHasPermission(currentUser, PermissionSlug.CREATE_ISSUE);
  const canExport = userHasPermission(currentUser, PermissionSlug.EXPORT_REPORTS);
  const canChangeStatus = userHasPermission(
    currentUser,
    PermissionSlug.UPDATE_ISSUE_STATUS
  );
  const canManagePermissions = userHasPermission(
    currentUser,
    PermissionSlug.MANAGE_PERMISSIONS
  );
  const canViewAudit = userHasPermission(
    currentUser,
    PermissionSlug.VIEW_AUDIT_LOGS
  );

  return (
    <div
      dir="ltr"
      className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
    >
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        currentUser={currentUser}
        openBugsCount={kpi.activeIssues}
        auditLogsCount={auditLogs.length}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopHeader
          currentUser={currentUser}
          searchQuery={searchQuery}
          onSearchChange={(q) => {
            setSearchQuery(q);
            if (q && activeTab !== 'bugs') {
              setActiveTab('bugs');
            }
          }}
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          onOpenCreateModal={() => setIsCreateModalOpen(true)}
          onRefreshData={() => loadAuthorizedData(currentUser)}
          isRefreshing={isRefreshing}
          onLogout={handleLogout}
          recentLogs={auditLogs}
          breachedSlaCount={kpi.breachedSlaCount}
          onNavigateToAudit={() => {
            if (canViewAudit) setActiveTab('audit');
          }}
          onNavigateToSecurity={() => setActiveTab('security')}
        />

        {toast && (
          <div
            role={toast.tone === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`mx-6 mt-4 px-4 py-2.5 rounded-lg text-white text-xs font-semibold flex items-center justify-between shadow-md no-print ${
              toast.tone === 'error' ? 'bg-rose-600' : 'bg-indigo-600'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.tone === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-white/80 hover:text-white text-[11px] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 p-6 space-y-6 overflow-y-auto">
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-slate-900 p-5 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      Enterprise Bug Tracking, SLA &amp; RBAC Operations
                    </h1>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      Authenticated: {currentUser.name} ({currentUser.role?.name})
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    All records, permissions, and audit trails are enforced server-side over encrypted HttpOnly sessions.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {canExport && (
                    <>
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={exportingCsv}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white cursor-pointer"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>{exportingCsv ? 'Exporting...' : 'Export CSV'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleOpenPdfModal}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white border border-slate-700 cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                        <span>Executive PDF</span>
                      </button>
                    </>
                  )}

                  {canManagePermissions && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('rbac')}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-indigo-200 dark:border-indigo-800/80 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      <span>RBAC Matrix</span>
                    </button>
                  )}
                </div>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Active Open Issues</span>
                    <AlertOctagon className="w-4 h-4 text-rose-500" />
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                    {kpi.activeIssues}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      of {kpi.totalIssues} total
                    </span>
                  </div>
                  <div className="text-[11px] text-rose-600 dark:text-rose-400 tabular-nums">
                    {kpi.criticalActiveCount} critical issue(s) require attention
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Resolution Rate</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {kpi.resolutionRatePercent}%
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {kpi.resolvedIssues} resolved issues
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Average MTTR</span>
                    <Clock className="w-4 h-4 text-indigo-500" />
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                    {kpi.mttrHours}{' '}
                    <span className="text-xs font-normal text-slate-500">hours</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {analytics ? 'Computed from resolved issues' : 'Scoped to your visible tickets'}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>SLA Compliance</span>
                    <TrendingUp className="w-4 h-4 text-violet-500" />
                  </div>
                  <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {kpi.slaCompliancePercent}%
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {kpi.breachedSlaCount} overdue SLA issue(s)
                  </div>
                </div>
              </div>

              {/* Split Section */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                <div
                  className={`${
                    canViewAudit ? 'xl:col-span-7' : 'xl:col-span-12'
                  } bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between overflow-hidden`}
                >
                  <div>
                    <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          Priority Issue Queue &amp; Live SLA Monitor
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Workflow transitions persist immediately with automatic audit diffs
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('bugs')}
                        className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Full Table &amp; Kanban
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-[11px] text-slate-500 dark:text-slate-400">
                            <th className="py-2.5 px-3.5">Code</th>
                            <th className="py-2.5 px-3.5">Title</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3">SLA Window</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/80">
                          {bugs.slice(0, 6).map((bug) => {
                            const sla = formatSlaCountdown(
                              bug.slaRemainingHours,
                              bug.status,
                              bug.slaStatus
                            );
                            return (
                              <tr
                                key={bug.id}
                                className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30"
                              >
                                <td className="py-2.5 px-3.5 font-mono-code font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                                  {bug.code}
                                </td>
                                <td className="py-2.5 px-3.5">
                                  <div className="font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                                    {bug.title}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {bug.categoryLabel || CATEGORY_LABELS[bug.category]} ·{' '}
                                    {bug.assignee?.name ?? 'Unassigned'}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  {canChangeStatus ? (
                                    <select
                                      aria-label={`Quick status for ${bug.code}`}
                                      value={bug.status}
                                      onChange={(e) =>
                                        handleStatusChange(
                                          bug.id,
                                          e.target.value as BugStatus
                                        )
                                      }
                                      className="text-xs font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded px-2 py-1 text-slate-800 dark:text-slate-200 cursor-pointer"
                                    >
                                      {Object.values(BugStatus).map((st) => (
                                        <option key={st} value={st}>
                                          {STATUS_LABELS[st]}
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400">
                                      <Lock className="w-3 h-3" />
                                      <span>{bug.statusLabel || STATUS_LABELS[bug.status]}</span>
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                                  <span
                                    className={
                                      sla.tone === 'breached'
                                        ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                        : sla.tone === 'warning'
                                        ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                        : sla.tone === 'resolved'
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-slate-600 dark:text-slate-400'
                                    }
                                  >
                                    {sla.label}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50/70 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      Visible scoped issues: {bugs.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsCreateModalOpen(true)}
                      disabled={!canCreate}
                      className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-40 cursor-pointer"
                    >
                      + New Issue
                    </button>
                  </div>
                </div>

                {canViewAudit && (
                  <div className="xl:col-span-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between overflow-hidden">
                    <div>
                      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Activity className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                          <div>
                            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              Live Security Audit Feed
                            </h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Immutable server activity &amp; security telemetry
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab('audit')}
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Full Trail
                        </button>
                      </div>

                      <div className="divide-y divide-slate-200/70 dark:divide-slate-800/80 max-h-[380px] overflow-y-auto">
                        {auditLogs.slice(0, 5).map((log) => (
                          <div key={log.id} className="p-3.5 space-y-1.5 text-xs">
                            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                              <div>
                                <span className="font-bold text-slate-800 dark:text-slate-200">
                                  {log.actorName}
                                </span>{' '}
                                · <span>{log.actorRoleLabel}</span>
                              </div>
                              <span className="tabular-nums">{log.timestampFormatted}</span>
                            </div>

                            <p className="text-slate-700 dark:text-slate-300 font-medium">
                              {log.summary}
                            </p>

                            <div className="flex items-center justify-between gap-2 pt-1">
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px]">
                                <span className="text-slate-600 dark:text-slate-400">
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
                              <span className="font-mono-code text-[10px] text-slate-400">
                                {log.ipAddress ?? '—'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50/70 dark:bg-slate-950/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>Loaded events: {auditLogs.length}</span>
                      <span className="font-mono-code text-[11px]">Server Audit Log</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'bugs' && (
            <BugTrackerModule
              bugs={bugs}
              assignees={assignees}
              currentUser={currentUser}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onStatusChange={handleStatusChange}
              onSeverityChange={handleSeverityChange}
              onAssigneeChange={handleAssigneeChange}
              onUpdateRootCause={handleUpdateRootCause}
              onDeleteBug={handleDeleteBug}
              onOpenCreateModal={() => setIsCreateModalOpen(true)}
            />
          )}

          {activeTab === 'rbac' && (
            <RbacMatrixModule
              matrixData={matrixData}
              currentUser={currentUser}
              pendingToggleKey={pendingToggleKey}
              onTogglePermission={handleTogglePermission}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsModule
              analytics={analytics}
              breachedSlaCount={kpi.breachedSlaCount}
              criticalActiveCount={kpi.criticalActiveCount}
              currentUser={currentUser}
              exportingCsv={exportingCsv}
              onExportCsv={handleExportCsv}
              onOpenPdfModal={handleOpenPdfModal}
            />
          )}

          {activeTab === 'audit' && (
            <ActivityLogModule logs={auditLogs} currentUser={currentUser} />
          )}

          {activeTab === 'security' && (
            <SecuritySettingsModule
              currentUser={currentUser}
              onRefreshUser={async () => {
                await refreshCurrentUser();
              }}
              onToast={(msg) => showToast(msg)}
            />
          )}
        </main>
      </div>

      <CreateBugModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        assignees={assignees}
        onCreateBug={handleCreateBug}
      />

      <PdfReportModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        bugs={bugs}
        kpi={kpi}
        currentUser={currentUser}
        onTriggerPrint={() => window.print()}
      />
    </div>
  );
}
