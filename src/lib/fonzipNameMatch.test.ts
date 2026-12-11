import { describe, expect, it } from "vitest";
import { fonzipRecordBelongsTo, matchFonzipName, nameTokens } from "@/lib/fonzipNameMatch";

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

describe("fonzipRecordBelongsTo", () => {
  const member = { fullName: "Özlem Dendeş", email: "ozlem@example.com" };

  it("accepts the 2026-11-30 report's real cases: same first name, changed surname", () => {
    expect(fonzipRecordBelongsTo(member, { first_name: "Özlem", last_name: "Güngördü", email: "x@example.com" })).toBe(true);
    expect(fonzipRecordBelongsTo({ fullName: "Öykü Altay", email: null }, { first_name: "Oyku", last_name: "Yavuz" })).toBe(true);
  });

  it("accepts a different name when the e-mail is the member's own", () => {
    expect(fonzipRecordBelongsTo(member, { first_name: "Ayşe", last_name: "Kaya", email: " OZLEM@example.com " })).toBe(true);
  });

  it("rejects a sibling (same surname, other first name) and a stranger", () => {
    expect(fonzipRecordBelongsTo(member, { first_name: "Ahmet", last_name: "Dendeş", email: "a@example.com" })).toBe(false);
    expect(fonzipRecordBelongsTo(member, { first_name: "Burak", last_name: "Öztürk", email: null })).toBe(false);
  });

  it("rejects a record without a name unless the e-mail matches", () => {
    expect(fonzipRecordBelongsTo(member, { email: "a@example.com" })).toBe(false);
    expect(fonzipRecordBelongsTo(member, { email: "ozlem@example.com" })).toBe(true);
  });

  it("does not treat two empty e-mails as a match", () => {
    expect(fonzipRecordBelongsTo({ fullName: "Ali Veli", email: "" }, { first_name: "Can", last_name: "Su", email: "" })).toBe(false);
  });

  it("rejects token-stuffed names with more than 5 words", () => {
    expect(
      fonzipRecordBelongsTo(
        { fullName: "Ali Mehmet Ahmet Ayse Fatma Zeynep Yilmaz", email: null },
        { first_name: "Zeynep", last_name: "Kaya" }
      )
    ).toBe(false);
  });

  it("does not match when only our surname equals the Fonzip record's first name", () => {
    expect(
      fonzipRecordBelongsTo(
        { fullName: "Burak Kemal", email: null },
        { first_name: "Kemal", last_name: "Yılmaz" }
      )
    ).toBe(false);
  });
});
