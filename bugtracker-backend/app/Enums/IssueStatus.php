<?php

declare(strict_types=1);

namespace App\Enums;

enum IssueStatus: string
{
    case OPEN = 'open';
    case IN_PROGRESS = 'in_progress';
    case QA_REVIEW = 'qa_review';
    case RESOLVED = 'resolved';

    /**
     * Get display label for the issue workflow status.
     */
    public function label(): string
    {
        return match ($this) {
            self::OPEN => 'Open',
            self::IN_PROGRESS => 'In Progress',
            self::QA_REVIEW => 'QA Review',
            self::RESOLVED => 'Resolved',
        };
    }
}
