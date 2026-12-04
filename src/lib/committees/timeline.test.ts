import { describe, expect, it } from "vitest";
import {
  addMonths,
  barPosition,
  monthStart,
  monthTicks,
  projectTone,
  resolveSpan,
  taskTone,
  timelineWindow,
  todayPosition,
  windowLabel,
} from "./timeline";

describe("zaman çizelgesi penceresi", () => {
  it("ay ekleme yıl sınırını geçer", () => {
    expect(addMonths("2026-11-15", 2)).toBe("2027-01-01");
    expect(addMonths("2026-01-31", -1)).toBe("2025-12-01");
    expect(monthStart("2026-12-04")).toBe("2026-12-01");
  });

  it("varsayılan pencere bir ay önceden başlar, kaydırma pencere uzunluğu kadar", () => {
    expect(timelineWindow("2026-12-04", 6)).toEqual({ start: "2026-11-01", end: "2027-05-01" });
    expect(timelineWindow("2026-12-04", 3, 1)).toEqual({ start: "2027-02-01", end: "2027-05-01" });
    expect(timelineWindow("2026-12-04", 3, -1)).toEqual({ start: "2026-08-01", end: "2026-11-01" });
  });

  it("ay etiketleri ve yıl yalnız ilk ayda ve ocakta", () => {
    const ticks = monthTicks({ start: "2026-11-01", end: "2027-02-01" });
    expect(ticks.map((t) => t.year)).toEqual([2026, null, 2027]);
    expect(ticks[0].left).toBe(0);
    expect(ticks.reduce((sum, t) => sum + t.width, 0)).toBeCloseTo(100);
    expect(windowLabel({ start: "2026-11-01", end: "2027-02-01" })).toBe("Kasım 2026 – Ocak 2027");
  });
});

describe("çubuk yerleşimi", () => {
  const window = { start: "2026-11-01", end: "2027-01-01" }; // 61 gün

  it("tarihi eksik kayıtlar", () => {
    expect(resolveSpan({ starts_on: null, ends_on: null })).toBeNull();
    expect(resolveSpan({ starts_on: null, ends_on: "2026-12-10" })).toEqual({ start: "2026-12-10", end: "2026-12-10", shape: "end" });
    expect(resolveSpan({ starts_on: "2026-12-01", ends_on: null })?.shape).toBe("start");
    expect(resolveSpan({ starts_on: "2026-12-05", ends_on: "2026-12-01" })).toEqual({
      start: "2026-12-01",
      end: "2026-12-05",
      shape: "range",
    });
  });

  it("pencere içindeki çubuk, bitiş günü dahil", () => {
    const bar = barPosition({ start: "2026-11-01", end: "2026-11-30" }, window)!;
    expect(bar.left).toBe(0);
    expect(bar.width).toBeCloseTo((30 / 61) * 100);
    expect(bar.clippedStart || bar.clippedEnd).toBe(false);
  });

  it("taşan çubuk kırpılır", () => {
    const bar = barPosition({ start: "2026-10-01", end: "2027-03-01" }, window)!;
    expect(bar).toEqual({ left: 0, width: 100, clippedStart: true, clippedEnd: true });
  });

  it("pencere dışı ve sınır günleri", () => {
    expect(barPosition({ start: "2026-10-01", end: "2026-10-31" }, window)).toBeNull();
    expect(barPosition({ start: "2027-01-01", end: "2027-01-05" }, window)).toBeNull();
    expect(barPosition({ start: "2026-12-31", end: "2026-12-31" }, window)?.clippedEnd).toBe(false);
  });

  it("bugün çizgisi", () => {
    expect(todayPosition("2026-10-31", window)).toBeNull();
    expect(todayPosition("2026-11-01", window)).toBeCloseTo((0.5 / 61) * 100);
    expect(todayPosition("2027-01-01", window)).toBeNull();
  });
});

describe("çubuk renkleri", () => {
  const today = "2026-12-04";
  it("proje", () => {
    expect(projectTone({ status: "devam", ends_on: "2026-12-31" }, today)).toBe("active");
    expect(projectTone({ status: "devam", ends_on: "2026-12-01" }, today)).toBe("overdue");
    expect(projectTone({ status: "tamamlandi", ends_on: "2026-12-01" }, today)).toBe("done");
    expect(projectTone({ status: "iptal", ends_on: "2026-12-01" }, today)).toBe("cancelled");
    expect(projectTone({ status: "beklemede", ends_on: null }, today)).toBe("waiting");
    expect(projectTone({ status: "planlandi", ends_on: null }, today)).toBe("planned");
  });
  it("görev", () => {
    expect(taskTone({ status: "yapilacak", due_on: "2026-12-03" }, today)).toBe("overdue");
    expect(taskTone({ status: "tamamlandi", due_on: "2026-12-03" }, today)).toBe("done");
    expect(taskTone({ status: "engelli", due_on: "2026-12-04" }, today)).toBe("waiting");
    expect(taskTone({ status: "devam", due_on: null }, today)).toBe("active");
  });
});
