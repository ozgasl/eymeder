import { describe, expect, it } from "vitest";
import {
  activityDays,
  addDays,
  addMonths,
  compareTimedItems,
  istanbulDate,
  istanbulLocalToIso,
  istanbulTime,
  isoToIstanbulLocal,
  itemsByDay,
  monthGrid,
  rangeForDays,
  weekDays,
  weekdayIndex,
} from "./calendar";
import { buildIcs, escapeIcsText, foldIcsLine, toIcsUtc } from "./ics";

describe("date helpers", () => {
  it("adds days and months across boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(addMonths("2026-12-01", 1)).toBe("2027-01-01");
    expect(addMonths("2027-01-01", -1)).toBe("2026-12-01");
    expect(addMonths("2026-12-01", -13)).toBe("2025-11-01");
  });
  it("treats Monday as the first weekday", () => {
    expect(weekdayIndex("2026-12-07")).toBe(0); // pazartesi
    expect(weekdayIndex("2026-12-06")).toBe(6); // pazar
    expect(weekDays("2026-12-10")[0]).toBe("2026-12-07");
    expect(weekDays("2026-12-10")[6]).toBe("2026-12-13");
  });
});

describe("monthGrid", () => {
  it("starts on the Monday before the 1st and ends on the Sunday after the last day", () => {
    const weeks = monthGrid("2026-12-01"); // 1 Aralık 2026 salı
    expect(weeks[0][0]).toBe("2026-11-30");
    expect(weeks[weeks.length - 1][6]).toBe("2027-01-03");
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks).toHaveLength(5);
  });
  it("handles a month starting on Monday", () => {
    expect(monthGrid("2027-02-01")[0][0]).toBe("2027-02-01");
    expect(monthGrid("2027-02-01")).toHaveLength(4);
  });
});

describe("Istanbul time", () => {
  it("converts form values to ISO with the fixed +03:00 offset and back", () => {
    expect(istanbulLocalToIso("2026-12-10T19:00")).toBe("2026-12-10T16:00:00.000Z");
    expect(isoToIstanbulLocal("2026-12-10T16:00:00.000Z")).toBe("2026-12-10T19:00");
  });
  it("uses the Istanbul day and time regardless of UTC", () => {
    expect(istanbulDate("2026-12-10T22:30:00Z")).toBe("2026-12-11");
    expect(istanbulTime("2026-12-10T22:30:00Z")).toBe("01:30");
  });
});

describe("activityDays / itemsByDay", () => {
  it("spreads multi-day activities over each day", () => {
    expect(
      activityDays({ starts_at: istanbulLocalToIso("2026-12-10T10:00"), ends_at: istanbulLocalToIso("2026-12-12T18:00"), all_day: false }),
    ).toEqual(["2026-12-10", "2026-12-11", "2026-12-12"]);
  });
  it("does not spill a timed activity ending at midnight into the next day", () => {
    expect(
      activityDays({ starts_at: istanbulLocalToIso("2026-12-10T22:00"), ends_at: istanbulLocalToIso("2026-12-11T00:00"), all_day: false }),
    ).toEqual(["2026-12-10"]);
  });
  it("includes the last day of an all-day range", () => {
    expect(
      activityDays({ starts_at: istanbulLocalToIso("2026-12-10T00:00"), ends_at: istanbulLocalToIso("2026-12-11T00:00"), all_day: true }),
    ).toEqual(["2026-12-10", "2026-12-11"]);
  });
  it("buckets items into the given days, all-day first", () => {
    const items = [
      { title: "Akşam", starts_at: istanbulLocalToIso("2026-12-10T19:00"), ends_at: null, all_day: false },
      { title: "Tüm gün", starts_at: istanbulLocalToIso("2026-12-10T00:00"), ends_at: null, all_day: true },
      { title: "Dışarıda", starts_at: istanbulLocalToIso("2027-01-10T19:00"), ends_at: null, all_day: false },
    ];
    const map = itemsByDay(items, ["2026-12-10", "2026-12-11"]);
    expect(map.get("2026-12-10")?.map((i) => i.title)).toEqual(["Tüm gün", "Akşam"]);
    expect(map.get("2026-12-11")).toEqual([]);
    expect(map.has("2027-01-10")).toBe(false);
    expect([...items].sort(compareTimedItems)[0].title).toBe("Tüm gün");
  });
  it("builds the query range from Istanbul midnights", () => {
    expect(rangeForDays(["2026-12-07", "2026-12-13"])).toEqual({
      from: "2026-12-06T21:00:00.000Z",
      to: "2026-12-13T21:00:00.000Z",
    });
  });
});

describe("ICS", () => {
  it("escapes text values", () => {
    expect(escapeIcsText("Bütçe; gider, gelir\\not\nikinci")).toBe("Bütçe\\; gider\\, gelir\\\\not\\nikinci");
  });
  it("folds long lines at 75 octets without splitting UTF-8 characters", () => {
    const line = `SUMMARY:${"ğ".repeat(60)}`;
    const folded = foldIcsLine(line);
    const encoder = new TextEncoder();
    folded.split("\r\n").forEach((part) => expect(encoder.encode(part).length).toBeLessThanOrEqual(75));
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });
  it("formats UTC timestamps", () => {
    expect(toIcsUtc("2026-12-10T16:00:00.000Z")).toBe("20261210T160000Z");
  });
  it("builds a calendar with timed, all-day and cancelled events", () => {
    const ics = buildIcs({
      name: "EYMEDER Komiteleri",
      now: new Date("2026-12-04T10:00:00Z"),
      events: [
        { uid: "a@eymeder", title: "Toplantı", start: "2026-12-10T16:00:00.000Z", location: "Okul, A salonu" },
        {
          uid: "b@eymeder",
          title: "Turnuva",
          start: istanbulLocalToIso("2026-12-12T00:00"),
          end: istanbulLocalToIso("2026-12-13T00:00"),
          allDay: true,
          cancelled: true,
        },
      ],
    });
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART:20261210T160000Z\r\nDTEND:20261210T170000Z");
    expect(ics).toContain("LOCATION:Okul\\, A salonu");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261212\r\nDTEND;VALUE=DATE:20261214");
    expect(ics).toContain("STATUS:CANCELLED");
    expect(ics).toContain("DTSTAMP:20261204T100000Z");
  });
});
