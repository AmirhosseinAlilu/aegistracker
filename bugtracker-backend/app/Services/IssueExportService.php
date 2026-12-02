<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\RoleSlug;
use App\Models\Issue;
use App\Models\User;
use Carbon\Carbon;
use Symfony\Component\HttpFoundation\StreamedResponse;

class IssueExportService
{
    public function __construct(
        protected SlaCalculatorService $slaCalculator,
        protected AuditLoggerService $auditLogger
    ) {
    }

    /**
     * Sanitize cell value to prevent CSV / Spreadsheet Formula Injection (CWE-1236),
     * including payloads preceded by whitespace or control characters.
     */
    protected function sanitizeCsvCell(mixed $value): string
    {
        $str = (string) ($value ?? '');

        if ($str === '') {
            return '';
        }

        $dangerousPrefixes = ['=', '+', '-', '@', "\t", "\r", "\n"];

        if (
            in_array($str[0], $dangerousPrefixes, true)
            || preg_match('/^[\s\x00-\x1F]*[=+\-@]/', $str) === 1
        ) {
            return "'" . $str;
        }

        return $str;
    }

    /**
     * Generate a StreamedResponse containing UTF-8 BOM CSV with formula-safe cells.
     */
    public function exportCsv(?User $actor = null, ?string $ipAddress = null): StreamedResponse
    {
        $filename = 'issues_export_' . Carbon::now()->format('Y-m-d_H-i-s') . '.csv';

        $this->auditLogger->log(
            actor: $actor,
            actorRoleLabel: $actor?->role?->name ?? 'Anonymous',
            ipAddress: $ipAddress ?? '127.0.0.1',
            actionType: 'exported',
            subjectType: Issue::class,
            subjectCode: 'ALL',
            description: "Exported issues CSV report by '" . ($actor?->name ?? 'System') . "'.",
            diffJson: [
                'filename' => $filename,
                'exported_at' => Carbon::now()->toIso8601String(),
            ]
        );

        $headers = [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'Pragma' => 'no-cache',
            'Cache-Control' => 'must-revalidate, post-check=0, pre-check=0',
            'Expires' => '0',
            'X-Content-Type-Options' => 'nosniff',
        ];

        return new StreamedResponse(function () use ($actor): void {
            $handle = fopen('php://output', 'w');

            if ($handle === false) {
                return;
            }

            // Write UTF-8 BOM for clean Excel encoding support
            fwrite($handle, "\xEF\xBB\xBF");

            fputcsv($handle, [
                'ID',
                'Issue Code',
                'Title',
                'Category',
                'Severity',
                'Status',
                'Affected Service',
                'Reporter',
                'Assignee',
                'SLA Deadline (UTC)',
                'Resolved At (UTC)',
                'SLA Status',
                'Created At (UTC)',
            ]);

            $query = Issue::with(['reporter', 'assignee'])->orderByDesc('id');

            if ($actor && $actor->role?->slug === RoleSlug::REPORTER->value) {
                $query->where('reporter_id', $actor->id);
            }

            $query->chunk(100, function ($issues) use ($handle): void {
                foreach ($issues as $issue) {
                    $slaStatus = match ($this->slaCalculator->evaluateSlaStatus($issue)) {
                        'within_sla' => 'Within SLA',
                        'nearing_breach' => 'Nearing Breach',
                        default => 'Breached',
                    };

                    fputcsv($handle, [
                        $this->sanitizeCsvCell($issue->id),
                        $this->sanitizeCsvCell($issue->code),
                        $this->sanitizeCsvCell($issue->title),
                        $this->sanitizeCsvCell($issue->category?->label() ?? ''),
                        $this->sanitizeCsvCell($issue->severity?->label() ?? ''),
                        $this->sanitizeCsvCell($issue->status?->label() ?? ''),
                        $this->sanitizeCsvCell($issue->affected_service ?? ''),
                        $this->sanitizeCsvCell($issue->reporter?->name ?? 'Unknown'),
                        $this->sanitizeCsvCell($issue->assignee?->name ?? 'Unassigned'),
                        $this->sanitizeCsvCell($issue->sla_deadline_at ? Carbon::parse($issue->sla_deadline_at)->format('Y-m-d H:i') : '-'),
                        $this->sanitizeCsvCell($issue->resolved_at ? Carbon::parse($issue->resolved_at)->format('Y-m-d H:i') : 'Unresolved'),
                        $this->sanitizeCsvCell($slaStatus),
                        $this->sanitizeCsvCell($issue->created_at ? Carbon::parse($issue->created_at)->format('Y-m-d H:i') : ''),
                    ]);
                }
            });

            fclose($handle);
        }, 200, $headers);
    }
}
