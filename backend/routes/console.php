<?php

use App\Models\Farm;
use App\Services\ReminderService;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('farmos:generate-reminders', function (ReminderService $reminders) {
    $total = 0;
    foreach (Farm::pluck('id') as $farmId) {
        $total += $reminders->syncForFarm((int) $farmId);
    }
    $this->info("FarmOS reminders synced. New reminders generated: {$total}");
})->purpose('Generate due vaccination, doctor follow-up, calving, low-stock and withdrawal reminders.');
