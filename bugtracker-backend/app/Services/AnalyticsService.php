<?php

declare(strict_types=1);

namespace App\Services;

use App\Enums\IssueCategory;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Models\Issue;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;

class AnalyticsService
{
    /**
     * Get executive dashboard analytics with caching.
     *
     * @return array<string, mixed>
     */
    public function getExecutiveDashboard(): array
    {
        return Cache::remember('executive_dashboard_metrics', 300, function (): array {
            $totalIssues = Issue::count();
            $resolvedIssuesCount = Issue::where('status', IssueStatus::RESOLVED)->count();
            $activeIssuesCount = Issue::where('status', '!=', IssueStatus::RESOLVED)->count();

            $resolutionRate = $totalIssues > 0
                ? round(($resolvedIssuesCount / $totalIssues) * 100, 1)
                : 0.0;

            // MTTR (Mean Time to Resolution) in hours
            $resolvedIssues = Issue::where('status', IssueStatus::RESOLVED)
                ->whereNotNull('resolved_at')
                ->get(['created_at', 'resolved_at', 'sla_deadline_at']);

            $totalMttrHours = 0.0;
            $compliantCount = 0;

            foreach ($resolvedIssues as $issue) {
                $createdAt = Carbon::parse($issue->created_at);
                $resolvedAt = Carbon::parse($issue->resolved_at);
                $deadlineAt = Carbon::parse($issue->sla_deadline_at);

                $hours = max($resolvedAt->diffInMinutes($createdAt) / 60, 0.1);
                $totalMttrHours += $hours;

                if ($resolvedAt->lessThanOrEqualTo($deadlineAt)) {
                    $compliantCount++;
                }
            }

            $averageMttrHours = $resolvedIssues->count() > 0
                ? round($totalMttrHours / $resolvedIssues->count(), 1)
                : 0.0;

            $slaComplianceRate = $resolvedIssues->count() > 0
                ? round(($compliantCount / $resolvedIssues->count()) * 100, 1)
                : 100.0;

            // 6 Months Creation vs Resolution Trend
            $trend = [];
            for ($i = 5; $i >= 0; $i--) {
                $monthDate = Carbon::now()->subMonths($i);
                $startOfMonth = $monthDate->copy()->startOfMonth();
                $endOfMonth = $monthDate->copy()->endOfMonth();

                $createdCount = Issue::whereBetween('created_at', [$startOfMonth, $endOfMonth])->count();
                $resolvedCount = Issue::whereNotNull('resolved_at')
                    ->whereBetween('resolved_at', [$startOfMonth, $endOfMonth])
                    ->count();

                $trend[] = [
                    'year_month' => $monthDate->format('Y-m'),
                    'label' => $monthDate->format('M Y'),
                    'created_count' => $createdCount,
                    'resolved_count' => $resolvedCount,
                ];
            }

            // Severity Breakdown
            $severityBreakdown = [];
            foreach (IssueSeverity::cases() as $severity) {
                $count = Issue::where('severity', $severity->value)->count();
                $pct = $totalIssues > 0 ? round(($count / $totalIssues) * 100, 1) : 0.0;
                $severityBreakdown[] = [
                    'severity' => $severity->value,
                    'label' => $severity->label(),
                    'count' => $count,
                    'percentage' => $pct,
                ];
            }

            // Category Breakdown
            $categoryBreakdown = [];
            foreach (IssueCategory::cases() as $category) {
                $count = Issue::where('category', $category->value)->count();
                $pct = $totalIssues > 0 ? round(($count / $totalIssues) * 100, 1) : 0.0;
                $categoryBreakdown[] = [
                    'category' => $category->value,
                    'label' => $category->label(),
                    'count' => $count,
                    'percentage' => $pct,
                ];
            }

            return [
                'summary' => [
                    'total_issues' => $totalIssues,
                    'active_issues' => $activeIssuesCount,
                    'resolved_issues' => $resolvedIssuesCount,
                    'resolution_rate' => $resolutionRate,
                    'average_mttr_hours' => $averageMttrHours,
                    'sla_compliance_rate' => $slaComplianceRate,
                ],
                'trend_6_months' => $trend,
                'breakdown_by_severity' => $severityBreakdown,
                'breakdown_by_category' => $categoryBreakdown,
            ];
        });
    }

    /**
     * Clear executive analytics cache.
     */
    public function clearCache(): void
    {
        Cache::forget('executive_dashboard_metrics');
    }
}
