<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Enums\IssueCategory;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Enums\PermissionSlug;
use App\Enums\RoleSlug;
use App\Models\ActivityLog;
use App\Models\Issue;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database with realistic English enterprise security and engineering data.
     */
    public function run(): void
    {
        // 1. Roles
        $roles = [
            RoleSlug::SUPER_ADMIN->value => Role::create([
                'name' => RoleSlug::SUPER_ADMIN->label(),
                'slug' => RoleSlug::SUPER_ADMIN->value,
                'description' => 'Unrestricted platform governance, RBAC administration, security monitoring, and full issue lifecycle control.',
            ]),
            RoleSlug::DEVELOPER->value => Role::create([
                'name' => RoleSlug::DEVELOPER->label(),
                'slug' => RoleSlug::DEVELOPER->value,
                'description' => 'Investigate engineering bugs, update workflow statuses, author Root Cause Analysis (RCA), and inspect security audit trails.',
            ]),
            RoleSlug::SUPPORT_AGENT->value => Role::create([
                'name' => RoleSlug::SUPPORT_AGENT->label(),
                'slug' => RoleSlug::SUPPORT_AGENT->value,
                'description' => 'Triage incoming incident tickets, monitor SLA deadlines, assign engineers, and generate SLA compliance reports.',
            ]),
            RoleSlug::REPORTER->value => Role::create([
                'name' => RoleSlug::REPORTER->label(),
                'slug' => RoleSlug::REPORTER->value,
                'description' => 'Least-privilege QA or external reporter account scoped strictly to submitting and tracking own reported tickets.',
            ]),
        ];

        // 2. Granular Permissions
        $permissions = [];
        foreach (PermissionSlug::cases() as $permCase) {
            $permissions[$permCase->value] = Permission::create([
                'name' => $permCase->label(),
                'slug' => $permCase->value,
                'description' => "Authorizes user actions for: {$permCase->label()}",
            ]);
        }

        // 3. Matrix Mapping
        $roles[RoleSlug::SUPER_ADMIN->value]->permissions()->attach(
            array_column($permissions, 'id')
        );

        $roles[RoleSlug::DEVELOPER->value]->permissions()->attach([
            $permissions[PermissionSlug::CREATE_ISSUE->value]->id,
            $permissions[PermissionSlug::UPDATE_ISSUE_STATUS->value]->id,
            $permissions[PermissionSlug::EXPORT_REPORTS->value]->id,
            $permissions[PermissionSlug::VIEW_AUDIT_LOGS->value]->id,
        ]);

        $roles[RoleSlug::SUPPORT_AGENT->value]->permissions()->attach([
            $permissions[PermissionSlug::CREATE_ISSUE->value]->id,
            $permissions[PermissionSlug::UPDATE_ISSUE_STATUS->value]->id,
            $permissions[PermissionSlug::EXPORT_REPORTS->value]->id,
        ]);

        $roles[RoleSlug::REPORTER->value]->permissions()->attach([
            $permissions[PermissionSlug::CREATE_ISSUE->value]->id,
        ]);

        // 4. Demo Accounts (Never hardcode weak production passwords)
        $seedPasswordPlain = app()->isProduction()
            ? Str::password(24)
            : (string) (env('DEMO_SEED_PASSWORD') ?: Str::password(20));
        $password = Hash::make($seedPasswordPlain);

        if (! app()->isProduction() && $this->command) {
            $this->command->info('Seeded enterprise roles and accounts (set DEMO_SEED_PASSWORD in .env to customize local passwords).');
        }

        $superAdminUser = User::create([
            'name' => 'Alex Mercer',
            'email' => 'admin@bugtracker.local',
            'password' => $password,
            'role_id' => $roles[RoleSlug::SUPER_ADMIN->value]->id,
            'title' => 'Principal Security Architect',
            'avatar_url' => 'https://api.dicebear.com/7.x/bottts/svg?seed=admin',
        ]);

        $developerUser = User::create([
            'name' => 'Elena Rostova',
            'email' => 'developer@bugtracker.local',
            'password' => $password,
            'role_id' => $roles[RoleSlug::DEVELOPER->value]->id,
            'title' => 'Staff Backend & Security Engineer',
            'avatar_url' => 'https://api.dicebear.com/7.x/bottts/svg?seed=developer',
        ]);

        $supportUser = User::create([
            'name' => 'Marcus Vance',
            'email' => 'support@bugtracker.local',
            'password' => $password,
            'role_id' => $roles[RoleSlug::SUPPORT_AGENT->value]->id,
            'title' => 'Lead Incident Triage Engineer',
            'avatar_url' => 'https://api.dicebear.com/7.x/bottts/svg?seed=support',
        ]);

        $reporterUser = User::create([
            'name' => 'Priya Nair',
            'email' => 'reporter@bugtracker.local',
            'password' => $password,
            'role_id' => $roles[RoleSlug::REPORTER->value]->id,
            'title' => 'QA Automation Analyst',
            'avatar_url' => 'https://api.dicebear.com/7.x/bottts/svg?seed=reporter',
        ]);

        // 5. 16 Realistic Enterprise Issues
        $now = Carbon::now();

        $issuesData = [
            [
                'code' => 'BUG-1001',
                'title' => 'Unbounded memory growth in Redis notification worker queue',
                'description' => 'During peak webhook bursts, worker processes retain deserialized payload closures causing OOM kills under heavy load.',
                'affected_service' => 'Notification-Worker-Cluster',
                'technical_root_cause' => 'Replaced eager payload caching with chunked cursor streaming and explicit worker memory limits.',
                'category' => IssueCategory::BACKEND,
                'severity' => IssueSeverity::CRITICAL,
                'status' => IssueStatus::RESOLVED,
                'reporter_id' => $developerUser->id,
                'assignee_id' => $developerUser->id,
                'created_at' => $now->copy()->subDays(5),
                'sla_deadline_at' => $now->copy()->subDays(5)->addHours(4),
                'resolved_at' => $now->copy()->subDays(5)->addHours(2)->addMinutes(45),
            ],
            [
                'code' => 'BUG-1002',
                'title' => 'Unescaped query predicate in legacy ledger date-range filter',
                'description' => 'Raw string concatenation on start_date filter allowed arbitrary boolean predicates inside financial audit queries.',
                'affected_service' => 'Ledger-Reporting-API',
                'technical_root_cause' => 'Migrating query builder to parameterized bindings with strict ISO date schema validation.',
                'category' => IssueCategory::SECURITY,
                'severity' => IssueSeverity::CRITICAL,
                'status' => IssueStatus::IN_PROGRESS,
                'reporter_id' => $superAdminUser->id,
                'assignee_id' => $developerUser->id,
                'created_at' => $now->copy()->subHours(3),
                'sla_deadline_at' => $now->copy()->addHour(),
                'resolved_at' => null,
            ],
            [
                'code' => 'BUG-1003',
                'title' => 'Full table scan on audit log query missing composite index',
                'description' => 'Filtering transaction audit trails by actor_id and created_at exceeds 12 seconds under 4M+ rows due to missing index.',
                'affected_service' => 'Audit-Telemetry-DB',
                'technical_root_cause' => 'Pending composite B-Tree index migration on (actor_id, created_at).',
                'category' => IssueCategory::DATABASE,
                'severity' => IssueSeverity::HIGH,
                'status' => IssueStatus::OPEN,
                'reporter_id' => $supportUser->id,
                'assignee_id' => $developerUser->id,
                'created_at' => $now->copy()->subHours(20),
                'sla_deadline_at' => $now->copy()->subHours(8),
                'resolved_at' => null,
            ],
            [
                'code' => 'BUG-1004',
                'title' => 'Kanban horizontal scroll clipping on ultra-wide viewports',
                'description' => 'Resolved column overflow causes misaligned sticky column headers on 3440px monitors.',
                'affected_service' => 'Web-Dashboard-UI',
                'technical_root_cause' => 'Applied min-w-0 container flex bounds and sticky header z-index isolation.',
                'category' => IssueCategory::UI_UX,
                'severity' => IssueSeverity::LOW,
                'status' => IssueStatus::RESOLVED,
                'reporter_id' => $reporterUser->id,
                'assignee_id' => $developerUser->id,
                'created_at' => $now->copy()->subDays(3),
                'sla_deadline_at' => $now->copy()->subDays(3)->addHours(72),
                'resolved_at' => $now->copy()->subDays(3)->addHours(20),
            ],
            [
                'code' => 'BUG-1005',
                'title' => 'Spurious 401 errors after idle background tab resume',
                'description' => 'Background browser tabs holding expired CSRF/session states fail silently instead of prompting re-authentication.',
                'affected_service' => 'Auth-Session-Gateway',
                'technical_root_cause' => 'Enforced centralized 401 interceptor and stateful CSRF token refresh retry.',
                'category' => IssueCategory::FRONTEND,
                'severity' => IssueSeverity::HIGH,
                'status' => IssueStatus::QA_REVIEW,
                'reporter_id' => $reporterUser->id,
                'assignee_id' => $developerUser->id,
                'created_at' => $now->copy()->subHours(4),
                'sla_deadline_at' => $now->copy()->addHours(8),
                'resolved_at' => null,
            ],
            [
                'code' => 'BUG-1006',
                'title' => 'Executive KPI dashboard latency > 3s without warm cache',
                'description' => 'Unindexed 6-month rollup queries block API workers concurrently when cache keys expire simultaneously.',
                'affected_service' => 'Analytics-Engine',
                'technical_root_cause' => 'Adding short-lived atomic cache locking and pre-aggregated daily rollups.',
                'category' => IssueCategory::PERFORMANCE,
                'severity' => IssueSeverity::MEDIUM,
                'status' => IssueStatus::IN_PROGRESS,
                'reporter_id' => $developerUser->id,
                'assignee_id' => $developerUser->id,
                'created_at' => $now->copy()->subHours(6),
                'sla_deadline_at' => $now->copy()->addHours(18),
                'resolved_at' => null,
            ],
            [
                'code' => 'BUG-1007',
                'title' => 'CI runner fails integration container mount due to socket ACL',
                'description' => 'Ephemeral runner containers lack group permissions on rootless container socket during integration stages.',
                'affected_service' => 'GitHub-Actions-Runner',
                'technical_root_cause' => 'Switched CI workflow to rootless DinD sidecar with least-privilege TCP TLS.',
                'category' => IssueCategory::DEVOPS,
                'severity' => IssueSeverity::HIGH,
                'status' => IssueStatus::RESOLVED,
                'reporter_id' => $developerUser->id,
                'assignee_id' => $superAdminUser->id,
                'created_at' => $now->copy()->subDays(2),
                'sla_deadline_at' => $now->copy()->subDays(2)->addHours(12),
                'resolved_at' => $now->copy()->subDays(2)->addHours(5),
            ],
            [
                'code' => 'BUG-1008',
                'title' => 'CSV export susceptible to spreadsheet formula injection (CWE-1236)',
                'description' => 'Untrusted ticket titles starting with = or + characters evaluate as formulas when opened in desktop Excel.',
                'affected_service' => 'Export-Stream-Service',
                'technical_root_cause' => 'Hardened IssueExportService::sanitizeCsvCell with leading whitespace regex and apostrophe escaping.',
                'category' => IssueCategory::SECURITY,
                'severity' => IssueSeverity::MEDIUM,
                'status' => IssueStatus::RESOLVED,
                'reporter_id' => $supportUser->id,
                'assignee_id' => $developerUser->id,
                'created_at' => $now->copy()->subDays(4),
                'sla_deadline_at' => $now->copy()->subDays(4)->addHours(24),
                'resolved_at' => $now->copy()->subDays(4)->addHours(30),
            ],
            [
                'code' => 'BUG-1009',
                'title' => 'Webhook signature check rejects valid Stripe retry timestamps',
                'description' => 'Tolerance window clock skew of +120s drops legitimate payment gateway webhook retries during NTP drift.',
                'affected_service' => 'Payment-Webhook-Verifier',
                'technical_root_cause' => null,
                'category' => IssueCategory::BACKEND,
                'severity' => IssueSeverity::CRITICAL,
                'status' => IssueStatus::OPEN,
                'reporter_id' => $reporterUser->id,
                'assignee_id' => $developerUser->id,
                'created_at' => $now->copy()->subHours(3)->subMinutes(30),
                'sla_deadline_at' => $now->copy()->addMinutes(30),
                'resolved_at' => null,
            ],
            [
                'code' => 'BUG-1010',
                'title' => 'Missing server-side MIME sniffing on avatar URL validator',
                'description' => 'Legacy profile updater accepted SVG URI strings without domain allowlist enforcement.',
                'affected_service' => 'User-Profile-API',
                'technical_root_cause' => 'Restricting avatar schemes strictly to HTTPS allowlisted hosts.',
                'category' => IssueCategory::SECURITY,
                'severity' => IssueSeverity::HIGH,
                'status' => IssueStatus::IN_PROGRESS,
                'reporter_id' => $superAdminUser->id,
                'assignee_id' => $developerUser->id,
                'created_at' => $now->copy()->subHours(2),
                'sla_deadline_at' => $now->copy()->addHours(10),
                'resolved_at' => null,
            ],
            [
                'code' => 'BUG-1011',
                'title' => 'Keyboard navigation crash when assignee dropdown filter yields zero matches',
                'description' => 'Pressing ArrowDown in an empty searchable combobox reads undefined option index.',
                'affected_service' => 'Issue-Create-Modal',
                'technical_root_cause' => null,
                'category' => IssueCategory::FRONTEND,
                'severity' => IssueSeverity::LOW,
                'status' => IssueStatus::OPEN,
                'reporter_id' => $reporterUser->id,
                'assignee_id' => null,
                'created_at' => $now->copy()->subHours(10),
                'sla_deadline_at' => $now->copy()->addHours(62),
                'resolved_at' => null,
            ],
            [
                'code' => 'BUG-1012',
                'title' => 'InnoDB deadlock during concurrent bulk role-permission sync',
                'description' => 'Parallel admin matrix toggles acquire row locks in inconsistent order under peak load.',
                'affected_service' => 'RBAC-Policy-Engine',
                'technical_root_cause' => null,
                'category' => IssueCategory::DATABASE,
                'severity' => IssueSeverity::HIGH,
                'status' => IssueStatus::OPEN,
                'reporter_id' => $developerUser->id,
                'assignee_id' => $developerUser->id,
                'created_at' => $now->copy()->subDays(1)->subHours(5),
                'sla_deadline_at' => $now->copy()->subHours(17),
                'resolved_at' => null,
            ],
            [
                'code' => 'BUG-1013',
                'title' => 'Password reset mailer queues duplicate jobs under retry backoff',
                'description' => 'Missing ShouldBeUnique job key sends two reset emails when SMTP transiently throttles connections.',
                'affected_service' => 'Mail-Notification-Queue',
                'technical_root_cause' => 'Added idempotency lock key scoped by user_id and minute bucket.',
                'category' => IssueCategory::BACKEND,
                'severity' => IssueSeverity::MEDIUM,
                'status' => IssueStatus::QA_REVIEW,
                'reporter_id' => $supportUser->id,
                'assignee_id' => $developerUser->id,
                'created_at' => $now->copy()->subHours(8),
                'sla_deadline_at' => $now->copy()->addHours(16),
                'resolved_at' => null,
            ],
            [
                'code' => 'BUG-1014',
                'title' => 'Self-hosted font assets blocked when strict Content-Security-Policy enabled',
                'description' => 'External font CDN URLs triggered CSP default-src self violations in production preview builds.',
                'affected_service' => 'Vite-Asset-Pipeline',
                'technical_root_cause' => 'Bundled Fontsource WOFF2 fonts locally in production build with zero third-party requests.',
                'category' => IssueCategory::UI_UX,
                'severity' => IssueSeverity::LOW,
                'status' => IssueStatus::RESOLVED,
                'reporter_id' => $reporterUser->id,
                'assignee_id' => $developerUser->id,
                'created_at' => $now->copy()->subDays(6),
                'sla_deadline_at' => $now->copy()->subDays(3),
                'resolved_at' => $now->copy()->subDays(5),
            ],
            [
                'code' => 'BUG-1015',
                'title' => '502 Bad Gateway due to inode exhaustion in staging log partition',
                'description' => 'Unrotated container JSON logs saturated root volume inodes causing Nginx upstream handshake failures.',
                'affected_service' => 'Nginx-Reverse-Proxy',
                'technical_root_cause' => 'Configured daily logrotate compression and strict 30-day security log retention.',
                'category' => IssueCategory::DEVOPS,
                'severity' => IssueSeverity::CRITICAL,
                'status' => IssueStatus::RESOLVED,
                'reporter_id' => $developerUser->id,
                'assignee_id' => $superAdminUser->id,
                'created_at' => $now->copy()->subDays(1),
                'sla_deadline_at' => $now->copy()->subDays(1)->addHours(4),
                'resolved_at' => $now->copy()->subDays(1)->addHours(1)->addMinutes(15),
            ],
            [
                'code' => 'BUG-1016',
                'title' => 'Rate limiter ignores forwarded X-Real-IP behind Cloudflare edge proxy',
                'description' => 'TrustedProxies config omitted edge CIDR range, bucketing multiple clients under proxy IP.',
                'affected_service' => 'API-Edge-Throttler',
                'technical_root_cause' => null,
                'category' => IssueCategory::BACKEND,
                'severity' => IssueSeverity::MEDIUM,
                'status' => IssueStatus::OPEN,
                'reporter_id' => $reporterUser->id,
                'assignee_id' => null,
                'created_at' => $now->copy()->subHours(12),
                'sla_deadline_at' => $now->copy()->addHours(12),
                'resolved_at' => null,
            ],
        ];

        Issue::unsetEventDispatcher();

        foreach ($issuesData as $issueItem) {
            Issue::create($issueItem);
        }

        // 6. 12 Historical Security & Audit Logs
        $historicalLogs = [
            [
                'actor_id' => $superAdminUser->id,
                'actor_role_label' => 'Super Admin',
                'ip_address' => '10.20.14.105',
                'action_type' => 'permission_toggled',
                'subject_type' => Role::class,
                'subject_code' => '2',
                'description' => "Granted 'Export Reports & Analytics' to role 'Senior Developer'.",
                'diff_json' => [
                    'old' => ['attached' => false],
                    'new' => ['attached' => true],
                    'role_slug' => 'developer',
                    'permission_slug' => 'export_reports',
                ],
                'created_at' => $now->copy()->subDays(6),
            ],
            [
                'actor_id' => $developerUser->id,
                'actor_role_label' => 'Senior Developer',
                'ip_address' => '10.20.14.112',
                'action_type' => 'created',
                'subject_type' => Issue::class,
                'subject_code' => 'BUG-1001',
                'description' => "Created issue 'BUG-1001' (Unbounded memory growth in Redis queue) with severity 'Critical'.",
                'diff_json' => [
                    'new' => [
                        'code' => 'BUG-1001',
                        'severity' => 'critical',
                        'status' => 'open',
                    ],
                ],
                'created_at' => $now->copy()->subDays(5),
            ],
            [
                'actor_id' => $developerUser->id,
                'actor_role_label' => 'Senior Developer',
                'ip_address' => '10.20.14.112',
                'action_type' => 'status_updated',
                'subject_type' => Issue::class,
                'subject_code' => 'BUG-1001',
                'description' => "Changed status of 'BUG-1001' from 'Open' to 'Resolved'.",
                'diff_json' => [
                    'old' => ['status' => 'open'],
                    'new' => ['status' => 'resolved'],
                ],
                'created_at' => $now->copy()->subDays(5)->addHours(2),
            ],
            [
                'actor_id' => $reporterUser->id,
                'actor_role_label' => 'Reporter',
                'ip_address' => '10.20.14.140',
                'action_type' => 'created',
                'subject_type' => Issue::class,
                'subject_code' => 'BUG-1004',
                'description' => "Created issue 'BUG-1004' (Kanban horizontal scroll clipping).",
                'diff_json' => [
                    'new' => ['code' => 'BUG-1004', 'severity' => 'low'],
                ],
                'created_at' => $now->copy()->subDays(3),
            ],
            [
                'actor_id' => $superAdminUser->id,
                'actor_role_label' => 'Super Admin',
                'ip_address' => '10.20.14.105',
                'action_type' => 'created',
                'subject_type' => Issue::class,
                'subject_code' => 'BUG-1002',
                'description' => "Created issue 'BUG-1002' (Unescaped query predicate in legacy ledger).",
                'diff_json' => [
                    'new' => ['code' => 'BUG-1002', 'severity' => 'critical'],
                ],
                'created_at' => $now->copy()->subHours(3),
            ],
            [
                'actor_id' => $developerUser->id,
                'actor_role_label' => 'Senior Developer',
                'ip_address' => '10.20.14.112',
                'action_type' => 'status_updated',
                'subject_type' => Issue::class,
                'subject_code' => 'BUG-1002',
                'description' => "Changed status of 'BUG-1002' from 'Open' to 'In Progress'.",
                'diff_json' => [
                    'old' => ['status' => 'open'],
                    'new' => ['status' => 'in_progress'],
                ],
                'created_at' => $now->copy()->subHours(2)->addMinutes(30),
            ],
            [
                'actor_id' => $supportUser->id,
                'actor_role_label' => 'Support Engineer',
                'ip_address' => '10.20.14.125',
                'action_type' => 'created',
                'subject_type' => Issue::class,
                'subject_code' => 'BUG-1003',
                'description' => "Created issue 'BUG-1003' (Full table scan missing composite index).",
                'diff_json' => [
                    'new' => ['code' => 'BUG-1003', 'severity' => 'high'],
                ],
                'created_at' => $now->copy()->subHours(20),
            ],
            [
                'actor_id' => $superAdminUser->id,
                'actor_role_label' => 'Super Admin',
                'ip_address' => '10.20.14.105',
                'action_type' => 'exported',
                'subject_type' => Issue::class,
                'subject_code' => 'ALL',
                'description' => "Exported issues CSV report by 'Alex Mercer'.",
                'diff_json' => [
                    'filename' => 'issues_export_2026-12-02.csv',
                ],
                'created_at' => $now->copy()->subHours(2),
            ],
            [
                'actor_id' => $developerUser->id,
                'actor_role_label' => 'Senior Developer',
                'ip_address' => '10.20.14.112',
                'action_type' => 'status_updated',
                'subject_type' => Issue::class,
                'subject_code' => 'BUG-1005',
                'description' => "Changed status of 'BUG-1005' from 'In Progress' to 'QA Review'.",
                'diff_json' => [
                    'old' => ['status' => 'in_progress'],
                    'new' => ['status' => 'qa_review'],
                ],
                'created_at' => $now->copy()->subHour(),
            ],
            [
                'actor_id' => $superAdminUser->id,
                'actor_role_label' => 'Super Admin',
                'ip_address' => '10.20.14.105',
                'action_type' => 'deleted',
                'subject_type' => Issue::class,
                'subject_code' => 'BUG-999',
                'description' => "Deleted deprecated staging issue 'BUG-999'.",
                'diff_json' => [
                    'old' => ['code' => 'BUG-999', 'title' => 'Staging verification probe'],
                ],
                'created_at' => $now->copy()->subDays(2),
            ],
            [
                'actor_id' => $reporterUser->id,
                'actor_role_label' => 'Reporter',
                'ip_address' => '10.20.14.140',
                'action_type' => 'created',
                'subject_type' => Issue::class,
                'subject_code' => 'BUG-1009',
                'description' => "Created issue 'BUG-1009' (Webhook signature retry clock skew).",
                'diff_json' => [
                    'new' => ['code' => 'BUG-1009', 'severity' => 'critical'],
                ],
                'created_at' => $now->copy()->subHours(3)->subMinutes(30),
            ],
            [
                'actor_id' => $superAdminUser->id,
                'actor_role_label' => 'Super Admin',
                'ip_address' => '10.20.14.105',
                'action_type' => 'permission_toggled',
                'subject_type' => Role::class,
                'subject_code' => '3',
                'description' => "Revoked 'View Security Audit Logs' from role 'Support Engineer'.",
                'diff_json' => [
                    'old' => ['attached' => true],
                    'new' => ['attached' => false],
                ],
                'created_at' => $now->copy()->subDays(1),
            ],
        ];

        foreach ($historicalLogs as $logItem) {
            ActivityLog::create($logItem);
        }
    }
}
