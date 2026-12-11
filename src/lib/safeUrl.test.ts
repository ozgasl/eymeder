import { describe, expect, it } from "vitest";
import { safeHttpUrl } from "@/lib/safeUrl";

describe("safeHttpUrl", () => {
  it("accepts valid http and https URLs", () => {
    expect(safeHttpUrl("https://eymeder.com")).toBe("https://eymeder.com/");
    expect(safeHttpUrl("  http://example.com/path?a=1#top  ")).toBe("http://example.com/path?a=1#top");
    expect(safeHttpUrl("https://chat.whatsapp.com/AbCdEf123")).toBe("https://chat.whatsapp.com/AbCdEf123");
  });

  it("rejects javascript, data, vbscript, and relative/malformed URLs", () => {
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("JAVASCRIPT:alert(1)")).toBeNull();
    expect(safeHttpUrl("java\tscript:alert(1)")).toBeNull();
    expect(safeHttpUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(safeHttpUrl("vbscript:msgbox(1)")).toBeNull();
    expect(safeHttpUrl("//evil.example/phish")).toBeNull();
    expect(safeHttpUrl("/relative/path")).toBeNull();
    expect(safeHttpUrl("not-a-url")).toBeNull();
    expect(safeHttpUrl("")).toBeNull();
    expect(safeHttpUrl(null)).toBeNull();
    expect(safeHttpUrl(undefined)).toBeNull();
  });

  it("rejects control characters such as CRLF", () => {
    expect(safeHttpUrl("https://eymeder.com/\r\nX-Injected: 1")).toBeNull();
  });
});
