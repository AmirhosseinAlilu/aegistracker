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

class AuditLogTest extends TestCase
{
    use RefreshDatabase;

    protected Role $adminRole;
    protected Role $devRole;
    protected User $adminUser;
    protected User $devUser;

    protected function setUp(): void
    {
        parent::setUp();

        $this->adminRole = Role::create([
            'name' => 'Super Admin',
            'slug' => RoleSlug::SUPER_ADMIN->value,
        ]);

        $this->devRole = Role::create([
            'name' => 'Developer',
            'slug' => RoleSlug::DEVELOPER->value,
        ]);

        $createPerm = Permission::create([
            'name' => 'Create Issues',
            'slug' => PermissionSlug::CREATE_ISSUE->value,
        ]);

        $updatePerm = Permission::create([
            'name' => 'Update Status',
            'slug' => PermissionSlug::UPDATE_ISSUE_STATUS->value,
        ]);

        $auditPerm = Permission::create([
            'name' => 'View Audit Logs',
            'slug' => PermissionSlug::VIEW_AUDIT_LOGS->value,
        ]);

        $this->adminRole->permissions()->attach([$createPerm->id, $updatePerm->id, $auditPerm->id]);
        $this->devRole->permissions()->attach([$createPerm->id, $updatePerm->id]);

        $this->adminUser = User::factory()->create(['role_id' => $this->adminRole->id]);
        $this->devUser = User::factory()->create(['role_id' => $this->devRole->id]);
    }

    public function test_issue_lifecycle_automatically_creates_audit_logs_with_diff(): void
    {
        // 1. Issue creation triggers observer
        $issue = Issue::create([
            'code' => 'BUG-1001',
            'title' => 'Session token persistence bug',
            'description' => 'Detailed technical reproduction steps',
            'category' => IssueCategory::SECURITY,
            'severity' => IssueSeverity::HIGH,
            'status' => IssueStatus::OPEN,
            'reporter_id' => $this->adminUser->id,
            'sla_deadline_at' => Carbon::now()->addHours(12),
        ]);

        $this->assertDatabaseHas('activity_logs', [
            'action_type' => 'created',
            'subject_code' => 'BUG-1001',
        ]);

        $creationLog = ActivityLog::where('subject_code', 'BUG-1001')->first();
        $this->assertNotNull($creationLog->diff_json);
        $this->assertEquals('open', $creationLog->diff_json['new']['status']);

        // 2. Issue status update triggers observer
        $issue->update([
            'status' => IssueStatus::IN_PROGRESS,
        ]);

        $this->assertDatabaseHas('activity_logs', [
            'action_type' => 'status_updated',
            'subject_code' => 'BUG-1001',
        ]);

        $updateLog = ActivityLog::where('action_type', 'status_updated')->first();
        $this->assertEquals('open', $updateLog->diff_json['old']['status']);
        $this->assertEquals('in_progress', $updateLog->diff_json['new']['status']);

        // 3. Issue deletion triggers observer
        $issue->delete();

        $this->assertDatabaseHas('activity_logs', [
            'action_type' => 'deleted',
            'subject_code' => 'BUG-1001',
        ]);
    }

    public function test_audit_logs_access_control(): void
    {
        ActivityLog::create([
            'action_type' => 'created',
            'subject_code' => 'BUG-1001',
            'description' => 'Audit log entry test',
        ]);

        // Dev user lacks view_audit_logs permission -> 403
        $response = $this->actingAs($this->devUser, 'sanctum')->getJson('/api/v1/audit-logs');
        $response->assertStatus(403);

        // Admin user has view_audit_logs permission -> 200
        $response2 = $this->actingAs($this->adminUser, 'sanctum')->getJson('/api/v1/audit-logs');
        $response2->assertStatus(200)
            ->assertJson([
                'status' => 'success',
            ])
            ->assertJsonStructure([
                'data' => [
                    '*' => [
                        'id',
                        'action_type',
                        'subject_code',
                        'description',
                        'diff_json',
                    ],
                ],
                'meta' => [
                    'total',
                ],
            ]);
    }
}
