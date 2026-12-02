import {
  AuthenticatedUser,
  BugCategory,
  BugIssue,
  BugSeverity,
  BugStatus,
  KpiMetrics,
  PermissionSlug,
  RoleSlug,
} from '../types/enterprise';

/**
 * Authoritative SLA resolution window in hours matching backend IssueSeverity enum.
 */
export const SEVERITY_SLA_HOURS: Record<BugSeverity, number> = {
  [BugSeverity.CRITICAL]: 4,
  [BugSeverity.HIGH]: 12,
  [BugSeverity.MEDIUM]: 24,
  [BugSeverity.LOW]: 72,
};

export const STATUS_LABELS: Record<BugStatus, string> = {
  [BugStatus.OPEN]: 'Open',
  [BugStatus.IN_PROGRESS]: 'In Progress',
  [BugStatus.QA_REVIEW]: 'QA Review',
  [BugStatus.RESOLVED]: 'Resolved',
};

export const SEVERITY_LABELS: Record<BugSeverity, string> = {
  [BugSeverity.CRITICAL]: 'Critical (4h SLA)',
  [BugSeverity.HIGH]: 'High (12h SLA)',
  [BugSeverity.MEDIUM]: 'Medium (24h SLA)',
  [BugSeverity.LOW]: 'Low (72h SLA)',
};

export const CATEGORY_LABELS: Record<BugCategory, string> = {
  [BugCategory.FRONTEND]: 'Frontend & Web',
  [BugCategory.BACKEND]: 'Backend & API',
  [BugCategory.SECURITY]: 'Security & Access',
  [BugCategory.DATABASE]: 'Database & Queries',
  [BugCategory.UI_UX]: 'UI / UX',
  [BugCategory.DEVOPS]: 'DevOps & Infrastructure',
  [BugCategory.PERFORMANCE]: 'Performance',
};

export const ROLE_LABELS: Record<RoleSlug, string> = {
  [RoleSlug.SUPER_ADMIN]: 'Super Admin',
  [RoleSlug.DEVELOPER]: 'Senior Developer',
  [RoleSlug.SUPPORT_AGENT]: 'Support Engineer',
  [RoleSlug.REPORTER]: 'Reporter',
};

export const ACTION_TYPE_LABELS: Record<string, string> = {
  created: 'Issue Created',
  status_updated: 'Status Updated',
  updated: 'Issue Updated',
  deleted: 'Issue Deleted',
  permission_toggled: 'RBAC Permission Changed',
  exported: 'CSV Export',
  login_success: 'Sign-In Success',
  login_failed: 'Failed Sign-In',
  logout: 'Signed Out',
  demo_switch: 'Dev Demo Switch',
  user_registered: 'User Registered',
  access_denied: 'Access Denied (403)',
  unauthenticated_access: 'Unauthenticated Request (401)',
  rate_limit_exceeded: 'Rate Limit Triggered (429)',
  two_factor_enabled: '2FA Enabled',
  two_factor_disabled: '2FA Disabled',
  two_factor_failed: '2FA Verification Failed',
  password_reset_requested: 'Password Reset Requested',
  password_reset_completed: 'Password Reset Completed',
  password_changed: 'Password Changed',
  backup_created: 'Database Backup Verified',
  backup_offsite_failed: 'Offsite Backup Failed',
};

/**
 * Formats an ISO 8601 timestamp into a concise English date string (UTC).
 */
export function formatIsoDate(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '—';

  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    timeZone: 'UTC',
  }).format(parsed);
}

/**
 * Formats an ISO 8601 timestamp into a concise English date-time string (UTC).
 */
export function formatIsoDateTime(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return '—';

  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }).format(parsed);
}

/**
 * Computes integer remaining (or overdue if negative) SLA hours from deadline ISO timestamp.
 */
export function computeRemainingSlaHours(
  slaDeadlineAt: string | null,
  status: BugStatus,
  resolvedAt?: string | null,
  now: Date = new Date()
): number {
  if (!slaDeadlineAt) return 0;
  const deadlineMs = new Date(slaDeadlineAt).getTime();
  if (Number.isNaN(deadlineMs)) return 0;

  if (status === BugStatus.RESOLVED && resolvedAt) {
    const resolvedMs = new Date(resolvedAt).getTime();
    if (!Number.isNaN(resolvedMs)) {
      return Math.round((deadlineMs - resolvedMs) / 3_600_000);
    }
  }

  return Math.round((deadlineMs - now.getTime()) / 3_600_000);
}

/**
 * Formats an SLA status & remaining hours into a clear UI countdown badge.
 */
export function formatSlaCountdown(
  hours: number,
  status: BugStatus,
  slaStatus?: 'within_sla' | 'nearing_breach' | 'breached'
): {
  label: string;
  tone: 'resolved' | 'breached' | 'warning' | 'safe';
} {
  if (status === BugStatus.RESOLVED) {
    return {
      label: slaStatus === 'breached' ? 'Resolved (SLA Breached)' : 'Resolved Within SLA',
      tone: slaStatus === 'breached' ? 'warning' : 'resolved',
    };
  }
  if (hours < 0 || slaStatus === 'breached') {
    return {
      label: `${Math.max(1, Math.abs(hours))}h overdue`,
      tone: 'breached',
    };
  }
  if (hours <= 4 || slaStatus === 'nearing_breach') {
    return {
      label: `${Math.max(0, hours)}h left (at risk)`,
      tone: 'warning',
    };
  }
  return {
    label: `${hours}h remaining`,
    tone: 'safe',
  };
}

