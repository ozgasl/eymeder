import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, loadCommitteeMemberIds, requireActivityChair } from "@/lib/committeeAuth";
import { logCommitteeAudit } from "@/lib/committees/auditLog";
import { emailCommitteeUsers, siteLink } from "@/lib/committees/committeeMail";
import { taskAssignedEmail } from "@/lib/committees/emails";
import { notifyCommitteeUsers, taskLink } from "@/lib/committees/notify";
import { invalidAssignees } from "@/lib/committees/tasks";
import { requireSignedIn } from "@/lib/requireMember";

// Kararı göreve dönüştür: başkan. Görev, toplantının projesine (varsa) bağlı,
// "Yapılacak" durumunda açılır; karar → görev bağlantısı iki yönlü tutulur.
// Bir karardan yalnızca bir görev oluşur.

const bodySchema = z.object({
  decisionId: z.string().uuid(),
  title: z.string().trim().min(2).max(200).optional(),
  dueOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  assigneeIds: z.array(z.string().uuid()).max(20).default([]),
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const signedIn = await requireSignedIn(req);
  if (isAuthError(signedIn)) return res.status(signedIn.status).json({ error: signedIn.error });

  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Görev bilgileri geçersiz." });
  const body = parsed.data;

  try {
    const { data: decision } = await supabaseAdmin
      .from("meeting_decisions")
      .select("id, activity_id, text, task_id")
      .eq("id", body.decisionId)
      .maybeSingle();
    if (!decision) return res.status(404).json({ error: "Karar bulunamadı." });

    const auth = await requireActivityChair(req, decision.activity_id);
    if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });
    if (decision.task_id) return res.status(409).json({ error: "Bu karar zaten göreve dönüştürüldü." });
    const { activity } = auth;

    const assigneeIds = [...new Set(body.assigneeIds)];
    if (assigneeIds.length > 0) {
      const members = await loadCommitteeMemberIds(activity.committee_id, auth.periodId);
      if (invalidAssignees(assigneeIds, members).length > 0) {
        return res.status(400).json({ error: "Görev sorumluları komite üyesi olmalı." });
      }
    }

    // Karar metni uzunsa başlık kısaltılır, tam metin açıklamaya girer.
    const fallbackTitle = decision.text.length > 200 ? `${decision.text.slice(0, 197)}…` : decision.text;
    const title = body.title ?? (fallbackTitle.trim().length >= 2 ? fallbackTitle : `Karar: ${fallbackTitle}`);

    const { data: task, error } = await supabaseAdmin
      .from("committee_tasks")
      .insert({
        committee_id: activity.committee_id,
        period_id: auth.periodId,
        project_id: activity.project_id,
        title,
        description: `"${activity.title}" toplantısının kararı:\n${decision.text}`,
        due_on: body.dueOn ?? null,
        source_decision_id: decision.id,
        created_by: auth.userId,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);

    // Yarış: iki istek aynı anda gelirse yalnızca task_id boş olanı bağlar.
    const { data: linked, error: lError } = await supabaseAdmin
      .from("meeting_decisions")
      .update({ task_id: task.id })
      .eq("id", decision.id)
      .is("task_id", null)
      .select("id");
    if (lError || !linked || linked.length === 0) {
      await supabaseAdmin.from("committee_tasks").delete().eq("id", task.id);
      if (lError) throw new Error(lError.message);
      return res.status(409).json({ error: "Bu karar zaten göreve dönüştürüldü." });
    }

    if (assigneeIds.length > 0) {
      const { error: aError } = await supabaseAdmin
        .from("committee_task_assignees")
        .insert(assigneeIds.map((userId) => ({ task_id: task.id, user_id: userId })));
      if (aError) throw new Error(aError.message);
      const { data: committee } = await supabaseAdmin
        .from("committees")
        .select("slug, name")
        .eq("id", activity.committee_id)
        .maybeSingle();
      if (committee) {
        const link = taskLink(task.id);
        await Promise.all([
          notifyCommitteeUsers(
            assigneeIds,
            {
              type: "gorev_atandi",
              title: "Size görev atandı",
              message: `${committee.name}: "${title}"`,
              link,
            },
            auth.userId,
          ),
          emailCommitteeUsers(
            assigneeIds,
            taskAssignedEmail({ taskTitle: title, committeeName: committee.name, dueOn: body.dueOn ?? null, url: siteLink(link) }),
            auth.userId,
          ),
        ]);
      }
    }
    await logCommitteeAudit({
      committeeId: activity.committee_id,
      periodId: activity.period_id,
      actorId: auth.userId,
      entity: "gorev",
      entityId: task.id,
      action: "olusturdu",
      summary: title,
      diff: { kaynak: [null, `Karar: ${activity.title}`] },
    });
    return res.status(200).json({ ok: true, taskId: task.id });
  } catch (error: unknown) {
    console.error("decision to task failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}
