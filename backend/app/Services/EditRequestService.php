<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Models\ActivityLog;
use App\Models\EditRequest;
use App\Models\FarmNotification;
use App\Models\User;

class EditRequestService
{
    public function requestEdit(User $user, array $data): EditRequest
    {
        $existingPending = EditRequest::where('farm_id', $user->farm_id)
            ->where('module', $data['module'])
            ->where('record_id', $data['record_id'])
            ->where('requested_by', $user->id)
            ->where('status', 'pending')
            ->first();

        if ($existingPending) {
            $existingPending->update([
                'reason' => $data['reason'],
                'proposed_changes' => $data['proposed_changes'] ?? $existingPending->proposed_changes,
            ]);
            return $existingPending->fresh()->load('requester:id,name,username,role');
        }

        $req = EditRequest::create([
            'farm_id' => $user->farm_id,
            'module' => $data['module'],
            'record_id' => $data['record_id'],
            'requested_by' => $user->id,
            'reason' => $data['reason'],
            'proposed_changes' => $data['proposed_changes'] ?? null,
            'status' => 'pending',
        ]);

        // Notify farm Admin(s)
        foreach (User::where('farm_id', $user->farm_id)->where('role', 'admin')->pluck('id') as $adminId) {
            FarmNotification::create([
                'farm_id' => $user->farm_id,
                'user_id' => $adminId,
                'category' => 'edit_request',
                'title' => "Edit approval requested by {$user->name}",
                'body' => "{$data['module']} #{$data['record_id']}: {$data['reason']}",
                'source_type' => 'edit_request',
                'source_id' => $req->id,
            ]);
        }

        ActivityLog::record($user, 'create', 'edit_requests', $req, null, $req->toArray());

        return $req->load('requester:id,name,username,role');
    }

    public function review(User $admin, EditRequest $req, bool $approve, ?string $note = null): EditRequest
    {
        if ($req->status !== 'pending') {
            throw new ApiException('VALIDATION_ERROR', 'Only pending edit requests can be reviewed.', 422);
        }

        $before = $req->toArray();
        $req->update([
            'status' => $approve ? 'approved' : 'rejected',
            'reviewed_by' => $admin->id,
            'review_note' => $note,
            'reviewed_at' => now(),
        ]);

        FarmNotification::create([
            'farm_id' => $admin->farm_id,
            'user_id' => $req->requested_by,
            'category' => 'edit_request',
            'title' => $approve ? 'Edit request approved' : 'Edit request rejected',
            'body' => "{$req->module} #{$req->record_id}".($note ? " — {$note}" : ''),
            'source_type' => 'edit_request',
            'source_id' => $req->id,
        ]);

        ActivityLog::record($admin, $approve ? 'approve' : 'reject', 'edit_requests', $req, $before, $req->fresh()->toArray());

        return $req->fresh()->load(['requester:id,name,username,role', 'reviewer:id,name,username']);
    }

    /**
     * Enforce that non-Admin users (Staff) have an Admin-approved EditRequest
     * AND provide an edit_reason when editing milk/sales/finance entries.
     */
    public function consumeApprovalForNonAdmin(User $user, string $module, int $recordId, ?string $editReason): ?EditRequest
    {
        if ($user->isAdmin()) {
            return null;
        }

        $approved = EditRequest::where('farm_id', $user->farm_id)
            ->where('module', $module)
            ->where('record_id', $recordId)
            ->where('requested_by', $user->id)
            ->where('status', 'approved')
            ->latest('id')
            ->first();

        if (! $approved) {
            throw new ApiException(
                'EDIT_APPROVAL_REQUIRED',
                'Admin approval is required before editing this entry. Please submit an edit request with a reason.',
                403
            );
        }

        if (! $editReason || strlen(trim($editReason)) < 5) {
            throw new ApiException(
                'EDIT_REASON_REQUIRED',
                'Please enter the reason for editing this entry (at least 5 characters).',
                422
            );
        }

        $approved->update([
            'status' => 'used',
            'used_at' => now(),
        ]);

        return $approved;
    }
}
