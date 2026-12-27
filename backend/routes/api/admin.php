<?php

use App\Http\Controllers\Api\AdminUserController;
use Illuminate\Support\Facades\Route;

Route::get('/admin/users', [AdminUserController::class, 'index']);
Route::post('/admin/users', [AdminUserController::class, 'store']);
Route::put('/admin/users/{id}/permissions', [AdminUserController::class, 'updatePermissions']);
Route::put('/admin/users/{id}/status', [AdminUserController::class, 'updateStatus']);
Route::get('/admin/activity-logs', [AdminUserController::class, 'activityLogs']);
