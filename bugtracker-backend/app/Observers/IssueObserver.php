<?php

declare(strict_types=1);

namespace App\Observers;

use App\Enums\IssueStatus;
use App\Models\Issue;
use App\Services\AuditLoggerService;

class IssueObserver
{
    public function __construct(
        protected AuditLoggerService $auditLogger
    ) {
    }

    /**
     * Handle the Issue "created" event.
     */
    public function created(Issue $issue): void
    {
        $severityLabel = $issue->severity?->label() ?? 'Unknown';

        $this->auditLogger->log(
            actionType: 'created',
            subjectType: Issue::class,
            subjectCode: $issue->code,
            description: "Created issue '{$issue->code}' ({$issue->title}) with severity '{$severityLabel}'.",
            diffJson: [
                'new' => [
                    'code' => $issue->code,
                    'title' => $issue->title,
                    'category' => $issue->category?->value,
                    'severity' => $issue->severity?->value,
                    'status' => $issue->status?->value,
                    'assignee_id' => $issue->assignee_id,
                ],
            ]
        );
    }

    /**
     * Handle the Issue "updated" event.
     */
    public function updated(Issue $issue): void
    {
        $changes = $issue->getChanges();
        unset($changes['updated_at']);

        if (empty($changes)) {
            return;
        }

        $old = [];
        $new = [];

        foreach ($changes as $field => $newValue) {
            $original = $issue->getOriginal($field);
            $old[$field] = $original instanceof \BackedEnum ? $original->value : $original;
            $new[$field] = $newValue instanceof \BackedEnum ? $newValue->value : $newValue;
        }

        $isStatusChange = array_key_exists('status', $changes);
        $actionType = $isStatusChange ? 'status_updated' : 'updated';

        if ($isStatusChange) {
            $oldStatus = $old['status'] ?? '';
            $newStatus = $new['status'] ?? '';
            $oldLabel = IssueStatus::tryFrom((string) $oldStatus)?->label() ?? $oldStatus;
            $newLabel = IssueStatus::tryFrom((string) $newStatus)?->label() ?? $newStatus;
            $description = "Changed status of '{$issue->code}' from '{$oldLabel}' to '{$newLabel}'.";
        } else {
            $description = "Updated metadata or triage fields for '{$issue->code}'.";
        }

        $this->auditLogger->log(
            actionType: $actionType,
            subjectType: Issue::class,
            subjectCode: $issue->code,
            description: $description,
            diffJson: [
                'old' => $old,
                'new' => $new,
            ]
        );
    }

    /**
     * Handle the Issue "deleted" event.
     */
    public function deleted(Issue $issue): void
    {
        $this->auditLogger->log(
            actionType: 'deleted',
            subjectType: Issue::class,
            subjectCode: $issue->code,
            description: "Deleted issue '{$issue->code}' ({$issue->title}).",
            diffJson: [
                'old' => [
                    'code' => $issue->code,
                    'title' => $issue->title,
                    'category' => $issue->category?->value,
                    'severity' => $issue->severity?->value,
                    'status' => $issue->status?->value,
                ],
            ]
        );
    }
}
