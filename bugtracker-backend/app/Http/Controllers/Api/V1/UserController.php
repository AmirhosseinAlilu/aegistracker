<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Enums\PermissionSlug;
use App\Enums\RoleSlug;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UserController extends Controller
{
    use ApiResponse;

    /**
     * List assignable engineers and support staff (excluding Reporters) without leaking PII.
     */
    public function assignees(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();

        $canListAssignees = $actor->hasPermission(PermissionSlug::CREATE_ISSUE->value)
            || $actor->hasPermission(PermissionSlug::UPDATE_ISSUE_STATUS->value)
            || $actor->hasPermission(PermissionSlug::MANAGE_PERMISSIONS->value);

        if (! $canListAssignees) {
            return $this->errorResponse('You do not have permission to view assignable team members.', 403);
        }

        $assignees = User::with('role')
            ->whereHas('role', function ($query): void {
                $query->where('slug', '!=', RoleSlug::REPORTER->value);
            })
            ->orderBy('name')
            ->get()
            ->map(fn (User $user): array => [
                'id' => $user->id,
                'name' => $user->name,
                'title' => $user->title,
                'avatar_url' => $user->avatar_url,
                'role' => $user->role ? [
                    'id' => $user->role->id,
                    'name' => $user->role->name,
                    'slug' => $user->role->slug,
                ] : null,
            ])
            ->values();

        return $this->successResponse(
            $assignees,
            'Assignable team directory retrieved successfully.'
        );
    }
}
