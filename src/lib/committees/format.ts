import { format, parseISO } from "date-fns";
import { tr } from "date-fns/locale";

// "2026-09-19" → "19 Eylül 2026". Tarih kolonları (date) saat dilimsiz; parseISO
// yerel gece yarısı olarak okur, gün kaymaz.
export function formatPeriodDate(isoDate: string): string {
  if (!isoDate) return "";
  return format(parseISO(isoDate), "d MMMM yyyy", { locale: tr });
}

export function formatPeriodRange(period: { starts_on: string; ends_on: string }): string {
  return `${formatPeriodDate(period.starts_on)} – ${formatPeriodDate(period.ends_on)}`;
}

// Faaliyet zamanı, her zaman İstanbul saatiyle: "10 Aralık 2026 Perşembe, 19:00–21:00".
const dayFormatter = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul",
  day: "numeric",
  month: "long",
  year: "numeric",
  weekday: "long",
});
const timeFormatter = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatActivityWhen(activity: { starts_at: string; ends_at: string | null; all_day: boolean }): string {
  const start = new Date(activity.starts_at);
  const end = activity.ends_at ? new Date(activity.ends_at) : null;
  const startDay = dayFormatter.format(start);
  const endDay = end ? dayFormatter.format(end) : startDay;
  if (activity.all_day) return endDay === startDay ? `${startDay} (tüm gün)` : `${startDay} – ${endDay}`;
  const startTime = timeFormatter.format(start);
  if (!end) return `${startDay}, ${startTime}`;
  return endDay === startDay
    ? `${startDay}, ${startTime}–${timeFormatter.format(end)}`
    : `${startDay} ${startTime} – ${endDay} ${timeFormatter.format(end)}`;
}
