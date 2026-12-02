/**
 * Hardened Laravel 12 REST API Service Module
 * Supports HttpOnly Encrypted Cookie SPA Sessions + Sanctum CSRF (zero tokens in JS/storage)
 * alongside stateless Bearer token support for CLI/API integrations.
 */

import {
  AssignableUser,
  AuditDiffPayload,
  AuditLogEntry,
  AuthenticatedUser,
  BugCategory,
  BugIssue,
  BugSeverity,
  BugStatus,
  ExecutiveAnalyticsData,
  PermissionSlug,
  RbacMatrix,
  RbacMatrixData,
  RbacPermissionItem,
  RbacRoleItem,
  RoleSlug,
} from '../types/enterprise';
import {
  computeRemainingSlaHours,
  formatIsoDate,
  formatIsoDateTime,
  SEVERITY_SLA_HOURS,
} from '../utils/formatting';

export interface LaravelApiEnvelope<T> {
  status: 'success' | 'error';
  message: string;
  data: T;
  meta?: Record<string, unknown>;
}

export class LaravelApiError extends Error {
  public readonly statusCode: number;
  public readonly errors?: Record<string, string[]>;
  public readonly errorCode?: string;

  constructor(
    message: string,
    statusCode: number,
    errors?: Record<string, string[]>,
    errorCode?: string
  ) {
    super(message);
    this.name = 'LaravelApiError';
    this.statusCode = statusCode;
    this.errors = errors;
    this.errorCode = errorCode;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  csrfUrl: string;
  authToken: string | null;
  timeoutMs: number;
  onUnauthorized?: () => void;
}

const DEFAULT_API_BASE_URL =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string> }).env
      ?.VITE_LARAVEL_API_URL) ||
  '/api/v1';

const DEFAULT_CSRF_URL =
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string> }).env
      ?.VITE_LARAVEL_CSRF_URL) ||
  '/sanctum/csrf-cookie';

let clientConfig: ApiClientConfig = {
  baseUrl: DEFAULT_API_BASE_URL,
  csrfUrl: DEFAULT_CSRF_URL,
  authToken: null,
  timeoutMs: 12000,
};

export function configureLaravelApiClient(partial: Partial<ApiClientConfig>): void {
  clientConfig = { ...clientConfig, ...partial };
}

export function getLaravelApiClientConfig(): Readonly<ApiClientConfig> {
  return clientConfig;
}

/**
 * Reads the readable CSRF double-submit cookie (`XSRF-TOKEN`) set by Laravel Sanctum.
 * Session authentication cookie remains strictly HttpOnly and hidden from JavaScript.
 */
export function getXsrfCookieToken(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Ensures Laravel has issued an XSRF-TOKEN cookie before sending stateful mutating requests.
 */
export async function ensureCsrfCookie(forceRefresh = false): Promise<void> {
  if (typeof document === 'undefined') return;
  if (!forceRefresh && getXsrfCookieToken()) return;

  await fetch(clientConfig.csrfUrl, {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
  });
}

function isMutatingMethod(method?: string): boolean {
  const m = (method ?? 'GET').toUpperCase();
  return m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS';
}

/**
 * Core HTTP request wrapper aligned with Laravel ApiResponse trait & Sanctum SPA/Bearer auth.
 * Automatically acquires/refreshes CSRF cookies for mutating requests and rejects HTTP errors cleanly.
 */
export async function laravelHttpRequest<T>(
  endpoint: string,
  options: RequestInit = {},
  retryOnCsrfMismatch = true
): Promise<LaravelApiEnvelope<T>> {
  const mutating = isMutatingMethod(options.method);
  if (mutating) {
    await ensureCsrfCookie();
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    clientConfig.timeoutMs ?? 12000
  );

  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  headers.set('X-Requested-With', 'XMLHttpRequest');

  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (clientConfig.authToken) {
    headers.set('Authorization', `Bearer ${clientConfig.authToken}`);
  }

  const xsrfToken = getXsrfCookieToken();
  if (xsrfToken && mutating) {
    headers.set('X-XSRF-TOKEN', xsrfToken);
  }

  const url = `${clientConfig.baseUrl.replace(/\/$/, '')}/${endpoint.replace(
    /^\//,
    ''
  )}`;

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
      signal: controller.signal,
    });

    if (response.status === 419 && mutating && retryOnCsrfMismatch && typeof document !== 'undefined') {
      await ensureCsrfCookie(true);
      return laravelHttpRequest<T>(endpoint, options, false);
    }

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson
      ? ((await response.json()) as Partial<LaravelApiEnvelope<T>>)
      : undefined;

    if (!response.ok || payload?.status === 'error') {
      if (response.status === 401 && clientConfig.onUnauthorized) {
        clientConfig.onUnauthorized();
      }

      const metaErrors = (payload?.meta as { errors?: Record<string, string[]> } | undefined)
        ?.errors;
      const metaCode = (payload?.meta as { error_code?: string } | undefined)?.error_code;

      const firstValidationMessage = metaErrors
        ? Object.values(metaErrors).flat()[0]
        : undefined;

      throw new LaravelApiError(
        firstValidationMessage ||
          payload?.message ||
          `Server request failed (HTTP ${response.status})`,
        response.status,
        metaErrors,
        metaCode
      );
    }

    return payload as LaravelApiEnvelope<T>;
  } finally {
    clearTimeout(timeoutId);
  }
}

