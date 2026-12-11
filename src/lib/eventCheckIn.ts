// Pure helpers for event QR tickets, scanner token parsing, and check-in KPIs.
//
// Two QR formats are accepted at the door:
//   1. Event-specific ticket: `EYM-EVT:<event_uuid>:<member_qr_code>`
//      Catches wrong-event scans immediately before hitting the DB.
//   2. Member card QR: `EYMDER-XXXXXXXX` (same code shown on the Brands page),
//      so a member showing their general membership QR is also checked in.

export const EVENT_TICKET_PREFIX = "EYM-EVT:";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MEMBER_QR_RE = /^EYMDER-[A-Z0-9]{4,32}$/;

export function buildEventTicketPayload(eventId: string, memberQrCode: string): string {
  return `${EVENT_TICKET_PREFIX}${eventId.trim()}:${memberQrCode.trim().toUpperCase()}`;
}

export type ParsedEventQr =
  | {
      ok: true;
      kind: "event_ticket" | "member_qr";
      memberQrCode: string;
      eventId?: string;
      reason?: undefined;
      ticketEventId?: undefined;
    }
  | {
      ok: false;
      reason: "empty" | "wrong_event" | "invalid_format";
      ticketEventId?: string;
      kind?: undefined;
      memberQrCode?: undefined;
      eventId?: undefined;
    };

export function parseEventQrInput(rawInput: string, currentEventId: string): ParsedEventQr {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, reason: "empty" };
  }

  const upper = trimmed.toUpperCase();
  const prefixUpper = EVENT_TICKET_PREFIX.toUpperCase();

  if (upper.startsWith(prefixUpper)) {
    const rest = trimmed.slice(EVENT_TICKET_PREFIX.length);
    const sepIndex = rest.indexOf(":");
    if (sepIndex === -1) {
      return { ok: false, reason: "invalid_format" };
    }
    const ticketEventId = rest.slice(0, sepIndex).trim();
    const memberQrCode = rest.slice(sepIndex + 1).trim().toUpperCase();

    if (!UUID_RE.test(ticketEventId) || !MEMBER_QR_RE.test(memberQrCode)) {
      return { ok: false, reason: "invalid_format" };
    }
    if (ticketEventId.toLowerCase() !== currentEventId.trim().toLowerCase()) {
      return { ok: false, reason: "wrong_event", ticketEventId };
    }
    return {
      ok: true,
      kind: "event_ticket",
      eventId: ticketEventId,
      memberQrCode,
    };
  }

  if (MEMBER_QR_RE.test(upper)) {
    return { ok: true, kind: "member_qr", memberQrCode: upper };
  }

  return { ok: false, reason: "invalid_format" };
}

export interface AttendeeCheckInLike {
  status?: string | null;
  checked_in_at?: string | null;
}

export interface CheckInStats {
  attendingCount: number;
  checkedInCount: number;
  checkInRate: number; // 0-100
}

export function computeCheckInStats(attendees: AttendeeCheckInLike[]): CheckInStats {
  const attendingCount = attendees.filter((a) => a.status === "attending").length;
  const checkedInCount = attendees.filter((a) => Boolean(a.checked_in_at)).length;
  const denominator = Math.max(attendingCount, checkedInCount);
  return {
    attendingCount,
    checkedInCount,
    checkInRate: denominator > 0 ? Math.round((checkedInCount / denominator) * 100) : 0,
  };
}
