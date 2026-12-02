import React from 'react';
import {
  Activity,
  BarChart3,
  Bug,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  LayoutDashboard,
  Lock,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  ActiveTabId,
  AuthenticatedUser,
  PermissionSlug,
} from '../types/enterprise';
import { userHasPermission } from '../utils/formatting';

interface SidebarProps {
  activeTab: ActiveTabId;
  onSelectTab: (tab: ActiveTabId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  currentUser: AuthenticatedUser;
  openBugsCount: number;
  auditLogsCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  collapsed,
  onToggleCollapse,
  currentUser,
  openBugsCount,
  auditLogsCount,
}) => {
  const canViewAudit = userHasPermission(
    currentUser,
    PermissionSlug.VIEW_AUDIT_LOGS
  );
  const canManagePermissions = userHasPermission(
    currentUser,
    PermissionSlug.MANAGE_PERMISSIONS
  );
  const canViewAnalytics = userHasPermission(
    currentUser,
    PermissionSlug.EXPORT_REPORTS
  );

  const navItems: Array<{
    id: ActiveTabId;
    label: string;
    sublabel: string;
    icon: React.FC<{ className?: string }>;
    badge?: string;
    allowed: boolean;
  }> = [
    {
      id: 'dashboard',
      label: 'Executive Overview',
      sublabel: 'KPIs, SLA status & triage queue',
      icon: LayoutDashboard,
      allowed: true,
    },
    {
      id: 'bugs',
      label: 'Issue Tracker & SLA',
      sublabel: 'Data table & Kanban workflow',
      icon: Bug,
      badge: String(openBugsCount),
      allowed: true,
    },
    {
      id: 'rbac',
      label: 'RBAC Access Matrix',
      sublabel: 'Server-enforced permissions',
      icon: ShieldCheck,
      allowed: canManagePermissions,
    },
    {
      id: 'analytics',
      label: 'Analytics & Exports',
      sublabel: 'Trends, MTTR & safe CSV/PDF',
      icon: BarChart3,
      allowed: canViewAnalytics,
    },
    {
      id: 'audit',
      label: 'Security Audit Trail',
      sublabel: 'Auth events & before/after diffs',
      icon: Activity,
      badge: canViewAudit ? String(auditLogsCount) : undefined,
      allowed: canViewAudit,
    },
    {
      id: 'security',
      label: 'Account Security & 2FA',
      sublabel: 'Password rotation & TOTP setup',
      icon: KeyRound,
      allowed: true,
    },
  ];

  return (
    <aside
      aria-label="Primary Sidebar Navigation"
      className={`shrink-0 border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-slate-900/95 flex flex-col justify-between transition-all duration-200 select-none no-print ${
        collapsed ? 'w-20' : 'w-72'
      }`}
    >
      <div>
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/90">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Terminal className="w-5 h-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
                  AegisTracker
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap truncate">
                  SLA, RBAC &amp; Security Ops
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="p-3 space-y-1.5" aria-label="Application sections">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!item.allowed}
                onClick={() => {
                  if (item.allowed) onSelectTab(item.id);
                }}
                title={
                  item.allowed
                    ? item.label
                    : 'Your active role does not hold permission for this module'
                }
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                  !item.allowed
                    ? 'opacity-50 cursor-not-allowed text-slate-400 dark:text-slate-600'
                    : isActive
                    ? 'bg-indigo-600 text-white font-semibold shadow-xs cursor-pointer'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      isActive
                        ? 'text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  {!collapsed && (
                    <div className="min-w-0">
                      <div className="text-sm whitespace-nowrap truncate">
                        {item.label}
                      </div>
                      <div
                        className={`text-[11px] whitespace-nowrap truncate ${
                          isActive
                            ? 'text-indigo-100'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {item.sublabel}
                      </div>
                    </div>
                  )}
                </div>

                {!collapsed && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!item.allowed && (
                      <span className="p-1 rounded text-amber-600 dark:text-amber-400">
                        <Lock className="w-3.5 h-3.5" />
                      </span>
                    )}
                    {item.badge && (
                      <span
                        className={`text-xs tabular-nums font-medium px-1.5 py-0.5 rounded ${
                          isActive
                            ? 'bg-indigo-700 text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800/90">
        {!collapsed ? (
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800/80 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Laravel 12 Core
              </span>
              <span className="font-mono-code text-[11px] text-emerald-600 dark:text-emerald-400">
                HttpOnly SPA
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Sanctum encrypted session cookies, CSRF enforcement, and server-side RBAC policies.
            </p>
          </div>
        ) : (
          <div className="flex justify-center py-1">
            <span className="font-mono-code text-[11px] text-emerald-500">API</span>
          </div>
        )}
      </div>
    </aside>
  );
};
