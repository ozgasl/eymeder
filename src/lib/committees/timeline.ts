import { daysBetween, type ProjectStatus, type TaskStatus } from "./tasks";

// Zaman çizelgesi (Faz 5d): proje ve görev çubuklarının yerleşimi. Saf
// hesaplar; tarih kolonları "YYYY-MM-DD" (saat dilimsiz), pencere ay başından
// ay başına (bitiş hariç).

export interface TimelineWindow {
  /** Pencerenin ilk günü (ayın 1'i). */
  start: string;
  /** Pencereden sonraki ilk gün (hariç). */
  end: string;
}

export interface DatedItem {
  starts_on: string | null;
  /** Projede ends_on, görevde due_on. */
  ends_on: string | null;
}

export type SpanShape = "range" | "start" | "end";

export interface ResolvedSpan {
  start: string;
  end: string;
  /** range: iki tarih de var; start: yalnız başlangıç; end: yalnız bitiş (son tarih). */
  shape: SpanShape;
}

export interface BarPosition {
  /** Yüzde (0–100). */
  left: number;
  width: number;
  /** Çubuk pencerenin solundan/sağından taşıyor mu. */
  clippedStart: boolean;
  clippedEnd: boolean;
}

export const TIMELINE_SPANS = [3, 6, 12] as const;
export type TimelineSpan = (typeof TIMELINE_SPANS)[number];

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" → aynı ayın 1'i. */
export function monthStart(ymd: string): string {
  return `${ymd.slice(0, 7)}-01`;
}

/** Ay ekle; sonuç her zaman ayın 1'i. */
export function addMonths(ymd: string, months: number): string {
  const [y, m] = ymd.split("-").map(Number);
  const index = y * 12 + (m - 1) + months;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}-01`;
}

function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/**
 * Pencere: bugünün ayından bir ay önce başlar (geçmiş biraz görünsün),
 * `span` ay sürer; `offset` pencere uzunluğu kadar ileri/geri kaydırır.
 */
export function timelineWindow(today: string, span: TimelineSpan, offset = 0): TimelineWindow {
  const start = addMonths(monthStart(today), -1 + offset * span);
  return { start, end: addMonths(start, span) };
}

/** Tarihleri eksik kayıtlar: tek tarih varsa o gün, hiç yoksa null (çizelgede yer almaz). */
export function resolveSpan(item: DatedItem): ResolvedSpan | null {
  const { starts_on, ends_on } = item;
  if (starts_on && ends_on) {
    return starts_on <= ends_on
      ? { start: starts_on, end: ends_on, shape: "range" }
      : { start: ends_on, end: starts_on, shape: "range" };
  }
  if (ends_on) return { start: ends_on, end: ends_on, shape: "end" };
  if (starts_on) return { start: starts_on, end: starts_on, shape: "start" };
  return null;
}

/** Bitiş günü dahil; pencere dışındaysa null. */
export function barPosition(span: Pick<ResolvedSpan, "start" | "end">, window: TimelineWindow): BarPosition | null {
  const total = daysBetween(window.start, window.end);
  const lastDayExclusive = addDays(span.end, 1);
  if (lastDayExclusive <= window.start || span.start >= window.end) return null;
  const from = span.start < window.start ? window.start : span.start;
  const to = lastDayExclusive > window.end ? window.end : lastDayExclusive;
  return {
    left: (daysBetween(window.start, from) / total) * 100,
    width: (daysBetween(from, to) / total) * 100,
    clippedStart: span.start < window.start,
    clippedEnd: lastDayExclusive > window.end,
  };
}

/** Bugün çizgisi; pencere dışındaysa null. */
export function todayPosition(today: string, window: TimelineWindow): number | null {
  if (today < window.start || today >= window.end) return null;
  return ((daysBetween(window.start, today) + 0.5) / daysBetween(window.start, window.end)) * 100;
}

const monthFormatter = new Intl.DateTimeFormat("tr-TR", { month: "short", timeZone: "UTC" });

export interface MonthTick {
  key: string;
  label: string;
  /** Yıl başı ya da pencerenin ilk ayıysa yıl da yazılır. */
  year: number | null;
  left: number;
  width: number;
}

export function monthTicks(window: TimelineWindow): MonthTick[] {
  const total = daysBetween(window.start, window.end);
  const ticks: MonthTick[] = [];
  for (let m = window.start; m < window.end; m = addMonths(m, 1)) {
    const next = addMonths(m, 1);
    const [y, month] = m.split("-").map(Number);
    ticks.push({
      key: m,
      label: monthFormatter.format(new Date(Date.UTC(y, month - 1, 1))),
      year: m === window.start || month === 1 ? y : null,
      left: (daysBetween(window.start, m) / total) * 100,
      width: (daysBetween(m, next) / total) * 100,
    });
  }
  return ticks;
}

/** "Eki 2026 – Mar 2027" gibi pencere başlığı. */
export function windowLabel(window: TimelineWindow): string {
  const fmt = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" });
  const toDate = (ymd: string) => {
    const [y, m] = ymd.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1));
  };
  return `${fmt.format(toDate(window.start))} – ${fmt.format(toDate(addMonths(window.end, -1)))}`;
}

export type TimelineTone = "planned" | "active" | "waiting" | "done" | "cancelled" | "overdue";

/** Proje çubuğunun rengi: bitişi geçmiş ve kapanmamış proje gecikmiş sayılır. */
export function projectTone(project: { status: ProjectStatus; ends_on: string | null }, today: string): TimelineTone {
  if (project.status === "tamamlandi") return "done";
  if (project.status === "iptal") return "cancelled";
  if (project.ends_on && project.ends_on < today) return "overdue";
  if (project.status === "devam") return "active";
  if (project.status === "beklemede") return "waiting";
  return "planned";
}

export function taskTone(task: { status: TaskStatus; due_on: string | null }, today: string): TimelineTone {
  if (task.status === "tamamlandi") return "done";
  if (task.due_on && task.due_on < today) return "overdue";
  if (task.status === "devam") return "active";
  if (task.status === "engelli") return "waiting";
  return "planned";
}
