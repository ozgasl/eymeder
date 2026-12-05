// Etkinlik paylaşımı: WhatsApp / panoya kopyalama metni ve bağlantı önizlemesi
// (Open Graph) için saf yardımcılar. Tarih her zaman İstanbul saatiyle yazılır;
// sunucu (UTC) ve farklı saat dilimindeki telefonlar aynı metni üretir.

export interface ShareableEvent {
  id: string;
  title: string;
  event_date: string;
  location?: string | null;
  description?: string | null;
}

const whenFormatter = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "19 Aralık 2026 Cumartesi 19:00" */
export function formatEventWhen(iso: string): string {
  const parts = whenFormatter.formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("year")} ${get("weekday")} ${get("hour")}:${get("minute")}`;
}

export function eventPath(id: string): string {
  return `/events/${encodeURIComponent(id)}`;
}

export function eventUrl(id: string, origin: string): string {
  return `${origin.replace(/\/+$/, "")}${eventPath(id)}`;
}

/** Mesaj uygulamalarına yapıştırılan metin: başlık, zaman, yer ve bağlantı. */
export function buildEventShareText(event: ShareableEvent, url: string): string {
  // Emoji kullanılmaz: wa.me yönlendirmesi 4 baytlık karakterleri bozuyor.
  const lines = [event.title.trim(), `Tarih: ${formatEventWhen(event.event_date)}`];
  if (event.location?.trim()) lines.push(`Yer: ${event.location.trim()}`);
  lines.push("", url);
  return lines.join("\n");
}

export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

export interface LinkPreview {
  title: string;
  description: string;
  image: string;
  url: string;
}

/** Bağlantı önizlemesi (WhatsApp, Telegram, e-posta istemcileri vb.). */
export function eventLinkPreview(
  event: ShareableEvent & { image_url?: string | null },
  origin: string,
): LinkPreview {
  const base = origin.replace(/\/+$/, "");
  const head = [formatEventWhen(event.event_date), event.location?.trim()].filter(Boolean).join(" · ");
  const body = event.description?.trim() ? truncate(event.description, 200) : "";
  const image = event.image_url && /^https?:\/\//.test(event.image_url) ? event.image_url : `${base}/logo.jpg`;
  return {
    title: event.title.trim(),
    description: body ? `${head} — ${body}` : head,
    image,
    url: eventUrl(event.id, base),
  };
}
