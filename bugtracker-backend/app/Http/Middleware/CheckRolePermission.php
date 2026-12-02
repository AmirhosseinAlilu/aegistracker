<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\User;
use App\Services\AuditLoggerService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

class CheckRolePermission
{
    public function __construct(
        protected AuditLoggerService $auditLogger
    ) {
    }

    /**
     * Handle an incoming request.
     *
     * @param Closure(Request): (Response) $next
     */
    public function handle(Request $request, Closure $next, string $permissionSlug): Response
    {
        /** @var User|null $user */
        $user = $request->user();

        if (! $user) {
            $this->auditLogger->logSecurityEvent(
                actionType: 'unauthenticated_access',
                description: "Blocked unauthenticated access to '{$request->path()}'.",
                context: [
                    'route' => $request->path(),
                    'method' => $request->method(),
                    'required_permission' => $permissionSlug,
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

        if (! $user->hasPermission($permissionSlug)) {
            $this->auditLogger->logSecurityEvent(
                actionType: 'access_denied',
                description: "Blocked unauthorized access to '{$permissionSlug}' by '{$user->name}'.",
                actor: $user,
                context: [
                    'route' => $request->path(),
                    'method' => $request->method(),
                    'required_permission' => $permissionSlug,
                ],
                ipAddress: $request->ip()
            );

            $request->attributes->set('_security_access_denied_logged', true);

            throw new AccessDeniedHttpException("Missing required permission ({$permissionSlug}) for this action.");
        }

        return $next($request);
    }
}
