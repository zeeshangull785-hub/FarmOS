<?php

namespace App\Http\Controllers\Api;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\EditRequest;
use App\Services\EditRequestService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class EditRequestController extends Controller
{
    public function __construct(private EditRequestService $editRequests) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $q = EditRequest::where('farm_id', $user->farm_id)
            ->with(['requester:id,name,username,role', 'reviewer:id,name,username']);

        if (! $user->isAdmin()) {
            $q->where('requested_by', $user->id);
        }
        if ($status = $request->query('status')) {
            $q->where('status', $status);
        }
        if ($module = $request->query('module')) {
            $q->where('module', $module);
        }

        return $this->paginated($q->orderByDesc('id')->paginate($this->perPage($request)));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'module' => ['required', Rule::in(EditRequest::MODULES)],
            'record_id' => 'required|integer|min:1',
            'reason' => 'required|string|min:5|max:1000',
            'proposed_changes' => 'nullable|array',
        ]);

        return $this->ok($this->editRequests->requestEdit($request->user(), $data), 'Edit approval request sent to Admin.', 201);
    }

    public function approve(Request $request, int $id): JsonResponse
    {
        return $this->handleReview($request, $id, true);
    }

    public function reject(Request $request, int $id): JsonResponse
    {
        return $this->handleReview($request, $id, false);
    }

    private function handleReview(Request $request, int $id, bool $approve): JsonResponse
    {
        $user = $request->user();
        if (! $user->isAdmin()) {
            throw new ApiException('FORBIDDEN', 'Only Admin accounts can review edit requests.', 403);
        }

        $req = EditRequest::where('farm_id', $user->farm_id)->find($id);
        if (! $req) {
            throw new ApiException('NOT_FOUND', 'Edit request not found.', 404);
        }

        $data = $request->validate(['review_note' => 'nullable|string|max:500']);
        $updated = $this->editRequests->review($user, $req, $approve, $data['review_note'] ?? null);

        return $this->ok($updated, $approve ? 'Edit request approved.' : 'Edit request rejected.');
    }
}
