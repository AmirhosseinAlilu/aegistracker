<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\RbacService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RbacController extends Controller
{
    use ApiResponse;

    public function __construct(
        protected RbacService $rbacService
    ) {
    }

    /**
     * Get dynamic RBAC matrix for frontend interactive table.
     */
    public function matrix(): JsonResponse
    {
        $matrixData = $this->rbacService->getMatrix();

        return $this->successResponse($matrixData, 'RBAC permission matrix retrieved successfully.');
    }

    /**
     * Toggle permission assignment for a role in real time.
     */
    public function togglePermission(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'role_id' => ['required', 'integer', 'exists:roles,id'],
            'permission_id' => ['required', 'integer', 'exists:permissions,id'],
        ]);

        /** @var User|null $actor */
        $actor = $request->user();

        $result = $this->rbacService->togglePermission(
            roleId: (int) $validated['role_id'],
            permissionId: (int) $validated['permission_id'],
            actor: $actor,
            ipAddress: $request->ip()
        );

        return $this->successResponse($result, $result['message']);
    }
}
