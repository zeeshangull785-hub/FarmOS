<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DoctorFarmMessage;
use App\Services\DoctorPanelService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class DoctorPanelController extends Controller
{
    public function __construct(private DoctorPanelService $panel) {}

    public function farms(Request $request): JsonResponse
    {
        return $this->ok($this->panel->inbox($request->user(), $request->query('search')));
    }

    public function alerts(Request $request): JsonResponse
    {
        $farmId = $request->query('farm_id') ? (int) $request->query('farm_id') : null;
        return $this->ok($this->panel->alerts($request->user(), $farmId));
    }

    public function brief(Request $request, int $farmId): JsonResponse
    {
        return $this->ok($this->panel->farmBrief($request->user(), $farmId));
    }

    public function messages(Request $request, int $farmId): JsonResponse
    {
        $limit = min(100, max(10, (int) $request->query('limit', 60)));
        return $this->ok($this->panel->messages($request->user(), $farmId, $limit));
    }

    public function sendMessage(Request $request, int $farmId): JsonResponse
    {
        $data = $request->validate([
            'message' => 'required|string|min:1|max:2000',
            'animal_id' => 'nullable|integer',
            'message_type' => ['nullable', Rule::in(DoctorFarmMessage::TYPES)],
        ]);

        return $this->ok($this->panel->sendMessage($request->user(), $farmId, $data), 'Message sent.', 201);
    }

    public function markRead(Request $request, int $farmId): JsonResponse
    {
        $count = $this->panel->markRead($request->user(), $farmId);
        return $this->ok(['marked_read' => $count], 'Messages marked as read.');
    }
}
