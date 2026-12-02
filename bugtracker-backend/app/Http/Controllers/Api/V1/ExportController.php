<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\IssueExportService;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExportController extends Controller
{
    public function __construct(
        protected IssueExportService $exportService
    ) {
    }

    /**
     * Stream CSV export with UTF-8 BOM for Persian Excel support.
     */
    public function exportCsv(Request $request): StreamedResponse
    {
        /** @var User|null $actor */
        $actor = $request->user();

        return $this->exportService->exportCsv(
            actor: $actor,
            ipAddress: $request->ip()
        );
    }
}
