import { describe, expect, it } from "vitest";
import { buildPersonalDataExport, personalDataFileName } from "./personalDataExport";

describe("buildPersonalDataExport", () => {
  it("fills all sections and records failed ones", () => {
    const out = buildPersonalDataExport(
      "u1",
      {
        profile: { data: { id: "u1", full_name: "Ayşe" } },
        orders: { data: [{ id: "o1" }] },
        messages: { data: null, error: { message: "x" } },
      },
      new Date("2026-12-11T10:00:00Z")
    );
    expect(out.user_id).toBe("u1");
    expect(out.generated_at).toBe("2026-12-11T10:00:00.000Z");
    expect(out.data.profile).toEqual({ id: "u1", full_name: "Ayşe" });
    expect(out.data.orders).toEqual([{ id: "o1" }]);
    expect(out.data.messages).toEqual([]);
    expect(out.data.posts).toEqual([]);
    expect(out.errors).toEqual(["messages"]);
  });

  it("builds a dated file name", () => {
    expect(personalDataFileName(new Date(2026, 0, 5))).toBe("eymeder-verilerim-2026-01-05.json");
  });
});
