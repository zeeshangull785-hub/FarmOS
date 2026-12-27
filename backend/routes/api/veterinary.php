<?php

use App\Http\Controllers\Api\DoctorController;
use App\Http\Controllers\Api\DoctorVisitController;
use App\Http\Controllers\Api\HealthRecordController;
use App\Http\Controllers\Api\MedicineController;
use App\Http\Controllers\Api\VaccinationController;
use Illuminate\Support\Facades\Route;

Route::get('/doctors', [DoctorController::class, 'index'])->middleware('permission:vet.read');
Route::post('/doctors', [DoctorController::class, 'store'])->middleware('permission:vet.write');
Route::put('/doctors/{id}', [DoctorController::class, 'update'])->middleware('permission:vet.write');

Route::get('/doctor-visits', [DoctorVisitController::class, 'index'])->middleware('permission:vet.read');
Route::post('/doctor-visits', [DoctorVisitController::class, 'store'])->middleware('permission:vet.write');
Route::put('/doctor-visits/{id}', [DoctorVisitController::class, 'update'])->middleware('permission:vet.write');

Route::get('/health-records', [HealthRecordController::class, 'index'])->middleware('permission:vet.read');
Route::post('/health-records', [HealthRecordController::class, 'store'])->middleware('permission:vet.write');
Route::put('/health-records/{id}', [HealthRecordController::class, 'update'])->middleware('permission:vet.write');

Route::get('/medicines', [MedicineController::class, 'index'])->middleware('permission:medicines.read');
Route::post('/medicines', [MedicineController::class, 'store'])->middleware('permission:medicines.write');
Route::put('/medicines/{id}', [MedicineController::class, 'update'])->middleware('permission:medicines.write');
Route::get('/medicine-usages', [MedicineController::class, 'usagesIndex'])->middleware('permission:medicines.read');
Route::post('/medicine-usages', [MedicineController::class, 'usagesStore'])->middleware('permission:medicines.write');
Route::get('/milk-withdrawals', [MedicineController::class, 'activeWithdrawals'])->middleware('permission:animals.read');

Route::get('/vaccinations', [VaccinationController::class, 'index'])->middleware('permission:vaccinations.read');
Route::post('/vaccinations', [VaccinationController::class, 'store'])->middleware('permission:vaccinations.write');
Route::put('/vaccinations/{id}', [VaccinationController::class, 'update'])->middleware('permission:vaccinations.write');
