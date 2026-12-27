<?php

use App\Http\Controllers\Api\MilkProductionController;
use Illuminate\Support\Facades\Route;

Route::get('/milk-productions', [MilkProductionController::class, 'index'])->middleware('permission:milk.read');
Route::post('/milk-productions', [MilkProductionController::class, 'store'])->middleware('permission:milk.write');
Route::put('/milk-productions/{id}', [MilkProductionController::class, 'update'])->middleware('permission:milk.write');
