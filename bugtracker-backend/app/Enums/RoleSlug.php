<?php

declare(strict_types=1);

namespace App\Enums;

enum RoleSlug: string
{
    case SUPER_ADMIN = 'super_admin';
    case DEVELOPER = 'developer';
    case SUPPORT_AGENT = 'support_agent';
    case REPORTER = 'reporter';

    /**
     * Get display label for the role.
     */
    public function label(): string
    {
        return match ($this) {
            self::SUPER_ADMIN => 'Super Admin',
            self::DEVELOPER => 'Senior Developer',
            self::SUPPORT_AGENT => 'Support Engineer',
            self::REPORTER => 'Reporter',
        };
    }
}
