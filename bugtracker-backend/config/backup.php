<?php

declare(strict_types=1);

return [
    /*
    |--------------------------------------------------------------------------
    | Offsite / Cloud Backup Disk
    |--------------------------------------------------------------------------
    |
    | Configure an external filesystem disk (such as 's3') to automatically
    | replicate verified database backups outside the application server.
    |
    */
    'offsite_disk' => env('BACKUP_OFFSITE_DISK'),

    'offsite_path' => env('BACKUP_OFFSITE_PATH', 'backups/database'),

    'retention_count' => (int) env('BACKUP_RETENTION_COUNT', 7),
];
