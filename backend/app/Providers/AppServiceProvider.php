<?php

namespace App\Providers;

use App\Events\UserDeactivated;
use App\Listeners\RevokeUserTokens;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        Event::listen(UserDeactivated::class, RevokeUserTokens::class);

        RateLimiter::for('login', function (Request $r) {
            $key = strtolower((string) ($r->input('login') ?: $r->input('email') ?: 'anon'));
            return Limit::perMinute(10)->by($r->ip().'|'.$key);
        });

        RateLimiter::for('api', fn (Request $r) => Limit::perMinute(120)->by((string) ($r->user()?->id ?: $r->ip())));

        RateLimiter::for('payments', fn (Request $r) => Limit::perMinute(20)->by((string) ($r->user()?->id ?: $r->ip())));
    }
}
