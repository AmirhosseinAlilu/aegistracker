<?php

declare(strict_types=1);

namespace App\Enums;

enum IssueCategory: string
{
    case FRONTEND = 'frontend';
    case BACKEND = 'backend';
    case SECURITY = 'security';
    case DATABASE = 'database';
    case UI_UX = 'ui_ux';
    case DEVOPS = 'devops';
    case PERFORMANCE = 'performance';

    /**
     * Get display label for the category.
     */
    public function label(): string
    {
        return match ($this) {
            self::FRONTEND => 'Frontend & Web',
            self::BACKEND => 'Backend & API',
            self::SECURITY => 'Security & Access',
            self::DATABASE => 'Database & Queries',
            self::UI_UX => 'UI / UX',
            self::DEVOPS => 'DevOps & Infrastructure',
            self::PERFORMANCE => 'Performance',
        };
    }
}
