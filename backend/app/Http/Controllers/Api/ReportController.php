<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    public function __construct(private ReportService $reports) {}

    public function catalog(): JsonResponse
    {
        return $this->ok($this->reports->catalog());
    }

    public function show(Request $request, string $key): JsonResponse
    {
        $report = $this->reports->generate(
            farmId: $request->user()->farm_id,
            key: $key,
            from: $request->query('from', now()->startOfMonth()->toDateString()),
            to: $request->query('to', now()->toDateString()),
            animalId: $request->query('animal_id') ? (int) $request->query('animal_id') : null,
        );

        return $this->ok($report);
    }
}
