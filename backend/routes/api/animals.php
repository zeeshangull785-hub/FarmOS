<?php

use App\Http\Controllers\Api\AnimalController;
use Illuminate\Support\Facades\Route;

Route::get('/animals', [AnimalController::class, 'index'])->middleware('permission:animals.read');
Route::post('/animals', [AnimalController::class, 'store'])->middleware('permission:animals.write');
Route::get('/animals/{id}', [AnimalController::class, 'show'])->middleware('permission:animals.read');
Route::put('/animals/{id}', [AnimalController::class, 'update'])->middleware('permission:animals.write');
Route::get('/animals/{id}/history', [AnimalController::class, 'history'])->middleware('permission:animals.read');