// ============================================================================
// Raw Backend Resource Interfaces & Pure Mappers
// ============================================================================

export interface BackendUserSummaryResource {
  id: number;
  name: string;
  avatar_url: string | null;
  title: string | null;
  role: string | null;
  email?: string | null;
}

export interface BackendIssueResource {
  id: number;
  code: string;
  title: string;
  description: string;
  affected_service?: string | null;
  technical_root_cause?: string | null;
  category: {
    value: BugCategory;
    label: string;
  };
  severity: {
    value: BugSeverity;
    label: string;
    sla_hours: number;
  };
  status: {
    value: BugStatus;
    label: string;
  };
  sla_status: 'within_sla' | 'nearing_breach' | 'breached';
  sla_deadline_at: string | null;
  resolved_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  reporter: BackendUserSummaryResource | null;
  assignee: BackendUserSummaryResource | null;
}

export interface BackendActivityLogResource {
  id: number;
  actor_id: number | null;
  actor_name: string;
  actor_role_label: string;
  ip_address: string | null;
  action_type: string;
  subject_type: string | null;
  subject_code: string | null;
  description: string;
  diff_json: Record<string, unknown> | null;
  created_at: string | null;
}

export function mapIssueResourceToBugIssue(res: BackendIssueResource): BugIssue {
  const status = res.status?.value ?? BugStatus.OPEN;
  const severity = res.severity?.value ?? BugSeverity.MEDIUM;

  return {
    id: res.id,
    code: res.code,
    title: res.title,
    description: res.description,
    affectedService: res.affected_service ?? '',
    technicalRootCause: res.technical_root_cause ?? '',
    category: res.category?.value ?? BugCategory.BACKEND,
    categoryLabel: res.category?.label ?? '',
    severity,
    severityLabel: res.severity?.label ?? '',
    slaTargetHours: res.severity?.sla_hours ?? SEVERITY_SLA_HOURS[severity],
    status,
    statusLabel: res.status?.label ?? '',
    slaStatus: res.sla_status ?? 'within_sla',
    slaRemainingHours: computeRemainingSlaHours(
      res.sla_deadline_at,
      status,
      res.resolved_at
    ),
    slaDeadlineAt: res.sla_deadline_at,
    resolvedAt: res.resolved_at,
    createdAt: res.created_at,
    updatedAt: res.updated_at,
    createdAtFormatted: formatIsoDate(res.created_at),
    updatedAtFormatted: formatIsoDate(res.updated_at),
    reporter: res.reporter
      ? {
          id: res.reporter.id,
          name: res.reporter.name,
          avatarUrl: res.reporter.avatar_url,
          title: res.reporter.title,
          role: res.reporter.role,
          email: res.reporter.email,
        }
      : null,
    assignee: res.assignee
      ? {
          id: res.assignee.id,
          name: res.assignee.name,
          avatarUrl: res.assignee.avatar_url,
          title: res.assignee.title,
          role: res.assignee.role,
          email: res.assignee.email,
        }
      : null,
  };
}

