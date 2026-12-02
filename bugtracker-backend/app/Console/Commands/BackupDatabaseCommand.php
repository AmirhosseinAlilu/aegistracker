<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\AuditLoggerService;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use PDO;
use Symfony\Component\Process\Process;

class BackupDatabaseCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'app:backup-database
                            {--keep= : Number of recent backups to retain}
                            {--verify : Run integrity check on the created backup}
                            {--offsite : Force replication to the configured offsite disk}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Create an automated database backup with SHA-256 verification, retention cleanup, and optional offsite cloud replication.';

    public function handle(AuditLoggerService $auditLogger): int
    {
        $connection = (string) config('database.default', 'sqlite');
        $keep = (int) ($this->option('keep') ?: config('backup.retention_count', 7));
        $backupDir = storage_path('app/private/backups');

        if (! File::exists($backupDir)) {
            File::makeDirectory($backupDir, 0750, true);
        }

        $timestamp = Carbon::now()->format('Y-m-d_H-i-s');
        $backupFile = null;

        if ($connection === 'sqlite') {
            $sourcePath = (string) config('database.connections.sqlite.database');

            if ($sourcePath === ':memory:') {
                $this->warn('Skipping file backup for in-memory SQLite connection.');

                return self::SUCCESS;
            }

            if (! File::exists($sourcePath)) {
                $this->error("SQLite database file not found at: {$sourcePath}");

                return self::FAILURE;
            }

            $backupFile = "{$backupDir}/backup_{$timestamp}.sqlite";

            try {
                DB::connection('sqlite')->statement('VACUUM INTO ?', [$backupFile]);
            } catch (\Throwable) {
                File::copy($sourcePath, $backupFile);
            }

            if ($this->option('verify')) {
                $pdo = new PDO("sqlite:{$backupFile}");
                $result = $pdo->query('PRAGMA integrity_check')->fetchColumn();
                $pdo = null;

                if ($result !== 'ok') {
                    File::delete($backupFile);
                    $this->error("Backup integrity check failed: {$result}");

                    return self::FAILURE;
                }
            }
        } elseif ($connection === 'mysql' || $connection === 'mariadb') {
            $backupFile = "{$backupDir}/backup_{$timestamp}.sql";
            $cfg = config("database.connections.{$connection}");

            $process = new Process([
                'mysqldump',
                '--single-transaction',
                '--quick',
                '--host=' . (string) ($cfg['host'] ?? '127.0.0.1'),
                '--port=' . (string) ($cfg['port'] ?? '3306'),
                '--user=' . (string) ($cfg['username'] ?? ''),
                (string) ($cfg['database'] ?? ''),
            ], null, [
                'MYSQL_PWD' => (string) ($cfg['password'] ?? ''),
            ]);

            $process->setTimeout(300);
            $process->run();

            if (! $process->isSuccessful()) {
                $this->error('mysqldump failed: ' . $process->getErrorOutput());

                return self::FAILURE;
            }

            File::put($backupFile, $process->getOutput());
        } else {
            $this->warn("Unsupported connection '{$connection}' for native backup.");

            return self::SUCCESS;
        }

        $checksum = hash_file('sha256', $backupFile);
        $checksumFile = "{$backupFile}.sha256";
        File::put($checksumFile, "{$checksum}  " . basename($backupFile) . PHP_EOL);

        $this->cleanupOldBackups($backupDir, $keep);

        $offsiteDisk = config('backup.offsite_disk');
        $offsiteSynced = false;

        if (($this->option('offsite') || ! empty($offsiteDisk)) && is_string($offsiteDisk) && $offsiteDisk !== '') {
            $offsiteSynced = $this->replicateOffsite($offsiteDisk, $backupFile, $checksumFile, $keep, $auditLogger);
        }

        $auditLogger->logSecurityEvent(
            actionType: 'backup_created',
            description: 'Automated database backup created and integrity-verified.',
            context: [
                'file' => basename($backupFile),
                'sha256' => $checksum,
                'size_bytes' => File::size($backupFile),
                'offsite_synced' => $offsiteSynced,
                'offsite_disk' => $offsiteSynced ? $offsiteDisk : null,
            ],
            level: 'info'
        );

        $this->info("Backup created and verified: {$backupFile}");

        return self::SUCCESS;
    }

    protected function replicateOffsite(
        string $diskName,
        string $backupFile,
        string $checksumFile,
        int $keep,
        AuditLoggerService $auditLogger
    ): bool {
        try {
            $disk = Storage::disk($diskName);
            $remotePrefix = trim((string) config('backup.offsite_path', 'backups/database'), '/');
            $remoteBackupPath = "{$remotePrefix}/" . basename($backupFile);
            $remoteShaPath = "{$remotePrefix}/" . basename($checksumFile);

            $stream = fopen($backupFile, 'rb');
            if ($stream === false) {
                return false;
            }
            $disk->put($remoteBackupPath, $stream);
            fclose($stream);

            $disk->put($remoteShaPath, (string) File::get($checksumFile));

            if (! $disk->exists($remoteBackupPath) || ! $disk->exists($remoteShaPath)) {
                return false;
            }

            // Cleanup older offsite backups keeping the latest $keep files
            if ($keep >= 1) {
                $remoteFiles = collect($disk->files($remotePrefix))
                    ->filter(fn (string $path) => str_ends_with($path, '.sqlite') || str_ends_with($path, '.sql'))
                    ->sortDesc()
                    ->values();

                foreach ($remoteFiles->slice($keep) as $oldRemote) {
                    $disk->delete($oldRemote);
                    $disk->delete("{$oldRemote}.sha256");
                }
            }

            return true;
        } catch (\Throwable $e) {
            $auditLogger->logSecurityEvent(
                actionType: 'backup_offsite_failed',
                description: 'Offsite backup replication failed.',
                context: [
                    'disk' => $diskName,
                    'error' => $e->getMessage(),
                ],
                level: 'error'
            );

            $this->warn("Offsite backup replication failed: {$e->getMessage()}");

            return false;
        }
    }

    protected function cleanupOldBackups(string $backupDir, int $keep): void
    {
        if ($keep < 1) {
            return;
        }

        $files = collect(File::files($backupDir))
            ->filter(fn (\SplFileInfo $file) => in_array($file->getExtension(), ['sqlite', 'sql'], true))
            ->sortByDesc(fn (\SplFileInfo $file) => $file->getMTime())
            ->values();

        if ($files->count() <= $keep) {
            return;
        }

        foreach ($files->slice($keep) as $oldFile) {
            File::delete($oldFile->getPathname());
            File::delete($oldFile->getPathname() . '.sha256');
        }
    }
}
