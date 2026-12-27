<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\Animal;
use App\Models\DeviceToken;
use App\Models\FarmNotification;
use App\Models\Reminder;
use App\Services\ReminderService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class NotificationController extends Controller
{
    public function __construct(private ReminderService $reminders) {}

    public function remindersIndex(Request $request): JsonResponse
    {
        $farmId = $request->user()->farm_id;
        if ($request->boolean('sync', true)) {
            $this->reminders->syncForFarm($farmId);
        }

        $q = Reminder::where('farm_id', $farmId)->with('animal:id,tag_number,name');
        if ($status = $request->query('status')) {
            $q->where('status', $status);
        }
        if ($category = $request->query('category')) {
            $q->where('category', $category);
        }

        $paginator = $q->orderBy('due_date')->orderByDesc('id')->paginate($this->perPage($request));
        return $this->paginated($paginator);
    }

    public function remindersStore(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'category' => ['nullable', Rule::in(Reminder::CATEGORIES)],
            'title' => 'required|string|max:180',
            'message' => 'nullable|string|max:1500',
            'due_date' => 'required|date',
            'animal_id' => 'nullable|integer',
        ]);

        if (! empty($data['animal_id']) && ! Animal::where('farm_id', $user->farm_id)->where('id', $data['animal_id'])->exists()) {
            throw new ApiException('NOT_FOUND', 'Animal not found in this farm.', 404);
        }

        $reminder = Reminder::create([
            'farm_id' => $user->farm_id,
            'category' => $data['category'] ?? 'custom',
            'title' => $data['title'],
            'message' => $data['message'] ?? null,
            'due_date' => $data['due_date'],
            'status' => 'pending',
            'animal_id' => $data['animal_id'] ?? null,
            'created_by' => $user->id,
        ]);

        ActivityLog::record($user, 'create', 'reminders', $reminder, null, $reminder->toArray());

        return $this->ok($reminder->load('animal:id,tag_number,name'), 'Reminder created.', 201);
    }

    public function remindersUpdate(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $reminder = Reminder::where('farm_id', $user->farm_id)->find($id);
        if (! $reminder) {
            throw new ApiException('NOT_FOUND', 'Reminder not found.', 404);
        }

        $data = $request->validate([
            'status' => ['sometimes', Rule::in(Reminder::STATUSES)],
            'due_date' => 'sometimes|date',
            'title' => 'sometimes|required|string|max:180',
            'message' => 'nullable|string|max:1500',
        ]);

        $before = $reminder->toArray();
        $reminder->update($data);
        ActivityLog::record($user, 'update', 'reminders', $reminder, $before, $reminder->fresh()->toArray());

        return $this->ok($reminder->fresh(), 'Reminder updated.');
    }

    public function notificationsIndex(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($request->boolean('sync', true)) {
            $this->reminders->syncForFarm($user->farm_id);
        }

        $q = FarmNotification::where('farm_id', $user->farm_id)
            ->where(function ($sub) use ($user) {
                $sub->whereNull('user_id')->orWhere('user_id', $user->id);
            })
            ->with('animal:id,tag_number,name');

        if ($request->boolean('unread_only')) {
            $q->whereNull('read_at');
        }

        $unreadCount = (clone $q)->whereNull('read_at')->count();
        $paginator = $q->orderByDesc('id')->paginate($this->perPage($request));

        return $this->paginated($paginator, ['summary' => ['unread_count' => $unreadCount]]);
    }

    public function markRead(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $notif = FarmNotification::where('farm_id', $user->farm_id)
            ->where(function ($sub) use ($user) {
                $sub->whereNull('user_id')->orWhere('user_id', $user->id);
            })
            ->find($id);

        if (! $notif) {
            throw new ApiException('NOT_FOUND', 'Notification not found.', 404);
        }

        $notif->update(['read_at' => now()]);
        return $this->ok($notif->fresh(), 'Notification marked as read.');
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $user = $request->user();
        FarmNotification::where('farm_id', $user->farm_id)
            ->where(function ($sub) use ($user) {
                $sub->whereNull('user_id')->orWhere('user_id', $user->id);
            })
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return $this->ok(null, 'All notifications marked as read.');
    }

    public function registerDeviceToken(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'token' => 'required|string|max:255',
            'platform' => 'nullable|string|in:android,ios,web',
        ]);

        $record = DeviceToken::updateOrCreate(
            ['user_id' => $user->id, 'token' => $data['token']],
            [
                'farm_id' => $user->farm_id,
                'platform' => $data['platform'] ?? 'android',
                'last_seen_at' => now(),
            ]
        );

        return $this->ok($record, 'Device token registered.', 201);
    }
}
