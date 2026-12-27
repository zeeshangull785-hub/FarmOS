<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class EmailVerificationCodeMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public User $user,
        public string $code,
        public string $verificationToken,
        public int $ttlMinutes = 15,
    ) {}

    public function build(): self
    {
        return $this->subject('Verify your FarmOS email address')
            ->html(
                "<div style='font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#07170E;color:#F3F9F4;border-radius:16px;'>"
                ."<h2 style='color:#6BE01F;margin-top:0;'>FarmOS — Email Verification</h2>"
                ."<p>Hi <strong>".e($this->user->name)."</strong>,</p>"
                ."<p>Use the 6-digit verification code below to verify your email address:</p>"
                ."<div style='font-size:32px;font-weight:800;letter-spacing:8px;text-align:center;padding:16px;background:#122A1D;border-radius:12px;color:#6BE01F;margin:18px 0;'>"
                .e($this->code)
                ."</div>"
                ."<p style='font-size:12px;color:#98B7A3;'>This code expires in {$this->ttlMinutes} minutes. If you did not create a FarmOS account, you can safely ignore this email.</p>"
                ."</div>"
            );
    }
}
