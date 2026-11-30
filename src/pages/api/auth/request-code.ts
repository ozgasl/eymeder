// src/pages/api/auth/request-code.ts
import type { NextApiRequest, NextApiResponse } from "next";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { issueOtpCode } from "@/services/otpService";
import { sendAccountExistsEmail, sendOtpEmail } from "@/lib/mailer";
import { ipBucket, rateLimit, RATE_LIMITED_MESSAGE } from "@/lib/rateLimit";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The answer is the same whether or not the address has an account, so this
// endpoint can't be used to find out who is a registered alumnus. What differs
// is only what lands in that inbox: a code, an "you already have an account"
// note, or nothing.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { email, purpose } = (req.body ?? {}) as { email?: unknown; purpose?: unknown };

  if (typeof email !== "string" || (purpose !== "signup" && purpose !== "password_reset")) {
    return res.status(400).json({ error: "Geçersiz istek." });
  }

  const normalizedEmail = email.toLowerCase().trim();
  if (!EMAIL_PATTERN.test(normalizedEmail) || normalizedEmail.length > 254) {
    return res.status(400).json({ error: "Geçerli bir e-posta adresi girin." });
  }

  // Per IP, and overall so a script cycling addresses can't exhaust the
  // Gmail sending quota for everyone.
  if (!(await rateLimit(ipBucket("otp-request", req), 10, 3600))) {
    return res.status(429).json({ error: RATE_LIMITED_MESSAGE });
  }
  if (!(await rateLimit("otp-request:global", 300, 3600))) {
    return res.status(429).json({ error: "Şu anda çok fazla istek var. Lütfen biraz sonra tekrar deneyin." });
  }

  const { data: existingProfile } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("email", normalizedEmail)
    .maybeSingle();

  // Issued for every address (cooldown and daily cap included), so timing and
  // 429s look the same with or without an account.
  const issued = await issueOtpCode(normalizedEmail, purpose);
  if ("error" in issued) {
    return res.status(429).json({ error: issued.error });
  }

  try {
    if (purpose === "signup") {
      if (existingProfile) await sendAccountExistsEmail(normalizedEmail);
      else await sendOtpEmail(normalizedEmail, issued.code, purpose);
    } else if (existingProfile) {
      await sendOtpEmail(normalizedEmail, issued.code, purpose);
    }
  } catch (error) {
    console.error("request-code email failed:", error);
    return res.status(500).json({ error: "E-posta gönderilemedi, lütfen tekrar deneyin." });
  }

  return res.status(200).json({ success: true });
}
