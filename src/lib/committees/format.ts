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
