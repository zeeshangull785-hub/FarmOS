<?php

use App\Http\Controllers\Api\BreedingController;
use Illuminate\Support\Facades\Route;

Route::get('/breeding-records', [BreedingController::class, 'index'])->middleware('permission:breeding.read');
Route::post('/breeding-records', [BreedingController::class, 'store'])->middleware('permission:breeding.write');
Route::put('/breeding-records/{id}', [BreedingController::class, 'update'])->middleware('permission:breeding.write');
