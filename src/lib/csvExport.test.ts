import { describe, expect, it } from "vitest";
import { buildCsv, escapeCsvCell } from "@/lib/csvExport";

describe("csvExport", () => {
  it("neutralizes spreadsheet formula prefixes", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-2+3")).toBe("'-2+3");
    expect(escapeCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
  });

  it("quotes cells containing commas, quotes, or newlines", () => {
    expect(escapeCsvCell("İstanbul, Kadıköy")).toBe('"İstanbul, Kadıköy"');
    expect(escapeCsvCell('Ali "Can"')).toBe('"Ali ""Can"""');
    expect(escapeCsvCell("Satır 1\nSatır 2")).toBe('"Satır 1\nSatır 2"');
  });

  it("builds UTF-8 BOM CSV with CRLF line endings", () => {
    const csv = buildCsv(
      ["Ad Soyad", "Dönem"],
      [
        ["Ayşe Şahin", 2005],
        [null, undefined],
      ]
    );
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv.slice(1)).toBe("Ad Soyad,Dönem\r\nAyşe Şahin,2005\r\n,");
  });
});
