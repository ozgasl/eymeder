import { describe, expect, it } from "vitest";
import { KVKK_POLICY_VERSION, parseSignupBody } from "@/lib/signupValidation";

const valid = {
  email: "a@example.com",
  code: "123456",
  fullName: "Ayşe Yılmaz",
  graduationYear: 2005,
  schoolNumber: "123",
  phone: "+90 555 123 45 67",
  password: "secret12",
};

describe("parseSignupBody", () => {
  it("accepts a normal signup and trims text fields", () => {
    const r = parseSignupBody({ ...valid, fullName: "  Ayşe Yılmaz " });
    expect(r).toEqual({ ...valid, fullName: "Ayşe Yılmaz" });
  });

  it("accepts the free-text school numbers and double phones real members enter", () => {
    expect("error" in parseSignupBody({ ...valid, schoolNumber: "Hatırlamıyorum" })).toBe(false);
    expect("error" in parseSignupBody({ ...valid, phone: "+905551112233,+905554445566" })).toBe(false);
  });

  it("rejects non-string fields instead of throwing later", () => {
    expect(parseSignupBody({ ...valid, schoolNumber: 123 })).toEqual({ error: "Eksik alan var." });
    expect(parseSignupBody(null)).toEqual({ error: "Eksik alan var." });
  });

  it("rejects bad codes, years and password lengths", () => {
    expect("error" in parseSignupBody({ ...valid, code: "12a456" })).toBe(true);
    expect("error" in parseSignupBody({ ...valid, graduationYear: 1800 })).toBe(true);
    expect("error" in parseSignupBody({ ...valid, graduationYear: "abc" })).toBe(true);
    expect("error" in parseSignupBody({ ...valid, password: "123" })).toBe(true);
    expect("error" in parseSignupBody({ ...valid, password: "x".repeat(73) })).toBe(true);
  });

  it("exports a valid ISO date version string for KVKK consent auditing", () => {
    expect(KVKK_POLICY_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
