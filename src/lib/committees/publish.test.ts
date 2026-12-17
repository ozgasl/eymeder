import { describe, expect, it } from "vitest";
import { eventApprovalEmail } from "./emails";
import { eventFieldsFromActivity, eventSync, publishBlocker, publishState, type PublishableActivity } from "./publish";

const act = (over: Partial<PublishableActivity> = {}): PublishableActivity => ({
  kind: "etkinlik",
  status: "planlandi",
  title: "Mezunlar Koşusu",
  starts_at: "2026-12-20T07:00:00Z",
  location: "Belgrad Ormanı",
  online_url: null,
  ...over,
});

describe("publishBlocker", () => {
  const today = "2026-12-04";

  it("allows planned public kinds today or later", () => {
    expect(publishBlocker(act(), today)).toBeNull();
    // 2026-12-03 22:30 UTC is already 4 Dec in Istanbul
    expect(publishBlocker(act({ starts_at: "2026-12-03T22:30:00Z" }), today)).toBeNull();
  });

  it("rejects meetings, deadlines, non-planned and past activities", () => {
    expect(publishBlocker(act({ kind: "toplanti" }), today)).toMatch(/Toplantı/);
    expect(publishBlocker(act({ kind: "son_tarih" }), today)).toMatch(/Toplantı/);
    expect(publishBlocker(act({ status: "iptal" }), today)).toMatch(/planlanmış/);
    expect(publishBlocker(act({ status: "gerceklesti" }), today)).toMatch(/planlanmış/);
    expect(publishBlocker(act({ starts_at: "2026-12-03T20:00:00Z" }), today)).toMatch(/Geçmiş/);
  });
});

describe("eventFieldsFromActivity", () => {
  it("copies title, time and place", () => {
    expect(eventFieldsFromActivity(act({ starts_at: "2026-12-20T10:00:00+03:00" }))).toEqual({
      title: "Mezunlar Koşusu",
      event_date: "2026-12-20T07:00:00.000Z",
      location: "Belgrad Ormanı",
      online_url: null,
    });
  });

  it("falls back to an online label and marks cancellation", () => {
    const f = eventFieldsFromActivity(act({ location: "  ", online_url: "https://meet.example/x", status: "iptal" }));
    expect(f.location).toBe("Çevrim içi");
    expect(f.online_url).toBe("https://meet.example/x");
    expect(f.title).toBe("İPTAL: Mezunlar Koşusu");
    expect(eventFieldsFromActivity(act({ location: null })).location).toBeNull();
  });
});

describe("eventSync", () => {
  it("does nothing when public fields are unchanged", () => {
    expect(eventSync(act(), act({ starts_at: "2026-12-20T10:00:00+03:00" }))).toEqual({ patch: null, notifyAttendees: false });
  });

  it("a title change updates the event quietly", () => {
    expect(eventSync(act(), act({ title: "Koşu" }))).toEqual({ patch: { title: "Koşu" }, notifyAttendees: false });
  });

  it("time, place and cancellation notify attendees", () => {
    expect(eventSync(act(), act({ starts_at: "2026-12-21T07:00:00Z" }))).toEqual({
      patch: { event_date: "2026-12-21T07:00:00.000Z" },
      notifyAttendees: true,
    });
    expect(eventSync(act(), act({ location: "Maçka Parkı" })).notifyAttendees).toBe(true);
    expect(eventSync(act(), act({ online_url: "https://meet.google.com/abc-defg-hij" }))).toEqual({
      patch: { online_url: "https://meet.google.com/abc-defg-hij" },
      notifyAttendees: true,
    });
    expect(eventSync(act(), act({ status: "iptal" }))).toEqual({
      patch: { title: "İPTAL: Mezunlar Koşusu" },
      notifyAttendees: true,
    });
    // realised: nothing public changes
    expect(eventSync(act(), act({ status: "gerceklesti" })).patch).toBeNull();
  });
});

describe("publishState", () => {
  it("reads the event row", () => {
    expect(publishState(null)).toBe("yok");
    expect(publishState({ is_approved: false })).toBe("onay_bekliyor");
    expect(publishState({ is_approved: null })).toBe("onay_bekliyor");
    expect(publishState({ is_approved: true })).toBe("yayinda");
  });
});

describe("eventApprovalEmail", () => {
  it("names the committee, the time and the admin link", () => {
    const e = eventApprovalEmail({
      title: "Mezunlar Koşusu",
      committeeName: "Spor",
      activity: { starts_at: "2026-12-20T07:00:00Z", ends_at: null, all_day: false },
      url: "https://x.test/admin",
    });
    expect(e.subject).toBe("Onay bekleyen etkinlik: Mezunlar Koşusu");
    expect(e.text).toContain("Spor komitesi");
    expect(e.text).toContain("10:00");
    expect(e.text).toContain("https://x.test/admin");
  });
});
