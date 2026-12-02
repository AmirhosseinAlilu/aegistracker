<?php

declare(strict_types=1);

use App\Http\Controllers\Api\V1\AnalyticsController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\AuditLogController;
use App\Http\Controllers\Api\V1\ExportController;
use App\Http\Controllers\Api\V1\IssueController;
use App\Http\Controllers\Api\V1\RbacController;
use App\Http\Controllers\Api\V1\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->middleware(['throttle:api'])->group(function (): void {
    // Public Authentication Routes (Isolated Named Rate Limiters)
    Route::get('/auth/mode', [AuthController::class, 'mode']);
    Route::post('/auth/register', [AuthController::class, 'register'])
        ->middleware('throttle:auth-strict');
    Route::post('/auth/login', [AuthController::class, 'login'])
        ->middleware('throttle:auth-strict');
    Route::post('/auth/2fa/verify-login', [AuthController::class, 'verifyTwoFactorLogin'])
        ->middleware('throttle:auth-strict');
    Route::post('/auth/forgot-password', [AuthController::class, 'forgotPassword'])
        ->middleware('throttle:auth-forgot');
    Route::post('/auth/reset-password', [AuthController::class, 'resetPassword'])
        ->middleware('throttle:auth-strict');

    // Portfolio Demo Role Switcher (Blocked outside local/testing unless explicitly enabled)
    Route::post('/auth/demo-switch/{roleSlug}', [AuthController::class, 'demoSwitch'])
        ->middleware('throttle:demo-switch');

    // Authenticated API Endpoints
    Route::middleware('auth:sanctum')->group(function (): void {
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::post('/auth/change-password', [AuthController::class, 'changePassword'])
            ->middleware('throttle:auth-strict');

        // Two-Factor Authentication Management (2FA)
        Route::post('/auth/2fa/enable', [AuthController::class, 'enableTwoFactor'])
            ->middleware('throttle:auth-strict');
        Route::post('/auth/2fa/confirm', [AuthController::class, 'confirmTwoFactor'])
            ->middleware('throttle:auth-strict');
        Route::post('/auth/2fa/disable', [AuthController::class, 'disableTwoFactor'])
            ->middleware('throttle:auth-strict');

        // RBAC Management (Restricted to permission managers)
        Route::get('/rbac/matrix', [RbacController::class, 'matrix'])
            ->middleware('role.permission:manage_permissions');
        Route::post('/rbac/toggle-permission', [RbacController::class, 'togglePermission'])
            ->middleware(['role.permission:manage_permissions', 'throttle:rbac-toggle']);

        // Assignable Staff Directory (Excludes Reporters & Email PII)
        Route::get('/users/assignees', [UserController::class, 'assignees']);

        // Issues & SLA Bug Tracker
        Route::get('/issues', [IssueController::class, 'index']);
        Route::post('/issues', [IssueController::class, 'store']);
        Route::get('/issues/{issue}', [IssueController::class, 'show']);
        Route::patch('/issues/{issue}', [IssueController::class, 'update']);
        Route::delete('/issues/{issue}', [IssueController::class, 'destroy']);

        // Audit Trail & Activity Logs
        Route::get('/audit-logs', [AuditLogController::class, 'index'])
            ->middleware('role.permission:view_audit_logs');

        // Executive Analytics & Metrics (Protected against reporter access)
        Route::get('/analytics/dashboard', [AnalyticsController::class, 'dashboard'])
            ->middleware('role.permission:export_reports');

        // Excel / CSV UTF-8 BOM Export (Rate-Limited to prevent DoS)
        Route::get('/exports/issues-csv', [ExportController::class, 'exportCsv'])
            ->middleware(['role.permission:export_reports', 'throttle:export']);
    });
});