/**
 * Extracts initials cleanly for avatar badges without storing client PII.
 */
export function getInitials(name?: string | null): string {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

/**
 * Checks whether the currently authenticated user holds a specific backend permission.
 */
export function userHasPermission(
  user: AuthenticatedUser | null,
  permission: PermissionSlug
): boolean {
  if (!user) return false;
  return user.permissions.includes(permission);
}

/**
 * Checks whether the currently authenticated user can modify issue metadata/severity (IssuePolicy::updateMetadata).
 */
export function userCanUpdateIssueMetadata(user: AuthenticatedUser | null): boolean {
  if (!user) return false;
  return (
    user.role?.slug === RoleSlug.SUPER_ADMIN ||
    user.permissions.includes(PermissionSlug.MANAGE_PERMISSIONS) ||
    user.permissions.includes(PermissionSlug.DELETE_ISSUE)
  );
}

/**
 * Calculates KPI summary strictly from issues scoped to the authenticated user
 * (used when the authenticated user lacks `export_reports` permission for `/analytics/dashboard`).
 */
export function calculateKpiMetrics(bugs: BugIssue[]): KpiMetrics {
  const totalIssues = bugs.length;
  if (totalIssues === 0) {
    return {
      totalIssues: 0,
      activeIssues: 0,
      resolvedIssues: 0,
      criticalActiveCount: 0,
      resolutionRatePercent: 0,
      mttrHours: 0,
      slaCompliancePercent: 100,
      breachedSlaCount: 0,
    };
  }

  const resolvedIssues = bugs.filter((b) => b.status === BugStatus.RESOLVED).length;
  const activeIssues = totalIssues - resolvedIssues;
  const criticalActiveCount = bugs.filter(
    (b) => b.status !== BugStatus.RESOLVED && b.severity === BugSeverity.CRITICAL
  ).length;
  const resolutionRatePercent = Math.round((resolvedIssues / totalIssues) * 100);
  const breachedSlaCount = bugs.filter(
    (b) => b.status !== BugStatus.RESOLVED && (b.slaRemainingHours < 0 || b.slaStatus === 'breached')
  ).length;
  const slaCompliancePercent = Math.round(((totalIssues - breachedSlaCount) / totalIssues) * 100);

  return {
    totalIssues,
    activeIssues,
    resolvedIssues,
    criticalActiveCount,
    resolutionRatePercent,
    mttrHours: 0,
    slaCompliancePercent,
    breachedSlaCount,
  };
}

/**
 * Filters issues in the client view by search query, status, severity, category, and reporter ownership.
 */
export function filterBugs(
  bugs: BugIssue[],
  filters: {
    searchQuery: string;
    statusFilter: BugStatus | 'ALL';
    severityFilter: BugSeverity | 'ALL';
    categoryFilter: BugCategory | 'ALL';
    onlyReporterUserId?: number;
  }
): BugIssue[] {
  const q = filters.searchQuery.trim().toLowerCase();

  return bugs.filter((bug) => {
    if (
      filters.onlyReporterUserId !== undefined &&
      bug.reporter?.id !== filters.onlyReporterUserId
    ) {
      return false;
    }
    if (filters.statusFilter !== 'ALL' && bug.status !== filters.statusFilter) {
      return false;
    }
    if (filters.severityFilter !== 'ALL' && bug.severity !== filters.severityFilter) {
      return false;
    }
    if (filters.categoryFilter !== 'ALL' && bug.category !== filters.categoryFilter) {
      return false;
    }
    if (q) {
      const searchable = [
        bug.code,
        bug.title,
        bug.description,
        bug.affectedService,
        bug.assignee?.name ?? '',
        bug.reporter?.name ?? '',
        CATEGORY_LABELS[bug.category],
        STATUS_LABELS[bug.status],
      ]
        .join(' ')
        .toLowerCase();
      if (!searchable.includes(q)) {
        return false;
      }
    }
    return true;
  });
}

/**
 * Neutralizes spreadsheet formula injection triggers (CWE-1236) identically to backend IssueExportService,
 * handling both direct formula prefixes and leading whitespace/control characters.
 */
export function sanitizeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? '');
  if (raw === '') return '';

  const dangerousPrefixes = ['=', '+', '-', '@', '\t', '\r', '\n'];
  if (dangerousPrefixes.includes(raw[0]) || /^[\s\u0000-\u001F]*[=+\-@]/.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

/**
 * Escapes CSV cells safely (formula-hardened + RFC 4180 quoting) with UTF-8 BOM (\uFEFF).
 */
export function generateCsvContentWithBom(bugs: BugIssue[]): string {
  const headers = [
    'Issue Code',
    'Title',
    'Category',
    'Severity',
    'Status',
    'Assignee',
    'Affected Service',
    'SLA Status',
    'Created At (UTC)',
  ];

  const escapeCsvCell = (val: string | number | null | undefined): string => {
    const safe = sanitizeCsvCell(val).replace(/"/g, '""');
    return `"${safe}"`;
  };

  const rows = bugs.map((b) => [
    b.code,
    b.title,
    b.categoryLabel || CATEGORY_LABELS[b.category],
    b.severityLabel || SEVERITY_LABELS[b.severity],
    b.statusLabel || STATUS_LABELS[b.status],
    b.assignee?.name ?? 'Unassigned',
    b.affectedService || '—',
    formatSlaCountdown(b.slaRemainingHours, b.status, b.slaStatus).label,
    b.createdAtFormatted,
  ]);

  const csvBody = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\r\n');

  return `\uFEFF${csvBody}`;
}
