<?php

namespace App\Mail;

use App\Models\Invitation;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Queue\SerializesModels;

class InvitationMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public Invitation $invitation, public string $farmName) {}

    public function build(): self
    {
        $roleLabel = ucfirst($this->invitation->role);
        return $this->subject("You're invited to join {$this->farmName} on FarmOS as {$roleLabel}")
            ->html(
                "<div style='font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#07170E;color:#F3F9F4;border-radius:16px;'>"
                ."<h2 style='color:#6BE01F;margin-top:0;'>FarmOS Invitation</h2>"
                ."<p>You have been invited to join <strong>".e($this->farmName)."</strong> as a <strong>{$roleLabel}</strong>.</p>"
                ."<p>Open the FarmOS app, tap <strong>Register</strong>, choose <strong>{$roleLabel}</strong>, and enter this invitation code:</p>"
                ."<div style='font-size:26px;font-weight:800;letter-spacing:4px;text-align:center;padding:16px;background:#122A1D;border-radius:12px;color:#6BE01F;margin:18px 0;'>"
                .e($this->invitation->code)
                ."</div>"
                ."<p style='font-size:12px;color:#98B7A3;'>This invitation expires on ".e($this->invitation->expires_at->toDateString()).".</p>"
                ."</div>"
            );
    }
}
