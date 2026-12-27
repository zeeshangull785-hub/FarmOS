<?php

use App\Http\Controllers\Api\EditRequestController;
use Illuminate\Support\Facades\Route;

Route::get('/edit-requests', [EditRequestController::class, 'index']);
Route::post('/edit-requests', [EditRequestController::class, 'store']);
Route::post('/edit-requests/{id}/approve', [EditRequestController::class, 'approve']);
Route::post('/edit-requests/{id}/reject', [EditRequestController::class, 'reject']);
