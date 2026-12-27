<?php

use Illuminate\Support\Facades\Route;

Route::get('/health', fn () => response()->json([
    'success' => true,
    'data' => ['status' => 'ok', 'time' => now()->toIso8601String()],
    'message' => '',
    'errors' => (object) [],
]));

// Modular domain route files (one file per domain module)
require __DIR__.'/api/auth.php';

Route::middleware(['auth.token', 'throttle:api'])->group(function () {
    require __DIR__.'/api/dashboard.php';
    require __DIR__.'/api/animals.php';
    require __DIR__.'/api/milk.php';
    require __DIR__.'/api/sales.php';
    require __DIR__.'/api/feed.php';
    require __DIR__.'/api/inventory.php';
    require __DIR__.'/api/veterinary.php';
    require __DIR__.'/api/breeding.php';
    require __DIR__.'/api/finance.php';
    require __DIR__.'/api/reports.php';
    require __DIR__.'/api/notifications.php';
    require __DIR__.'/api/admin.php';
    require __DIR__.'/api/invitations.php';
    require __DIR__.'/api/edit_requests.php';
    require __DIR__.'/api/doctor_panel.php';
});
