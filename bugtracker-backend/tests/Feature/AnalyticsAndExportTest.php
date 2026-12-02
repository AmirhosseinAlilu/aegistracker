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
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AnalyticsAndExportTest extends TestCase
{
    use RefreshDatabase;

    protected Role $adminRole;
    protected Role $reporterRole;
    protected User $adminUser;
    protected User $reporterUser;

    protected function setUp(): void
    {
        parent::setUp();

        $this->adminRole = Role::create([
            'name' => 'Super Admin',
            'slug' => RoleSlug::SUPER_ADMIN->value,
        ]);

        $this->reporterRole = Role::create([
            'name' => 'Reporter',
            'slug' => RoleSlug::REPORTER->value,
        ]);

        $exportPerm = Permission::create([
            'name' => 'Export Reports & Analytics',
            'slug' => PermissionSlug::EXPORT_REPORTS->value,
        ]);

        $this->adminRole->permissions()->attach([$exportPerm->id]);

        $this->adminUser = User::factory()->create(['role_id' => $this->adminRole->id]);
        $this->reporterUser = User::factory()->create(['role_id' => $this->reporterRole->id]);

        // Seed sample issues
        Issue::create([
            'code' => 'BUG-1001',
            'title' => 'Sample Bug 1',
            'description' => 'Sample issue description 1',
            'category' => IssueCategory::BACKEND,
            'severity' => IssueSeverity::HIGH,
            'status' => IssueStatus::RESOLVED,
            'reporter_id' => $this->adminUser->id,
            'sla_deadline_at' => Carbon::now()->addHours(12),
            'resolved_at' => Carbon::now()->addHours(6),
        ]);

        Issue::create([
            'code' => 'BUG-1002',
            'title' => 'Sample Bug 2',
            'description' => 'Sample issue description 2',
            'category' => IssueCategory::SECURITY,
            'severity' => IssueSeverity::CRITICAL,
            'status' => IssueStatus::OPEN,
            'reporter_id' => $this->adminUser->id,
            'sla_deadline_at' => Carbon::now()->addHours(4),
        ]);
    }

    public function test_analytics_dashboard_returns_metrics(): void
    {
        $response = $this->actingAs($this->adminUser, 'sanctum')->getJson('/api/v1/analytics/dashboard');

        $response->assertStatus(200)
            ->assertJson([
                'status' => 'success',
            ])
            ->assertJsonStructure([
                'data' => [
                    'summary' => [
                        'total_issues',
                        'active_issues',
                        'resolved_issues',
                        'resolution_rate',
                        'average_mttr_hours',
                        'sla_compliance_rate',
                    ],
                    'trend_6_months',
                    'breakdown_by_severity',
                    'breakdown_by_category',
                ],
            ]);

        $this->assertEquals(2, $response->json('data.summary.total_issues'));
        $this->assertEquals(1, $response->json('data.summary.active_issues'));
        $this->assertEquals(1, $response->json('data.summary.resolved_issues'));
        $this->assertEquals(50.0, $response->json('data.summary.resolution_rate'));
    }

    public function test_export_csv_requires_permission(): void
    {
        // Reporter user lacks export_reports permission -> 403 Forbidden
        $response = $this->actingAs($this->reporterUser, 'sanctum')->get('/api/v1/exports/issues-csv');
        $response->assertStatus(403);
    }

    public function test_export_csv_contains_utf8_bom_and_headers(): void
    {
        $response = $this->actingAs($this->adminUser, 'sanctum')->get('/api/v1/exports/issues-csv');

        $response->assertStatus(200);
        $response->assertHeader('Content-Type', 'text/csv; charset=UTF-8');

        $content = $response->streamedContent();

        // Must start with UTF-8 BOM: 0xEF, 0xBB, 0xBF
        $bom = substr($content, 0, 3);
        $this->assertSame("\xEF\xBB\xBF", $bom, 'CSV must start with UTF-8 BOM for Microsoft Excel compatibility.');

        // Must contain standard English CSV headers and seeded data
        $this->assertStringContainsString('Issue Code', $content);
        $this->assertStringContainsString('BUG-1001', $content);
        $this->assertStringContainsString('BUG-1002', $content);

        // Activity log entry created
        $this->assertDatabaseHas('activity_logs', [
            'action_type' => 'exported',
        ]);
    }
}
