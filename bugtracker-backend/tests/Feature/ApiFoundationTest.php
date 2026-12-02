<?php

declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ApiFoundationTest extends TestCase
{
    use RefreshDatabase;

    public function test_api_route_returns_401_json_when_unauthenticated(): void
    {
        $response = $this->getJson('/api/v1/auth/me');

        $response->assertStatus(401)
            ->assertJson([
                'status' => 'error',
                'message' => 'Authentication is required. Please sign in or provide a valid token.',
                'data' => null,
            ]);
    }

    public function test_api_route_returns_401_json_even_without_json_accept_header(): void
    {
        $response = $this->get('/api/v1/exports/issues-csv', [
            'Accept' => 'text/csv',
        ]);

        $response->assertStatus(401)
            ->assertJson([
                'status' => 'error',
                'meta' => [
                    'error_code' => 'UNAUTHENTICATED',
                ],
            ]);
    }
}
