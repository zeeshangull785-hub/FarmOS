<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class StaffWelcomeMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public User $user,
        public string $temporaryPassword,
        public string $farmName,
    ) {}

    public function build(): self
    {
        $roleLabel = ucfirst($this->user->role);
        return $this->subject("Your FarmOS {$roleLabel} account is ready")
            ->html(
                "<div style='font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#07170E;color:#F3F9F4;border-radius:16px;'>"
                ."<h2 style='color:#6BE01F;margin-top:0;'>Welcome to FarmOS</h2>"
                ."<p>Hi <strong>".e($this->user->name)."</strong>,</p>"
                ."<p>Your Farm Owner has created a <strong>{$roleLabel}</strong> account for you on <strong>".e($this->farmName)."</strong>.</p>"
                ."<div style='padding:14px;background:#122A1D;border-radius:12px;margin:16px 0;'>"
                ."<p style='margin:4px 0;'>Username: <strong style='color:#6BE01F;'>".e($this->user->username)."</strong></p>"
                ."<p style='margin:4px 0;'>Temporary Password: <strong style='color:#6BE01F;'>".e($this->temporaryPassword)."</strong></p>"
                ."</div>"
                ."<p style='font-size:13px;color:#C8DDD0;'>Open FarmOS, log in with these credentials, and you will be prompted to set your own private password immediately.</p>"
                ."</div>"
            );
    }
}
