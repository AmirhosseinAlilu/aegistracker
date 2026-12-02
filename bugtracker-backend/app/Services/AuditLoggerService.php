<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Request;

class AuditLoggerService
{
    /**
     * Create an activity log record with before/after diff.
     *
     * @param User|null $actor
     * @param string|null $actorRoleLabel
     * @param string|null $ipAddress
     * @param string $actionType
     * @param string|null $subjectType
     * @param string|null $subjectCode
     * @param string $description
     * @param array<string, mixed>|null $diffJson
     * @return ActivityLog
     */
    public function log(
        ?User $actor = null,
        ?string $actorRoleLabel = null,
        ?string $ipAddress = null,
        string $actionType = 'created',
        ?string $subjectType = null,
        ?string $subjectCode = null,
        string $description = '',
        ?array $diffJson = null
    ): ActivityLog {
        /** @var User|null $currentUser */
        $currentUser = $actor ?: Auth::user();

        $roleLabel = $actorRoleLabel
            ?: ($currentUser?->role?->name ?? 'Anonymous');

        $ip = $ipAddress ?: (Request::ip() ?? '127.0.0.1');

        return ActivityLog::create([
            'actor_id' => $currentUser?->id,
            'actor_role_label' => $roleLabel,
            'ip_address' => $ip,
            'action_type' => $actionType,
            'subject_type' => $subjectType,
            'subject_code' => $subjectCode,
            'description' => $description,
            'diff_json' => $diffJson,
        ]);
    }

    /**
     * Record a security monitoring event in both the security log channel and activity_logs table.
     *
     * @param array<string, mixed>|null $context
     */
    public function logSecurityEvent(
        string $actionType,
        string $description,
        ?User $actor = null,
        ?array $context = null,
        ?string $ipAddress = null,
        string $level = 'warning'
    ): void {
        $ip = $ipAddress ?: (Request::ip() ?? '127.0.0.1');
        $userAgent = Request::userAgent();
        $enrichedContext = array_merge($context ?? [], [
            'ip_address' => $ip,
            'user_agent' => $userAgent,
            'actor_id' => $actor?->id,
        ]);

        try {
            Log::channel('security')->{$level}($description, $enrichedContext);
        } catch (\Throwable) {
            // Never allow logging failures to break HTTP responses
        }

        try {
            $this->log(
                actor: $actor,
                actorRoleLabel: $actor?->role?->name ?? 'Unauthenticated / Denied',
                ipAddress: $ip,
                actionType: $actionType,
                subjectType: $actor ? User::class : null,
                subjectCode: $actor ? (string) $actor->id : ($enrichedContext['route'] ?? 'AUTH'),
                description: $description,
                diffJson: $enrichedContext
            );
        } catch (\Throwable) {
            // Fallback silently if database tables are not yet migrated
        }
    }
}
