/**
 * Enterprise TypeScript Interfaces
 * Aligned 1:1 with Laravel 12 Backend API (/api/v1/*) Enums, Resources & Policies
 */

export enum RoleSlug {
  SUPER_ADMIN = 'super_admin',
  DEVELOPER = 'developer',
  SUPPORT_AGENT = 'support_agent',
  REPORTER = 'reporter',
}

export enum PermissionSlug {
  CREATE_ISSUE = 'create_issue',
  UPDATE_ISSUE_STATUS = 'update_issue_status',
  DELETE_ISSUE = 'delete_issue',
  EXPORT_REPORTS = 'export_reports',
  VIEW_AUDIT_LOGS = 'view_audit_logs',
  MANAGE_PERMISSIONS = 'manage_permissions',
}

export enum BugStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  QA_REVIEW = 'qa_review',
  RESOLVED = 'resolved',
}

export enum BugSeverity {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export enum BugCategory {
  FRONTEND = 'frontend',
  BACKEND = 'backend',
  SECURITY = 'security',
  DATABASE = 'database',
  UI_UX = 'ui_ux',
  DEVOPS = 'devops',
  PERFORMANCE = 'performance',
}

export type ActiveTabId =
  | 'dashboard'
  | 'bugs'
  | 'rbac'
  | 'analytics'
  | 'audit'
  | 'security';

export interface AuthenticatedRole {
  id: number;
  name: string;
  slug: RoleSlug;
  description?: string | null;
}

export interface AuthenticatedUser {
  id: number;
  name: string;
  email: string;
  title: string | null;
  avatar_url: string | null;
  two_factor_enabled: boolean;
  role: AuthenticatedRole | null;
  permissions: PermissionSlug[];
}

export interface AssignableUser {
  id: number;
  name: string;
  title: string | null;
  avatar_url: string | null;
  role: {
    id: number;
    name: string;
    slug: string;
  } | null;
}

export interface UserSummary {
  id: number;
  name: string;
  avatarUrl: string | null;
  title: string | null;
  role: string | null;
  email?: string | null;
}

export type RbacMatrix = Record<RoleSlug, Record<PermissionSlug, boolean>>;

export interface RbacRoleItem {
  id: number;
  name: string;
  slug: RoleSlug;
  description: string | null;
  users_count: number;
}

export interface RbacPermissionItem {
  id: number;
  name: string;
  slug: PermissionSlug;
  description: string | null;
}

export interface RbacMatrixData {
  roles: RbacRoleItem[];
  permissions: RbacPermissionItem[];
  matrix: Record<string, PermissionSlug[]>;
  booleanMatrix: RbacMatrix;
}

export interface BugIssue {
  id: number;
  code: string;
  title: string;
  description: string;
  affectedService: string;
  technicalRootCause: string;
  category: BugCategory;
  categoryLabel: string;
  severity: BugSeverity;
  severityLabel: string;
  slaTargetHours: number;
  status: BugStatus;
  statusLabel: string;
  slaStatus: 'within_sla' | 'nearing_breach' | 'breached';
  slaRemainingHours: number;
  slaDeadlineAt: string | null;
  resolvedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  createdAtFormatted: string;
  updatedAtFormatted: string;
  reporter: UserSummary | null;
  assignee: UserSummary | null;
}

export interface AuditDiffPayload {
  fieldLabel: string;
  oldValue: string;
  newValue: string;
}

export interface AuditLogEntry {
  id: number;
  actorId: number | null;
  actorName: string;
  actorRoleLabel: string;
  ipAddress: string | null;
  timestampFormatted: string;
  createdAt: string | null;
  actionType: string;
  subjectType: string | null;
  subjectCode: string | null;
  summary: string;
  diff: AuditDiffPayload;
  rawDiffJson: Record<string, unknown> | null;
}

export interface ExecutiveAnalyticsData {
  summary: {
    total_issues: number;
    active_issues: number;
    resolved_issues: number;
    resolution_rate: number;
    average_mttr_hours: number;
    sla_compliance_rate: number;
  };
  trend_6_months: Array<{
    year_month: string;
    label: string;
    created_count: number;
    resolved_count: number;
  }>;
  breakdown_by_severity: Array<{
    severity: BugSeverity;
    label: string;
    count: number;
    percentage: number;
  }>;
  breakdown_by_category: Array<{
    category: BugCategory;
    label: string;
    count: number;
    percentage: number;
  }>;
}

export interface KpiMetrics {
  totalIssues: number;
  activeIssues: number;
  resolvedIssues: number;
  criticalActiveCount: number;
  resolutionRatePercent: number;
  mttrHours: number;
  slaCompliancePercent: number;
  breachedSlaCount: number;
}
