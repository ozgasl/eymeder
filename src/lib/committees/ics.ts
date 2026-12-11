// iCalendar (RFC 5545) üretimi: kişisel takvim aboneliği ve "takvime ekle".
// Saatli olaylar UTC ("Z"), tüm gün olaylar DATE değeriyle yazılır; böylece
// abonelik saat dilimi tanımı (VTIMEZONE) taşımak zorunda kalmaz.

import { addDays, istanbulDate } from "@/lib/committees/calendar";

export interface IcsEvent {
  uid: string;
  title: string;
  description?: string | null;
  location?: string | null;
  url?: string | null;
  start: string; // ISO
  end?: string | null; // ISO
  allDay?: boolean;
  cancelled?: boolean;
  updatedAt?: string | null; // ISO
}

/** TEXT değerlerinde \ ; , ve satır sonu kaçışı. */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Satırları 75 sekizliye katlar; çok baytlı UTF-8 karakterleri bölmez. */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  let limit = 75;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > limit) {
      out.push(current);
      current = "";
      bytes = 0;
      limit = 74; // devam satırları baştaki boşlukla birlikte 75
    }
    current += char;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

/** "2026-12-10T16:00:00.000Z" → "20261210T160000Z" */
export function toIcsUtc(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** "2026-12-10" → "20261210" */
export const toIcsDate = (date: string) => date.replace(/-/g, "");

const DEFAULT_DURATION_MS = 60 * 60 * 1000;

const stripLineBreaks = (value: string) => value.replace(/[\r\n]+/g, "");

function eventLines(event: IcsEvent, stamp: string): string[] {
  const lines = ["BEGIN:VEVENT", `UID:${stripLineBreaks(event.uid)}`, `DTSTAMP:${stamp}`];
  if (event.allDay) {
    const startDay = istanbulDate(event.start);
    const lastDay = event.end ? istanbulDate(event.end) : startDay;
    lines.push(`DTSTART;VALUE=DATE:${toIcsDate(startDay)}`);
    // DTEND tüm gün olaylarda hariç tutulur: son günün ertesi.
    lines.push(`DTEND;VALUE=DATE:${toIcsDate(addDays(lastDay < startDay ? startDay : lastDay, 1))}`);
  } else {
    const end = event.end ?? new Date(new Date(event.start).getTime() + DEFAULT_DURATION_MS).toISOString();
    lines.push(`DTSTART:${toIcsUtc(event.start)}`, `DTEND:${toIcsUtc(end)}`);
  }
  lines.push(`SUMMARY:${escapeIcsText(event.title)}`);
  if (event.description) lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  if (event.location) lines.push(`LOCATION:${escapeIcsText(event.location)}`);
  if (event.url) lines.push(`URL:${stripLineBreaks(event.url)}`);
  if (event.updatedAt) lines.push(`LAST-MODIFIED:${toIcsUtc(event.updatedAt)}`);
  lines.push(`STATUS:${event.cancelled ? "CANCELLED" : "CONFIRMED"}`, "END:VEVENT");
  return lines;
}

export function buildIcs(params: { name: string; events: IcsEvent[]; now?: Date }): string {
  const stamp = toIcsUtc((params.now ?? new Date()).toISOString());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//EYMEDER//Komite Takvimi//TR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(params.name)}`,
    "X-WR-TIMEZONE:Europe/Istanbul",
    ...params.events.flatMap((e) => eventLines(e, stamp)),
    "END:VCALENDAR",
  ];
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}
