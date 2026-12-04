import { supabaseAdmin } from "@/integrations/supabase/admin";
import { notifyCommitteeUsers } from "./notify";
import { eventSync, type PublishableActivity } from "./publish";

// Faaliyete bağlı /events kaydının sunucu tarafı (service role). Saf kurallar
// publish.ts'de.

export const eventLink = (eventId: string) => `/events/${encodeURIComponent(eventId)}`;

/** Etkinlikleri onaylayabilen kişiler: admin ve moderatörler (is_staff). */
export async function loadStaffIds(): Promise<string[]> {
  const { data, error } = await supabaseAdmin.from("roles").select("user_id").in("role", ["admin", "moderator"]);
  if (error) {
    console.error("staff lookup failed:", error.message);
    return [];
  }
  return [...new Set((data ?? []).map((r) => r.user_id as string))];
}

/** Etkinliğe katılacağını ya da belki katılacağını bildirenler. */
export async function loadEventAttendeeIds(eventId: string): Promise<string[]> {
  const { data, error } = await supabaseAdmin
    .from("event_attendees")
    .select("user_id, status")
    .eq("event_id", eventId);
  if (error) {
    console.error("event attendees lookup failed:", error.message);
    return [];
  }
  return [
    ...new Set(
      (data ?? [])
        .filter((a) => a.user_id && a.status !== "not_attending")
        .map((a) => a.user_id as string),
    ),
  ];
}

/**
 * Faaliyet güncellendikten sonra bağlı etkinliği eşitler; zaman, yer ya da
 * iptal değiştiyse ve etkinlik yayındaysa katılımcılara bildirim gider.
 * Hata faaliyet güncellemesini geri almaz, loglanır.
 */
export async function syncPublishedEvent(
  eventId: string,
  before: PublishableActivity,
  after: PublishableActivity,
  actorId: string,
): Promise<void> {
  const { patch, notifyAttendees } = eventSync(before, after);
  if (!patch) return;
  const { data: event, error } = await supabaseAdmin
    .from("events")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", eventId)
    .select("id, is_approved")
    .maybeSingle();
  if (error) {
    console.error("published event sync failed:", error.message);
    return;
  }
  if (!event?.is_approved || !notifyAttendees) return;
  const cancelled = after.status === "iptal" && before.status !== "iptal";
  await notifyCommitteeUsers(
    await loadEventAttendeeIds(eventId),
    {
      type: "etkinlik_degisti",
      title: cancelled ? "Etkinlik iptal edildi" : "Etkinlik bilgileri değişti",
      message: cancelled
        ? `Katılacağınızı bildirdiğiniz "${after.title}" etkinliği iptal edildi.`
        : `Katılacağınızı bildirdiğiniz "${after.title}" etkinliğinin zamanı veya yeri değişti.`,
      link: eventLink(eventId),
    },
    actorId,
  );
}
