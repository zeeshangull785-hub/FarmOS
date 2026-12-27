<?php

use App\Exceptions\ApiException;
use App\Http\Middleware\AuthenticateToken;
use App\Http\Middleware\RequestId;
use App\Http\Middleware\RequirePermission;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

$envelope = fn (string $code, string $msg, int $status, array $errors = []) => response()->json([
    'success' => false,
    'data' => null,
    'message' => $msg,
    'code' => $code,
    'errors' => (object) $errors,
    'request_id' => request()->attributes->get('request_id'),
], $status);

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        apiPrefix: 'api/v1',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->api(prepend: [RequestId::class, SecurityHeaders::class]);
        $middleware->alias([
            'auth.token' => AuthenticateToken::class,
            'permission' => RequirePermission::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) use ($envelope): void {
        $isApi = fn (Request $r) => $r->is('api/*');

        $exceptions->render(fn (ApiException $e, Request $r) => $isApi($r) ? $envelope($e->errorCode, $e->getMessage(), $e->status, $e->errors) : null);
        $exceptions->render(fn (ValidationException $e, Request $r) => $isApi($r) ? $envelope('VALIDATION_ERROR', 'Validation failed.', 422, $e->errors()) : null);
        $exceptions->render(fn (AuthenticationException $e, Request $r) => $isApi($r) ? $envelope('UNAUTHENTICATED', 'Unauthenticated.', 401) : null);
        $exceptions->render(fn (NotFoundHttpException $e, Request $r) => $isApi($r) ? $envelope('NOT_FOUND', 'Resource not found.', 404) : null);
        $exceptions->render(fn (HttpExceptionInterface $e, Request $r) => $isApi($r) ? $envelope('HTTP_ERROR', $e->getMessage() ?: 'Request failed.', $e->getStatusCode()) : null);
    })->create();
