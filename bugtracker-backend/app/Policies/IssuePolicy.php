<?php

declare(strict_types=1);

namespace App\Policies;

use App\Enums\RoleSlug;
use App\Models\Issue;
use App\Models\User;
use Illuminate\Auth\Access\Response;

class IssuePolicy
{
    /**
     * Determine whether the user can view any issues.
     */
    public function viewAny(User $user): bool
    {
        return true;
    }

    /**
     * Determine whether the user can view the issue.
     * Reporters without elevated permissions can only view issues they reported (IDOR defense).
     */
    public function view(User $user, Issue $issue): Response
    {
        $isPrivileged = $user->role?->slug !== RoleSlug::REPORTER->value
            || $user->hasPermission('update_issue_status')
            || $user->hasPermission('delete_issue')
            || $user->hasPermission('view_audit_logs');

        if ($isPrivileged || $issue->reporter_id === $user->id) {
            return Response::allow();
        }

        return Response::deny('You can only view issues that you submitted.');
    }

    /**
     * Determine whether the user can create issues.
     */
    public function create(User $user): Response
    {
        return $user->hasPermission('create_issue')
            ? Response::allow()
            : Response::deny('You do not have permission (create_issue) to submit new issues.');
    }

    /**
     * Determine whether the user can update the issue status, assignee, or root cause analysis.
     */
    public function update(User $user, Issue $issue): Response
    {
        return $user->hasPermission('update_issue_status')
            ? Response::allow()
            : Response::deny('You do not have permission (update_issue_status) to update issue workflow or assignees.');
    }

    /**
     * Determine whether the user can alter issue severity, title, description, category, or affected service (prevents SLA manipulation).
     */
    public function updateMetadata(User $user, Issue $issue): Response
    {
        $canEditMetadata = $user->hasPermission('manage_permissions')
            || $user->hasPermission('delete_issue')
            || $user->role?->slug === RoleSlug::SUPER_ADMIN->value;

        return $canEditMetadata
            ? Response::allow()
            : Response::deny('Only administrators or permission managers can modify issue severity (SLA) or core metadata.');
    }

    /**
     * Determine whether the user can delete the issue.
     */
    public function delete(User $user, Issue $issue): Response
    {
        return $user->hasPermission('delete_issue')
            ? Response::allow()
            : Response::deny('You do not have permission (delete_issue) to delete issues.');
    }
}
