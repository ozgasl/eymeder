import { describe, expect, it, vi } from "vitest";
import type { NextApiRequest } from "next";

vi.mock("@/integrations/supabase/admin", () => ({ supabaseAdmin: {} }));

import { clientIp, ipBucket } from "@/lib/rateLimit";

const req = (headers: Record<string, string>) => ({ headers, socket: {} }) as unknown as NextApiRequest;

describe("clientIp", () => {
  it("prefers x-real-ip, then the first x-forwarded-for entry", () => {
    expect(clientIp(req({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" }))).toBe("1.2.3.4");
    expect(clientIp(req({ "x-forwarded-for": "5.6.7.8, 10.0.0.1" }))).toBe("5.6.7.8");
  });
});

describe("ipBucket", () => {
  it("never puts the raw IP in the bucket name", () => {
    const bucket = ipBucket("otp-request", req({ "x-real-ip": "1.2.3.4" }));
    expect(bucket).toMatch(/^otp-request:ip:[0-9a-f]{32}$/);
    expect(bucket).not.toContain("1.2.3.4");
  });

  it("is stable per IP and differs between IPs", () => {
    const a = ipBucket("x", req({ "x-real-ip": "1.2.3.4" }));
    expect(ipBucket("x", req({ "x-real-ip": "1.2.3.4" }))).toBe(a);
    expect(ipBucket("x", req({ "x-real-ip": "1.2.3.5" }))).not.toBe(a);
  });
});
