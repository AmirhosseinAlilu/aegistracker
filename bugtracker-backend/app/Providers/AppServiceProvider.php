<?php

declare(strict_types=1);

namespace App\Providers;

use App\Models\Issue;
use App\Observers\IssueObserver;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Issue::observe(IssueObserver::class);

        RateLimiter::for('api', function (Request $request): Limit {
            $key = $request->user()?->id ? 'user:' . $request->user()->id : 'ip:' . $request->ip();

            return Limit::perMinute(60)->by($key);
        });

        RateLimiter::for('auth-strict', function (Request $request): Limit {
            $routeKey = $request->path() . '|' . ($request->user()?->id ?? $request->ip());

            return Limit::perMinute(10)->by($routeKey);
        });

        RateLimiter::for('auth-forgot', function (Request $request): Limit {
            return Limit::perMinute(5)->by('forgot:' . $request->ip());
        });

        RateLimiter::for('demo-switch', function (Request $request): Limit {
            return Limit::perMinute(10)->by('demo:' . $request->ip());
        });

        RateLimiter::for('rbac-toggle', function (Request $request): Limit {
            $key = $request->user()?->id ? 'rbac:' . $request->user()->id : 'rbac:' . $request->ip();

            return Limit::perMinute(30)->by($key);
        });

        RateLimiter::for('export', function (Request $request): Limit {
            $key = $request->user()?->id ? 'export:' . $request->user()->id : 'export:' . $request->ip();

            return Limit::perMinute(10)->by($key);
        });
    }
}
