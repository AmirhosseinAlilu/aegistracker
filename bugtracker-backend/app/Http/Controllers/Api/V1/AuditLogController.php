<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\User;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuditLogController extends Controller
{
    use ApiResponse;

    /**
     * Retrieve validated, filterable list of audit logs with IP privacy protection for non-admins.
     */
    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'action_type' => ['sometimes', 'nullable', 'string', 'max:50'],
            'actor_id' => ['sometimes', 'nullable', 'integer'],
            'subject_code' => ['sometimes', 'nullable', 'string', 'max:50'],
            'per_page' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = ActivityLog::with('actor.role');

        if ($request->filled('action_type')) {
            $query->where('action_type', (string) $request->query('action_type'));
        }

        if ($request->filled('actor_id')) {
            $query->where('actor_id', (int) $request->query('actor_id'));
        }

        if ($request->filled('subject_code')) {
            $escapedCode = addcslashes(trim((string) $request->query('subject_code')), '%_');
            $query->where('subject_code', 'like', "%{$escapedCode}%");
        }

        $perPage = min(max((int) $request->query('per_page', 20), 1), 100);
        $paginator = $query->orderByDesc('id')->paginate($perPage);

        /** @var User|null $viewer */
        $viewer = $request->user();
        $canViewRawIp = $viewer?->hasPermission('manage_permissions') ?? false;

        $items = collect($paginator->items())->map(fn (ActivityLog $log) => [
            'id' => $log->id,
            'actor_id' => $log->actor_id,
            'actor_name' => $log->actor?->name ?? 'System / Anonymous',
            'actor_role_label' => $log->actor_role_label,
            'ip_address' => $canViewRawIp ? $log->ip_address : $this->maskIpAddress($log->ip_address),
            'action_type' => $log->action_type,
            'subject_type' => $log->subject_type,
            'subject_code' => $log->subject_code,
            'description' => $log->description,
            'diff_json' => $log->diff_json,
            'created_at' => $log->created_at?->toIso8601String(),
        ]);

        return $this->successResponse(
            $items,
            'Security audit logs retrieved successfully.',
            200,
            [
                'current_page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
            ]
        );
    }

    /**
     * Mask last segment of IP address for non-super-admin audit viewers.
     */
    protected function maskIpAddress(?string $ip): ?string
    {
        if (! $ip) {
            return null;
        }

        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
            $parts = explode('.', $ip);
            $parts[3] = '***';

            return implode('.', $parts);
        }

        return substr($ip, 0, max(strlen($ip) - 4, 2)) . '****';
    }
}