export function formatAuditDiff(diffJson: Record<string, unknown> | null): AuditDiffPayload {
  if (!diffJson) {
    return { fieldLabel: 'event', oldValue: '—', newValue: 'recorded' };
  }

  const oldObj = diffJson.old as Record<string, unknown> | undefined;
  const newObj = diffJson.new as Record<string, unknown> | undefined;

  if (oldObj && newObj) {
    const firstKey = Object.keys(newObj)[0] ?? Object.keys(oldObj)[0] ?? 'field';
    return {
      fieldLabel: firstKey,
      oldValue: String(oldObj[firstKey] ?? '—'),
      newValue: String(newObj[firstKey] ?? '—'),
    };
  }

  if (newObj) {
    const keys = Object.keys(newObj);
    return {
      fieldLabel: keys[0] ?? 'created',
      oldValue: 'none',
      newValue: keys[0] ? String(newObj[keys[0]] ?? 'created') : 'created',
    };
  }

  if (oldObj) {
    const keys = Object.keys(oldObj);
    return {
      fieldLabel: keys[0] ?? 'deleted',
      oldValue: keys[0] ? String(oldObj[keys[0]] ?? 'present') : 'present',
      newValue: 'deleted',
    };
  }

  const firstContextKey = Object.keys(diffJson)[0];
  if (firstContextKey) {
    return {
      fieldLabel: firstContextKey,
      oldValue: '—',
      newValue: String(diffJson[firstContextKey] ?? '—'),
    };
  }

  return { fieldLabel: 'details', oldValue: '—', newValue: 'recorded' };
}

export function mapActivityLogToEntry(log: BackendActivityLogResource): AuditLogEntry {
  return {
    id: log.id,
    actorId: log.actor_id,
    actorName: log.actor_name,
    actorRoleLabel: log.actor_role_label,
    ipAddress: log.ip_address,
    timestampFormatted: formatIsoDateTime(log.created_at),
    createdAt: log.created_at,
    actionType: log.action_type,
    subjectType: log.subject_type,
    subjectCode: log.subject_code,
    summary: log.description,
    diff: formatAuditDiff(log.diff_json),
    rawDiffJson: log.diff_json,
  };
}

export function buildMatrixBooleanMap(
  rawMatrix: Record<string, PermissionSlug[]>
): RbacMatrix {
  const emptyPermRow = (): Record<PermissionSlug, boolean> => ({
    [PermissionSlug.CREATE_ISSUE]: false,
    [PermissionSlug.UPDATE_ISSUE_STATUS]: false,
    [PermissionSlug.DELETE_ISSUE]: false,
    [PermissionSlug.EXPORT_REPORTS]: false,
    [PermissionSlug.VIEW_AUDIT_LOGS]: false,
    [PermissionSlug.MANAGE_PERMISSIONS]: false,
  });

  const result: RbacMatrix = {
    [RoleSlug.SUPER_ADMIN]: emptyPermRow(),
    [RoleSlug.DEVELOPER]: emptyPermRow(),
    [RoleSlug.SUPPORT_AGENT]: emptyPermRow(),
    [RoleSlug.REPORTER]: emptyPermRow(),
  };

  for (const roleSlug of Object.values(RoleSlug)) {
    const granted = rawMatrix[roleSlug] ?? [];
    for (const permSlug of granted) {
      if (permSlug in result[roleSlug]) {
        result[roleSlug][permSlug] = true;
      }
    }
  }

  return result;
}

// ============================================================================
// Authentication & 2FA API Endpoints
// ============================================================================

export interface AuthSessionStateData {
  demo_switch_enabled: boolean;
  authenticated: boolean;
  user: AuthenticatedUser | null;
}

export async function fetchAuthSessionApi(): Promise<AuthSessionStateData> {
  const res = await laravelHttpRequest<AuthSessionStateData>('/auth/mode', {
    method: 'GET',
  });
  return res.data;
}

export interface AuthSuccessPayload {
  auth_mode?: 'cookie' | 'bearer';
  token?: string;
  token_type?: string;
  user: AuthenticatedUser;
}

