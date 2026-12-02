<?php

declare(strict_types=1);

use App\Http\Middleware\CheckRolePermission;
use App\Http\Middleware\SecurityHeadersMiddleware;
use App\Models\User;
use App\Services\AuditLoggerService;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->statefulApi();
        $middleware->redirectGuestsTo(fn (Request $request) => null);
        $middleware->append(SecurityHeadersMiddleware::class);

        $middleware->alias([
            'role.permission' => CheckRolePermission::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(function (AuthenticationException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                app(AuditLoggerService::class)->logSecurityEvent(
                    actionType: 'unauthenticated_access',
                    description: "Blocked unauthenticated request to '{$request->path()}'.",
                    context: [
                        'route' => $request->path(),
                        'method' => $request->method(),
                    ],
                    ipAddress: $request->ip()
                );

                return response()->json([
                    'status' => 'error',
                    'message' => 'Authentication is required. Please sign in or provide a valid token.',
                    'data' => null,
                    'meta' => [
                        'error_code' => 'UNAUTHENTICATED',
                    ],
                ], 401);
            }
        });

        $exceptions->render(function (AccessDeniedHttpException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                if (! $request->attributes->get('_security_access_denied_logged', false)) {
                    /** @var User|null $actor */
                    $actor = $request->user();
                    app(AuditLoggerService::class)->logSecurityEvent(
                        actionType: 'access_denied',
                        description: "Blocked unauthorized access attempt to '{$request->path()}'.",
                        actor: $actor,
                        context: [
                            'route' => $request->path(),
                            'method' => $request->method(),
                            'reason' => $e->getMessage(),
                        ],
                        ipAddress: $request->ip()
                    );
                }

                return response()->json([
                    'status' => 'error',
                    'message' => $e->getMessage() ?: 'You do not have permission to perform this action.',
                    'data' => null,
                    'meta' => [
                        'error_code' => 'FORBIDDEN',
                    ],
                ], 403);
            }
        });

        $exceptions->render(function (ThrottleRequestsException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                /** @var User|null $actor */
                $actor = $request->user();
                app(AuditLoggerService::class)->logSecurityEvent(
                    actionType: 'rate_limit_exceeded',
                    description: "Rate limit exceeded on '{$request->path()}'.",
                    actor: $actor,
                    context: [
                        'route' => $request->path(),
                        'method' => $request->method(),
                    ],
                    ipAddress: $request->ip()
                );

                return response()->json([
                    'status' => 'error',
                    'message' => 'Too many requests. Please wait a moment and try again.',
                    'data' => null,
                    'meta' => [
                        'error_code' => 'TOO_MANY_REQUESTS',
                    ],
                ], 429);
            }
        });

        $exceptions->render(function (ValidationException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'The submitted input failed validation.',
                    'data' => null,
                    'meta' => [
                        'errors' => $e->errors(),
                    ],
                ], 422);
            }
        });

        $exceptions->render(function (NotFoundHttpException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'The requested resource or endpoint was not found.',
                    'data' => null,
                    'meta' => [
                        'error_code' => 'NOT_FOUND',
                    ],
                ], 404);
            }
        });

        // Prevent production leaks of database credentials and stack traces
        $exceptions->render(function (Throwable $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                $statusCode = $e instanceof HttpExceptionInterface ? $e->getStatusCode() : 500;
                $isProduction = app()->isProduction();

                return response()->json([
                    'status' => 'error',
                    'message' => ($isProduction && $statusCode === 500)
                        ? 'An unexpected internal error occurred. Please contact support.'
                        : $e->getMessage(),
                    'data' => null,
                    'meta' => [
                        'error_code' => $statusCode === 500 ? 'INTERNAL_SERVER_ERROR' : 'HTTP_ERROR',
                    ],
                ], $statusCode);
            }
        });
    })->create();
