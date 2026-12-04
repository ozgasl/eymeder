import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, loadCommitteeMemberIds, requireActivityChair } from "@/lib/committeeAuth";
import { ATTENDANCE_VALUES, type Attendance } from "@/lib/committees/calendar";
import { diffAssignees, invalidAssignees } from "@/lib/committees/tasks";
import { emailCommitteeUsers, siteLink } from "@/lib/committees/committeeMail";
import { meetingInviteEmail } from "@/lib/committees/emails";
import { meetingLink, notifyCommitteeUsers } from "@/lib/committees/notify";

// Davet listesi ve yoklama: başkan tüm listeyi gönderir. Listeden çıkanlar
// silinir, yeni eklenenler davet bildirimi alır, kalanların katılım durumu
// güncellenir. Davetliler komitenin aktif dönem üyesi olmalı.

const bodySchema = z.object({
  activityId: z.string().uuid(),
  attendees: z
    .array(
      z.object({
        userId: z.string().uuid(),
        attendance: z.enum(ATTENDANCE_VALUES as [Attendance, ...Attendance[]]),
      }),
    )
    .max(100),
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Katılım listesi geçersiz." });
  const { activityId } = parsed.data;
  // Aynı kişi iki kez gelirse sonuncusu geçerli.
  const attendees = [...new Map(parsed.data.attendees.map((a) => [a.userId, a])).values()];

  try {
    const auth = await requireActivityChair(req, activityId);
    if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });
    const { activity } = auth;

    const members = await loadCommitteeMemberIds(activity.committee_id, auth.periodId);
    const { data: current } = await supabaseAdmin.from("meeting_attendees").select("user_id").eq("activity_id", activityId);
    const previousIds = (current ?? []).map((a) => a.user_id);
    const nextIds = attendees.map((a) => a.userId);
    const { added, removed } = diffAssignees(previousIds, nextIds);
    // Komiteden ayrılmış eski davetliler listede kalabilir; yeni eklenen herkes üye olmalı.
    if (invalidAssignees(added, members).length > 0) {
      return res.status(400).json({ error: "Davetliler komite üyesi olmalı." });
    }

    if (removed.length > 0) {
      const { error } = await supabaseAdmin
        .from("meeting_attendees")
        .delete()
        .eq("activity_id", activityId)
        .in("user_id", removed);
      if (error) throw new Error(error.message);
    }
    if (attendees.length > 0) {
      const { error } = await supabaseAdmin.from("meeting_attendees").upsert(
        attendees.map((a) => ({ activity_id: activityId, user_id: a.userId, attendance: a.attendance })),
        { onConflict: "activity_id,user_id" },
      );
      if (error) throw new Error(error.message);
    }

    // Yalnızca henüz yapılmamış toplantıya eklenenler davet bildirimi alır.
    if (added.length > 0 && activity.status === "planlandi" && new Date(activity.starts_at) > new Date()) {
      const { data: committee } = await supabaseAdmin.from("committees").select("name").eq("id", activity.committee_id).maybeSingle();
      await Promise.all([
        notifyCommitteeUsers(
          added,
          {
            type: "toplanti_daveti",
            title: "Toplantıya davet edildiniz",
            message: `"${activity.title}"`,
            link: meetingLink(activityId),
          },
          auth.userId,
        ),
        emailCommitteeUsers(
          added,
          meetingInviteEmail({
            title: activity.title,
            committeeName: committee?.name ?? "Komite",
            activity,
            location: activity.location,
            onlineUrl: activity.online_url,
            url: siteLink(meetingLink(activityId)),
          }),
          auth.userId,
        ),
      ]);
    }
    return res.status(200).json({ ok: true });
  } catch (error: unknown) {
    console.error("meeting attendance failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}
