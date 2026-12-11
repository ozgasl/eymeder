import { describe, expect, it } from "vitest";
import {
  buildEventTicketPayload,
  computeCheckInStats,
  parseEventQrInput,
} from "./eventCheckIn";

const EVENT_A = "550e8400-e29b-41d4-a716-446655440000";
const EVENT_B = "660e8400-e29b-41d4-a716-446655440111";

describe("eventCheckIn", () => {
  it("builds and parses an event-specific ticket", () => {
    const payload = buildEventTicketPayload(EVENT_A, "eymder-de7080a1");
    expect(payload).toBe(`EYM-EVT:${EVENT_A}:EYMDER-DE7080A1`);

    const parsed = parseEventQrInput(payload, EVENT_A);
    expect(parsed).toEqual({
      ok: true,
      kind: "event_ticket",
      eventId: EVENT_A,
      memberQrCode: "EYMDER-DE7080A1",
    });
  });

  it("rejects a ticket belonging to another event", () => {
    const payload = buildEventTicketPayload(EVENT_B, "EYMDER-DE7080A1");
    expect(parseEventQrInput(payload, EVENT_A)).toEqual({
      ok: false,
      reason: "wrong_event",
      ticketEventId: EVENT_B,
    });
  });

  it("accepts a plain member QR code (case-insensitive, trimmed)", () => {
    expect(parseEventQrInput("  eymder-8f45868b \n", EVENT_A)).toEqual({
      ok: true,
      kind: "member_qr",
      memberQrCode: "EYMDER-8F45868B",
    });
  });

  it("rejects empty and malformed codes", () => {
    expect(parseEventQrInput("   ", EVENT_A)).toEqual({ ok: false, reason: "empty" });
    expect(parseEventQrInput("HELLO-WORLD", EVENT_A)).toEqual({ ok: false, reason: "invalid_format" });
    expect(parseEventQrInput("EYM-EVT:not-a-uuid:EYMDER-12345678", EVENT_A)).toEqual({
      ok: false,
      reason: "invalid_format",
    });
  });

  it("computes check-in statistics safely", () => {
    expect(computeCheckInStats([])).toEqual({
      attendingCount: 0,
      checkedInCount: 0,
      checkInRate: 0,
    });

    expect(
      computeCheckInStats([
        { status: "attending", checked_in_at: "2026-12-11T10:00:00Z" },
        { status: "attending", checked_in_at: null },
        { status: "maybe", checked_in_at: null },
      ])
    ).toEqual({
      attendingCount: 2,
      checkedInCount: 1,
      checkInRate: 50,
    });
  });
});
