import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMatrixBooleanMap,
  configureLaravelApiClient,
  formatAuditDiff,
  getLaravelApiClientConfig,
  LaravelApiError,
  laravelHttpRequest,
  mapActivityLogToEntry,
  mapIssueResourceToBugIssue,
} from './api.ts';
import {
  BugCategory,
  BugSeverity,
  BugStatus,
  PermissionSlug,
  RoleSlug,
} from '../types/enterprise.ts';

test('buildMatrixBooleanMap maps native Laravel role/permission slugs accurately', () => {
  const matrix = buildMatrixBooleanMap({
    [RoleSlug.SUPER_ADMIN]: Object.values(PermissionSlug),
    [RoleSlug.DEVELOPER]: [PermissionSlug.CREATE_ISSUE, PermissionSlug.UPDATE_ISSUE_STATUS],
    [RoleSlug.SUPPORT_AGENT]: [PermissionSlug.CREATE_ISSUE],
    [RoleSlug.REPORTER]: [PermissionSlug.CREATE_ISSUE],
  });

  assert.equal(matrix[RoleSlug.SUPER_ADMIN][PermissionSlug.MANAGE_PERMISSIONS], true);
  assert.equal(matrix[RoleSlug.DEVELOPER][PermissionSlug.UPDATE_ISSUE_STATUS], true);
  assert.equal(matrix[RoleSlug.DEVELOPER][PermissionSlug.DELETE_ISSUE], false);
  assert.equal(matrix[RoleSlug.REPORTER][PermissionSlug.EXPORT_REPORTS], false);
});

test('mapIssueResourceToBugIssue transforms nested Laravel IssueResource properly', () => {
  const futureDeadline = new Date(Date.now() + 10 * 3_600_000).toISOString();
  const mapped = mapIssueResourceToBugIssue({
    id: 42,
    code: 'BUG-1042',
    title: 'Payment gateway timeout error',
    description: 'Detailed reproduction notes',
    affected_service: 'Payment-Core',
    technical_root_cause: 'Connection pool exhaustion',
    category: { value: BugCategory.BACKEND, label: 'Backend & API' },
    severity: { value: BugSeverity.HIGH, label: 'High', sla_hours: 12 },
    status: { value: BugStatus.IN_PROGRESS, label: 'In Progress' },
    sla_status: 'within_sla',
    sla_deadline_at: futureDeadline,
    resolved_at: null,
    created_at: '2026-12-01T08:00:00Z',
    updated_at: '2026-12-01T09:00:00Z',
    reporter: { id: 4, name: 'Priya Nair', avatar_url: null, title: null, role: 'Reporter' },
    assignee: { id: 2, name: 'Elena Rostova', avatar_url: null, title: 'Backend Lead', role: 'Senior Developer' },
  });

  assert.equal(mapped.code, 'BUG-1042');
  assert.equal(mapped.slaTargetHours, 12);
  assert.equal(mapped.affectedService, 'Payment-Core');
  assert.equal(mapped.technicalRootCause, 'Connection pool exhaustion');
  assert.equal(mapped.assignee?.name, 'Elena Rostova');
  assert.ok(mapped.slaRemainingHours >= 9 && mapped.slaRemainingHours <= 11);
});

test('mapActivityLogToEntry and formatAuditDiff parse Laravel audit records cleanly', () => {
  const entry = mapActivityLogToEntry({
    id: 99,
    actor_id: 1,
    actor_name: 'Alex Mercer',
    actor_role_label: 'Super Admin',
    ip_address: '10.20.14.***',
    action_type: 'status_updated',
    subject_type: 'App\\Models\\Issue',
    subject_code: 'BUG-1042',
    description: 'Changed status from Open to Resolved',
    diff_json: { old: { status: 'open' }, new: { status: 'resolved' } },
    created_at: '2026-12-01T12:00:00Z',
  });

  assert.equal(entry.ipAddress, '10.20.14.***');
  assert.equal(entry.diff.fieldLabel, 'status');
  assert.equal(entry.diff.oldValue, 'open');
  assert.equal(entry.diff.newValue, 'resolved');

  const fallbackDiff = formatAuditDiff(null);
  assert.equal(fallbackDiff.oldValue, '—');
});

test('laravelHttpRequest uses cookie credentials, rejects HTTP errors, and triggers onUnauthorized on 401', async () => {
  let unauthorizedCalled = false;
  const originalFetch = globalThis.fetch;

  configureLaravelApiClient({
    baseUrl: 'http://127.0.0.1:8000/api/v1',
    authToken: null,
    onUnauthorized: () => {
      unauthorizedCalled = true;
    },
  });

  globalThis.fetch = (async (_input, init) => {
    assert.equal(init?.credentials, 'include');

    return new Response(
      JSON.stringify({
        status: 'error',
        message: 'Authentication required.',
        data: null,
        meta: { error_code: 'UNAUTHENTICATED' },
      }),
      { status: 401, headers: { 'content-type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    await assert.rejects(
      () => laravelHttpRequest('/issues', { method: 'GET' }),
      (err: unknown) =>
        err instanceof LaravelApiError &&
        err.statusCode === 401 &&
        err.errorCode === 'UNAUTHENTICATED'
    );
    assert.equal(unauthorizedCalled, true);
    assert.equal(getLaravelApiClientConfig().authToken, null);
  } finally {
    globalThis.fetch = originalFetch;
    configureLaravelApiClient({ authToken: null, onUnauthorized: undefined });
  }
});
