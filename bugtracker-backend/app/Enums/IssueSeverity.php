<?php

declare(strict_types=1);

namespace App\Enums;

enum IssueSeverity: string
{
    case CRITICAL = 'critical';
    case HIGH = 'high';
    case MEDIUM = 'medium';
    case LOW = 'low';

    /**
     * Get allowed SLA resolution window in hours.
     */
    public function slaHours(): int
    {
        return match ($this) {
            self::CRITICAL => 4,
            self::HIGH => 12,
            self::MEDIUM => 24,
            self::LOW => 72,
        };
    }

    /**
     * Get display label for the severity level.
     */
    public function label(): string
    {
        return match ($this) {
            self::CRITICAL => 'Critical',
            self::HIGH => 'High',
            self::MEDIUM => 'Medium',
            self::LOW => 'Low',
        };
    }
}
