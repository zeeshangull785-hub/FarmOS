<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\ActivityLog;
use App\Models\Animal;
use App\Models\AnimalHealthRecord;
use App\Models\Doctor;
use App\Models\DoctorFarmMessage;
use App\Models\DoctorVisit;
use App\Models\Farm;
use App\Models\MedicineUsage;
use App\Models\User;
use App\Models\VaccinationRecord;

class DoctorPanelService
{
    /**
     * Resolve all farm IDs accessible to this user in the Doctor Panel.
     * Doctors can be linked to multiple farms (via their primary farm_id + doctors.user_id rows).
     * Farm Admins / Staff see their own farm's doctor thread.
     *
     * @return int[]
     */
    public function accessibleFarmIds(User $user): array
    {
        $ids = [];
        if ($user->farm_id) {
            $ids[] = (int) $user->farm_id;
        }
        if ($user->isDoctor()) {
            $linked = Doctor::where('user_id', $user->id)
                ->where('is_active', true)
                ->pluck('farm_id')
                ->map(fn ($id) => (int) $id)
                ->all();
            $ids = array_merge($ids, $linked);
        }
        return array_values(array_unique($ids));
    }

    public function assertFarmAccess(User $user, int $farmId): Farm
    {
        if (! in_array($farmId, $this->accessibleFarmIds($user), true)) {
            throw new ApiException('FORBIDDEN', 'You do not have access to this farm.', 403);
        }
        $farm = Farm::find($farmId);
        if (! $farm) {
            throw new ApiException('NOT_FOUND', 'Farm not found.', 404);
        }
        return $farm;
    }

    /**
     * WhatsApp-style inbox of assigned farms with live clinical badges & last message preview.
     */
    public function inbox(User $user, ?string $search = null): array
    {
        $farmIds = $this->accessibleFarmIds($user);
        if (empty($farmIds)) {
            return [];
        }

        $today = now()->toDateString();
        $in14Days = now()->addDays(14)->toDateString();

        $farms = Farm::whereIn('id', $farmIds)
            ->when($search && trim($search) !== '', fn ($q) => $q->where('name', 'like', '%'.trim($search).'%'))
            ->orderBy('name')
            ->get(['id', 'name']);

        $items = [];
        foreach ($farms as $farm) {
            $fid = $farm->id;
            $sickCount = AnimalHealthRecord::where('farm_id', $fid)->where('status', 'active')->count();
            $observationCount = AnimalHealthRecord::where('farm_id', $fid)->whereIn('status', ['recovering', 'chronic'])->count();
            $activeWithdrawalsCount = MedicineUsage::where('farm_id', $fid)
                ->whereNotNull('withdrawal_ends_at')
                ->whereDate('withdrawal_ends_at', '>=', $today)
                ->count();
            $dueVaccinesCount = VaccinationRecord::where('farm_id', $fid)
                ->whereNotNull('next_due_date')
                ->whereDate('next_due_date', '<=', $in14Days)
                ->count();
            $upcomingVisitsCount = DoctorVisit::where('farm_id', $fid)
                ->where('status', 'scheduled')
                ->count();

            $lastMsg = DoctorFarmMessage::where('farm_id', $fid)
                ->with(['sender:id,name,role', 'animal:id,tag_number,name'])
                ->orderByDesc('id')
                ->first();

            $unreadCount = DoctorFarmMessage::where('farm_id', $fid)
                ->where('sender_id', '!=', $user->id)
                ->whereNull('read_at')
                ->count();

            $assignedDoctors = Doctor::where('farm_id', $fid)
                ->where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'specialty', 'phone'])
                ->toArray();

