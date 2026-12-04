import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, requireActivityChair } from "@/lib/committeeAuth";
import type { ActivityKind, ActivityStatus } from "@/lib/committees/calendar";
import { logCommitteeAudit } from "@/lib/committees/auditLog";
import { emailCommitteeUsers, siteLink } from "@/lib/committees/committeeMail";
import { eventApprovalEmail } from "@/lib/committees/emails";
import { loadEventAttendeeIds, loadStaffIds } from "@/lib/committees/eventPublish";
import { notifyCommitteeUsers } from "@/lib/committees/notify";
import { eventFieldsFromActivity, publishBlocker, type PublishableActivity } from "@/lib/committees/publish";
import { todayInIstanbul } from "@/lib/committees/tasks";

// Faaliyeti sitenin /events sayfasına gönderme (Faz 5a) — yalnızca komite
// başkanı. POST: onaysız etkinlik açar, faaliyete bağlar, admin/moderatörlere
// haber verir. PATCH: herkese açık açıklama ve kapasiteyi günceller. DELETE:
// etkinliği (katılım kayıtlarıyla) kaldırır. Onay mevcut admin "Etkinlikler"
// sekmesinden verilir; başkan onayı değiştiremez (DB trigger'ı da engeller).

const publicFields = {
  description: z.string().trim().max(5000).nullable().optional(),
  capacity: z.number().int().min(1).max(100000).nullable().optional(),
};

const publishSchema = z.object({ activityId: z.string().uuid(), ...publicFields });
const deleteSchema = z.object({ activityId: z.string().uuid() });

const asPublishable = (a: {
  kind: string;
  status: string;
  title: string;
  starts_at: string;
  location: string | null;
  online_url: string | null;
}): PublishableActivity => ({
  kind: a.kind as ActivityKind,
  status: a.status as ActivityStatus,
  title: a.title,
  starts_at: a.starts_at,
  location: a.location,
  online_url: a.online_url,
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST" && req.method !== "PATCH" && req.method !== "DELETE") {
      return res.status(405).json({ error: "Method not allowed" });
    }
    const parsed = (req.method === "DELETE" ? deleteSchema : publishSchema).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Etkinlik bilgileri geçersiz." });

    const auth = await requireActivityChair(req, parsed.data.activityId);
    if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });
    const { activity } = auth;
    const audit = (summary: string, action: "yayinladi" | "guncelledi") =>
      logCommitteeAudit({
        committeeId: activity.committee_id,
        periodId: activity.period_id,
        actorId: auth.userId,
        entity: "faaliyet",
        entityId: activity.id,
        action,
        summary,
      });

    if (req.method === "POST") {
      const body = parsed.data as z.infer<typeof publishSchema>;
      if (activity.published_event_id) {
        return res.status(409).json({ error: "Bu faaliyet zaten etkinliklere gönderildi." });
      }
      const blocker = publishBlocker(asPublishable(activity), todayInIstanbul());
      if (blocker) return res.status(400).json({ error: blocker });

      const { data: event, error } = await supabaseAdmin
        .from("events")
        .insert({
          ...eventFieldsFromActivity(asPublishable(activity)),
          description: body.description || null,
          capacity: body.capacity ?? null,
          organizer_id: auth.userId,
          is_approved: false,
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);

      // Aynı anda iki gönderim: yalnızca bağlantısı boşken bağla, olmazsa geri al.
      const { data: linked, error: linkError } = await supabaseAdmin
        .from("committee_activities")
        .update({ published_event_id: event.id })
        .eq("id", activity.id)
        .is("published_event_id", null)
        .select("id");
      if (linkError || !linked?.length) {
        await supabaseAdmin.from("events").delete().eq("id", event.id);
        if (linkError) throw new Error(linkError.message);
        return res.status(409).json({ error: "Bu faaliyet zaten etkinliklere gönderildi." });
      }

      const { data: committee } = await supabaseAdmin
        .from("committees")
        .select("name")
        .eq("id", activity.committee_id)
        .maybeSingle();
      const committeeName = committee?.name ?? "Komite";
      const staffIds = await loadStaffIds();
      await Promise.all([
        notifyCommitteeUsers(
          staffIds,
          {
            type: "etkinlik_onay",
            title: "Onay bekleyen komite etkinliği",
            message: `${committeeName}: "${activity.title}" Etkinlikler sayfasında yayınlanmak için onay bekliyor.`,
            link: "/admin",
          },
          auth.userId,
        ),
        emailCommitteeUsers(
          staffIds,
          eventApprovalEmail({ title: activity.title, committeeName, activity, url: siteLink("/admin") }),
          auth.userId,
        ),
        audit(`${activity.title} — etkinliklere gönderildi (onay bekliyor)`, "yayinladi"),
      ]);
      return res.status(200).json({ ok: true, eventId: event.id });
    }

    if (!activity.published_event_id) {
      return res.status(409).json({ error: "Bu faaliyet etkinliklerde yayınlanmamış." });
    }
    const eventId = activity.published_event_id;

    if (req.method === "PATCH") {
      const body = parsed.data as z.infer<typeof publishSchema>;
      const update: { description?: string | null; capacity?: number | null; updated_at: string } = {
        updated_at: new Date().toISOString(),
      };
      if (body.description !== undefined) update.description = body.description || null;
      if (body.capacity !== undefined) update.capacity = body.capacity;
      const { error } = await supabaseAdmin.from("events").update(update).eq("id", eventId);
      if (error) throw new Error(error.message);
      await audit(`${activity.title} — etkinlik açıklaması güncellendi`, "guncelledi");
      return res.status(200).json({ ok: true });
    }

    // DELETE: önce katılımcıları al (CASCADE ile silinecekler), sonra kaldır.
    const { data: event } = await supabaseAdmin.from("events").select("is_approved").eq("id", eventId).maybeSingle();
    const attendeeIds = event?.is_approved ? await loadEventAttendeeIds(eventId) : [];
    const { error } = await supabaseAdmin.from("events").delete().eq("id", eventId);
    if (error) throw new Error(error.message);
    // FK ON DELETE SET NULL bağlantıyı zaten temizler; açıkça da yaz.
    await supabaseAdmin.from("committee_activities").update({ published_event_id: null }).eq("id", activity.id);
    await Promise.all([
      notifyCommitteeUsers(
        attendeeIds,
        {
          type: "etkinlik_degisti",
          title: "Etkinlik kaldırıldı",
          message: `Katılacağınızı bildirdiğiniz "${activity.title}" etkinliği Etkinlikler sayfasından kaldırıldı.`,
          link: "/events",
        },
        auth.userId,
      ),
      audit(`${activity.title} — etkinliklerden kaldırıldı`, "guncelledi"),
    ]);
    return res.status(200).json({ ok: true });
  } catch (error: unknown) {
    console.error("committee publish event failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}
