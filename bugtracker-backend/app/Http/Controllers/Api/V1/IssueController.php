<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Enums\IssueCategory;
use App\Enums\IssueSeverity;
use App\Enums\IssueStatus;
use App\Enums\RoleSlug;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreIssueRequest;
use App\Http\Requests\UpdateIssueRequest;
use App\Http\Resources\IssueResource;
use App\Models\Issue;
use App\Models\User;
use App\Services\AnalyticsService;
use App\Services\SlaCalculatorService;
use App\Traits\ApiResponse;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class IssueController extends Controller
{
    use ApiResponse;

    private const MAX_KANBAN_ITEMS = 200;

    public function __construct(
        protected SlaCalculatorService $slaCalculator,
        protected AnalyticsService $analyticsService
    ) {
    }

    /**
     * List issues with validated filters, row-level scoping, safe search, and capped Kanban layout.
     */
    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'status' => ['sometimes', 'nullable', 'string', 'max:50'],
            'severity' => ['sometimes', 'nullable', 'string', 'max:50'],
            'category' => ['sometimes', 'nullable', 'string', 'max:50'],
            'assignee_id' => ['sometimes', 'nullable', 'integer'],
            'sla_breached' => ['sometimes', 'nullable'],
            'q' => ['sometimes', 'nullable', 'string', 'max:100'],
            'per_page' => ['sometimes', 'nullable', 'integer', 'min:1', 'max:100'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $query = Issue::with(['reporter.role', 'assignee.role']);

        // IDOR Mitigation: Reporters without elevated permissions only see issues they created
        $isPrivileged = $actor->role?->slug !== RoleSlug::REPORTER->value
            || $actor->hasPermission('update_issue_status')
            || $actor->hasPermission('delete_issue')
            || $actor->hasPermission('view_audit_logs');

        if (! $isPrivileged) {
            $query->where('reporter_id', $actor->id);
        }

        if ($request->filled('status')) {
            $query->where('status', (string) $request->query('status'));
        }

        if ($request->filled('severity')) {
            $query->where('severity', (string) $request->query('severity'));
        }

        if ($request->filled('category')) {
            $query->where('category', (string) $request->query('category'));
        }

        if ($request->filled('assignee_id')) {
            $query->where('assignee_id', (int) $request->query('assignee_id'));
        }

        if ($request->boolean('sla_breached')) {
            $now = Carbon::now();
            $query->where(function (Builder $q) use ($now): void {
                $q->whereNull('resolved_at')->where('sla_deadline_at', '<', $now)
                    ->orWhere(function (Builder $subQ): void {
                        $subQ->whereNotNull('resolved_at')->whereColumn('resolved_at', '>', 'sla_deadline_at');
                    });
            });
        }

        if ($request->filled('q')) {
            $rawTerm = trim((string) $request->query('q'));
            $escapedTerm = addcslashes($rawTerm, '%_');

            $query->where(function (Builder $q) use ($escapedTerm): void {
                $q->where('code', 'like', "%{$escapedTerm}%")
                    ->orWhere('title', 'like', "%{$escapedTerm}%")
                    ->orWhere('description', 'like', "%{$escapedTerm}%")
                    ->orWhere('affected_service', 'like', "%{$escapedTerm}%");
            });
        }

        // Kanban Board View (Capped to prevent memory DoS)
        if ($request->query('view') === 'kanban' || $request->boolean('kanban')) {
            $totalMatching = (clone $query)->count();
            $issues = $query->orderByDesc('created_at')->limit(self::MAX_KANBAN_ITEMS)->get();

            $kanban = [
                IssueStatus::OPEN->value => [],
                IssueStatus::IN_PROGRESS->value => [],
                IssueStatus::QA_REVIEW->value => [],
                IssueStatus::RESOLVED->value => [],
            ];

            foreach ($issues as $issue) {
                $statusKey = $issue->status instanceof IssueStatus ? $issue->status->value : (string) $issue->status;
                if (isset($kanban[$statusKey])) {
                    $kanban[$statusKey][] = new IssueResource($issue);
                }
            }

            return $this->successResponse($kanban, 'Kanban board issues retrieved successfully.', 200, [
                'total' => $totalMatching,
                'returned' => $issues->count(),
                'truncated' => $totalMatching > self::MAX_KANBAN_ITEMS,
                'columns' => [
                    'open' => count($kanban['open']),
                    'in_progress' => count($kanban['in_progress']),
                    'qa_review' => count($kanban['qa_review']),
                    'resolved' => count($kanban['resolved']),
                ],
            ]);
        }

        $perPage = min(max((int) $request->query('per_page', 15), 1), 100);
        $paginator = $query->orderByDesc('id')->paginate($perPage);

        return $this->successResponse(
            IssueResource::collection($paginator->items()),
            'Issues list retrieved successfully.',
            200,
            [
                'current_page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
            ]
        );
    }

    /**
     * Show a single issue with ownership authorization check.
     */
    public function show(Issue $issue): JsonResponse
    {
        Gate::authorize('view', $issue);

        $issue->load(['reporter.role', 'assignee.role']);

        return $this->successResponse(
            new IssueResource($issue),
            'Issue details retrieved successfully.'
        );
    }

    /**
     * Store a newly created issue.
     */
    public function store(StoreIssueRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $severity = IssueSeverity::from($validated['severity']);
        $now = Carbon::now();

        $code = $this->slaCalculator->generateSequentialCode();
        $deadline = $this->slaCalculator->calculateDeadline($severity, $now);

        /** @var User $actor */
        $actor = $request->user();

        $issue = Issue::create([
            'code' => $code,
            'title' => $validated['title'],
            'description' => $validated['description'],
            'affected_service' => $validated['affected_service'] ?? null,
            'technical_root_cause' => $validated['technical_root_cause'] ?? null,
            'category' => $validated['category'],
            'severity' => $severity,
            'status' => IssueStatus::OPEN,
            'reporter_id' => $actor->id,
            'assignee_id' => $validated['assignee_id'] ?? null,
            'sla_deadline_at' => $deadline,
            'resolved_at' => null,
        ]);

        $this->analyticsService->clearCache();
        $issue->load(['reporter.role', 'assignee.role']);

        return $this->successResponse(
            new IssueResource($issue),
            "Issue {$code} created with SLA deadline calculated.",
            201
        );
    }

    /**
     * Update status, assignee, RCA, or (for managers) severity/metadata of an existing issue.
     */
    public function update(UpdateIssueRequest $request, Issue $issue): JsonResponse
    {
        $validated = $request->validated();

        $metadataFields = ['severity', 'title', 'description', 'category', 'affected_service'];
        $attemptsMetadataChange = false;
        foreach ($metadataFields as $field) {
            if (array_key_exists($field, $validated)) {
                $currentValue = $issue->{$field} instanceof \BackedEnum ? $issue->{$field}->value : $issue->{$field};
                if ((string) $validated[$field] !== (string) $currentValue) {
                    $attemptsMetadataChange = true;
                    break;
                }
            }
        }

        if ($attemptsMetadataChange) {
            Gate::authorize('updateMetadata', $issue);
        }

        if (isset($validated['status'])) {
            $newStatus = IssueStatus::from($validated['status']);
            if ($newStatus === IssueStatus::RESOLVED && $issue->status !== IssueStatus::RESOLVED) {
                $issue->resolved_at = Carbon::now();
            } elseif ($newStatus !== IssueStatus::RESOLVED && $issue->status === IssueStatus::RESOLVED) {
                $issue->resolved_at = null;
            }
            $issue->status = $newStatus;
        }

        if (isset($validated['severity'])) {
            $newSeverity = IssueSeverity::from($validated['severity']);
            $issue->severity = $newSeverity;
            $issue->sla_deadline_at = $this->slaCalculator->calculateDeadline($newSeverity, $issue->created_at);
        }

        if (isset($validated['title'])) {
            $issue->title = $validated['title'];
        }

        if (isset($validated['description'])) {
            $issue->description = $validated['description'];
        }

        if (array_key_exists('affected_service', $validated)) {
            $issue->affected_service = $validated['affected_service'];
        }

        if (array_key_exists('technical_root_cause', $validated)) {
            $issue->technical_root_cause = $validated['technical_root_cause'];
        }

        if (isset($validated['category'])) {
            $issue->category = IssueCategory::from($validated['category']);
        }

        if (array_key_exists('assignee_id', $validated)) {
            $issue->assignee_id = $validated['assignee_id'];
        }

        $issue->save();
        $this->analyticsService->clearCache();
        $issue->load(['reporter.role', 'assignee.role']);

        return $this->successResponse(
            new IssueResource($issue),
            "Issue {$issue->code} updated successfully."
        );
    }

    /**
     * Delete an issue.
     */
    public function destroy(Request $request, Issue $issue): JsonResponse
    {
        Gate::authorize('delete', $issue);

        $code = $issue->code;
        $issue->delete();
        $this->analyticsService->clearCache();

        return $this->successResponse(
            null,
            "Issue {$code} has been permanently deleted."
        );
    }
}
