<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\PermissionSlug;
use App\Enums\RoleSlug;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RbacTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Seed base roles and permissions
        $superAdminRole = Role::create([
            'name' => 'Super Admin',
            'slug' => RoleSlug::SUPER_ADMIN->value,
            'description' => 'Unrestricted platform access',
        ]);

        $developerRole = Role::create([
            'name' => 'Senior Developer',
            'slug' => RoleSlug::DEVELOPER->value,
            'description' => 'Manage issues and workflow status',
        ]);

        $reporterRole = Role::create([
            'name' => 'Reporter',
            'slug' => RoleSlug::REPORTER->value,
            'description' => 'Submit bug reports',
        ]);

        $managePerm = Permission::create([
            'name' => 'Manage RBAC Matrix',
            'slug' => PermissionSlug::MANAGE_PERMISSIONS->value,
            'description' => 'Modify role permission assignments',
        ]);

        $createIssuePerm = Permission::create([
            'name' => 'Create Issues',
            'slug' => PermissionSlug::CREATE_ISSUE->value,
            'description' => 'Submit new bug reports',
        ]);

        $superAdminRole->permissions()->attach([$managePerm->id, $createIssuePerm->id]);
        $developerRole->permissions()->attach([$createIssuePerm->id]);
    }

    public function test_demo_switch_returns_token_and_user_profile(): void
    {
        $response = $this->postJson('/api/v1/auth/demo-switch/super_admin');

        $response->assertStatus(200)
            ->assertJson([
                'status' => 'success',
            ])
            ->assertJsonStructure([
                'status',
                'message',
                'data' => [
                    'token',
                    'token_type',
                    'user' => [
                        'id',
                        'name',
                        'email',
                        'role' => [
                            'slug',
                        ],
                        'permissions',
                    ],
                ],
            ]);

        $this->assertEquals('super_admin', $response->json('data.user.role.slug'));
        $this->assertContains('manage_permissions', $response->json('data.user.permissions'));
    }

    public function test_rbac_matrix_returns_roles_and_permissions(): void
    {
        $user = User::factory()->create([
            'role_id' => Role::where('slug', 'super_admin')->first()->id,
        ]);

        $response = $this->actingAs($user, 'sanctum')->getJson('/api/v1/rbac/matrix');

        $response->assertStatus(200)
            ->assertJson([
                'status' => 'success',
            ])
            ->assertJsonStructure([
                'data' => [
                    'roles',
                    'permissions',
                    'matrix',
                ],
            ]);
    }

    public function test_unauthorized_user_cannot_toggle_permission(): void
    {
        $reporterUser = User::factory()->create([
            'role_id' => Role::where('slug', 'reporter')->first()->id,
        ]);

        $devRole = Role::where('slug', 'developer')->first();
        $perm = Permission::where('slug', 'manage_permissions')->first();

        $response = $this->actingAs($reporterUser, 'sanctum')->postJson('/api/v1/rbac/toggle-permission', [
            'role_id' => $devRole->id,
            'permission_id' => $perm->id,
        ]);

        $response->assertStatus(403)
            ->assertJson([
                'status' => 'error',
            ]);
    }

    public function test_super_admin_can_toggle_permission_dynamically(): void
    {
        $adminUser = User::factory()->create([
            'role_id' => Role::where('slug', 'super_admin')->first()->id,
        ]);

        $reporterRole = Role::where('slug', 'reporter')->first();
        $createPerm = Permission::where('slug', 'create_issue')->first();

        $this->assertFalse($reporterRole->hasPermission('create_issue'));

        // Toggle attach
        $response = $this->actingAs($adminUser, 'sanctum')->postJson('/api/v1/rbac/toggle-permission', [
            'role_id' => $reporterRole->id,
            'permission_id' => $createPerm->id,
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'status' => 'success',
                'data' => [
                    'is_attached' => true,
                ],
            ]);

        $this->assertTrue($reporterRole->fresh()->hasPermission('create_issue'));

        // Toggle detach
        $response2 = $this->actingAs($adminUser, 'sanctum')->postJson('/api/v1/rbac/toggle-permission', [
            'role_id' => $reporterRole->id,
            'permission_id' => $createPerm->id,
        ]);

        $response2->assertStatus(200)
            ->assertJson([
                'status' => 'success',
                'data' => [
                    'is_attached' => false,
                ],
            ]);

        $this->assertFalse($reporterRole->fresh()->hasPermission('create_issue'));
    }
}
