import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import type { Database } from "@/integrations/supabase/database.types";
import { isAuthError, loadCommitteeMemberIds, requireCommitteeChair } from "@/lib/committeeAuth";
import { auditDiff } from "@/lib/committees/audit";
import { logCommitteeAudit } from "@/lib/committees/auditLog";
import { emailCommitteeUsers, siteLink } from "@/lib/committees/committeeMail";
import { taskAssignedEmail } from "@/lib/committees/emails";
import { notifyCommitteeUsers, taskLink } from "@/lib/committees/notify";
import { removeTaskFiles } from "@/lib/committees/taskAccess";
import { TASK_PRIORITIES, TASK_STATUSES, diffAssignees, invalidAssignees, nextCompletedAt, type TaskStatus } from "@/lib/committees/tasks";
import { requireSignedIn } from "@/lib/requireMember";

// Görev oluşturma (POST), düzenleme (PATCH), silme (DELETE): yalnızca komite
// başkanı (karar 4). Üyelerin yapabildiği tek şey kendi görevlerinin durumunu
// değiştirmek — o ayrı route'ta: /api/committees/tasks/status.
// Sorumlular komitenin aktif dönem üyesi olmalı; yeni atanan herkese bildirim.

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable();

const fields = {
  projectId: z.string().uuid().nullable(),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(5000).nullable(),
  status: z.enum(TASK_STATUSES as [TaskStatus, ...TaskStatus[]]),
  priority: z.enum(TASK_PRIORITIES as [string, ...string[]]),
  startsOn: dateSchema,
  dueOn: dateSchema,
  assigneeIds: z.array(z.string().uuid()).max(20),
};

const createSchema = z.object({
  committeeId: z.string().uuid(),
  projectId: fields.projectId.optional(),
  title: fields.title,
  description: fields.description.optional(),
  status: fields.status.optional(),
  priority: fields.priority.optional(),
  startsOn: fields.startsOn.optional(),
  dueOn: fields.dueOn.optional(),
  assigneeIds: fields.assigneeIds.default([]),
});

const updateSchema = z.object({
  taskId: z.string().uuid(),
  projectId: fields.projectId.optional(),
  title: fields.title.optional(),
  description: fields.description.optional(),
  status: fields.status.optional(),
  priority: fields.priority.optional(),
  startsOn: fields.startsOn.optional(),
  dueOn: fields.dueOn.optional(),
  assigneeIds: fields.assigneeIds.optional(),
});

const deleteSchema = z.object({ taskId: z.string().uuid() });

type Fail = { status: number; error: string };

async function validateProject(projectId: string | null | undefined, committeeId: string, periodId: string): Promise<Fail | null> {
  if (!projectId) return null;
  const { data } = await supabaseAdmin
    .from("committee_projects")
    .select("committee_id, period_id")
    .eq("id", projectId)
    .maybeSingle();
  if (!data || data.committee_id !== committeeId || data.period_id !== periodId) {
    return { status: 400, error: "Proje bu komitenin aktif dönemine ait değil." };
  }
  return null;
}

async function validateAssignees(assigneeIds: string[] | undefined, committeeId: string, periodId: string): Promise<Fail | null> {
  if (!assigneeIds || assigneeIds.length === 0) return null;
  const members = await loadCommitteeMemberIds(committeeId, periodId);
  if (invalidAssignees(assigneeIds, members).length > 0) {
    return { status: 400, error: "Görev sorumluları komite üyesi olmalı." };
  }
  return null;
}

async function notifyAssigned(
  userIds: string[],
  actorId: string,
  committeeId: string,
  taskId: string,
  taskTitle: string,
  dueOn: string | null,
) {
  if (userIds.length === 0) return;
  const { data: committee } = await supabaseAdmin.from("committees").select("slug, name").eq("id", committeeId).maybeSingle();
  if (!committee) return;
  const link = taskLink(taskId);
  await Promise.all([
    notifyCommitteeUsers(
      userIds,
      {
        type: "gorev_atandi",
        title: "Size görev atandı",
        message: `${committee.name}: "${taskTitle}"`,
        link,
      },
      actorId,
    ),
    emailCommitteeUsers(
      userIds,
      taskAssignedEmail({ taskTitle, committeeName: committee.name, dueOn, url: siteLink(link) }),
      actorId,
    ),
  ]);
}

