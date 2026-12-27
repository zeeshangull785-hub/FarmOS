<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\Invitation;
use App\Services\InvitationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InvitationController extends Controller
{
    public function __construct(private InvitationService $invitations) {}

    private function assertAdmin(Request $request)
    {
        if (! $request->user()->isAdmin()) {
            throw new ApiException('FORBIDDEN', 'Only Admin accounts can manage invitations.', 403);
        }
        return $request->user();
    }

    public function index(Request $request): JsonResponse
    {
        $admin = $this->assertAdmin($request);
        $list = Invitation::where('farm_id', $admin->farm_id)
            ->orderByDesc('id')
            ->paginate($this->perPage($request));

        return $this->paginated($list);
    }

    public function store(Request $request): JsonResponse
    {
        $admin = $this->assertAdmin($request);
        $data = $request->validate([
            'email' => 'required|email|max:255',
            'name' => 'nullable|string|max:120',
            'role' => ['required', Rule::in(Invitation::ROLES)],
            'permissions' => 'nullable|array',
            'permissions.*' => ['string', Rule::in(AdminUserController::GRANTABLE_PERMISSIONS)],
        ]);

        return $this->ok($this->invitations->create($admin, $data), 'Invitation sent.', 201);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $admin = $this->assertAdmin($request);
        $inv = Invitation::where('farm_id', $admin->farm_id)->whereNull('accepted_at')->find($id);
        if (! $inv) {
            throw new ApiException('NOT_FOUND', 'Pending invitation not found.', 404);
        }
        $inv->delete();
        return $this->ok(null, 'Invitation cancelled.');
    }
}
