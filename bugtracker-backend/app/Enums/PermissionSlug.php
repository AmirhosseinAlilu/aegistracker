<?php

declare(strict_types=1);

namespace App\Enums;

enum PermissionSlug: string
{
    case CREATE_ISSUE = 'create_issue';
    case UPDATE_ISSUE_STATUS = 'update_issue_status';
    case DELETE_ISSUE = 'delete_issue';
    case EXPORT_REPORTS = 'export_reports';
    case VIEW_AUDIT_LOGS = 'view_audit_logs';
    case MANAGE_PERMISSIONS = 'manage_permissions';

    /**
     * Get display label for the permission.
     */
    public function label(): string
    {
        return match ($this) {
            self::CREATE_ISSUE => 'Create Issues',
            self::UPDATE_ISSUE_STATUS => 'Update Status & Assign',
            self::DELETE_ISSUE => 'Delete Issues',
            self::EXPORT_REPORTS => 'Export Reports & Analytics',
            self::VIEW_AUDIT_LOGS => 'View Security Audit Logs',
            self::MANAGE_PERMISSIONS => 'Manage RBAC Matrix',
        };
    }
}
