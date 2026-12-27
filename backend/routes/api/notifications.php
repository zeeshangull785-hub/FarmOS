<?php

use App\Http\Controllers\Api\NotificationController;
use Illuminate\Support\Facades\Route;

Route::get('/reminders', [NotificationController::class, 'remindersIndex']);
Route::post('/reminders', [NotificationController::class, 'remindersStore']);
Route::put('/reminders/{id}', [NotificationController::class, 'remindersUpdate']);
Route::get('/notifications', [NotificationController::class, 'notificationsIndex']);
Route::post('/notifications/{id}/read', [NotificationController::class, 'markRead']);
Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead']);
Route::post('/device-tokens', [NotificationController::class, 'registerDeviceToken']);
