<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\ActivityLog;
use App\Models\User;
use App\Services\AdminUserService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminUserController extends Controller
{
    public const GRANTABLE_PERMISSIONS = [
        'animals.read', 'animals.write',
        'milk.read', 'milk.write',
        'sales.read', 'sales.write',
        'feed.read', 'feed.write',
        'inventory.read', 'inventory.write',
        'vet.read', 'vet.write',
        'medicines.read', 'medicines.write',
        'vaccinations.read', 'vaccinations.write',
        'breeding.read', 'breeding.write',
        'finance.read', 'finance.write',
        'reports.read',
    ];

    public function __construct(private AdminUserService $users) {}

    private function assertAdmin(Request $request): User
    {
        $user = $request->user();
        if (! $user->isAdmin()) {
            throw new ApiException('FORBIDDEN', 'Only Admin accounts can perform this action.', 403);
        }
        return $user;
    }

    public function index(Request $request): JsonResponse
    {
        $admin = $this->assertAdmin($request);
        $list = User::where('farm_id', $admin->farm_id)
            ->with('permissions:id,user_id,permission')
            ->orderBy('role')
            ->orderBy('name')
            ->get();

        return $this->ok([
            'users' => UserResource::collection($list)->resolve($request),
            'grantable_permissions' => self::GRANTABLE_PERMISSIONS,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $admin = $this->assertAdmin($request);
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'username' => 'required|string|min:3|max:64|alpha_dash|unique:users,username',
            'email' => 'required|email|max:255|unique:users,email',
            'password' => 'nullable|string|min:6|max:255',
            'role' => ['required', Rule::in(['admin', 'staff', 'doctor'])],
            'permissions' => 'nullable|array',
            'permissions.*' => ['string', Rule::in(self::GRANTABLE_PERMISSIONS)],
        ]);

        $res = $this->users->createUser($admin, $data);
        $payload = (new UserResource($res['user']))->resolve($request);
        if ($res['user']->must_change_password) {
            $payload['temporary_password'] = $res['temporary_password'];
        }

        return $this->ok($payload, 'User created.', 201);
    }

    public function updatePermissions(Request $request, int $id): JsonResponse
    {
        $admin = $this->assertAdmin($request);
        $target = User::where('farm_id', $admin->farm_id)->find($id);
        if (! $target) {
            throw new ApiException('NOT_FOUND', 'User not found in this farm.', 404);
        }

        $data = $request->validate([
            'permissions' => 'present|array',
            'permissions.*' => ['string', Rule::in(self::GRANTABLE_PERMISSIONS)],
        ]);

        $after = $this->users->syncPermissions($admin, $target, $data['permissions']);
        return $this->ok(['id' => $target->id, 'permissions' => $after], 'Permissions updated.');
    }

    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $admin = $this->assertAdmin($request);
        $target = User::where('farm_id', $admin->farm_id)->find($id);
        if (! $target) {
            throw new ApiException('NOT_FOUND', 'User not found in this farm.', 404);
        }

        $data = $request->validate(['is_active' => 'required|boolean']);
        $updated = $this->users->updateStatus($admin, $target, (bool) $data['is_active']);

        return $this->ok(['id' => $updated->id, 'is_active' => $updated->is_active], 'User status updated.');
    }

    public function activityLogs(Request $request): JsonResponse
    {
        $admin = $this->assertAdmin($request);
        $q = ActivityLog::where('farm_id', $admin->farm_id)->with('user:id,name,username,role');
        if ($module = $request->query('module')) {
            $q->where('module', $module);
        }
        return $this->paginated($q->orderByDesc('id')->paginate($this->perPage($request)));
    }
}
