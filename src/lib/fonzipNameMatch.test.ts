import { describe, expect, it } from "vitest";
import { matchFonzipName, nameTokens } from "@/lib/fonzipNameMatch";

describe("nameTokens", () => {
  it("folds Turkish letters and drops punctuation", () => {
    expect(nameTokens("  Şükrü GÜRSOY-İnce ")).toEqual(["sukru", "gursoy", "ince"]);
  });
});

describe("matchFonzipName", () => {
  const m = (ours: string, first: string, last: string) => matchFonzipName(ours, { first_name: first, last_name: last });

  it("matches the same person across spelling and case", () => {
    expect(m("Ayşe Yılmaz", "AYSE", "YILMAZ")).toBe("match");
    expect(m("ayse yilmaz", "Ayşe", "Yılmaz")).toBe("match");
  });

  it("tolerates middle names on either side", () => {
    expect(m("Mehmet Ali Demir", "Mehmet", "Demir")).toBe("match");
    expect(m("Ali Demir", "Mehmet Ali", "Demir")).toBe("match");
  });

  it("tolerates a married surname added on our side", () => {
    expect(m("Zeynep Kaya Arslan", "Zeynep", "Kaya")).toBe("match");
  });

  it("tolerates a one-letter typo in longer tokens only", () => {
    expect(m("Mustafa Karahan", "Mustafa", "Karaahn")).toBe("partial"); // transposition = 2 edits
    expect(m("Mustafa Karahan", "Mustafa", "Karahann")).toBe("match");
    expect(m("Ela Su", "Ali", "Su")).toBe("partial"); // short tokens must be exact
  });

  it("reports a changed surname as partial, a stranger as mismatch", () => {
    expect(m("Zeynep Arslan", "Zeynep", "Kaya")).toBe("partial");
    expect(m("Burak Öztürk", "Zeynep", "Kaya")).toBe("mismatch");
  });

  it("uses the combined name when first/last are missing", () => {
    expect(matchFonzipName("Ayşe Yılmaz", { name: "Ayşe Yılmaz" })).toBe("match");
    expect(matchFonzipName("Ayşe Yılmaz", { name: "" })).toBe("unknown");
  });

  it("treats an empty name on our side as mismatch", () => {
    expect(m("", "Ayşe", "Yılmaz")).toBe("mismatch");
  });
});
