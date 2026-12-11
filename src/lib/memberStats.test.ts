import { describe, expect, it } from "vitest";
import { computeMemberStats, memberCsvRows, profileCompleteness, MEMBER_CSV_HEADERS } from "./memberStats";

const now = new Date("2026-12-11T12:00:00Z");

describe("memberStats", () => {
  it("scores profile completeness", () => {
    expect(profileCompleteness({})).toBe(0);
    expect(
      profileCompleteness({
        full_name: "A",
        graduation_year: 2010,
        phone: "1",
        city: "İstanbul",
        profession: "x",
        company: "y",
        avatar_url: "z",
      })
    ).toBe(100);
    expect(profileCompleteness({ full_name: "  " })).toBe(0);
  });

  it("computes KPIs", () => {
    const stats = computeMemberStats(
      [
        { membership_tier: "dernek_uyesi", created_at: "2026-12-01T00:00:00Z", full_name: "A" },
        { membership_tier: "mezun_uye", created_at: "2025-01-01T00:00:00Z" },
      ],
      [
        { status: "pending", payment_status: "pending" },
        { status: "confirmed", payment_status: "paid" },
        { status: "cancelled", payment_status: "pending" },
      ],
      now
    );
    expect(stats.total).toBe(2);
    expect(stats.dernekUyesi).toBe(1);
    expect(stats.dernekUyesiRatio).toBe(50);
    expect(stats.newLast30Days).toBe(1);
    expect(stats.pendingOrders).toBe(1);
    expect(stats.profileCompleteness).toBe(7); // (14 + 0) / 2 rounded
  });

  it("handles empty lists", () => {
    expect(computeMemberStats([], [], now)).toMatchObject({ total: 0, dernekUyesiRatio: 0, profileCompleteness: 0 });
  });

  it("builds CSV rows aligned with headers", () => {
    const rows = memberCsvRows([{ full_name: "Ayşe", membership_tier: "dernek_uyesi", graduation_year: 2005 }]);
    expect(rows[0]).toHaveLength(MEMBER_CSV_HEADERS.length);
    expect(rows[0][0]).toBe("Ayşe");
    expect(rows[0][3]).toBe(2005);
    expect(rows[0][5]).toBe("Dernek Üyesi");
  });
});
