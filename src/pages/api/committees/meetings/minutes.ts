import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, requireActivityChair } from "@/lib/committeeAuth";
import { meetingLink, notifyCommitteeUsers } from "@/lib/committees/notify";

// Tutanak: başkan taslak kaydeder (yalnızca başkan görür, bkz. RLS) ve
// yayınlar. Karar F: başkanın yayınlaması yeterli, katılımcı onayı yok.
// İlk yayında davetlilere (davet listesi boşsa tüm komite üyelerine) bildirim.
// Yayından sonra düzeltme yapılabilir; tekrar bildirim gitmez.

const bodySchema = z.object({
  activityId: z.string().uuid(),
  body: z.string().max(50000),
  publish: z.boolean().default(false),
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Tutanak geçersiz." });
  const { activityId, body, publish } = parsed.data;

  try {
    const auth = await requireActivityChair(req, activityId);
    if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });
    const { activity } = auth;

    if (publish && body.trim().length === 0) {
      return res.status(400).json({ error: "Boş tutanak yayınlanamaz." });
    }

    const { data: existing } = await supabaseAdmin
      .from("meeting_minutes")
      .select("published_at, published_by")
      .eq("activity_id", activityId)
      .maybeSingle();
    const firstPublish = publish && !existing?.published_at;
    const now = new Date().toISOString();

    const { error } = await supabaseAdmin.from("meeting_minutes").upsert(
      {
        activity_id: activityId,
        body,
        published_at: existing?.published_at ?? (publish ? now : null),
        published_by: existing?.published_by ?? (publish ? auth.userId : null),
        updated_at: now,
      },
      { onConflict: "activity_id" },
    );
    if (error) throw new Error(error.message);

    if (firstPublish) {
      const { data: attendees } = await supabaseAdmin.from("meeting_attendees").select("user_id").eq("activity_id", activityId);
      let recipients = (attendees ?? []).map((a) => a.user_id);
      if (recipients.length === 0) {
        const { data: members } = await supabaseAdmin
          .from("committee_members")
          .select("user_id")
          .eq("committee_id", activity.committee_id)
          .eq("period_id", auth.periodId);
        recipients = (members ?? []).map((m) => m.user_id);
      }
      await notifyCommitteeUsers(
        recipients,
        {
          type: "tutanak_yayinlandi",
          title: "Toplantı tutanağı yayınlandı",
          message: `"${activity.title}"`,
          link: meetingLink(activityId),
        },
        auth.userId,
      );
    }
    return res.status(200).json({ ok: true, published: publish || !!existing?.published_at });
  } catch (error: unknown) {
    console.error("meeting minutes failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}
