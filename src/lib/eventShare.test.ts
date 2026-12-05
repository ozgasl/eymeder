import { describe, it, expect } from "vitest";
import {
  buildEventShareText,
  eventLinkPreview,
  eventUrl,
  formatEventWhen,
  whatsappShareUrl,
} from "./eventShare";

const event = {
  id: "fd8d0cd1-0073-4352-acd7-0e917f5a772c",
  title: "Aralık 2026 Buluşması",
  event_date: "2026-12-19T16:00:00+00:00",
  location: "Laktea Caddebostan",
  description: "Networking buluşması",
};

describe("formatEventWhen", () => {
  it("writes the date in Istanbul time, whatever the runtime zone", () => {
    expect(formatEventWhen(event.event_date)).toBe("19 Aralık 2026 Cumartesi 19:00");
  });

  it("rolls over the day when UTC is still the day before", () => {
    expect(formatEventWhen("2026-12-31T22:30:00Z")).toBe("1 Ocak 2027 Cuma 01:30");
  });
});

describe("eventUrl", () => {
  it("joins origin and path without double slashes", () => {
    expect(eventUrl("abc", "https://network.eymeder.com/")).toBe("https://network.eymeder.com/events/abc");
  });
});

describe("buildEventShareText", () => {
  const url = "https://network.eymeder.com/events/x";

  it("has title, time, place and the link on its own line", () => {
    expect(buildEventShareText(event, url)).toBe(
      ["Aralık 2026 Buluşması", "Tarih: 19 Aralık 2026 Cumartesi 19:00", "Yer: Laktea Caddebostan", "", url].join("\n"),
    );
  });

  it("skips an empty location", () => {
    expect(buildEventShareText({ ...event, location: "  " }, url)).not.toContain("Yer:");
  });
});

describe("whatsappShareUrl", () => {
  it("encodes the whole text, line breaks included", () => {
    const u = whatsappShareUrl("a & b\nhttps://x.y/?q=1");
    expect(u).toBe("https://wa.me/?text=a%20%26%20b%0Ahttps%3A%2F%2Fx.y%2F%3Fq%3D1");
    expect(decodeURIComponent(u.split("text=")[1])).toBe("a & b\nhttps://x.y/?q=1");
  });
});

describe("eventLinkPreview", () => {
  const origin = "https://network.eymeder.com";

  it("puts time and place first, then the description", () => {
    expect(eventLinkPreview(event, origin)).toEqual({
      title: "Aralık 2026 Buluşması",
      description: "19 Aralık 2026 Cumartesi 19:00 · Laktea Caddebostan — Networking buluşması",
      image: "https://network.eymeder.com/logo.jpg",
      url: "https://network.eymeder.com/events/fd8d0cd1-0073-4352-acd7-0e917f5a772c",
    });
  });

  it("uses the event image only when it is an absolute URL", () => {
    expect(eventLinkPreview({ ...event, image_url: "https://cdn.example.com/a.jpg" }, origin).image).toBe(
      "https://cdn.example.com/a.jpg",
    );
    expect(eventLinkPreview({ ...event, image_url: "/a.jpg" }, origin).image).toBe(`${origin}/logo.jpg`);
  });

  it("shortens a long description at a word boundary", () => {
    const long = `${"kelime ".repeat(60)}son`;
    const d = eventLinkPreview({ ...event, description: long, location: null }, origin).description;
    expect(d.startsWith("19 Aralık 2026 Cumartesi 19:00 — kelime")).toBe(true);
    expect(d.endsWith("kelime…")).toBe(true);
    expect(d.length).toBeLessThan(240);
  });
});
