<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\IssueCategory;
use App\Enums\IssueSeverity;
use App\Enums\PermissionSlug;
use App\Enums\RoleSlug;
use App\Models\ActivityLog;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class SpaCookieSessionTest extends TestCase
{
    use RefreshDatabase;

    protected Role $adminRole;
    protected User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->adminRole = Role::create([
            'name' => RoleSlug::SUPER_ADMIN->label(),
            'slug' => RoleSlug::SUPER_ADMIN->value,
        ]);

        $perms = [];
        foreach (PermissionSlug::cases() as $perm) {
            $perms[$perm->value] = Permission::create([
                'name' => $perm->label(),
                'slug' => $perm->value,
            ]);
        }

        $this->adminRole->permissions()->attach(array_map(fn ($p) => $p->id, $perms));

        $this->admin = User::factory()->create([
            'name' => 'Alex Mercer',
            'email' => 'alex@enterprise.test',
            'password' => Hash::make('StrongPass#2026!'),
            'role_id' => $this->adminRole->id,
        ]);
    }

    public function test_unauthenticated_auth_mode_returns_200_without_security_alert_noise(): void
    {
        $response = $this->withHeader('Referer', 'http://localhost:3000')
            ->getJson('/api/v1/auth/mode');

        $response->assertStatus(200)
            ->assertJson([
                'status' => 'success',
                'data' => [
                    'authenticated' => false,
                    'user' => null,
                ],
            ]);

        $this->assertEquals(0, ActivityLog::where('action_type', 'unauthenticated_access')->count());
    }

    public function test_stateful_spa_login_sets_httponly_session_cookie_and_persists_across_refresh(): void
    {
        $this->assertTrue((bool) config('session.http_only'));
        $this->assertEquals('lax', config('session.same_site'));
        $this->assertSame(ValidateCsrfToken::class, config('sanctum.middleware.validate_csrf_token'));

        // 1. Obtain CSRF cookie from Sanctum endpoint
        $csrfRes = $this->withHeader('Referer', 'http://localhost:3000')
            ->get('/sanctum/csrf-cookie');

        $csrfRes->assertStatus(204);
        $csrfRes->assertCookie('XSRF-TOKEN');

        $xsrfCookie = $csrfRes->getCookie('XSRF-TOKEN', false);
        $this->assertNotNull($xsrfCookie);

        // 2. Stateful login authenticates via HttpOnly session cookie without exposing raw Bearer token
        $loginRes = $this->withHeader('Referer', 'http://localhost:3000')
            ->withHeader('X-XSRF-TOKEN', $xsrfCookie->getValue())
            ->postJson('/api/v1/auth/login', [
                'email' => 'alex@enterprise.test',
                'password' => 'StrongPass#2026!',
            ]);

        $loginRes->assertStatus(200)
            ->assertJsonPath('data.auth_mode', 'cookie')
            ->assertJsonPath('data.user.email', 'alex@enterprise.test');

        $this->assertArrayNotHasKey('token', $loginRes->json('data'));

        // Verify session cookie has HttpOnly flag enabled
        $sessionCookie = $loginRes->getCookie((string) config('session.cookie'), false);
        $this->assertNotNull($sessionCookie);
        $this->assertTrue($sessionCookie->isHttpOnly());

        // 3. Refresh simulation: /auth/mode restores user identity seamlessly via encrypted cookie
        $refreshRes = $this->withHeader('Referer', 'http://localhost:3000')
            ->getJson('/api/v1/auth/mode');

        $refreshRes->assertStatus(200)
            ->assertJsonPath('data.authenticated', true)
            ->assertJsonPath('data.user.email', 'alex@enterprise.test');

        // 4. Authenticated state-changing request via session cookie works cleanly
        $freshXsrf = $refreshRes->getCookie('XSRF-TOKEN', false)?->getValue() ?? $xsrfCookie->getValue();

        $createRes = $this->withHeader('Referer', 'http://localhost:3000')
            ->withHeader('X-XSRF-TOKEN', $freshXsrf)
            ->postJson('/api/v1/issues', [
                'title' => 'Stateful SPA cookie verification issue',
                'description' => 'Created through Sanctum HttpOnly session cookie with CSRF token.',
                'category' => IssueCategory::SECURITY->value,
                'severity' => IssueSeverity::HIGH->value,
            ]);

        $createRes->assertStatus(201)
            ->assertJsonPath('data.code', 'BUG-1001');

        // 5. Logout invalidates stateful web session
        $logoutXsrf = $createRes->getCookie('XSRF-TOKEN', false)?->getValue() ?? $freshXsrf;
        $logoutRes = $this->withHeader('Referer', 'http://localhost:3000')
            ->withHeader('X-XSRF-TOKEN', $logoutXsrf)
            ->postJson('/api/v1/auth/logout');

        $logoutRes->assertStatus(200);

        $this->app['auth']->forgetGuards();

        $postLogoutMode = $this->withHeader('Referer', 'http://localhost:3000')
            ->getJson('/api/v1/auth/mode');

        $postLogoutMode->assertStatus(200)
            ->assertJsonPath('data.authenticated', false)
            ->assertJsonPath('data.user', null);

        $this->withHeader('Referer', 'http://localhost:3000')
            ->getJson('/api/v1/issues')
            ->assertStatus(401);
    }
}
