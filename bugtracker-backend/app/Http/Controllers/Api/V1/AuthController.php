<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Enums\RoleSlug;
use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\User;
use App\Notifications\ResetPasswordNotification;
use App\Services\AuditLoggerService;
use App\Services\TotpService;
use App\Traits\ApiResponse;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password as PasswordBroker;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    use ApiResponse;

    private const MAX_2FA_CHALLENGE_ATTEMPTS = 5;

    public function __construct(
        protected AuditLoggerService $auditLogger,
        protected TotpService $totpService
    ) {
    }

    /**
     * Public configuration and session bootstrap endpoint.
     * Detects active Sanctum cookie/bearer session without triggering unauthenticated 401 audit alerts.
     */
    public function mode(Request $request): JsonResponse
    {
        /** @var User|null $authenticatedUser */
        $authenticatedUser = Auth::guard('sanctum')->user();

        if ($authenticatedUser) {
            $authenticatedUser->load('role.permissions');
        }

        return $this->successResponse([
            'demo_switch_enabled' => $this->isDemoSwitchAllowed(),
            'authenticated' => $authenticatedUser !== null,
            'user' => $authenticatedUser ? $this->formatUserPayload($authenticatedUser) : null,
        ], 'Authentication session state loaded.');
    }

    /**
     * Register a new user strictly with the lowest-privilege Reporter role.
     */
    public function register(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'confirmed', Password::min(8)->letters()->mixedCase()->numbers()->symbols()],
            'title' => ['sometimes', 'nullable', 'string', 'max:120'],
        ], [
            'name.required' => 'Full name is required.',
            'email.required' => 'Email address is required.',
            'email.email' => 'Please provide a valid email address.',
            'email.unique' => 'An account with this email already exists.',
            'password.required' => 'Password is required.',
            'password.confirmed' => 'Password confirmation does not match.',
        ]);

        // Security: Never accept role_id from client; always assign Reporter role
        $reporterRole = Role::firstOrCreate(
            ['slug' => RoleSlug::REPORTER->value],
            [
                'name' => RoleSlug::REPORTER->label(),
                'description' => 'Standard reporter access scoped to creating and tracking own submitted issues',
            ]
        );

        $user = User::create([
            'name' => trim(strip_tags($validated['name'])),
            'email' => strtolower(trim($validated['email'])),
            'password' => Hash::make($validated['password']),
            'role_id' => $reporterRole->id,
            'title' => isset($validated['title']) ? trim(strip_tags($validated['title'])) : 'QA Reporter',
        ]);

        $user->load('role.permissions');

        $this->auditLogger->logSecurityEvent(
            actionType: 'user_registered',
            description: "Registered new Reporter account for '{$user->name}'.",
            actor: $user,
            ipAddress: $request->ip(),
            level: 'info'
        );

        return $this->successResponse(
            $this->buildAuthPayload($request, $user, tokenName: 'api_auth_token'),
            'Account registered successfully.',
            201
        );
    }

    /**
     * Authenticate user with email and password; enforces 2FA challenge if enabled.
     */
    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', 'min:6', 'max:255'],
        ], [
            'email.required' => 'Email address is required.',
            'email.email' => 'Please enter a valid email address.',
            'password.required' => 'Password is required.',
            'password.min' => 'Password must be at least 6 characters.',
        ]);

        $email = strtolower(trim($validated['email']));

        /** @var User|null $user */
        $user = User::with('role.permissions')->where('email', $email)->first();

        if (! $user || ! Hash::check($validated['password'], $user->password)) {
            $this->auditLogger->logSecurityEvent(
                actionType: 'login_failed',
                description: 'Failed authentication attempt recorded.',
                actor: $user,
                context: [
                    'email_attempted' => $email,
                    'route' => $request->path(),
                ],
                ipAddress: $request->ip()
            );

            return $this->errorResponse('Invalid email or password.', 401);
        }

        if ($user->hasTwoFactorEnabled()) {
            $challengeToken = Str::random(64);
            Cache::put("2fa_challenge:{$challengeToken}", [
                'user_id' => $user->id,
                'attempts' => 0,
            ], 300);

            return $this->successResponse([
                'requires_two_factor' => true,
                'challenge_token' => $challengeToken,
                'expires_in_seconds' => 300,
            ], 'Password verified. Enter your 6-digit 2FA code or a recovery code to continue.');
        }

        $this->auditLogger->logSecurityEvent(
            actionType: 'login_success',
            description: "User '{$user->name}' authenticated successfully.",
            actor: $user,
            context: [
                'role_slug' => $user->role?->slug,
            ],
            ipAddress: $request->ip(),
            level: 'info'
        );

        return $this->successResponse(
            array_merge(
                ['requires_two_factor' => false],
                $this->buildAuthPayload($request, $user, tokenName: 'api_auth_token')
            ),
            'Signed in successfully.'
        );
    }

    /**
     * Complete 2FA login challenge using a 6-digit TOTP code or single-use recovery code.
     */
    public function verifyTwoFactorLogin(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'challenge_token' => ['required', 'string', 'size:64'],
            'code' => ['required', 'string', 'max:32'],
        ], [
            'challenge_token.required' => 'Two-factor challenge token is required.',
            'code.required' => 'Two-factor verification code is required.',
        ]);

        $cacheKey = "2fa_challenge:{$validated['challenge_token']}";
        $challenge = Cache::get($cacheKey);

        if (! is_array($challenge) || ! isset($challenge['user_id'])) {
            return $this->errorResponse('Two-factor challenge expired or invalid. Please sign in again.', 401);
        }

        /** @var User|null $user */
        $user = User::with('role.permissions')->find((int) $challenge['user_id']);

        if (! $user || ! $user->hasTwoFactorEnabled()) {
            Cache::forget($cacheKey);

            return $this->errorResponse('Invalid session state.', 401);
        }

        $inputCode = trim($validated['code']);
        $verified = $this->totpService->verifyCode((string) $user->two_factor_secret, $inputCode, 1, $user->id);

        if (! $verified) {
            $verified = $this->consumeRecoveryCode($user, $inputCode);
        }

        if (! $verified) {
            $attempts = ((int) ($challenge['attempts'] ?? 0)) + 1;

            if ($attempts >= self::MAX_2FA_CHALLENGE_ATTEMPTS) {
                Cache::forget($cacheKey);
            } else {
                $challenge['attempts'] = $attempts;
                Cache::put($cacheKey, $challenge, 300);
            }

            $this->auditLogger->logSecurityEvent(
                actionType: 'two_factor_failed',
                description: "Failed 2FA verification attempt for '{$user->name}'.",
                actor: $user,
                context: ['attempts' => $attempts],
                ipAddress: $request->ip()
            );

            return $this->errorResponse('Invalid or already-used 2FA code.', 401);
        }

        Cache::forget($cacheKey);

        $this->auditLogger->logSecurityEvent(
            actionType: 'login_success',
            description: "User '{$user->name}' completed 2FA authentication.",
            actor: $user,
            context: ['two_factor' => true],
            ipAddress: $request->ip(),
            level: 'info'
        );

        return $this->successResponse(
            $this->buildAuthPayload($request, $user, tokenName: 'api_auth_token'),
            'Two-factor authentication succeeded.'
        );
    }

    /**
     * Initiate 2FA enrollment by generating an encrypted TOTP secret and recovery codes.
     */
    public function enableTwoFactor(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string'],
        ], [
            'current_password.required' => 'Current password is required to enroll in 2FA.',
        ]);

        /** @var User $user */
        $user = $request->user();

        if (! Hash::check($validated['current_password'], $user->password)) {
            return $this->errorResponse('Current password is incorrect.', 403);
        }

        $secret = $this->totpService->generateSecret();
        $recoveryCodes = $this->totpService->generateRecoveryCodes();

        $user->two_factor_secret = $secret;
        $user->two_factor_recovery_codes = array_map(
            fn (string $code) => Hash::make($code),
            $recoveryCodes
        );
        $user->two_factor_confirmed_at = null;
        $user->save();

        $uri = $this->totpService->getProvisioningUri(
            (string) config('app.name', 'Enterprise Bug Tracker'),
            $user->email,
            $secret
        );

        return $this->successResponse([
            'secret' => $secret,
            'otpauth_uri' => $uri,
            'recovery_codes' => $recoveryCodes,
        ], 'Two-factor secret generated. Enter a 6-digit code from your authenticator app to confirm activation.');
    }

    /**
     * Confirm and activate 2FA with a valid 6-digit TOTP code.
     */
    public function confirmTwoFactor(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'regex:/^\d{6}$/'],
        ], [
            'code.required' => 'Verification code is required.',
            'code.regex' => 'Verification code must be exactly 6 digits.',
        ]);

        /** @var User $user */
        $user = $request->user();

        if (! $user->two_factor_secret) {
            return $this->errorResponse('Please initiate 2FA enrollment first.', 400);
        }

        if (! $this->totpService->verifyCode((string) $user->two_factor_secret, $validated['code'], 1, $user->id)) {
            return $this->errorResponse('Invalid 6-digit verification code.', 422);
        }

        $user->two_factor_confirmed_at = Carbon::now();
        $user->save();

        $this->auditLogger->logSecurityEvent(
            actionType: 'two_factor_enabled',
            description: "Enabled TOTP 2FA for user '{$user->name}'.",
            actor: $user,
            ipAddress: $request->ip(),
            level: 'info'
        );

        return $this->successResponse([
            'two_factor_enabled' => true,
        ], 'Two-factor authentication is now enabled.');
    }

    /**
     * Disable 2FA after verifying current password and an active TOTP or recovery code.
     */
    public function disableTwoFactor(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'code' => ['required', 'string', 'max:32'],
        ]);

        /** @var User $user */
        $user = $request->user();

        if (! Hash::check($validated['current_password'], $user->password)) {
            return $this->errorResponse('Current password is incorrect.', 403);
        }

        if (! $user->hasTwoFactorEnabled()) {
            return $this->errorResponse('Two-factor authentication is not currently enabled.', 400);
        }

        $code = trim($validated['code']);
        $verified = $this->totpService->verifyCode((string) $user->two_factor_secret, $code, 1, $user->id)
            || $this->consumeRecoveryCode($user, $code);

        if (! $verified) {
            return $this->errorResponse('Invalid verification or recovery code.', 422);
        }

        $user->two_factor_secret = null;
        $user->two_factor_recovery_codes = null;
        $user->two_factor_confirmed_at = null;
        $user->save();

        $this->auditLogger->logSecurityEvent(
            actionType: 'two_factor_disabled',
            description: "Disabled TOTP 2FA for user '{$user->name}'.",
            actor: $user,
            ipAddress: $request->ip(),
            level: 'warning'
        );

        return $this->successResponse([
            'two_factor_enabled' => false,
        ], 'Two-factor authentication has been disabled.');
    }

    /**
     * Request a password reset email (anti-enumeration: always returns generic 200 response).
     */
    public function forgotPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
        ], [
            'email.required' => 'Email address is required.',
            'email.email' => 'Please enter a valid email address.',
        ]);

        $email = strtolower(trim($validated['email']));

        /** @var User|null $user */
        $user = User::where('email', $email)->first();

        if ($user) {
            $token = PasswordBroker::broker()->createToken($user);
            $user->notify(new ResetPasswordNotification($token, $user->email));
        }

        $this->auditLogger->logSecurityEvent(
            actionType: 'password_reset_requested',
            description: 'Password reset requested.',
            actor: $user,
            context: ['email_requested' => $email],
            ipAddress: $request->ip(),
            level: 'info'
        );

        return $this->successResponse(
            null,
            'If an account exists for that email address, a password reset link has been sent.'
        );
    }

    /**
     * Reset user password with valid email token and revoke all active tokens and sessions.
     */
    public function resetPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'token' => ['required', 'string'],
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', 'confirmed', Password::min(8)->letters()->mixedCase()->numbers()->symbols()],
        ], [
            'token.required' => 'Reset token is required.',
            'email.required' => 'Email address is required.',
            'password.required' => 'New password is required.',
            'password.confirmed' => 'Password confirmation does not match.',
        ]);

        $email = strtolower(trim($validated['email']));

        $status = PasswordBroker::broker()->reset(
            [
                'email' => $email,
                'password' => $validated['password'],
                'password_confirmation' => $request->input('password_confirmation'),
                'token' => $validated['token'],
            ],
            function (User $user, string $password): void {
                $user->password = Hash::make($password);
                $user->setRememberToken(Str::random(60));
                $user->save();

                $user->tokens()->delete();
                $this->revokeUserDatabaseSessions($user);
            }
        );

        if ($status !== PasswordBroker::PASSWORD_RESET) {
            return $this->errorResponse('Reset token is invalid or has expired.', 422);
        }

        /** @var User|null $user */
        $user = User::where('email', $email)->first();

        $this->auditLogger->logSecurityEvent(
            actionType: 'password_reset_completed',
            description: 'Password updated via reset token; all prior sessions and API tokens revoked.',
            actor: $user,
            ipAddress: $request->ip(),
            level: 'notice'
        );

        return $this->successResponse(null, 'Password has been reset. You may now sign in with your new password.');
    }

    /**
     * Change authenticated user password and revoke other active tokens and browser sessions.
     */
    public function changePassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'confirmed', 'different:current_password', Password::min(8)->letters()->mixedCase()->numbers()->symbols()],
        ], [
            'current_password.required' => 'Current password is required.',
            'password.required' => 'New password is required.',
            'password.confirmed' => 'Password confirmation does not match.',
            'password.different' => 'New password must be different from your current password.',
        ]);

        /** @var User $user */
        $user = $request->user();

        if (! Hash::check($validated['current_password'], $user->password)) {
            return $this->errorResponse('Current password is incorrect.', 403);
        }

        $user->password = Hash::make($validated['password']);
        $user->save();

        // Keep only the current token/session active; invalidate all other sessions
        $currentToken = $user->currentAccessToken();
        $currentTokenId = $currentToken instanceof PersonalAccessToken ? $currentToken->id : null;

        if ($currentTokenId !== null) {
            $user->tokens()->where('id', '!=', $currentTokenId)->delete();
        } else {
            $user->tokens()->delete();
        }

        $currentSessionId = $request->hasSession() ? $request->session()->getId() : null;
        $this->revokeUserDatabaseSessions($user, $currentSessionId);

        $this->auditLogger->logSecurityEvent(
            actionType: 'password_changed',
            description: "User '{$user->name}' changed password and revoked other sessions.",
            actor: $user,
            ipAddress: $request->ip(),
            level: 'notice'
        );

        return $this->successResponse(null, 'Password changed successfully and other sessions were signed out.');
    }

    /**
     * Revoke only the current API token or invalidate the current HttpOnly SPA session.
     */
    public function logout(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $currentToken = $user->currentAccessToken();

        if ($currentToken instanceof PersonalAccessToken) {
            $currentToken->delete();
        }

        if ($request->hasSession()) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        $this->auditLogger->logSecurityEvent(
            actionType: 'logout',
            description: "User '{$user->name}' signed out.",
            actor: $user,
            ipAddress: $request->ip(),
            level: 'info'
        );

        return $this->successResponse(null, 'Signed out successfully.');
    }

    /**
     * Determine whether demo quick-switch is permitted in the active environment.
     */
    protected function isDemoSwitchAllowed(): bool
    {
        if (app()->isProduction()) {
            return (bool) config('app.allow_demo_switch', false);
        }

        return app()->environment(['local', 'testing'])
            || (bool) config('app.allow_demo_switch', false);
    }

    /**
     * Demo role-switcher returning an HttpOnly SPA session (for browser clients) or Bearer token.
     * Strictly disabled outside local/testing unless explicitly enabled via config.
     */
    public function demoSwitch(string $roleSlug, Request $request): JsonResponse
    {
        if (! $this->isDemoSwitchAllowed()) {
            $this->auditLogger->logSecurityEvent(
                actionType: 'access_denied',
                description: "Blocked unauthorized demo-switch attempt ({$roleSlug}) outside local/testing environment.",
                context: [
                    'role_slug' => $roleSlug,
                    'env' => app()->environment(),
                ],
                ipAddress: $request->ip()
            );

            return $this->errorResponse('Demo role switching is disabled in production environments.', 403);
        }

        $role = Role::where('slug', $roleSlug)->first();

        if (! $role) {
            return $this->errorResponse("Requested role '{$roleSlug}' was not found.", 404);
        }

        /** @var User|null $user */
        $user = User::where('role_id', $role->id)->first();

        if (! $user) {
            $demoPassword = (string) (env('DEMO_USER_PASSWORD') ?: Str::password(24));

            $user = User::create([
                'name' => match ($role->slug) {
                    RoleSlug::SUPER_ADMIN->value => 'Alex Mercer',
                    RoleSlug::DEVELOPER->value => 'Elena Rostova',
                    RoleSlug::SUPPORT_AGENT->value => 'Marcus Vance',
                    default => 'Priya Nair',
                },
                'email' => "{$role->slug}@bugtracker.local",
                'password' => Hash::make($demoPassword),
                'role_id' => $role->id,
                'title' => match ($role->slug) {
                    RoleSlug::SUPER_ADMIN->value => 'Principal Security Architect',
                    RoleSlug::DEVELOPER->value => 'Staff Backend & Security Engineer',
                    RoleSlug::SUPPORT_AGENT->value => 'Lead Technical Support & Triage',
                    default => 'QA Automation Reporter',
                },
                'avatar_url' => "https://api.dicebear.com/7.x/bottts/svg?seed={$role->slug}",
            ]);
        }

        $user->load('role.permissions');

        $this->auditLogger->logSecurityEvent(
            actionType: 'demo_switch',
            description: "Issued dev demo session as '{$role->name}' for '{$user->name}'.",
            actor: $user,
            context: [
                'role_slug' => $role->slug,
            ],
            ipAddress: $request->ip(),
            level: 'notice'
        );

        return $this->successResponse(
            $this->buildAuthPayload($request, $user, $role, 'demo_switch_token'),
            "Signed in as {$role->name} (Development Mode)."
        );
    }

    /**
     * Get authenticated user profile with active permissions.
     */
    public function me(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $user->load('role.permissions');

        return $this->successResponse([
            'user' => $this->formatUserPayload($user),
        ], 'Current user profile retrieved successfully.');
    }

    /**
     * Establish stateful HttpOnly cookie session for first-party SPAs (preventing JS token theft)
     * or issue a Sanctum Bearer token for stateless API clients.
     *
     * @return array<string, mixed>
     */
    protected function buildAuthPayload(
        Request $request,
        User $user,
        ?Role $explicitRole = null,
        string $tokenName = 'api_auth_token'
    ): array {
        if ($request->hasSession()) {
            // Reset any prior identity cleanly before authenticating new session
            $request->session()->invalidate();
            $request->session()->regenerateToken();
            Auth::guard('web')->login($user);
            $request->session()->regenerate();

            return [
                'auth_mode' => 'cookie',
                'token_type' => 'Cookie',
                'user' => $this->formatUserPayload($user, $explicitRole),
            ];
        }

        $token = $user->createToken($tokenName)->plainTextToken;

        return [
            'auth_mode' => 'bearer',
            'token' => $token,
            'token_type' => 'Bearer',
            'user' => $this->formatUserPayload($user, $explicitRole),
        ];
    }

    /**
     * Invalidate persisted database web sessions for a user (except optional current session).
     */
    protected function revokeUserDatabaseSessions(User $user, ?string $exceptSessionId = null): void
    {
        if (config('session.driver') !== 'database') {
            return;
        }

        try {
            $query = DB::table((string) config('session.table', 'sessions'))
                ->where('user_id', $user->id);

            if ($exceptSessionId !== null) {
                $query->where('id', '!=', $exceptSessionId);
            }

            $query->delete();
        } catch (\Throwable) {
            // Ignore when sessions table does not exist in isolated setups
        }
    }

    /**
     * Consume a single-use hashed recovery code if it matches.
     */
    protected function consumeRecoveryCode(User $user, string $candidateCode): bool
    {
        $codes = $user->two_factor_recovery_codes;
        if (! is_array($codes) || empty($codes)) {
            return false;
        }

        $normalized = strtoupper(trim($candidateCode));

        foreach ($codes as $index => $hashedCode) {
            if (is_string($hashedCode) && Hash::check($normalized, $hashedCode)) {
                unset($codes[$index]);
                $user->two_factor_recovery_codes = array_values($codes);
                $user->save();

                return true;
            }
        }

        return false;
    }

    /**
     * Format authenticated user payload uniformly.
     *
     * @return array<string, mixed>
     */
    protected function formatUserPayload(User $user, ?Role $explicitRole = null): array
    {
        $role = $explicitRole ?? $user->role;

        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'title' => $user->title,
            'avatar_url' => $user->avatar_url,
            'two_factor_enabled' => $user->hasTwoFactorEnabled(),
            'role' => $role ? [
                'id' => $role->id,
                'name' => $role->name,
                'slug' => $role->slug,
                'description' => $role->description,
            ] : null,
            'permissions' => $user->getPermissionSlugs(),
        ];
    }
}
