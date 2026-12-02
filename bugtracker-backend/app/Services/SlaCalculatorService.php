<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\IssueSeverity;
use App\Models\Issue;
use Carbon\Carbon;

class SlaCalculatorService
{
    /**
     * Calculate deadline based on severity.
     */
    public function calculateDeadline(IssueSeverity $severity, ?Carbon $from = null): Carbon
    {
        $base = $from ? $from->copy() : Carbon::now();

        return $base->addHours($severity->slaHours());
    }

    /**
     * Evaluate current SLA status for an issue.
     * Returns: 'within_sla' | 'nearing_breach' | 'breached'
     */
    public function evaluateSlaStatus(Issue $issue): string
    {
        $deadline = Carbon::parse($issue->sla_deadline_at);
        $createdAt = Carbon::parse($issue->created_at);

        if ($issue->resolved_at) {
            $resolvedAt = Carbon::parse($issue->resolved_at);

            return $resolvedAt->greaterThan($deadline) ? 'breached' : 'within_sla';
        }

        $now = Carbon::now();

        if ($now->greaterThan($deadline)) {
            return 'breached';
        }

        $totalSeconds = max($deadline->diffInSeconds($createdAt), 1);
        $remainingSeconds = max($deadline->diffInSeconds($now, false), 0);
        $remainingRatio = $remainingSeconds / $totalSeconds;

        // Breached soon if remaining time is under 25% of original window or under 2 hours
        if ($remainingRatio <= 0.25 || $remainingSeconds <= 7200) {
            return 'nearing_breach';
        }

        return 'within_sla';
    }

    /**
     * Generate the next sequential issue code (e.g. BUG-1001, BUG-1002).
     */
    public function generateSequentialCode(): string
    {
        /** @var Issue|null $latest */
        $latest = Issue::orderByDesc('id')->first();

        if (! $latest) {
            return 'BUG-1001';
        }

        if (preg_match('/BUG-(\d+)/', $latest->code, $matches)) {
            $next = ((int) $matches[1]) + 1;
            return "BUG-{$next}";
        }

        $next = 1000 + $latest->id + 1;
        return "BUG-{$next}";
    }
}
