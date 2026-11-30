// src/pages/api/auth/reset-password.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { verifyOtpCode } from "@/services/otpService";
import { ipBucket, rateLimit, RATE_LIMITED_MESSAGE } from "@/lib/rateLimit";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { email, code, newPassword } = (req.body ?? {}) as { email?: unknown; code?: unknown; newPassword?: unknown };

  if (
    typeof email !== "string" || !email ||
    typeof code !== "string" || !/^\d{6}$/.test(code.trim()) ||
    typeof newPassword !== "string" || newPassword.length < 6 || newPassword.length > 72
  ) {
    return res.status(400).json({ error: "Eksik veya geçersiz alan." });
  }

  if (!(await rateLimit(ipBucket("otp-verify", req), 20, 3600))) {
    return res.status(429).json({ error: RATE_LIMITED_MESSAGE });
  }

  const normalizedEmail = email.toLowerCase().trim();

  const verification = await verifyOtpCode(normalizedEmail, code, "password_reset");
  if ("error" in verification) {
    return res.status(400).json({ error: verification.error });
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("email", normalizedEmail)
    .maybeSingle();

  if (profileError || !profile) {
    return res.status(400).json({ error: "Hesap bulunamadı." });
  }

  const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(profile.id, {
    password: newPassword,
  });

  if (updateError) {
    return res.status(500).json({ error: "Şifre güncellenemedi." });
  }

  // A reset is often the answer to "someone else is in my account": sign out
  // every existing session so the old password's sessions can't be refreshed.
  const { error: revokeError } = await supabaseAdmin.rpc("revoke_user_sessions", { p_user_id: profile.id });
  if (revokeError) {
    console.error("revoke_user_sessions failed:", revokeError.message);
  }

  return res.status(200).json({ success: true });
}
