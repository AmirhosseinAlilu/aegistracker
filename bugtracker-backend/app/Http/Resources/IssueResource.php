<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Issue;
use App\Models\User;
use App\Services\SlaCalculatorService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Issue
 */
class IssueResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $slaCalculator = app(SlaCalculatorService::class);
        $slaStatus = $slaCalculator->evaluateSlaStatus($this->resource);
        /** @var User|null $viewer */
        $viewer = $request->user();

        return [
            'id' => $this->id,
            'code' => $this->code,
            'title' => $this->title,
            'description' => $this->description,
            'affected_service' => $this->affected_service,
            'technical_root_cause' => $this->technical_root_cause,
            'category' => [
                'value' => $this->category->value,
                'label' => $this->category->label(),
            ],
            'severity' => [
                'value' => $this->severity->value,
                'label' => $this->severity->label(),
                'sla_hours' => $this->severity->slaHours(),
            ],
            'status' => [
                'value' => $this->status->value,
                'label' => $this->status->label(),
            ],
            'sla_status' => $slaStatus,
            'sla_deadline_at' => $this->sla_deadline_at?->toIso8601String(),
            'resolved_at' => $this->resolved_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'reporter' => $this->reporter ? $this->formatUserSummary($this->reporter, $viewer) : null,
            'assignee' => $this->assignee ? $this->formatUserSummary($this->assignee, $viewer) : null,
        ];
    }

    /**
     * Minimize PII leakage: only expose email to privileged admins/auditors or the user themselves.
     *
     * @return array<string, mixed>
     */
    protected function formatUserSummary(User $targetUser, ?User $viewer): array
    {
        $canViewEmail = $viewer !== null && (
            $viewer->id === $targetUser->id
            || $viewer->hasPermission('manage_permissions')
            || $viewer->hasPermission('view_audit_logs')
        );

        $data = [
            'id' => $targetUser->id,
            'name' => $targetUser->name,
            'avatar_url' => $targetUser->avatar_url,
            'title' => $targetUser->title,
            'role' => $targetUser->role?->name,
        ];

        if ($canViewEmail) {
            $data['email'] = $targetUser->email;
        }

        return $data;
    }
}
