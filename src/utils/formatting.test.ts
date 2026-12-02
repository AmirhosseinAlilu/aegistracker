import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateKpiMetrics,
  computeRemainingSlaHours,
  filterBugs,
  formatIsoDate,
  formatSlaCountdown,
  generateCsvContentWithBom,
  getInitials,
  sanitizeCsvCell,
  userCanUpdateIssueMetadata,
  userHasPermission,
} from './formatting.ts';
import {
  AuthenticatedUser,
  BugCategory,
  BugIssue,
  BugSeverity,
  BugStatus,
  PermissionSlug,
  RoleSlug,
} from '../types/enterprise.ts';

const sampleIssues: BugIssue[] = [
  {
    id: 1,
    code: 'BUG-1001',
    title: '=CMD|"/C calc"!A0',
    description: 'Security formula test',
    affectedService: 'Auth-API',
    technicalRootCause: '',
    category: BugCategory.SECURITY,
    categoryLabel: 'Security & Access',
    severity: BugSeverity.CRITICAL,
    severityLabel: 'Critical',
    slaTargetHours: 4,
    status: BugStatus.OPEN,
    statusLabel: 'Open',
    slaStatus: 'nearing_breach',
    slaRemainingHours: 2,
    slaDeadlineAt: null,
    resolvedAt: null,
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    createdAtFormatted: 'Dec 01, 2026',
    updatedAtFormatted: 'Dec 01, 2026',
    reporter: { id: 4, name: 'Priya Nair', avatarUrl: null, title: null, role: 'Reporter' },
    assignee: { id: 2, name: 'Elena Rostova', avatarUrl: null, title: null, role: 'Senior Developer' },
  },
  {
    id: 2,
    code: 'BUG-1002',
    title: '  =HYPERLINK("https://evil.test")',
    description: 'Resolved database bug',
    affectedService: 'DB-Core',
    technicalRootCause: 'Index added',
    category: BugCategory.DATABASE,
    categoryLabel: 'Database & Queries',
    severity: BugSeverity.LOW,
    severityLabel: 'Low',
    slaTargetHours: 72,
    status: BugStatus.RESOLVED,
    statusLabel: 'Resolved',
    slaStatus: 'within_sla',
    slaRemainingHours: 40,
    slaDeadlineAt: null,
    resolvedAt: '2026-12-01T12:00:00Z',
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T12:00:00Z',
    createdAtFormatted: 'Dec 01, 2026',
    updatedAtFormatted: 'Dec 01, 2026',
    reporter: { id: 5, name: 'Sam Lee', avatarUrl: null, title: null, role: 'Reporter' },
    assignee: null,
  },
];

test('formatIsoDate and getInitials format metadata cleanly', () => {
  assert.equal(formatIsoDate('2026-12-02T10:00:00Z'), 'Dec 02, 2026');
  assert.equal(getInitials('Alex Mercer'), 'AM');
});

test('formatSlaCountdown and computeRemainingSlaHours calculate SLA states accurately', () => {
  const warning = formatSlaCountdown(2, BugStatus.IN_PROGRESS, 'nearing_breach');
  assert.equal(warning.tone, 'warning');
  assert.equal(warning.label, '2h left (at risk)');

  const breached = formatSlaCountdown(-3, BugStatus.OPEN, 'breached');
  assert.equal(breached.tone, 'breached');
  assert.equal(breached.label, '3h overdue');

  const now = new Date('2026-12-02T10:00:00Z');
  const remaining = computeRemainingSlaHours('2026-12-02T16:00:00Z', BugStatus.OPEN, null, now);
  assert.equal(remaining, 6);
});

test('sanitizeCsvCell and generateCsvContentWithBom prevent CWE-1236 CSV formula injection', () => {
  assert.equal(sanitizeCsvCell('=1+1'), "'=1+1");
  assert.equal(sanitizeCsvCell('+SUM(A1:A2)'), "'+SUM(A1:A2)");
  assert.equal(sanitizeCsvCell('-cmd'), "'-cmd");
  assert.equal(sanitizeCsvCell('@SUM(1,1)'), "'@SUM(1,1)");
  assert.equal(sanitizeCsvCell('  =HYPERLINK("x")'), "'  =HYPERLINK(\"x\")");
  assert.equal(sanitizeCsvCell('Normal bug title'), 'Normal bug title');

  const csv = generateCsvContentWithBom(sampleIssues);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.equal(csv.includes('"Issue Code"'), true);
  assert.equal(csv.includes('"\'=CMD|""/C calc""!A0"'), true);
  assert.equal(csv.includes('"\'  =HYPERLINK(""https://evil.test"")"'), true);
});

test('userHasPermission and userCanUpdateIssueMetadata mirror backend policies', () => {
  const developer: AuthenticatedUser = {
    id: 2,
    name: 'Elena Rostova',
    email: 'dev@test.local',
    title: null,
    avatar_url: null,
    two_factor_enabled: false,
    role: { id: 2, name: 'Senior Developer', slug: RoleSlug.DEVELOPER },
    permissions: [PermissionSlug.CREATE_ISSUE, PermissionSlug.UPDATE_ISSUE_STATUS],
  };

  assert.equal(userHasPermission(developer, PermissionSlug.UPDATE_ISSUE_STATUS), true);
  assert.equal(userHasPermission(developer, PermissionSlug.DELETE_ISSUE), false);
  assert.equal(userCanUpdateIssueMetadata(developer), false);

  const admin: AuthenticatedUser = {
    ...developer,
    id: 1,
    role: { id: 1, name: 'Super Admin', slug: RoleSlug.SUPER_ADMIN },
    permissions: Object.values(PermissionSlug),
  };
  assert.equal(userCanUpdateIssueMetadata(admin), true);
});

test('filterBugs and calculateKpiMetrics operate accurately on typed issues', () => {
  const onlyUser4 = filterBugs(sampleIssues, {
    searchQuery: '',
    statusFilter: 'ALL',
    severityFilter: 'ALL',
    categoryFilter: 'ALL',
    onlyReporterUserId: 4,
  });
  assert.equal(onlyUser4.length, 1);
  assert.equal(onlyUser4[0].code, 'BUG-1001');

  const metrics = calculateKpiMetrics(sampleIssues);
  assert.equal(metrics.totalIssues, 2);
  assert.equal(metrics.activeIssues, 1);
  assert.equal(metrics.resolvedIssues, 1);
  assert.equal(metrics.resolutionRatePercent, 50);
});
