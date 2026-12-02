<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\PermissionSlug;
use App\Enums\RoleSlug;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Validation\ValidationException;

class RbacService
{
    public function __construct(
        protected ?AuditLoggerService $auditLogger = null
    ) {
    }

    /**
     * Get matrix of roles, permissions, and active mappings.
     *
     * @return array<string, mixed>
     */
    public function getMatrix(): array
    {
        /** @var Collection<int, Role> $roles */
        $roles = Role::with('permissions')->get();
        /** @var Collection<int, Permission> $permissions */
        $permissions = Permission::all();

        $matrix = [];
        foreach ($roles as $role) {
            $matrix[$role->slug] = $role->permissions->pluck('slug')->toArray();
        }

        return [
            'roles' => $roles->map(fn (Role $role) => [
                'id' => $role->id,
                'name' => $role->name,
                'slug' => $role->slug,
                'description' => $role->description,
                'users_count' => $role->users()->count(),
            ]),
            'permissions' => $permissions->map(fn (Permission $perm) => [
                'id' => $perm->id,
                'name' => $perm->name,
                'slug' => $perm->slug,
                'description' => $perm->description,
            ]),
            'matrix' => $matrix,
        ];
    }

    /**
     * Toggle a permission for a role in real time while preventing admin lockout.
     *
     * @return array<string, mixed>
     */
    public function togglePermission(int $roleId, int $permissionId, ?User $actor = null, ?string $ipAddress = null): array
    {
        /** @var Role $role */
        $role = Role::findOrFail($roleId);
        /** @var Permission $permission */
        $permission = Permission::findOrFail($permissionId);

        $isAttached = $role->permissions()->where('permissions.id', $permissionId)->exists();

        if (
            $isAttached
            && $role->slug === RoleSlug::SUPER_ADMIN->value
            && $permission->slug === PermissionSlug::MANAGE_PERMISSIONS->value
        ) {
            throw ValidationException::withMessages([
                'permission_id' => ['Cannot revoke Manage RBAC Matrix permission from Super Admin to prevent system lockout.'],
            ]);
        }

        if ($isAttached) {
            $role->permissions()->detach($permissionId);
            $newStatus = false;
            $actionMessage = "Revoked '{$permission->name}' from role '{$role->name}'.";
        } else {
            $role->permissions()->attach($permissionId);
            $newStatus = true;
            $actionMessage = "Granted '{$permission->name}' to role '{$role->name}'.";
        }

        if ($this->auditLogger && class_exists(\App\Models\ActivityLog::class)) {
            $this->auditLogger->log(
                actor: $actor,
                actorRoleLabel: $actor?->role?->name ?? 'System',
                ipAddress: $ipAddress ?? '127.0.0.1',
                actionType: 'permission_toggled',
                subjectType: Role::class,
                subjectCode: (string) $role->id,
                description: $actionMessage,
                diffJson: [
                    'old' => ['attached' => $isAttached],
                    'new' => ['attached' => $newStatus],
                    'role_slug' => $role->slug,
                    'permission_slug' => $permission->slug,
                ]
            );
        }

        return [
            'role_id' => $role->id,
            'role_slug' => $role->slug,
            'permission_id' => $permission->id,
            'permission_slug' => $permission->slug,
            'is_attached' => $newStatus,
            'message' => $actionMessage,
        ];
    }
}
