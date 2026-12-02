<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Enums\PermissionSlug;
use App\Enums\RoleSlug;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Notifications\ResetPasswordNotification;
use App\Services\TotpService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class AuthAndTwoFactorTest extends TestCase
{
    use RefreshDatabase;

    protected Role $reporterRole;
    protected Role $adminRole;

    protected function setUp(): void
    {
        parent::setUp();

        $this->reporterRole = Role::create([
            'name' => 'Reporter',
            'slug' => RoleSlug::REPORTER->value,
        ]);

        $this->adminRole = Role::create([
            'name' => 'Super Admin',
            'slug' => RoleSlug::SUPER_ADMIN->value,
        ]);

        $createPerm = Permission::create([
            'name' => 'Create Issues',
            'slug' => PermissionSlug::CREATE_ISSUE->value,
        ]);

        $this->reporterRole->permissions()->attach([$createPerm->id]);
    }

    public function test_register_always_assigns_reporter_role_and_ignores_client_role_id(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'New Test User',
            'email' => 'newuser@example.test',
            'password' => 'SecRet#Pass2026',
            'password_confirmation' => 'SecRet#Pass2026',
            'role_id' => $this->adminRole->id, // Privilege escalation attempt must be ignored
        ]);

        $response->assertStatus(201)
            ->assertJson([
                'status' => 'success',
                'data' => [
                    'user' => [
                        'email' => 'newuser@example.test',
                        'role' => [
                            'slug' => RoleSlug::REPORTER->value,
                        ],
                    ],
                ],
            ]);

        $created = User::where('email', 'newuser@example.test')->first();
        $this->assertEquals($this->reporterRole->id, $created->role_id);
        $this->assertDatabaseHas('activity_logs', [
            'action_type' => 'user_registered',
            'actor_id' => $created->id,
        ]);
    }

    public function test_forgot_and_reset_password_flow_revokes_existing_tokens(): void
    {
        Notification::fake();

        $user = User::factory()->create([
            'email' => 'reset@example.test',
            'password' => Hash::make('OldPass#2026!'),
            'role_id' => $this->reporterRole->id,
        ]);

        $oldToken = $user->createToken('old_session')->plainTextToken;

        // Anti-enumeration: unknown email also returns 200
        $this->postJson('/api/v1/auth/forgot-password', [
            'email' => 'nonexistent@example.test',
        ])->assertStatus(200);

        // Known email triggers notification
        $this->postJson('/api/v1/auth/forgot-password', [
            'email' => 'reset@example.test',
        ])->assertStatus(200);

        $capturedToken = null;
        Notification::assertSentTo(
            $user,
            ResetPasswordNotification::class,
            function (ResetPasswordNotification $notification) use (&$capturedToken): bool {
                $capturedToken = $notification->token;

                return true;
            }
        );

        $this->assertNotNull($capturedToken);

        // Reset password
        $this->postJson('/api/v1/auth/reset-password', [
            'token' => $capturedToken,
            'email' => 'reset@example.test',
            'password' => 'NewStrong#2026!',
            'password_confirmation' => 'NewStrong#2026!',
        ])->assertStatus(200);

        // Old token must be revoked
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$oldToken}")
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);

        // Login with new password works
        $this->postJson('/api/v1/auth/login', [
            'email' => 'reset@example.test',
            'password' => 'NewStrong#2026!',
        ])->assertStatus(200);
    }

    public function test_change_password_requires_current_password_and_invalidates_other_sessions(): void
    {
        $user = User::factory()->create([
            'email' => 'change@example.test',
            'password' => Hash::make('InitPass#2026!'),
            'role_id' => $this->reporterRole->id,
        ]);

        $otherToken = $user->createToken('other_device')->plainTextToken;
        $currentToken = $user->createToken('current_device')->plainTextToken;

        // Wrong current password rejected
        $this->withHeader('Authorization', "Bearer {$currentToken}")
            ->postJson('/api/v1/auth/change-password', [
                'current_password' => 'WrongPass!',
                'password' => 'UpdatedPass#2026!',
                'password_confirmation' => 'UpdatedPass#2026!',
            ])
            ->assertStatus(403);

        // Correct current password succeeds
        $this->withHeader('Authorization', "Bearer {$currentToken}")
            ->postJson('/api/v1/auth/change-password', [
                'current_password' => 'InitPass#2026!',
                'password' => 'UpdatedPass#2026!',
                'password_confirmation' => 'UpdatedPass#2026!',
            ])
            ->assertStatus(200);

        // Other token invalidated, current token remains active
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$otherToken}")
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$currentToken}")
            ->getJson('/api/v1/auth/me')
            ->assertStatus(200);
    }

    public function test_two_factor_enrollment_login_challenge_replay_protection_and_disable(): void
    {
        $user = User::factory()->create([
            'email' => '2fa@example.test',
            'password' => Hash::make('TwoFaPass#2026!'),
            'role_id' => $this->reporterRole->id,
        ]);

        $totp = app(TotpService::class);

        // 1. Enable 2FA
        $enableRes = $this->actingAs($user, 'sanctum')->postJson('/api/v1/auth/2fa/enable', [
            'current_password' => 'TwoFaPass#2026!',
        ]);

        $enableRes->assertStatus(200)
            ->assertJsonStructure(['data' => ['secret', 'otpauth_uri', 'recovery_codes']]);

        $secret = $enableRes->json('data.secret');
        $recoveryCodes = $enableRes->json('data.recovery_codes');
        $this->assertCount(8, $recoveryCodes);

        // Secret is stored encrypted at rest in raw DB
        $rawRow = \Illuminate\Support\Facades\DB::table('users')->where('id', $user->id)->first();
        $this->assertNotEquals($secret, $rawRow->two_factor_secret);

        // 2. Confirm 2FA using valid TOTP code
        $confirmSlice = (int) floor(time() / 30);
        $validCode = $totp->getCodeForSlice($secret, $confirmSlice);

        $this->actingAs($user, 'sanctum')->postJson('/api/v1/auth/2fa/confirm', [
            'code' => $validCode,
        ])->assertStatus(200);

        $this->assertTrue($user->fresh()->hasTwoFactorEnabled());

        // 3. Login now returns challenge_token instead of full Bearer token
        $loginRes = $this->postJson('/api/v1/auth/login', [
            'email' => '2fa@example.test',
            'password' => 'TwoFaPass#2026!',
        ]);

        $loginRes->assertStatus(200)
            ->assertJson([
                'data' => [
                    'requires_two_factor' => true,
                ],
            ]);

        $challengeToken = $loginRes->json('data.challenge_token');

        // 4. Replay of the same slice code used during confirm must fail!
        $this->postJson('/api/v1/auth/2fa/verify-login', [
            'challenge_token' => $challengeToken,
            'code' => $validCode,
        ])->assertStatus(401);

        // 5. Using a valid recovery code succeeds and grants Bearer token
        $verifyRes = $this->postJson('/api/v1/auth/2fa/verify-login', [
            'challenge_token' => $challengeToken,
            'code' => $recoveryCodes[0],
        ]);

        $verifyRes->assertStatus(200)
            ->assertJsonStructure(['data' => ['token', 'user']]);

        $apiToken = $verifyRes->json('data.token');

        // 6. Disable 2FA using another recovery code
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$apiToken}")
            ->postJson('/api/v1/auth/2fa/disable', [
                'current_password' => 'TwoFaPass#2026!',
                'code' => $recoveryCodes[1],
            ])
            ->assertStatus(200);

        $this->assertFalse($user->fresh()->hasTwoFactorEnabled());
    }
}
