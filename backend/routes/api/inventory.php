<?php

use App\Http\Controllers\Api\InventoryController;
use Illuminate\Support\Facades\Route;

Route::get('/inventory-items', [InventoryController::class, 'index'])->middleware('permission:inventory.read');
Route::post('/inventory-items', [InventoryController::class, 'store'])->middleware('permission:inventory.write');
Route::get('/stock-movements', [InventoryController::class, 'movementsIndex'])->middleware('permission:inventory.read');
Route::post('/stock-movements', [InventoryController::class, 'movementsStore'])->middleware('permission:inventory.write');
