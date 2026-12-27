<?php

return [
    'token_ttl_minutes' => (int) env('FARMOS_TOKEN_TTL_MINUTES', 720),
    'admin_lock_ttl_seconds' => (int) env('FARMOS_ADMIN_LOCK_TTL_SECONDS', 120),
];
