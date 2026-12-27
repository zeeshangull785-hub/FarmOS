<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AdminSessionLock extends Model
{
    protected $fillable = ['lock_key', 'user_id', 'auth_token_id', 'device_id', 'heartbeat_at', 'expires_at'];

    protected function casts(): array
    {
        return ['heartbeat_at' => 'datetime', 'expires_at' => 'datetime'];
    }
}
