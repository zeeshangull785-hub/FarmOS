<?php

use App\Http\Controllers\Api\ReportController;
use Illuminate\Support\Facades\Route;

Route::get('/reports', [ReportController::class, 'catalog'])->middleware('permission:reports.read');
Route::get('/reports/{key}', [ReportController::class, 'show'])->middleware('permission:reports.read');
