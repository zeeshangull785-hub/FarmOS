<?php

use App\Http\Controllers\Api\FeedController;
use Illuminate\Support\Facades\Route;

Route::get('/feed-types', [FeedController::class, 'typesIndex'])->middleware('permission:feed.read');
Route::post('/feed-types', [FeedController::class, 'typesStore'])->middleware('permission:feed.write');
Route::put('/feed-types/{id}', [FeedController::class, 'typesUpdate'])->middleware('permission:feed.write');
Route::get('/feed-purchases', [FeedController::class, 'purchasesIndex'])->middleware('permission:feed.read');
Route::post('/feed-purchases', [FeedController::class, 'purchasesStore'])->middleware('permission:feed.write');
Route::get('/feed-consumptions', [FeedController::class, 'consumptionsIndex'])->middleware('permission:feed.read');
Route::post('/feed-consumptions', [FeedController::class, 'consumptionsStore'])->middleware('permission:feed.write');
