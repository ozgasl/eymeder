// src/services/otpService.ts
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { generateOtpCode, hashOtpCode } from "@/lib/otp";

const CODE_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 60;
// Codes per address per purpose in 24 h. With otp_verify()'s 5 guesses per
// code and 10 per hour per address, a 6-digit code can't be brute-forced.
const MAX_CODES_PER_DAY = 5;

export type OtpPurpose = "signup" | "password_reset";

export async function issueOtpCode(
  email: string,
  purpose: OtpPurpose
): Promise<{ code: string } | { error: string }> {
  const normalizedEmail = email.toLowerCase().trim();

  const { data: recent } = await supabaseAdmin
    .from("otp_codes")
    .select("created_at")
    .eq("email", normalizedEmail)
    .eq("purpose", purpose)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (recent) {
    const secondsSinceLast = (Date.now() - new Date(recent.created_at as string).getTime()) / 1000;
    if (secondsSinceLast < RESEND_COOLDOWN_SECONDS) {
      return {
        error: `Lütfen ${Math.ceil(RESEND_COOLDOWN_SECONDS - secondsSinceLast)} saniye sonra tekrar deneyin.`,
      };
    }
  }

  const { count } = await supabaseAdmin
    .from("otp_codes")
    .select("id", { count: "exact", head: true })
    .eq("email", normalizedEmail)
    .eq("purpose", purpose)
    .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

  if ((count ?? 0) >= MAX_CODES_PER_DAY) {
    return { error: "Bu e-posta için bugün çok fazla kod istendi. Lütfen yarın tekrar deneyin." };
  }

  const code = generateOtpCode();
  const codeHash = hashOtpCode(code, normalizedEmail);
  const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000).toISOString();

  const { error } = await supabaseAdmin.from("otp_codes").insert({
    email: normalizedEmail,
    code_hash: codeHash,
    purpose,
    expires_at: expiresAt,
  });

  if (error) {
    return { error: "Kod oluşturulamadı, lütfen tekrar deneyin." };
  }

  return { code };
}

const VERIFY_ERRORS: Record<string, string> = {
  not_found: "Kod bulunamadı, lütfen yeni kod isteyin.",
  consumed: "Bu kod zaten kullanılmış, lütfen yeni kod isteyin.",
  expired: "Kodun süresi doldu, lütfen yeni kod isteyin.",
  locked: "Çok fazla yanlış deneme yapıldı. Lütfen bir süre sonra yeni kod isteyin.",
  invalid: "Kod hatalı.",
};

// The attempt count, the lockout and consuming the code all happen in one
// locked database step (otp_verify), so parallel guesses can't slip past the
// limit the way the old read-then-write did.
export async function verifyOtpCode(
  email: string,
  code: string,
  purpose: OtpPurpose
): Promise<{ valid: true } | { valid: false; error: string }> {
  const normalizedEmail = email.toLowerCase().trim();
  const codeHash = hashOtpCode(String(code).trim(), normalizedEmail);

  const { data, error } = await supabaseAdmin.rpc("otp_verify", {
    p_email: normalizedEmail,
    p_purpose: purpose,
    p_code_hash: codeHash,
  });

  if (error) {
    console.error("otp_verify failed:", error.message);
    return { valid: false, error: "Kod doğrulanamadı, lütfen tekrar deneyin." };
  }

  if (data === "ok") return { valid: true };
  return { valid: false, error: VERIFY_ERRORS[data as string] ?? VERIFY_ERRORS.invalid };
}
