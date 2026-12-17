import { istanbulDate, type ActivityKind, type ActivityStatus } from "./calendar";

// Faaliyeti sitenin /events sayfasına yayınlama (Faz 5a). Faaliyet tek
// doğruluk kaynağıdır: etkinliğin başlığı, tarihi ve yeri faaliyetten
// türetilir; herkese açık açıklama ve kapasite yalnızca etkinlikte tutulur
// (faaliyet açıklaması komite içidir). Etkinlik admin onayından geçer.

/** Toplantı ve son tarih iç kayıttır, herkese açık etkinlik olmaz. */
export const PUBLISHABLE_KINDS: readonly ActivityKind[] = ["organizasyon_buyuk", "organizasyon_kucuk", "etkinlik", "diger"];

export const CANCELLED_PREFIX = "İPTAL: ";

export interface PublishableActivity {
  kind: ActivityKind;
  status: ActivityStatus;
  title: string;
  starts_at: string;
  location: string | null;
  online_url: string | null;
}

/** Yayınlanamıyorsa nedeni, yayınlanabiliyorsa null. */
export function publishBlocker(activity: Pick<PublishableActivity, "kind" | "status" | "starts_at">, today: string): string | null {
  if (!PUBLISHABLE_KINDS.includes(activity.kind)) return "Toplantı ve son tarih kayıtları etkinlik olarak yayınlanamaz.";
  if (activity.status !== "planlandi") return "Yalnızca planlanmış faaliyetler yayınlanabilir.";
  if (istanbulDate(activity.starts_at) < today) return "Geçmiş tarihli faaliyet yayınlanamaz.";
  return null;
}

export interface EventFields {
  title: string;
  event_date: string;
  location: string | null;
  online_url: string | null;
}

/** Etkinliğin faaliyetten gelen alanları. İptal edilen faaliyet etkinlikte silinmez, başlığı işaretlenir. */
export function eventFieldsFromActivity(activity: PublishableActivity): EventFields {
  return {
    title: activity.status === "iptal" ? `${CANCELLED_PREFIX}${activity.title}` : activity.title,
    event_date: new Date(activity.starts_at).toISOString(),
    location: activity.location?.trim() || (activity.online_url ? "Çevrim içi" : null),
    online_url: activity.online_url?.trim() || null,
  };
}

export interface EventSync {
  /** Etkinlikte değişecek alanlar; değişiklik yoksa null. */
  patch: Partial<EventFields> | null;
  /** Katılacağını bildirenleri ilgilendiren değişiklik: zaman, yer (bağlantı dahil) veya iptal. */
  notifyAttendees: boolean;
}

/** Faaliyet güncellenince bağlı etkinlikte ne değişmeli? */
export function eventSync(before: PublishableActivity, after: PublishableActivity): EventSync {
  const prev = eventFieldsFromActivity(before);
  const next = eventFieldsFromActivity(after);
  const patch: Partial<EventFields> = {};
  if (prev.title !== next.title) patch.title = next.title;
  if (prev.event_date !== next.event_date) patch.event_date = next.event_date;
  if (prev.location !== next.location) patch.location = next.location;
  if (prev.online_url !== next.online_url) patch.online_url = next.online_url;
  const cancelled = after.status === "iptal" && before.status !== "iptal";
  return {
    patch: Object.keys(patch).length > 0 ? patch : null,
    notifyAttendees: "event_date" in patch || "location" in patch || "online_url" in patch || cancelled,
  };
}

export type PublishState = "yok" | "onay_bekliyor" | "yayinda";

export const PUBLISH_STATE_LABELS: Record<PublishState, string> = {
  yok: "Etkinliklerde değil",
  onay_bekliyor: "Onay bekliyor",
  yayinda: "Etkinliklerde yayında",
};

export function publishState(event: { is_approved: boolean | null } | null | undefined): PublishState {
  if (!event) return "yok";
  return event.is_approved ? "yayinda" : "onay_bekliyor";
}