            $items[] = [
                'farm_id' => $fid,
                'farm_name' => $farm->name,
                'assigned_doctors' => $assignedDoctors,
                'total_animals' => Animal::where('farm_id', $fid)->where('status', 'active')->count(),
                'sick_count' => $sickCount,
                'observation_count' => $observationCount,
                'active_withdrawals_count' => $activeWithdrawalsCount,
                'due_vaccinations_count' => $dueVaccinesCount,
                'upcoming_visits_count' => $upcomingVisitsCount,
                'unread_count' => $unreadCount,
                'last_message' => $lastMsg ? [
                    'id' => $lastMsg->id,
                    'message' => $lastMsg->message,
                    'sender_name' => $lastMsg->sender?->name,
                    'sender_role' => $lastMsg->sender?->role,
                    'animal_tag' => $lastMsg->animal?->tag_number,
                    'created_at' => $lastMsg->created_at?->toIso8601String(),
                ] : null,
            ];
        }

        // Sort most recently active / urgent farms first (WhatsApp order)
        usort($items, function ($a, $b) {
            $tA = $a['last_message']['created_at'] ?? '';
            $tB = $b['last_message']['created_at'] ?? '';
            if ($tA !== $tB) {
                return strcmp($tB, $tA);
            }
            return ($b['sick_count'] + $b['due_vaccinations_count']) <=> ($a['sick_count'] + $a['due_vaccinations_count']);
        });

        return $items;
    }

    /**
     * Live clinical brief shown inside a farm's Doctor chat thread.
     */
    public function farmBrief(User $user, int $farmId): array
    {
        $farm = $this->assertFarmAccess($user, $farmId);
        $today = now()->toDateString();
        $in14Days = now()->addDays(14)->toDateString();

        $sickAnimals = AnimalHealthRecord::where('farm_id', $farmId)
            ->where('status', 'active')
            ->with(['animal:id,tag_number,name,breed', 'doctor:id,name'])
            ->orderByDesc('recorded_date')
            ->limit(20)
            ->get();

        $observationAnimals = AnimalHealthRecord::where('farm_id', $farmId)
            ->whereIn('status', ['recovering', 'chronic'])
            ->with(['animal:id,tag_number,name,breed', 'doctor:id,name'])
            ->orderByDesc('recorded_date')
            ->limit(20)
            ->get();

        $activeMedicines = MedicineUsage::where('farm_id', $farmId)
            ->whereDate('usage_date', '>=', now()->subDays(14)->toDateString())
            ->with(['animal:id,tag_number,name', 'medicine:id,name,unit'])
            ->orderByDesc('usage_date')
            ->limit(20)
            ->get();

        $dueVaccinations = VaccinationRecord::where('farm_id', $farmId)
            ->whereNotNull('next_due_date')
            ->whereDate('next_due_date', '<=', $in14Days)
            ->with('animal:id,tag_number,name')
            ->orderBy('next_due_date')
            ->limit(20)
            ->get();

        $upcomingVisits = DoctorVisit::where('farm_id', $farmId)
            ->where('status', 'scheduled')
            ->with(['animal:id,tag_number,name', 'doctor:id,name'])
            ->orderBy('visit_date')
            ->limit(20)
            ->get();

        $animals = Animal::where('farm_id', $farmId)
            ->where('status', 'active')
            ->orderBy('tag_number')
            ->limit(100)
            ->get(['id', 'tag_number', 'name', 'breed']);

        return [
            'farm' => ['id' => $farm->id, 'name' => $farm->name],
            'sick_animals' => $sickAnimals,
            'observation_animals' => $observationAnimals,
            'active_medicines' => $activeMedicines,
            'due_vaccinations' => $dueVaccinations,
            'upcoming_visits' => $upcomingVisits,
            'animals' => $animals,
        ];
    }

    public function messages(User $user, int $farmId, int $limit = 60): array
    {
        $this->assertFarmAccess($user, $farmId);

        return DoctorFarmMessage::where('farm_id', $farmId)
            ->with(['sender:id,name,username,role', 'animal:id,tag_number,name'])
            ->orderByDesc('id')
            ->limit($limit)
            ->get()
            ->reverse()
            ->values()
            ->all();
    }

    public function sendMessage(User $user, int $farmId, array $data): DoctorFarmMessage
    {
        $this->assertFarmAccess($user, $farmId);

        if (! empty($data['animal_id'])) {
            if (! Animal::where('farm_id', $farmId)->where('id', $data['animal_id'])->exists()) {
                throw new ApiException('NOT_FOUND', 'Animal not found in this farm.', 404);
            }
        }

        $msg = DoctorFarmMessage::create([
            'farm_id' => $farmId,
            'sender_id' => $user->id,
            'animal_id' => $data['animal_id'] ?? null,
            'message_type' => $data['message_type'] ?? 'text',
            'message' => trim($data['message']),
        ]);

        ActivityLog::record($user, 'create', 'doctor_chat', $msg, null, [
            'farm_id' => $farmId,
            'message_type' => $msg->message_type,
        ]);

        return $msg->load(['sender:id,name,username,role', 'animal:id,tag_number,name']);
    }

    /**
     * Automatically notify the assigned Doctor in the farm's Doctor Panel chat & unread badge
     * whenever a Farm Owner/Staff assigns a Doctor to a visit, health case, or vaccination.
     */
    public function notifyAssignedDoctor(
        User $actor,
        int $farmId,
        ?int $doctorId,
        ?int $animalId,
        string $summary,
    ): void {
        $doctor = $doctorId
            ? Doctor::where('farm_id', $farmId)->find($doctorId)
            : Doctor::where('farm_id', $farmId)->where('is_active', true)->orderBy('id')->first();

        if (! $doctor) {
            return;
        }
        // Avoid self-notifying when the Doctor themselves logs the entry
        if ($doctor->user_id && (int) $doctor->user_id === (int) $actor->id) {
            return;
        }

        DoctorFarmMessage::create([
            'farm_id' => $farmId,
            'sender_id' => $actor->id,
            'animal_id' => $animalId,
            'message_type' => 'alert',
            'message' => "[Alert for {$doctor->name}] {$summary}",
        ]);
    }

    public function markRead(User $user, int $farmId): int
    {
        $this->assertFarmAccess($user, $farmId);

        return DoctorFarmMessage::where('farm_id', $farmId)
            ->where('sender_id', '!=', $user->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);
    }

    /**
     * Dedicated farm-specific clinical alerts feed across all assigned farms (or a single farm_id).
     */
    public function alerts(User $user, ?int $filterFarmId = null): array
    {
        $farmIds = $this->accessibleFarmIds($user);
        if ($filterFarmId !== null) {
            if (! in_array($filterFarmId, $farmIds, true)) {
                throw new ApiException('FORBIDDEN', 'You do not have access to this farm.', 403);
            }
            $farmIds = [$filterFarmId];
        }
        if (empty($farmIds)) {
            return [];
        }

        $farmNames = Farm::whereIn('id', $farmIds)->pluck('name', 'id');
        $today = now()->toDateString();
        $in14Days = now()->addDays(14)->toDateString();
        $alerts = [];

        // 1. Active sick & observation animals
        $health = AnimalHealthRecord::whereIn('farm_id', $farmIds)
            ->whereIn('status', ['active', 'recovering', 'chronic'])
            ->with('animal:id,tag_number,name')
            ->orderByDesc('recorded_date')
            ->limit(40)
            ->get();

        foreach ($health as $h) {
            $isSick = $h->status === 'active';
            $alerts[] = [
                'id' => "health-{$h->id}",
                'farm_id' => $h->farm_id,
                'farm_name' => $farmNames[$h->farm_id] ?? 'Farm',
                'category' => $isSick ? 'sick' : 'observation',
                'severity' => $isSick ? 'urgent' : 'warning',
                'animal_tag' => $h->animal?->tag_number,
                'title' => ($isSick ? 'Sick Animal: ' : 'Under Observation: ').($h->animal ? "#{$h->animal->tag_number} {$h->animal->name}" : 'Animal'),
                'detail' => trim($h->condition_name.($h->treatment_plan ? " · {$h->treatment_plan}" : '')),
                'date' => $h->follow_up_date?->toDateString() ?? $h->recorded_date?->toDateString(),
            ];
        }

        // 2. Active milk withdrawals
        $withdrawals = MedicineUsage::whereIn('farm_id', $farmIds)
            ->whereNotNull('withdrawal_ends_at')
            ->whereDate('withdrawal_ends_at', '>=', $today)
            ->with(['animal:id,tag_number,name', 'medicine:id,name'])
            ->orderBy('withdrawal_ends_at')
            ->limit(25)
            ->get();

        foreach ($withdrawals as $w) {
            $alerts[] = [
                'id' => "withdrawal-{$w->id}",
                'farm_id' => $w->farm_id,
                'farm_name' => $farmNames[$w->farm_id] ?? 'Farm',
                'category' => 'withdrawal',
                'severity' => 'warning',
                'animal_tag' => $w->animal?->tag_number,
                'title' => "Milk Withdrawal: #{$w->animal?->tag_number} ({$w->medicine?->name})",
                'detail' => "Hold milk until {$w->withdrawal_ends_at?->toDateString()}",
                'date' => $w->withdrawal_ends_at?->toDateString(),
            ];
        }

        // 3. Due / overdue vaccinations
        $vaccines = VaccinationRecord::whereIn('farm_id', $farmIds)
            ->whereNotNull('next_due_date')
            ->whereDate('next_due_date', '<=', $in14Days)
            ->with('animal:id,tag_number,name')
            ->orderBy('next_due_date')
            ->limit(30)
            ->get();

        foreach ($vaccines as $v) {
            $due = $v->next_due_date?->toDateString();
            $overdue = $due && $due < $today;
            $alerts[] = [
                'id' => "vaccine-{$v->id}",
                'farm_id' => $v->farm_id,
                'farm_name' => $farmNames[$v->farm_id] ?? 'Farm',
                'category' => 'vaccination',
                'severity' => $overdue ? 'urgent' : 'info',
                'animal_tag' => $v->animal?->tag_number,
                'title' => ($overdue ? 'Overdue Vaccine: ' : 'Vaccine Due: ').$v->vaccine_name,
                'detail' => "Animal #{$v->animal?->tag_number} · Due {$due}",
                'date' => $due,
            ];
        }

        // 4. Scheduled (open) doctor visits — disappears automatically once marked completed/cancelled
        $visits = DoctorVisit::whereIn('farm_id', $farmIds)
            ->where('status', 'scheduled')
            ->with('animal:id,tag_number,name')
            ->orderBy('visit_date')
            ->limit(25)
            ->get();

        foreach ($visits as $visit) {
            $alerts[] = [
                'id' => "visit-{$visit->id}",
                'farm_id' => $visit->farm_id,
                'farm_name' => $farmNames[$visit->farm_id] ?? 'Farm',
                'category' => 'visit',
                'severity' => 'info',
                'animal_tag' => $visit->animal?->tag_number,
                'title' => "Scheduled Visit: {$visit->reason}",
                'detail' => ($visit->animal ? "#{$visit->animal->tag_number} · " : 'Farm-wide · ')."Date: {$visit->visit_date?->toDateString()}",
                'date' => $visit->visit_date?->toDateString(),
            ];
        }

        return $alerts;
    }
}
