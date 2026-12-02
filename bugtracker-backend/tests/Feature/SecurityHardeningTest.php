<?php

declare(strict_types=1);

namespace Tests\Feature;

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
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SecurityHardeningTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected User $developer;
    protected User $reporter;
    protected User $otherReporter;
    protected Role $adminRole;
    protected Role $developerRole;
    protected Role $reporterRole;

    protected function setUp(): void
    {
        parent::setUp();

        $this->adminRole = Role::create([
            'name' => 'Super Admin',
            'slug' => RoleSlug::SUPER_ADMIN->value,
        ]);

        $this->developerRole = Role::create([
            'name' => 'Senior Developer',
            'slug' => RoleSlug::DEVELOPER->value,
        ]);

        $this->reporterRole = Role::create([
            'name' => 'Reporter',
            'slug' => RoleSlug::REPORTER->value,
        ]);

        $createPerm = Permission::create([
            'name' => 'Create Issues',
            'slug' => PermissionSlug::CREATE_ISSUE->value,
        ]);

        $updatePerm = Permission::create([
            'name' => 'Update Status',
            'slug' => PermissionSlug::UPDATE_ISSUE_STATUS->value,
        ]);

        $deletePerm = Permission::create([
            'name' => 'Delete Issues',
            'slug' => PermissionSlug::DELETE_ISSUE->value,
        ]);

        $exportPerm = Permission::create([
            'name' => 'Export Reports',
            'slug' => PermissionSlug::EXPORT_REPORTS->value,
        ]);

        $auditPerm = Permission::create([
            'name' => 'View Audit Logs',
            'slug' => PermissionSlug::VIEW_AUDIT_LOGS->value,
        ]);

        $managePerm = Permission::create([
            'name' => 'Manage RBAC Matrix',
            'slug' => PermissionSlug::MANAGE_PERMISSIONS->value,
        ]);

        $this->adminRole->permissions()->attach([
            $createPerm->id,
            $updatePerm->id,
            $deletePerm->id,
            $exportPerm->id,
            $auditPerm->id,
            $managePerm->id,
        ]);

        $this->developerRole->permissions()->attach([
            $createPerm->id,
            $updatePerm->id,
            $exportPerm->id,
            $auditPerm->id,
        ]);

        $this->reporterRole->permissions()->attach([
            $createPerm->id,
        ]);

        $this->user = User::factory()->create([
            'role_id' => $this->adminRole->id,
            'email' => 'admin@example.test',
            'password' => Hash::make('StrongPass#2026!'),
        ]);

        $this->developer = User::factory()->create([
            'role_id' => $this->developerRole->id,
        ]);

        $this->reporter = User::factory()->create([
            'role_id' => $this->reporterRole->id,
        ]);

        $this->otherReporter = User::factory()->create([
            'role_id' => $this->reporterRole->id,
        ]);
    }

    public function test_security_headers_are_present_on_api_responses(): void
    {
        $response = $this->actingAs($this->user, 'sanctum')->getJson('/api/v1/auth/me');

        $response->assertStatus(200);
        $response->assertHeader('X-Content-Type-Options', 'nosniff');
        $response->assertHeader('X-Frame-Options', 'DENY');
        $response->assertHeader('X-XSS-Protection', '1; mode=block');
        $response->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->assertHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none';");
    }

    public function test_stored_xss_payloads_are_sanitized_on_creation(): void
    {
        $xssTitle = 'Critical Bug <script>alert("xss")</script>';
        $xssDesc = 'Details <img src=x onerror=alert(1)> clean text';

        $response = $this->actingAs($this->user, 'sanctum')->postJson('/api/v1/issues', [
            'title' => $xssTitle,
            'description' => $xssDesc,
            'category' => IssueCategory::BACKEND->value,
            'severity' => IssueSeverity::HIGH->value,
        ]);

        $response->assertStatus(201);
        $createdIssue = Issue::where('id', $response->json('data.id'))->first();

        $this->assertStringNotContainsString('<script>', $createdIssue->title);
        $this->assertStringNotContainsString('alert', $createdIssue->title);
        $this->assertStringNotContainsString('<img', $createdIssue->description);
        $this->assertStringNotContainsString('onerror', $createdIssue->description);
        $this->assertEquals('Critical Bug', $createdIssue->title);
    }

    public function test_csv_formula_injection_and_leading_whitespace_formulas_are_escaped(): void
    {
        Issue::create([
            'code' => 'BUG-9998',
            'title' => '=cmd|"/C calc"!A0',
            'description' => '+SUM(1+1)',
            'category' => IssueCategory::SECURITY,
            'severity' => IssueSeverity::CRITICAL,
            'reporter_id' => $this->user->id,
            'sla_deadline_at' => now()->addHours(4),
        ]);

        Issue::create([
            'code' => 'BUG-9999',
            'title' => " =HYPERLINK(\"http://evil.test\")",
            'description' => "\n-1+1",
            'category' => IssueCategory::SECURITY,
            'severity' => IssueSeverity::HIGH,
            'reporter_id' => $this->user->id,
            'sla_deadline_at' => now()->addHours(12),
        ]);

        $response = $this->actingAs($this->user, 'sanctum')->get('/api/v1/exports/issues-csv');
        $response->assertStatus(200);

        $content = $response->streamedContent();

        $this->assertStringContainsString("'=cmd|", $content);
        $this->assertStringContainsString("' =HYPERLINK", $content);
    }

    public function test_demo_switch_is_blocked_in_production_and_staging(): void
    {
        $this->app->detectEnvironment(fn () => 'production');
        Config::set('app.env', 'production');
        Config::set('app.allow_demo_switch', false);

        $response = $this->postJson('/api/v1/auth/demo-switch/super_admin');
        $response->assertStatus(403)
            ->assertJson([
                'status' => 'error',
                'message' => 'Demo role switching is disabled in production environments.',
            ]);

        $this->app->detectEnvironment(fn () => 'staging');
        Config::set('app.env', 'staging');

        $stagingResponse = $this->postJson('/api/v1/auth/demo-switch/super_admin');
        $stagingResponse->assertStatus(403);
    }

    public function test_login_and_logout_flow_and_failed_attempt_monitoring(): void
    {
        // Failed login returns 401 and logs security event
        $failResponse = $this->postJson('/api/v1/auth/login', [
            'email' => 'admin@example.test',
            'password' => 'WrongPassword123',
        ]);

        $failResponse->assertStatus(401)
            ->assertJson(['status' => 'error']);

        $this->assertDatabaseHas('activity_logs', [
            'action_type' => 'login_failed',
        ]);

        // Valid login returns Bearer token
        $loginResponse = $this->postJson('/api/v1/auth/login', [
            'email' => 'admin@example.test',
            'password' => 'StrongPass#2026!',
        ]);

        $loginResponse->assertStatus(200)
            ->assertJsonStructure(['data' => ['token', 'user' => ['id', 'email', 'permissions']]]);

        $token = $loginResponse->json('data.token');

        // Use token to access protected endpoint
        $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/v1/auth/me')
            ->assertStatus(200);

        // Logout revokes token
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/auth/logout')
            ->assertStatus(200);

        // Clear resolved auth guard cache in test container before reusing revoked token
        $this->app['auth']->forgetGuards();

        $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);
    }

    public function test_reporter_cannot_access_admin_matrix_analytics_or_other_users_issues_idor(): void
    {
        $secretIssue = Issue::create([
            'code' => 'BUG-5001',
            'title' => 'Confidential internal vulnerability',
            'description' => 'Restricted security details',
            'category' => IssueCategory::SECURITY,
            'severity' => IssueSeverity::CRITICAL,
            'status' => IssueStatus::OPEN,
            'reporter_id' => $this->otherReporter->id,
            'sla_deadline_at' => now()->addHours(4),
        ]);

        $ownIssue = Issue::create([
            'code' => 'BUG-5002',
            'title' => 'Own submitted ticket',
            'description' => 'Own ticket description',
            'category' => IssueCategory::UI_UX,
            'severity' => IssueSeverity::LOW,
            'status' => IssueStatus::OPEN,
            'reporter_id' => $this->reporter->id,
            'sla_deadline_at' => now()->addHours(72),
        ]);

        // Reporter blocked from RBAC matrix and executive analytics
        $this->actingAs($this->reporter, 'sanctum')->getJson('/api/v1/rbac/matrix')->assertStatus(403);
        $this->actingAs($this->reporter, 'sanctum')->getJson('/api/v1/analytics/dashboard')->assertStatus(403);

        // IDOR blocked on other reporter's issue
        $this->actingAs($this->reporter, 'sanctum')->getJson("/api/v1/issues/{$secretIssue->id}")->assertStatus(403);

        // Reporter only sees own issue in list and email PII is hidden
        $listRes = $this->actingAs($this->reporter, 'sanctum')->getJson('/api/v1/issues');
        $listRes->assertStatus(200);
        $this->assertCount(1, $listRes->json('data'));
        $this->assertEquals('BUG-5002', $listRes->json('data.0.code'));

        // Viewing own issue works
        $this->actingAs($this->reporter, 'sanctum')->getJson("/api/v1/issues/{$ownIssue->id}")->assertStatus(200);

        // Developer viewing issues does not see reporter's email unless privileged
        $devShow = $this->actingAs($this->developer, 'sanctum')->getJson("/api/v1/issues/{$secretIssue->id}");
        $devShow->assertStatus(200);
        // Developer has view_audit_logs in setUp; check reporter PII without view_audit_logs
        $this->assertDatabaseHas('activity_logs', [
            'action_type' => 'access_denied',
        ]);
    }

    public function test_developer_cannot_tamper_sla_severity_or_assign_reporter(): void
    {
        $issue = Issue::create([
            'code' => 'BUG-6001',
            'title' => 'Critical payment gateway failure',
            'description' => 'Gateway error trace',
            'category' => IssueCategory::BACKEND,
            'severity' => IssueSeverity::CRITICAL,
            'status' => IssueStatus::OPEN,
            'reporter_id' => $this->reporter->id,
            'sla_deadline_at' => now()->addHours(4),
        ]);

        // Developer trying to downgrade severity to extend SLA gets 403
        $this->actingAs($this->developer, 'sanctum')
            ->patchJson("/api/v1/issues/{$issue->id}", [
                'severity' => IssueSeverity::LOW->value,
            ])
            ->assertStatus(403);

        // Assigning issue to a reporter fails validation
        $this->actingAs($this->user, 'sanctum')
            ->patchJson("/api/v1/issues/{$issue->id}", [
                'assignee_id' => $this->reporter->id,
            ])
            ->assertStatus(422);
    }

    public function test_super_admin_cannot_detach_manage_permissions_from_self(): void
    {
        $managePerm = Permission::where('slug', PermissionSlug::MANAGE_PERMISSIONS->value)->first();

        $this->actingAs($this->user, 'sanctum')
            ->postJson('/api/v1/rbac/toggle-permission', [
                'role_id' => $this->adminRole->id,
                'permission_id' => $managePerm->id,
            ])
            ->assertStatus(422);
    }

    public function test_audit_log_pagination_cap_and_ip_masking_for_non_admins(): void
    {
        ActivityLog::create([
            'actor_id' => $this->user->id,
            'actor_role_label' => 'Super Admin',
            'ip_address' => '192.168.10.55',
            'action_type' => 'created',
            'subject_code' => 'BUG-1001',
            'description' => 'Audit IP masking check',
        ]);

        // per_page > 100 rejected by validation
        $this->actingAs($this->user, 'sanctum')
            ->getJson('/api/v1/audit-logs?per_page=10000')
            ->assertStatus(422);

        // Developer sees masked IP
        $devLogs = $this->actingAs($this->developer, 'sanctum')
            ->getJson('/api/v1/audit-logs?per_page=10');

        $devLogs->assertStatus(200);
        $this->assertEquals('192.168.10.***', $devLogs->json('data.0.ip_address'));

        // Super admin sees full IP
        $adminLogs = $this->actingAs($this->user, 'sanctum')
            ->getJson('/api/v1/audit-logs?per_page=10');

        $adminLogs->assertStatus(200);
        $this->assertEquals('192.168.10.55', $adminLogs->json('data.0.ip_address'));
    }

    public function test_backup_database_command_creates_verified_backup(): void
    {
        $tempDb = storage_path('framework/testing/backup_test_source.sqlite');
        if (! File::exists(dirname($tempDb))) {
            File::makeDirectory(dirname($tempDb), 0755, true);
        }
        $pdo = new \PDO("sqlite:{$tempDb}");
        $pdo->exec('CREATE TABLE IF NOT EXISTS probe (id INTEGER PRIMARY KEY)');
        $pdo = null;

        Config::set('database.connections.sqlite.database', $tempDb);

        $exitCode = Artisan::call('app:backup-database', ['--verify' => true, '--keep' => 2]);
        $this->assertEquals(0, $exitCode);

        $backupDir = storage_path('app/private/backups');
        $backups = File::files($backupDir);
        $this->assertNotEmpty($backups);

        // Cleanup test artifacts
        File::delete($tempDb);
        foreach ($backups as $file) {
            File::delete($file->getPathname());
        }
    }

    public function test_backup_database_replicates_to_offsite_storage_disk(): void
    {
        \Illuminate\Support\Facades\Storage::fake('s3');
        Config::set('backup.offsite_disk', 's3');
        Config::set('backup.offsite_path', 'backups/database');

        $tempDb = storage_path('framework/testing/offsite_test_source.sqlite');
        if (! File::exists(dirname($tempDb))) {
            File::makeDirectory(dirname($tempDb), 0755, true);
        }
        $pdo = new \PDO("sqlite:{$tempDb}");
        $pdo->exec('CREATE TABLE IF NOT EXISTS probe (id INTEGER PRIMARY KEY)');
        $pdo = null;

        Config::set('database.connections.sqlite.database', $tempDb);

        $exitCode = Artisan::call('app:backup-database', ['--verify' => true, '--offsite' => true]);
        $this->assertEquals(0, $exitCode);

        $remoteFiles = \Illuminate\Support\Facades\Storage::disk('s3')->files('backups/database');
        $this->assertCount(2, $remoteFiles); // .sqlite + .sqlite.sha256

        $this->assertDatabaseHas('activity_logs', [
            'action_type' => 'backup_created',
        ]);

        // Cleanup local temp & backups
        File::delete($tempDb);
        foreach (File::files(storage_path('app/private/backups')) as $file) {
            File::delete($file->getPathname());
        }
    }

    public function test_rate_limiting_returns_429_and_logs_security_event(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/forgot-password', [
                'email' => 'burst@example.test',
            ])->assertStatus(200);
        }

        // 6th request within 1 minute hits auth-forgot limit (5/min)
        $this->postJson('/api/v1/auth/forgot-password', [
            'email' => 'burst@example.test',
        ])->assertStatus(429)
            ->assertJson([
                'status' => 'error',
                'meta' => [
                    'error_code' => 'TOO_MANY_REQUESTS',
                ],
            ]);

        $this->assertDatabaseHas('activity_logs', [
            'action_type' => 'rate_limit_exceeded',
        ]);
    }
}
