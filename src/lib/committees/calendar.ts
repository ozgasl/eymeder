// Komite takviminin saf kuralları: İstanbul saati dönüşümleri, ay/hafta
// ızgarası (hafta pazartesi başlar), faaliyetlerin günlere yayılması,
// faaliyet/katılım etiketleri.
//
// Türkiye 2016'dan beri yıl boyu UTC+3 (yaz saati yok). Formdaki "yerel saat"
// bu sabit ofsetle ISO'ya çevrilir; gösterim yine Intl + Europe/Istanbul ile
// yapılır, böylece kullanıcının cihaz saat dilimi sonucu değiştirmez.

export const ISTANBUL_TZ = "Europe/Istanbul";
const ISTANBUL_OFFSET = "+03:00";

export type ActivityKind = "toplanti" | "organizasyon_buyuk" | "organizasyon_kucuk" | "etkinlik" | "son_tarih" | "diger";
export type ActivityStatus = "planlandi" | "gerceklesti" | "iptal";
export type Attendance = "davetli" | "katildi" | "mazeretli" | "katilmadi";

export const ACTIVITY_KINDS: readonly ActivityKind[] = [
  "toplanti",
  "organizasyon_buyuk",
  "organizasyon_kucuk",
  "etkinlik",
  "son_tarih",
  "diger",
];
export const ACTIVITY_STATUSES: readonly ActivityStatus[] = ["planlandi", "gerceklesti", "iptal"];
export const ATTENDANCE_VALUES: readonly Attendance[] = ["davetli", "katildi", "mazeretli", "katilmadi"];

export const ACTIVITY_KIND_LABELS: Record<ActivityKind, string> = {
  toplanti: "Toplantı",
  organizasyon_buyuk: "Büyük organizasyon",
  organizasyon_kucuk: "Küçük organizasyon",
  etkinlik: "Etkinlik",
  son_tarih: "Son tarih",
  diger: "Diğer",
};

export const ACTIVITY_STATUS_LABELS: Record<ActivityStatus, string> = {
  planlandi: "Planlandı",
  gerceklesti: "Gerçekleşti",
  iptal: "İptal",
};

export const ATTENDANCE_LABELS: Record<Attendance, string> = {
  davetli: "Davetli",
  katildi: "Katıldı",
  mazeretli: "Mazeretli",
  katilmadi: "Katılmadı",
};

export const isActivityKind = (v: unknown): v is ActivityKind => ACTIVITY_KINDS.includes(v as ActivityKind);

// ---------------------------------------------------------------------------
// Tarih yardımcıları ("YYYY-MM-DD" metinleri üzerinde, saat diliminden bağımsız)
// ---------------------------------------------------------------------------

const toUtcMs = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtcMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  return fromUtcMs(toUtcMs(date) + days * 86_400_000);
}

/** 0 = pazartesi … 6 = pazar. */
export function weekdayIndex(date: string): number {
  return (new Date(toUtcMs(date)).getUTCDay() + 6) % 7;
}

export function startOfWeek(date: string): string {
  return addDays(date, -weekdayIndex(date));
}

/** "2026-12" → ayın ilk günü; ay kaydırma için. */
export function addMonths(monthStart: string, months: number): string {
  const [y, m] = monthStart.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, "0")}-01`;
}

export function monthStartOf(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** Ay görünümü: ayın 1'ini içeren haftanın pazartesisinden son günü içeren haftanın pazarına. */
export function monthGrid(monthStart: string): string[][] {
  const first = monthStartOf(monthStart);
  const last = addDays(addMonths(first, 1), -1);
  const weeks: string[][] = [];
  for (let day = startOfWeek(first); day <= last; day = addDays(day, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)));
  }
  return weeks;
}

export function weekDays(date: string): string[] {
  const monday = startOfWeek(date);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

// ---------------------------------------------------------------------------
// İstanbul saati dönüşümleri
// ---------------------------------------------------------------------------

function istanbulParts(iso: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ISTANBUL_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

/** ISO zaman damgasının İstanbul'daki günü. */
export function istanbulDate(iso: string): string {
  return istanbulParts(iso).date;
}

/** "19:00" */
export function istanbulTime(iso: string): string {
  return istanbulParts(iso).time;
}

/** <input type="datetime-local"> değeri ("2026-12-10T19:00") ↔ ISO. */
export function istanbulLocalToIso(local: string): string {
  const withSeconds = local.length === 16 ? `${local}:00` : local;
  return new Date(`${withSeconds}${ISTANBUL_OFFSET}`).toISOString();
}

export function isoToIstanbulLocal(iso: string): string {
  const { date, time } = istanbulParts(iso);
  return `${date}T${time}`;
}

/** Tüm gün faaliyetin günü → İstanbul gece yarısının ISO karşılığı. */
export function istanbulDayStartIso(date: string): string {
  return istanbulLocalToIso(`${date}T00:00`);
}

// ---------------------------------------------------------------------------
// Faaliyetleri günlere yerleştirme
// ---------------------------------------------------------------------------

export interface TimedItem {
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
}

/** Faaliyetin kapladığı İstanbul günleri (çok günlü faaliyetler her günde görünür). En fazla 62 gün. */
export function activityDays(item: TimedItem): string[] {
  const start = istanbulDate(item.starts_at);
  let end = start;
  if (item.ends_at) {
    end = istanbulDate(item.ends_at);
    // Saatli faaliyet gece yarısında bitiyorsa o gün kapsanmaz (22:00–00:00).
    if (!item.all_day && end > start && istanbulTime(item.ends_at) === "00:00") end = addDays(end, -1);
  }
  const days: string[] = [];
  for (let d = start; d <= end && days.length < 62; d = addDays(d, 1)) days.push(d);
  return days;
}

/** Gün içi sıralama: tüm gün olanlar önce, sonra başlangıç saati, sonra ad. */
export function compareTimedItems<T extends TimedItem & { title: string }>(a: T, b: T): number {
  if (a.all_day !== b.all_day) return a.all_day ? -1 : 1;
  if (a.starts_at !== b.starts_at) return a.starts_at < b.starts_at ? -1 : 1;
  return a.title.localeCompare(b.title, "tr");
}

/** Gün → o güne düşen öğeler. Yalnızca verilen günler için anahtar üretilir. */
export function itemsByDay<T extends TimedItem & { title: string }>(items: T[], days: string[]): Map<string, T[]> {
  const map = new Map<string, T[]>(days.map((d) => [d, []]));
  for (const item of items) {
    for (const day of activityDays(item)) map.get(day)?.push(item);
  }
  map.forEach((list) => list.sort(compareTimedItems));
  return map;
}

/** Izgara için sorgu aralığı: ilk gün İstanbul gece yarısı → son günden sonraki gece yarısı. */
export function rangeForDays(days: string[]): { from: string; to: string } {
  return { from: istanbulDayStartIso(days[0]), to: istanbulDayStartIso(addDays(days[days.length - 1], 1)) };
}

/** Görev son tarihini takvim öğesine çevirir (tüm gün, o gün). */
export function dueDateAsTimedItem(due: string): TimedItem {
  return { starts_at: istanbulDayStartIso(due), ends_at: null, all_day: true };
}
