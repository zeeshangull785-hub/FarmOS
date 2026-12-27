<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Mail\InvitationMail;
use App\Models\ActivityLog;
use App\Models\Farm;
use App\Models\Invitation;
use App\Models\User;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class InvitationService
{
    public function create(User $admin, array $data): Invitation
    {
        $code = 'FARM-'.strtoupper(Str::random(6));
        while (Invitation::where('code', $code)->exists()) {
            $code = 'FARM-'.strtoupper(Str::random(6));
        }

        $invitation = Invitation::create([
            'farm_id' => $admin->farm_id,
            'email' => strtolower(trim($data['email'])),
            'name' => $data['name'] ?? null,
            'role' => $data['role'],
            'code' => $code,
            'permissions' => $data['permissions'] ?? null,
            'invited_by' => $admin->id,
            'expires_at' => now()->addDays(7),
        ]);

        $farmName = Farm::find($admin->farm_id)?->name ?? 'FarmOS';
        Mail::to($invitation->email)->send(new InvitationMail($invitation, $farmName));

        ActivityLog::record($admin, 'create', 'invitations', $invitation, null, [
            'email' => $invitation->email,
            'role' => $invitation->role,
        ]);

        return $invitation;
    }

    public function validateForRegistration(string $code, string $email, string $role): Invitation
    {
        $invitation = Invitation::where('code', strtoupper(trim($code)))
            ->whereNull('accepted_at')
            ->first();

        if (! $invitation) {
            throw new ApiException('INVALID_INVITATION', 'Invalid or already used invitation code.', 422);
        }
        if ($invitation->expires_at->isPast()) {
            throw new ApiException('INVITATION_EXPIRED', 'This invitation code has expired. Ask your Admin for a new one.', 422);
        }
        if ($invitation->role !== $role) {
            throw new ApiException('INVITATION_ROLE_MISMATCH', "This invitation is for a {$invitation->role} account.", 422);
        }
        if (strtolower($invitation->email) !== strtolower(trim($email))) {
            throw new ApiException('INVITATION_EMAIL_MISMATCH', 'This invitation code was issued for a different email address.', 422);
        }

        return $invitation;
    }

    public function markAccepted(Invitation $invitation): void
    {
        $invitation->update(['accepted_at' => now()]);
    }
}
