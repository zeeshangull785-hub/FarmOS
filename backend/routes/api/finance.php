<?php

use App\Http\Controllers\Api\FinanceController;
use Illuminate\Support\Facades\Route;

Route::get('/finance/transactions', [FinanceController::class, 'index'])->middleware('permission:finance.read');
Route::post('/finance/transactions', [FinanceController::class, 'store'])->middleware('permission:finance.write');
Route::put('/finance/transactions/{id}', [FinanceController::class, 'update'])->middleware('permission:finance.write');
Route::get('/finance/summary', [FinanceController::class, 'summary'])->middleware('permission:finance.read');
