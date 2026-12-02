<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\IssueCategory;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Enums\PermissionSlug;
use App\Enums\RoleSlug;
use App\Models\Issue;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class IssueTest extends TestCase
{
    use RefreshDatabase;

    protected Role $adminRole;
    protected Role $devRole;
    protected Role $reporterRole;

    protected User $adminUser;
    protected User $devUser;
    protected User $reporterUser;

    protected function setUp(): void
    {
        parent::setUp();

        $this->adminRole = Role::create([
            'name' => 'Super Admin',
            'slug' => RoleSlug::SUPER_ADMIN->value,
        ]);

        $this->devRole = Role::create([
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
            'name' => 'Update Issues',
            'slug' => PermissionSlug::UPDATE_ISSUE_STATUS->value,
        ]);

        $deletePerm = Permission::create([
            'name' => 'Delete Issues',
            'slug' => PermissionSlug::DELETE_ISSUE->value,
        ]);

        $this->adminRole->permissions()->attach([$createPerm->id, $updatePerm->id, $deletePerm->id]);
        $this->devRole->permissions()->attach([$createPerm->id, $updatePerm->id]);
        $this->reporterRole->permissions()->attach([$createPerm->id]);

        $this->adminUser = User::factory()->create(['role_id' => $this->adminRole->id]);
        $this->devUser = User::factory()->create(['role_id' => $this->devRole->id]);
        $this->reporterUser = User::factory()->create(['role_id' => $this->reporterRole->id]);
    }

    public function test_issue_creation_auto_generates_code_and_calculates_sla(): void
    {
        $payload = [
            'title' => 'Token synchronization failure with Redis cache',
            'description' => 'Concurrent sessions invalidate refresh state during cluster failover.',
            'category' => IssueCategory::BACKEND->value,
            'severity' => IssueSeverity::CRITICAL->value,
        ];

        $now = Carbon::create(2026, 11, 2, 10, 0, 0);
        Carbon::setTestNow($now);

        $response = $this->actingAs($this->devUser, 'sanctum')->postJson('/api/v1/issues', $payload);

        $response->assertStatus(201)
            ->assertJson([
                'status' => 'success',
                'data' => [
                    'code' => 'BUG-1001',
                    'title' => $payload['title'],
                    'severity' => [
                        'value' => 'critical',
                        'sla_hours' => 4,
                    ],
                    'status' => [
                        'value' => 'open',
                    ],
                ],
            ]);

        // SLA deadline must be exactly +4 hours for critical
        $this->assertEquals(
            $now->copy()->addHours(4)->toIso8601String(),
            $response->json('data.sla_deadline_at')
        );

        Carbon::setTestNow(); // reset
    }

    public function test_updating_status_to_resolved_stamps_resolved_at(): void
    {
        $issue = Issue::create([
            'code' => 'BUG-1001',
            'title' => 'Contrast issue in dark mode table header',
            'description' => 'Table column headers lack accessible contrast.',
            'category' => IssueCategory::FRONTEND,
            'severity' => IssueSeverity::MEDIUM,
            'status' => IssueStatus::OPEN,
            'reporter_id' => $this->reporterUser->id,
            'sla_deadline_at' => Carbon::now()->addHours(24),
        ]);

        $now = Carbon::create(2026, 11, 2, 15, 30, 0);
        Carbon::setTestNow($now);

        $response = $this->actingAs($this->devUser, 'sanctum')->patchJson("/api/v1/issues/{$issue->id}", [
            'status' => IssueStatus::RESOLVED->value,
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'status' => 'success',
                'data' => [
                    'status' => [
                        'value' => 'resolved',
                    ],
                ],
            ]);

        $this->assertNotNull($response->json('data.resolved_at'));
        $this->assertEquals($now->toIso8601String(), $response->json('data.resolved_at'));

        // Reverting to in_progress clears resolved_at
        $response2 = $this->actingAs($this->devUser, 'sanctum')->patchJson("/api/v1/issues/{$issue->id}", [
            'status' => IssueStatus::IN_PROGRESS->value,
        ]);

        $response2->assertStatus(200);
        $this->assertNull($response2->json('data.resolved_at'));

        Carbon::setTestNow();
    }

    public function test_deleting_issue_requires_delete_issue_permission(): void
    {
        $issue = Issue::create([
            'code' => 'BUG-1002',
            'title' => 'Sample issue for delete test',
            'description' => 'Issue description',
            'category' => IssueCategory::UI_UX,
            'severity' => IssueSeverity::LOW,
            'status' => IssueStatus::OPEN,
            'reporter_id' => $this->reporterUser->id,
            'sla_deadline_at' => Carbon::now()->addHours(72),
        ]);

        // Developer cannot delete (403 Forbidden)
        $response = $this->actingAs($this->devUser, 'sanctum')->deleteJson("/api/v1/issues/{$issue->id}");
        $response->assertStatus(403)
            ->assertJson([
                'status' => 'error',
            ]);

        $this->assertDatabaseHas('issues', ['id' => $issue->id]);

        // Super Admin can delete
        $response2 = $this->actingAs($this->adminUser, 'sanctum')->deleteJson("/api/v1/issues/{$issue->id}");
        $response2->assertStatus(200)
            ->assertJson([
                'status' => 'success',
            ]);

        $this->assertDatabaseMissing('issues', ['id' => $issue->id]);
    }

    public function test_kanban_view_groups_issues_by_status(): void
    {
        Issue::create([
            'code' => 'BUG-1001',
            'title' => 'Sample Issue 1',
            'description' => 'Description 1',
            'category' => IssueCategory::SECURITY,
            'severity' => IssueSeverity::HIGH,
            'status' => IssueStatus::OPEN,
            'reporter_id' => $this->reporterUser->id,
            'sla_deadline_at' => Carbon::now()->addHours(12),
        ]);

        Issue::create([
            'code' => 'BUG-1002',
            'title' => 'Sample Issue 2',
            'description' => 'Description 2',
            'category' => IssueCategory::BACKEND,
            'severity' => IssueSeverity::MEDIUM,
            'status' => IssueStatus::IN_PROGRESS,
            'reporter_id' => $this->reporterUser->id,
            'sla_deadline_at' => Carbon::now()->addHours(24),
        ]);

        $response = $this->actingAs($this->devUser, 'sanctum')->getJson('/api/v1/issues?view=kanban');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'status',
                'data' => [
                    'open',
                    'in_progress',
                    'qa_review',
                    'resolved',
                ],
                'meta' => [
                    'total',
                    'columns' => [
                        'open',
                        'in_progress',
                        'qa_review',
                        'resolved',
                    ],
                ],
            ]);

        $this->assertCount(1, $response->json('data.open'));
        $this->assertCount(1, $response->json('data.in_progress'));
    }
}
