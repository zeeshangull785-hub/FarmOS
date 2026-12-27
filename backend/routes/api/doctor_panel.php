<?php

use App\Http\Controllers\Api\DoctorPanelController;
use Illuminate\Support\Facades\Route;

Route::get('/doctor-panel/farms', [DoctorPanelController::class, 'farms'])->middleware('permission:vet.read');
Route::get('/doctor-panel/alerts', [DoctorPanelController::class, 'alerts'])->middleware('permission:vet.read');
Route::get('/doctor-panel/farms/{farmId}/brief', [DoctorPanelController::class, 'brief'])->middleware('permission:vet.read');
Route::get('/doctor-panel/farms/{farmId}/messages', [DoctorPanelController::class, 'messages'])->middleware('permission:vet.read');
Route::post('/doctor-panel/farms/{farmId}/messages', [DoctorPanelController::class, 'sendMessage'])->middleware('permission:vet.read');
Route::post('/doctor-panel/farms/{farmId}/read', [DoctorPanelController::class, 'markRead'])->middleware('permission:vet.read');