export type LoginResponseData =
  | {
      requires_two_factor: true;
      challenge_token: string;
      expires_in_seconds: number;
    }
  | ({
      requires_two_factor: false;
    } & AuthSuccessPayload);

export async function loginApi(
  email: string,
  password: string
): Promise<LaravelApiEnvelope<LoginResponseData>> {
  return laravelHttpRequest<LoginResponseData>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function verifyTwoFactorLoginApi(
  challengeToken: string,
  code: string
): Promise<LaravelApiEnvelope<AuthSuccessPayload>> {
  return laravelHttpRequest<AuthSuccessPayload>('/auth/2fa/verify-login', {
    method: 'POST',
    body: JSON.stringify({ challenge_token: challengeToken, code }),
  });
}

export async function registerApi(payload: {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  title?: string;
}): Promise<LaravelApiEnvelope<AuthSuccessPayload>> {
  return laravelHttpRequest<AuthSuccessPayload>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function forgotPasswordApi(
  email: string
): Promise<LaravelApiEnvelope<null>> {
  return laravelHttpRequest('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function resetPasswordApi(payload: {
  token: string;
  email: string;
  password: string;
  password_confirmation: string;
}): Promise<LaravelApiEnvelope<null>> {
  return laravelHttpRequest('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function changePasswordApi(payload: {
  current_password: string;
  password: string;
  password_confirmation: string;
}): Promise<LaravelApiEnvelope<null>> {
  return laravelHttpRequest('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function enableTwoFactorApi(currentPassword: string): Promise<
  LaravelApiEnvelope<{
    secret: string;
    otpauth_uri: string;
    recovery_codes: string[];
  }>
> {
  return laravelHttpRequest('/auth/2fa/enable', {
    method: 'POST',
    body: JSON.stringify({ current_password: currentPassword }),
  });
}

export async function confirmTwoFactorApi(
  code: string
): Promise<LaravelApiEnvelope<{ two_factor_enabled: boolean }>> {
  return laravelHttpRequest('/auth/2fa/confirm', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export async function disableTwoFactorApi(
  currentPassword: string,
  code: string
): Promise<LaravelApiEnvelope<{ two_factor_enabled: boolean }>> {
  return laravelHttpRequest('/auth/2fa/disable', {
    method: 'POST',
    body: JSON.stringify({ current_password: currentPassword, code }),
  });
}

export async function fetchCurrentUserApi(): Promise<AuthenticatedUser> {
  const res = await laravelHttpRequest<{ user: AuthenticatedUser }>('/auth/me', {
    method: 'GET',
  });
  return res.data.user;
}

export async function logoutApi(): Promise<void> {
  try {
    await laravelHttpRequest<null>('/auth/logout', { method: 'POST' });
  } finally {
    configureLaravelApiClient({ authToken: null });
  }
}

export async function demoSwitchApi(
  roleSlug: RoleSlug
): Promise<LaravelApiEnvelope<AuthSuccessPayload>> {
  return laravelHttpRequest<AuthSuccessPayload>(
    `/auth/demo-switch/${encodeURIComponent(roleSlug)}`,
    { method: 'POST' }
  );
}

// ============================================================================
// RBAC, Users, Issues, Analytics, Exports & Audit Logs Endpoints
// ============================================================================

export async function fetchAssigneesApi(): Promise<AssignableUser[]> {
  const res = await laravelHttpRequest<AssignableUser[]>('/users/assignees', {
    method: 'GET',
  });
  return res.data;
}

export async function fetchRbacMatrixApi(): Promise<RbacMatrixData> {
  const res = await laravelHttpRequest<{
    roles: RbacRoleItem[];
    permissions: RbacPermissionItem[];
    matrix: Record<string, PermissionSlug[]>;
  }>('/rbac/matrix', { method: 'GET' });

  return {
    ...res.data,
    booleanMatrix: buildMatrixBooleanMap(res.data.matrix),
  };
}

export async function toggleRbacPermissionApi(
  roleId: number,
  permissionId: number
): Promise<
  LaravelApiEnvelope<{
    role_id: number;
    role_slug: RoleSlug;
    permission_id: number;
    permission_slug: PermissionSlug;
    is_attached: boolean;
    message: string;
  }>
> {
  return laravelHttpRequest('/rbac/toggle-permission', {
    method: 'POST',
    body: JSON.stringify({ role_id: roleId, permission_id: permissionId }),
  });
}

export interface IssueQueryFilters {
  q?: string;
  status?: BugStatus | 'ALL';
  severity?: BugSeverity | 'ALL';
  category?: BugCategory | 'ALL';
  per_page?: number;
}

export async function fetchIssuesApi(
  filters: IssueQueryFilters = {}
): Promise<BugIssue[]> {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  if (filters.status && filters.status !== 'ALL') params.set('status', filters.status);
  if (filters.severity && filters.severity !== 'ALL') params.set('severity', filters.severity);
  if (filters.category && filters.category !== 'ALL') params.set('category', filters.category);
  params.set('per_page', String(filters.per_page ?? 100));

  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await laravelHttpRequest<BackendIssueResource[]>(`/issues${qs}`, {
    method: 'GET',
  });

  return res.data.map(mapIssueResourceToBugIssue);
}

export async function createIssueApi(payload: {
  title: string;
  description: string;
  affected_service?: string | null;
  technical_root_cause?: string | null;
  category: BugCategory;
  severity: BugSeverity;
  assignee_id?: number | null;
}): Promise<LaravelApiEnvelope<BugIssue>> {
  const res = await laravelHttpRequest<BackendIssueResource>('/issues', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    ...res,
    data: mapIssueResourceToBugIssue(res.data),
  };
}

export async function updateIssueApi(
  issueId: number,
  payload: {
    status?: BugStatus;
    severity?: BugSeverity;
    assignee_id?: number | null;
    title?: string;
    description?: string;
    category?: BugCategory;
    affected_service?: string | null;
    technical_root_cause?: string | null;
  }
): Promise<LaravelApiEnvelope<BugIssue>> {
  const res = await laravelHttpRequest<BackendIssueResource>(`/issues/${issueId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return {
    ...res,
    data: mapIssueResourceToBugIssue(res.data),
  };
}

export async function deleteIssueApi(
  issueId: number
): Promise<LaravelApiEnvelope<null>> {
  return laravelHttpRequest<null>(`/issues/${issueId}`, {
    method: 'DELETE',
  });
}

export async function fetchAuditLogsApi(filters?: {
  action_type?: string | 'ALL';
  subject_code?: string;
  per_page?: number;
}): Promise<AuditLogEntry[]> {
  const params = new URLSearchParams();
  if (filters?.action_type && filters.action_type !== 'ALL') {
    params.set('action_type', filters.action_type);
  }
  if (filters?.subject_code) {
    params.set('subject_code', filters.subject_code);
  }
  params.set('per_page', String(filters?.per_page ?? 50));

  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await laravelHttpRequest<BackendActivityLogResource[]>(
    `/audit-logs${qs}`,
    { method: 'GET' }
  );

  return res.data.map(mapActivityLogToEntry);
}

export async function fetchExecutiveDashboardApi(): Promise<ExecutiveAnalyticsData> {
  const res = await laravelHttpRequest<ExecutiveAnalyticsData>(
    '/analytics/dashboard',
    { method: 'GET' }
  );
  return res.data;
}

/**
 * Downloads sanitized CSV with UTF-8 BOM directly from backend ExportController (CWE-1236 protected).
 */
export async function downloadIssuesCsvExportApi(): Promise<string> {
  const headers = new Headers();
  headers.set('Accept', 'text/csv, application/json');
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (clientConfig.authToken) {
    headers.set('Authorization', `Bearer ${clientConfig.authToken}`);
  }

  const url = `${clientConfig.baseUrl.replace(/\/$/, '')}/exports/issues-csv`;
  const response = await fetch(url, {
    method: 'GET',
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    let message = `CSV export failed (HTTP ${response.status})`;
    try {
      const errJson = (await response.json()) as { message?: string };
      if (errJson.message) message = errJson.message;
    } catch {
      // Ignore parse failure on binary stream errors
    }
    throw new LaravelApiError(message, response.status);
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const filenameMatch = disposition.match(/filename="?([^"]+)"?/i);
  const filename = filenameMatch?.[1] ?? 'issues_export.csv';

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);

  return filename;
}
