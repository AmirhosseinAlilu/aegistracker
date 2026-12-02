import React, { useState } from 'react';
import {
  Bell,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import {
  AuditLogEntry,
  AuthenticatedUser,
  PermissionSlug,
} from '../types/enterprise';
import { userHasPermission } from '../utils/formatting';

interface TopHeaderProps {
  currentUser: AuthenticatedUser;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenCreateModal: () => void;
  onRefreshData: () => void;
  isRefreshing: boolean;
  onLogout: () => void;
  recentLogs: AuditLogEntry[];
  breachedSlaCount: number;
  onNavigateToAudit: () => void;
  onNavigateToSecurity: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  currentUser,
  searchQuery,
  onSearchChange,
  isDark,
  onToggleTheme,
  onOpenCreateModal,
  onRefreshData,
  isRefreshing,
  onLogout,
  recentLogs,
  breachedSlaCount,
  onNavigateToAudit,
  onNavigateToSecurity,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);

  const canCreateIssue = userHasPermission(
    currentUser,
    PermissionSlug.CREATE_ISSUE
  );
  const canViewAudit = userHasPermission(
    currentUser,
    PermissionSlug.VIEW_AUDIT_LOGS
  );

  return (
    <header className="h-16 px-6 border-b border-slate-200 dark:border-slate-800/90 bg-white dark:bg-slate-900/95 flex items-center justify-between gap-4 shrink-0 no-print">
      {/* Left Zone: Search Input */}
      <div className="flex items-center gap-3 flex-1 max-w-md">
        <div className="relative w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search bug code (e.g. BUG-1001), title, service, or assignee..."
            aria-label="Global issue search"
            className="w-full pl-9 pr-8 py-2 text-xs rounded-lg bg-slate-100/80 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Right Zone: User Badge, Refresh, Notifications, Theme, CTA & Sign Out */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onNavigateToSecurity}
          title="Account security & 2FA settings"
          className="hidden sm:flex items-center gap-2 bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 hover:border-indigo-400 transition-colors cursor-pointer"
        >
          <ShieldCheck
            className={`w-4 h-4 shrink-0 ${
              currentUser.two_factor_enabled
                ? 'text-emerald-500'
                : 'text-amber-500'
            }`}
          />
          <div className="text-left leading-tight">
            <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
              {currentUser.name}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              {currentUser.role?.name ?? 'User'} ·{' '}
              {currentUser.two_factor_enabled ? '2FA On' : '2FA Off'}
            </div>
          </div>
        </button>

        {/* Sync / Refresh button */}
        <button
          type="button"
          onClick={onRefreshData}
          disabled={isRefreshing}
          aria-label="Sync latest data from server"
          title="Refresh data from server"
          className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="System notifications and SLA alerts"
            className="relative w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {breachedSlaCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {breachedSlaCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 p-3 space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  SLA Alerts &amp; Activity Feed
                </span>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  aria-label="Close notifications"
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {breachedSlaCount > 0 && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-rose-800 dark:text-rose-200">
                    <span className="font-bold tabular-nums">
                      {breachedSlaCount} active issue(s)
                    </span>{' '}
                    have exceeded their SLA resolution window.
                  </div>
                </div>
              )}

              {canViewAudit && recentLogs.length > 0 ? (
                <>
                  <div className="space-y-1.5 max-h-52 overflow-y-auto">
                    {recentLogs.slice(0, 4).map((log) => (
                      <div
                        key={log.id}
                        className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 text-xs space-y-0.5"
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {log.actorName}
                          </span>
                          <span className="tabular-nums">{log.timestampFormatted}</span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 truncate">
                          {log.summary}
                        </p>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onNavigateToAudit();
                    }}
                    className="w-full py-1.5 text-center text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                  >
                    View full security audit trail
                  </button>
                </>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2 text-center">
                  {canViewAudit
                    ? 'No recent audit events recorded.'
                    : 'SLA alerts for your accessible tickets appear here.'}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Theme Switcher */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Primary Action: Create Issue */}
        <button
          type="button"
          onClick={onOpenCreateModal}
          disabled={!canCreateIssue}
          title={
            canCreateIssue
              ? 'Submit a new bug or security ticket'
              : 'Your role does not have permission to create issues'
          }
          className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
            canCreateIssue
              ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs cursor-pointer'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
          }`}
        >
          <Plus className="w-4 h-4" />
          <span className="hidden md:inline">New Issue</span>
        </button>

        {/* Sign Out */}
        <button
          type="button"
          onClick={onLogout}
          aria-label="Sign out"
          title="Sign out and terminate session"
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden lg:inline">Sign Out</span>
        </button>
      </div>
    </header>
  );
};
