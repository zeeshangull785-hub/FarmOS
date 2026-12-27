<?php

use App\Http\Controllers\Api\CustomerController;
use App\Http\Controllers\Api\MilkSaleController;
use Illuminate\Support\Facades\Route;

Route::get('/customers', [CustomerController::class, 'index'])->middleware('permission:sales.read');
Route::post('/customers', [CustomerController::class, 'store'])->middleware('permission:sales.write');
Route::put('/customers/{id}', [CustomerController::class, 'update'])->middleware('permission:sales.write');

Route::get('/milk-sales', [MilkSaleController::class, 'index'])->middleware('permission:sales.read');
Route::post('/milk-sales', [MilkSaleController::class, 'store'])->middleware('permission:sales.write');
Route::put('/milk-sales/{id}', [MilkSaleController::class, 'update'])->middleware('permission:sales.write');
