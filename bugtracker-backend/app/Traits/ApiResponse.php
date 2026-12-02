<?php

declare(strict_types=1);

namespace App\Traits;

use Illuminate\Http\JsonResponse;

trait ApiResponse
{
    /**
     * Return a standardized success JSON response.
     *
     * @param mixed $data
     * @param string $message
     * @param int $code
     * @param array<string, mixed> $meta
     * @return JsonResponse
     */
    public function successResponse(
        mixed $data = null,
        string $message = 'Operation completed successfully.',
        int $code = 200,
        array $meta = []
    ): JsonResponse {
        return response()->json([
            'status' => 'success',
            'message' => $message,
            'data' => $data,
            'meta' => empty($meta) ? (object) [] : $meta,
        ], $code);
    }

    /**
     * Return a standardized error JSON response.
     *
     * @param string $message
     * @param int $code
     * @param mixed $errors
     * @return JsonResponse
     */
    public function errorResponse(
        string $message = 'An error occurred while processing the request.',
        int $code = 400,
        mixed $errors = null
    ): JsonResponse {
        return response()->json([
            'status' => 'error',
            'message' => $message,
            'data' => null,
            'meta' => [
                'errors' => $errors,
            ],
        ], $code);
    }
}
