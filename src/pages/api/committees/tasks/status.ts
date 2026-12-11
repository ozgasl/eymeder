import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, requireCommitteeUser } from "@/lib/committeeAuth";
import { logCommitteeAudit } from "@/lib/committees/auditLog";
import { notifyCommitteeUsers, taskLink } from "@/lib/committees/notify";
import { TASK_STATUSES, canChangeTaskStatus, nextCompletedAt, type TaskStatus } from "@/lib/committees/tasks";
import { requireSignedIn } from "@/lib/requireMember";

// Görev durumu değiştirme. Karar 4: başkan her görevde, üye yalnızca kendisine
// atanmış görevde. YK/DK/admin komiteyi görür ama burada da salt okunurdur.
// Bir üye görevi tamamladığında komite başkanına bildirim gider.

const bodySchema = z.object({
  taskId: z.string().uuid(),
  status: z.enum(TASK_STATUSES as [TaskStatus, ...TaskStatus[]]),
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const signedIn = await requireSignedIn(req);
  if (isAuthError(signedIn)) return res.status(signedIn.status).json({ error: signedIn.error });

  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Geçersiz görev veya durum." });
  const { taskId, status } = parsed.data;

  try {
    const { data: task } = await supabaseAdmin
      .from("committee_tasks")
      .select("id, committee_id, period_id, title, status, completed_at, assignees:committee_task_assignees(user_id)")
      .eq("id", taskId)
      .maybeSingle();
    if (!task) return res.status(404).json({ error: "Görev bulunamadı." });

    const auth = await requireCommitteeUser(req, task.committee_id);
    if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });
    if (task.period_id !== auth.periodId) {
      return res.status(409).json({ error: "Geçmiş dönemin görevleri değiştirilemez." });
    }

    const assigneeIds = (task.assignees ?? []).map((a) => a.user_id);
    // Atanmış ama artık komitede olmayan biri: isMember şartı da aranır.
    const allowed =
      auth.permissions.canManageContent ||
      (auth.permissions.isMember && canChangeTaskStatus({ isChair: false, userId: auth.userId, assigneeIds }));
    if (!allowed) {
      return res.status(403).json({ error: "Yalnızca size atanmış görevlerin durumunu değiştirebilirsiniz." });
    }

    if (task.status === status) return res.status(200).json({ ok: true });

    const completedAt = nextCompletedAt({ status: task.status as TaskStatus, completed_at: task.completed_at }, status);
    const { error } = await supabaseAdmin
      .from("committee_tasks")
      .update({ status, completed_at: completedAt, updated_at: new Date().toISOString() })
      .eq("id", taskId);
    if (error) throw new Error(error.message);

    await logCommitteeAudit({
      committeeId: task.committee_id,
      periodId: task.period_id,
      actorId: auth.userId,
      entity: "gorev",
      entityId: taskId,
      action: "durum",
      summary: task.title,
      diff: { status: [task.status, status] },
    });

    if (status === "tamamlandi") {
      const [{ data: committee }, { data: chairs }] = await Promise.all([
        supabaseAdmin.from("committees").select("slug, name").eq("id", task.committee_id).maybeSingle(),
        supabaseAdmin
          .from("committee_members")
          .select("user_id")
          .eq("committee_id", task.committee_id)
          .eq("period_id", auth.periodId)
          .eq("role", "baskan"),
      ]);
      if (committee) {
        await notifyCommitteeUsers(
          (chairs ?? []).map((c) => c.user_id),
          {
            type: "gorev_tamamlandi",
            title: "Görev tamamlandı",
            message: `${committee.name}: "${task.title}"`,
            link: taskLink(taskId),
          },
          auth.userId,
        );
      }
    }

    return res.status(200).json({ ok: true, completedAt });
  } catch (error: unknown) {
    console.error("committee task status failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}
