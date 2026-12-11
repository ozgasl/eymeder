import { createHash, timingSafeEqual } from "crypto";
import type { NextApiRequest, NextApiResponse } from "next";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { sendPlainEmails } from "@/lib/mailer";
import { addDays, istanbulDayStartIso } from "@/lib/committees/calendar";
import { filterEmailRecipients, loadUserEmails, siteBaseUrl, withPrefsLink } from "@/lib/committees/committeeMail";
import {
  DIGEST_HORIZON_DAYS,
  buildDigests,
  reminderNotifications,
  type DigestMeeting,
  type DigestTask,
} from "@/lib/committees/digest";
import { dailyDigestEmail } from "@/lib/committees/emails";
import { notifyCommitteeRows, taskLink } from "@/lib/committees/notify";
import { todayInIstanbul, type TaskStatus } from "@/lib/committees/tasks";

// Günlük komite hatırlatmaları — Vercel Cron, her gün 05:00 UTC (08:00 TR).
// Vercel, CRON_SECRET tanımlıysa isteğe "Authorization: Bearer <CRON_SECRET>"
// ekler; bu route yalnızca o başlıkla çalışır.
//   1. Uygulama içi: yarın son tarihi olan görev ("gorev_yaklasiyor") ve dün
//      son tarihi geçen görev ("gorev_gecikti") sorumlularına bildirim.
//   2. E-posta: kişi başı tek özet (gecikmiş + 3 gün içinde + yarınki
//      toplantılar). Boşsa gönderilmez.
// Aynı gün ikinci çağrı committee_digest_runs kilidine takılır ve hiçbir şey
// göndermez. ?dry=1: hiçbir şey göndermeden sayıları döndürür.

export const config = { maxDuration: 60 };

function authorized(req: NextApiRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.authorization;
  if (!secret || !header) return false;
  // Uzunluk sızmasın diye özetleri karşılaştır.
  const a = createHash("sha256").update(header).digest();
  const b = createHash("sha256").update(`Bearer ${secret}`).digest();
  return timingSafeEqual(a, b);
}

async function loadTasks(periodId: string, horizon: string): Promise<DigestTask[]> {
  const { data, error } = await supabaseAdmin
    .from("committee_tasks")
    .select("id, title, status, due_on, committee:committees(name, slug), assignees:committee_task_assignees(user_id)")
    .eq("period_id", periodId)
    .neq("status", "tamamlandi")
    .not("due_on", "is", null)
    .lte("due_on", horizon);
  if (error) throw new Error(error.message);
  return (data ?? []).flatMap((t) =>
    t.committee
      ? [
          {
            id: t.id,
            title: t.title,
            status: t.status as TaskStatus,
            due_on: t.due_on,
            committee: { name: t.committee.name, slug: t.committee.slug },
            assigneeIds: (t.assignees ?? []).map((a) => a.user_id),
          },
        ]
      : [],
  );
}

async function loadMeetingsTomorrow(periodId: string, tomorrow: string): Promise<DigestMeeting[]> {
  const { data, error } = await supabaseAdmin
    .from("committee_activities")
    .select("id, title, starts_at, ends_at, all_day, committee:committees(name), attendees:meeting_attendees(user_id, attendance)")
    .eq("period_id", periodId)
    .eq("kind", "toplanti")
    .eq("status", "planlandi")
    .gte("starts_at", istanbulDayStartIso(tomorrow))
    .lt("starts_at", istanbulDayStartIso(addDays(tomorrow, 1)));
  if (error) throw new Error(error.message);
  return (data ?? []).map((m) => ({
    id: m.id,
    title: m.title,
    starts_at: m.starts_at,
    ends_at: m.ends_at,
    all_day: m.all_day,
    committee: { name: m.committee?.name ?? "Komite" },
    attendeeIds: (m.attendees ?? [])
      .filter((a) => a.attendance !== "mazeretli" && a.attendance !== "katilmadi")
      .map((a) => a.user_id),
  }));
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  if (!authorized(req)) return res.status(401).json({ error: "Unauthorized" });

  const dryRun = req.query.dry === "1";
  const today = todayInIstanbul();

  let lockAcquired = false;
  let dispatchStarted = false;

  try {
    const { data: period, error: periodError } = await supabaseAdmin
      .from("activity_periods")
      .select("id")
      .eq("is_active", true)
      .maybeSingle();
    if (periodError) throw new Error(periodError.message);
    if (!period) return res.status(200).json({ ok: true, skipped: "no-active-period" });

    if (!dryRun) {
      const { error: lockError } = await supabaseAdmin.from("committee_digest_runs").insert({ run_on: today });
      if (lockError?.code === "23505") return res.status(200).json({ ok: true, skipped: "already-ran", today });
      if (lockError) throw new Error(lockError.message);
      lockAcquired = true;
    }

    const [tasks, meetings] = await Promise.all([
      loadTasks(period.id, addDays(today, DIGEST_HORIZON_DAYS)),
      loadMeetingsTomorrow(period.id, addDays(today, 1)),
    ]);

    const reminders = reminderNotifications(tasks, today);
    const digests = buildDigests(tasks, meetings, today);

    if (dryRun) {
      return res.status(200).json({ ok: true, dryRun: true, today, notifications: reminders.length, digests: digests.size });
    }

    dispatchStarted = true;
    const notificationsSent = await notifyCommitteeRows(
      reminders.map((r) => ({
        userId: r.userId,
        type: r.type,
        title: r.type === "gorev_yaklasiyor" ? "Görevin son tarihi yarın" : "Görevin son tarihi geçti",
        message: `${r.task.committee.name}: "${r.task.title}"`,
        link: taskLink(r.task.id),
      })),
    );

    // Sabah özetini kapatanlara e-posta gitmez; uygulama içi hatırlatmalar yukarıda gitti.
    const emails = await loadUserEmails(await filterEmailRecipients(digests.keys(), "digest"));
    const baseUrl = siteBaseUrl();
    const messages = [...digests.entries()].flatMap(([userId, digest]) => {
      const to = emails.get(userId);
      if (!to) return [];
      const content = dailyDigestEmail({ digest, today, baseUrl });
      return [{ to, subject: content.subject, text: withPrefsLink(content.text) }];
    });
    const { sent } = await sendPlainEmails(messages);

    await supabaseAdmin
      .from("committee_digest_runs")
      .update({ finished_at: new Date().toISOString(), emails_sent: sent, notifications_sent: notificationsSent })
      .eq("run_on", today);

    return res.status(200).json({ ok: true, today, notifications: notificationsSent, emails: sent });
  } catch (error: unknown) {
    if (lockAcquired && !dispatchStarted) {
      await supabaseAdmin.from("committee_digest_runs").delete().eq("run_on", today);
    }
    console.error("committee reminders failed:", error);
    return res.status(500).json({ error: "Hatırlatmalar gönderilemedi." });
  }
}
