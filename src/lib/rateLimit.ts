import { createHash } from "crypto";
import type { NextApiRequest } from "next";
import { supabaseAdmin } from "@/integrations/supabase/admin";

// Fixed-window rate limiting for the public auth endpoints, backed by the
// rate_limit_hit() database function (service role only). Server-only.

// The caller's IP as Vercel reports it. x-real-ip is set by Vercel's edge and
// can't be spoofed by the client there; x-forwarded-for's first entry is the
// fallback elsewhere.
export function clientIp(req: NextApiRequest): string {
  const real = req.headers["x-real-ip"];
  if (typeof real === "string" && real) return real.trim();
  const fwd = req.headers["x-forwarded-for"];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(",")[0]?.trim();
  return first || req.socket?.remoteAddress || "unknown";
}

// IPs are personal data (KVKK): only a hash ever reaches the database.
export function ipBucket(prefix: string, req: NextApiRequest): string {
  const digest = createHash("sha256").update(`eymeder-rl:${clientIp(req)}`).digest("hex").slice(0, 32);
  return `${prefix}:ip:${digest}`;
}

// true = allowed. A database error lets the request through: these limits
// are a guard against abuse, the OTP checks themselves stay in otp_verify().
export async function rateLimit(bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc("rate_limit_hit", {
    p_bucket: bucket,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate_limit_hit failed:", error.message);
    return true;
  }
  return data !== false;
}

export const RATE_LIMITED_MESSAGE = "Çok fazla deneme yapıldı. Lütfen bir süre sonra tekrar deneyin.";