const AUDITED_TASK_FIELDS = ["title", "description", "project_id", "priority", "starts_on", "due_on", "status"] as const;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "POST") {
      const parsed = createSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Görev bilgileri geçersiz." });
      const body = parsed.data;

      const auth = await requireCommitteeChair(req, body.committeeId);
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });

      if (body.startsOn && body.dueOn && body.dueOn < body.startsOn) {
        return res.status(400).json({ error: "Son tarih başlangıçtan önce olamaz." });
      }
      const fail =
        (await validateProject(body.projectId, body.committeeId, auth.periodId)) ??
        (await validateAssignees(body.assigneeIds, body.committeeId, auth.periodId));
      if (fail) return res.status(fail.status).json({ error: fail.error });

      const status = body.status ?? "yapilacak";
      const { data: task, error } = await supabaseAdmin
        .from("committee_tasks")
        .insert({
          committee_id: body.committeeId,
          period_id: auth.periodId,
          project_id: body.projectId ?? null,
          title: body.title,
          description: body.description || null,
          status,
          priority: body.priority ?? "normal",
          starts_on: body.startsOn ?? null,
          due_on: body.dueOn ?? null,
          completed_at: nextCompletedAt({ status: "yapilacak", completed_at: null }, status),
          created_by: auth.userId,
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);

      const assigneeIds = [...new Set(body.assigneeIds)];
      if (assigneeIds.length > 0) {
        const { error: aError } = await supabaseAdmin
          .from("committee_task_assignees")
          .insert(assigneeIds.map((userId) => ({ task_id: task.id, user_id: userId })));
        if (aError) {
          // Görev sorumlusuz kalmasın: oluşturmayı geri al.
          await supabaseAdmin.from("committee_tasks").delete().eq("id", task.id);
          throw new Error(aError.message);
        }
      }

      await Promise.all([
        notifyAssigned(assigneeIds, auth.userId, body.committeeId, task.id, body.title, body.dueOn ?? null),
        logCommitteeAudit({
          committeeId: body.committeeId,
          periodId: auth.periodId,
          actorId: auth.userId,
          entity: "gorev",
          entityId: task.id,
          action: "olusturdu",
          summary: body.title,
        }),
      ]);
      return res.status(200).json({ ok: true, id: task.id });
    }

    if (req.method === "PATCH" || req.method === "DELETE") {
      const signedIn = await requireSignedIn(req);
      if (isAuthError(signedIn)) return res.status(signedIn.status).json({ error: signedIn.error });

      const parsed = (req.method === "PATCH" ? updateSchema : deleteSchema).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Görev bilgileri geçersiz." });
      const { taskId } = parsed.data;

      const { data: task } = await supabaseAdmin
        .from("committee_tasks")
        .select(
          "id, committee_id, period_id, project_id, title, description, status, priority, completed_at, starts_on, due_on, assignees:committee_task_assignees(user_id)",
        )
        .eq("id", taskId)
        .maybeSingle();
      if (!task) return res.status(404).json({ error: "Görev bulunamadı." });

      const auth = await requireCommitteeChair(req, task.committee_id);
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });
      if (task.period_id !== auth.periodId) {
        return res.status(409).json({ error: "Geçmiş dönemin görevleri değiştirilemez." });
      }

      if (req.method === "DELETE") {
        // Yorum/ek satırları CASCADE ile gider; depodaki dosyaları önce kaldır.
        await removeTaskFiles([taskId]);
        const { error } = await supabaseAdmin.from("committee_tasks").delete().eq("id", taskId);
        if (error) throw new Error(error.message);
        await logCommitteeAudit({
          committeeId: task.committee_id,
          periodId: task.period_id,
          actorId: auth.userId,
          entity: "gorev",
          entityId: taskId,
          action: "sildi",
          summary: task.title,
        });
        return res.status(200).json({ ok: true });
      }

      const body = parsed.data as z.infer<typeof updateSchema>;
      const startsOn = body.startsOn !== undefined ? body.startsOn : task.starts_on;
      const dueOn = body.dueOn !== undefined ? body.dueOn : task.due_on;
      if (startsOn && dueOn && dueOn < startsOn) {
        return res.status(400).json({ error: "Son tarih başlangıçtan önce olamaz." });
      }
      const fail =
        (body.projectId !== undefined ? await validateProject(body.projectId, task.committee_id, auth.periodId) : null) ??
        (await validateAssignees(body.assigneeIds, task.committee_id, auth.periodId));
      if (fail) return res.status(fail.status).json({ error: fail.error });

      const update: Database["public"]["Tables"]["committee_tasks"]["Update"] = { updated_at: new Date().toISOString() };
      if (body.projectId !== undefined) update.project_id = body.projectId;
      if (body.title !== undefined) update.title = body.title;
      if (body.description !== undefined) update.description = body.description || null;
      if (body.priority !== undefined) update.priority = body.priority;
      if (body.startsOn !== undefined) update.starts_on = body.startsOn;
      if (body.dueOn !== undefined) update.due_on = body.dueOn;
      if (body.status !== undefined) {
        update.status = body.status;
        update.completed_at = nextCompletedAt(
          { status: task.status as TaskStatus, completed_at: task.completed_at },
          body.status,
        );
      }

      const { error } = await supabaseAdmin.from("committee_tasks").update(update).eq("id", taskId);
      if (error) throw new Error(error.message);

      const previous = (task.assignees ?? []).map((a) => a.user_id);
      const diff = auditDiff(task, update, AUDITED_TASK_FIELDS) ?? {};
      if (body.assigneeIds !== undefined) {
        const { added, removed } = diffAssignees(previous, body.assigneeIds);
        if (added.length > 0 || removed.length > 0) diff.sorumlular = [previous, [...new Set(body.assigneeIds)]];
      }
      if (Object.keys(diff).length > 0) {
        await logCommitteeAudit({
          committeeId: task.committee_id,
          periodId: task.period_id,
          actorId: auth.userId,
          entity: "gorev",
          entityId: taskId,
          action: "guncelledi",
          summary: body.title ?? task.title,
          diff,
        });
      }

      if (body.assigneeIds !== undefined) {
        const { added, removed } = diffAssignees(previous, body.assigneeIds);
        if (removed.length > 0) {
          const { error: dError } = await supabaseAdmin
            .from("committee_task_assignees")
            .delete()
            .eq("task_id", taskId)
            .in("user_id", removed);
          if (dError) throw new Error(dError.message);
        }
        if (added.length > 0) {
          const { error: iError } = await supabaseAdmin
            .from("committee_task_assignees")
            .insert(added.map((userId) => ({ task_id: taskId, user_id: userId })));
          if (iError) throw new Error(iError.message);
        }
        await notifyAssigned(added, auth.userId, task.committee_id, task.id, body.title ?? task.title, dueOn);
      }

      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error: unknown) {
    console.error("committee tasks failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}
