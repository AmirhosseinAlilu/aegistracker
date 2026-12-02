<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\AnalyticsService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;

class AnalyticsController extends Controller
{
    use ApiResponse;

    public function __construct(
        protected AnalyticsService $analyticsService
    ) {
    }

    /**
     * Get executive dashboard analytics and SLA performance metrics.
     */
    public function dashboard(): JsonResponse
    {
        $metrics = $this->analyticsService->getExecutiveDashboard();

        return $this->successResponse(
            $metrics,
            'Executive analytics metrics retrieved successfully.'
        );
    }
}
