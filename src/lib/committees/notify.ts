import { supabaseAdmin } from "@/integrations/supabase/admin";

// Komite modülünün uygulama içi bildirimleri. Yeni tür eklerken prod'daki
// notifications_type_check kısıtı da genişletilmeli (bkz.
// 20261208090000_notifications_committee_types.sql), yoksa satır reddedilir.
// Sunucudan (service role) yazılır; bildirim gönderilemedi diye asıl işlem
// geri alınmaz, sadece loglanır.
export type CommitteeNotificationType =
  | "komite_uyelik"
  | "komite_baskanlik"
  | "gorev_atandi"
  | "gorev_tamamlandi"
  | "gorev_yaklasiyor"
  | "gorev_gecikti"
  | "toplanti_daveti"
  | "toplanti_degisti"
  | "tutanak_yayinlandi"
  | "etkinlik_onay"
  | "etkinlik_degisti";

export async function notifyCommitteeUser(params: {
  userId: string;
  type: CommitteeNotificationType;
  title: string;
  message: string;
  link: string;
}): Promise<void> {
  const { error } = await supabaseAdmin.from("notifications").insert({
    user_id: params.userId,
    type: params.type,
    title: params.title,
    message: params.message,
    link: params.link,
  });
  if (error) console.error("committee notification failed:", error.message);
}

/** Aynı bildirimi birden çok kişiye; işlemi yapan kişi kendine bildirim almaz. */
export async function notifyCommitteeUsers(
  userIds: Iterable<string>,
  params: Omit<Parameters<typeof notifyCommitteeUser>[0], "userId">,
  exceptUserId?: string,
): Promise<void> {
  const ids = [...new Set(userIds)].filter((id) => id !== exceptUserId);
  if (ids.length === 0) return;
  const { error } = await supabaseAdmin.from("notifications").insert(
    ids.map((userId) => ({
      user_id: userId,
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link,
    })),
  );
  if (error) console.error("committee notification failed:", error.message);
}

export const committeeLink = (slug: string) => `/komiteler/${encodeURIComponent(slug)}`;

export const committeeTasksLink = (slug: string) => `${committeeLink(slug)}?sekme=gorevler`;
export const meetingLink = (activityId: string) => `/komiteler/toplantilar/${encodeURIComponent(activityId)}`;

/** Kişiye özel farklı bildirimler tek seferde (günlük hatırlatmalar). */
export async function notifyCommitteeRows(
  rows: { userId: string; type: CommitteeNotificationType; title: string; message: string; link: string }[],
): Promise<number> {
  if (rows.length === 0) return 0;
  const { error } = await supabaseAdmin.from("notifications").insert(
    rows.map((r) => ({ user_id: r.userId, type: r.type, title: r.title, message: r.message, link: r.link })),
  );
  if (error) {
    console.error("committee notification failed:", error.message);
    return 0;
  }
  return rows.length;
}
