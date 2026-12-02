<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\IssueCategory;
use App\Enums\IssueSeverity;
use App\Enums\PermissionSlug;
use App\Enums\RoleSlug;
use App\Models\Issue;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Tests\TestCase;

class FrontendIntegrationContractTest extends TestCase
{
    use RefreshDatabase;

    protected Role $adminRole;
    protected Role $devRole;
    protected Role $reporterRole;
    protected User $admin;
    protected User $developer;
    protected User $reporter;

    protected function setUp(): void
    {
        parent::setUp();

        $this->adminRole = Role::create(['name' => 'Super Admin', 'slug' => RoleSlug::SUPER_ADMIN->value]);
        $this->devRole = Role::create(['name' => 'Senior Developer', 'slug' => RoleSlug::DEVELOPER->value]);
        $this->reporterRole = Role::create(['name' => 'Reporter', 'slug' => RoleSlug::REPORTER->value]);

        $perms = [];
        foreach (PermissionSlug::cases() as $perm) {
            $perms[$perm->value] = Permission::create(['name' => $perm->label(), 'slug' => $perm->value]);
        }

        $this->adminRole->permissions()->attach(array_map(fn ($p) => $p->id, $perms));
        $this->devRole->permissions()->attach([
            $perms[PermissionSlug::CREATE_ISSUE->value]->id,
            $perms[PermissionSlug::UPDATE_ISSUE_STATUS->value]->id,
            $perms[PermissionSlug::EXPORT_REPORTS->value]->id,
            $perms[PermissionSlug::VIEW_AUDIT_LOGS->value]->id,
        ]);
        $this->reporterRole->permissions()->attach([
            $perms[PermissionSlug::CREATE_ISSUE->value]->id,
        ]);

        $this->admin = User::factory()->create(['role_id' => $this->adminRole->id]);
        $this->developer = User::factory()->create(['role_id' => $this->devRole->id]);
        $this->reporter = User::factory()->create(['role_id' => $this->reporterRole->id]);
    }

    public function test_auth_mode_reports_demo_switch_disabled_in_production(): void
    {
        $this->getJson('/api/v1/auth/mode')
            ->assertStatus(200)
            ->assertJson(['status' => 'success', 'data' => ['demo_switch_enabled' => true]]);

        $this->app->detectEnvironment(fn () => 'production');
        Config::set('app.env', 'production');
        Config::set('app.allow_demo_switch', false);

        $this->getJson('/api/v1/auth/mode')
            ->assertStatus(200)
            ->assertJson(['status' => 'success', 'data' => ['demo_switch_enabled' => false]]);
    }

    public function test_assignees_endpoint_excludes_reporters_and_hides_emails(): void
    {
        $this->getJson('/api/v1/users/assignees')->assertStatus(401);

        $response = $this->actingAs($this->reporter, 'sanctum')->getJson('/api/v1/users/assignees');
        $response->assertStatus(200);

        $items = $response->json('data');
        $this->assertCount(2, $items);

        $ids = array_column($items, 'id');
        $this->assertNotContains($this->reporter->id, $ids);
        $this->assertArrayNotHasKey('email', $items[0]);
    }

    public function test_assignees_endpoint_blocks_user_without_issue_permissions(): void
    {
        $guestRole = Role::create(['name' => 'No Permissions', 'slug' => 'restricted_guest']);
        $guest = User::factory()->create(['role_id' => $guestRole->id]);

        $this->actingAs($guest, 'sanctum')
            ->getJson('/api/v1/users/assignees')
            ->assertStatus(403);
    }

    public function test_affected_service_and_technical_root_cause_are_sanitized_and_authorized(): void
    {
        $createRes = $this->actingAs($this->admin, 'sanctum')->postJson('/api/v1/issues', [
            'title' => 'Service integration issue test',
            'description' => 'Detailed error description for integration check',
            'affected_service' => 'Auth-Service <script>alert(1)</script>',
            'technical_root_cause' => 'Initial trace <img src=x onerror=alert(2)> check',
            'category' => IssueCategory::SECURITY->value,
            'severity' => IssueSeverity::HIGH->value,
        ]);

        $createRes->assertStatus(201);
        $issueId = $createRes->json('data.id');
        $this->assertEquals('Auth-Service', $createRes->json('data.affected_service'));
        $this->assertEquals('Initial trace  check', $createRes->json('data.technical_root_cause'));

        // Developer can update technical_root_cause (part of engineering triage)
        $this->actingAs($this->developer, 'sanctum')
            ->patchJson("/api/v1/issues/{$issueId}", [
                'technical_root_cause' => 'Redis connection pool exhausted',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.technical_root_cause', 'Redis connection pool exhausted');

        // Developer cannot tamper affected_service metadata
        $this->actingAs($this->developer, 'sanctum')
            ->patchJson("/api/v1/issues/{$issueId}", [
                'affected_service' => 'Tampered-Service',
            ])
            ->assertStatus(403);
    }
}
