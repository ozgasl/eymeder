import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import type { Database } from "@/integrations/supabase/database.types";
import { auditDiff } from "@/lib/committees/audit";
import { logCommitteeAudit } from "@/lib/committees/auditLog";
import { isAuthError, loadCommitteeMemberIds, requireCommitteeChair } from "@/lib/committeeAuth";
import { removeTaskFiles } from "@/lib/committees/taskAccess";
import { PROJECT_STATUSES } from "@/lib/committees/tasks";
import { requireSignedIn } from "@/lib/requireMember";

// Komite projesi oluşturma (POST), düzenleme (PATCH), silme (DELETE).
// Karar 4: komite içeriğini yalnızca o komitenin aktif dönem başkanı yönetir.
// Proje sahibi (owner) komitenin aktif dönem üyesi olmalı.

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable();

const fields = {
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(5000).nullable(),
  ownerId: z.string().uuid().nullable(),
  status: z.enum(PROJECT_STATUSES as [string, ...string[]]),
  startsOn: dateSchema,
  endsOn: dateSchema,
};

const createSchema = z.object({
  committeeId: z.string().uuid(),
  title: fields.title,
  description: fields.description.optional(),
  ownerId: fields.ownerId.optional(),
  status: fields.status.optional(),
  startsOn: fields.startsOn.optional(),
  endsOn: fields.endsOn.optional(),
});

const updateSchema = z.object({
  projectId: z.string().uuid(),
  title: fields.title.optional(),
  description: fields.description.optional(),
  ownerId: fields.ownerId.optional(),
  status: fields.status.optional(),
  startsOn: fields.startsOn.optional(),
  endsOn: fields.endsOn.optional(),
});

const deleteSchema = z.object({ projectId: z.string().uuid() });

function datesInvalid(startsOn: string | null | undefined, endsOn: string | null | undefined) {
  return !!startsOn && !!endsOn && endsOn < startsOn;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "POST") {
      const parsed = createSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Proje bilgileri geçersiz." });
      const body = parsed.data;

      const auth = await requireCommitteeChair(req, body.committeeId);
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });

      if (datesInvalid(body.startsOn, body.endsOn)) {
        return res.status(400).json({ error: "Bitiş tarihi başlangıçtan önce olamaz." });
      }
      if (body.ownerId) {
        const members = await loadCommitteeMemberIds(body.committeeId, auth.periodId);
        if (!members.has(body.ownerId)) {
          return res.status(400).json({ error: "Proje sorumlusu komite üyesi olmalı." });
        }
      }

      const { data, error } = await supabaseAdmin
        .from("committee_projects")
        .insert({
          committee_id: body.committeeId,
          period_id: auth.periodId,
          title: body.title,
          description: body.description || null,
          owner_id: body.ownerId ?? null,
          status: body.status ?? "planlandi",
          starts_on: body.startsOn ?? null,
          ends_on: body.endsOn ?? null,
          created_by: auth.userId,
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      await logCommitteeAudit({
        committeeId: body.committeeId,
        periodId: auth.periodId,
        actorId: auth.userId,
        entity: "proje",
        entityId: data.id,
        action: "olusturdu",
        summary: body.title,
      });
      return res.status(200).json({ ok: true, id: data.id });
    }

    if (req.method === "PATCH" || req.method === "DELETE") {
      const signedIn = await requireSignedIn(req);
      if (isAuthError(signedIn)) return res.status(signedIn.status).json({ error: signedIn.error });

      const parsed = (req.method === "PATCH" ? updateSchema : deleteSchema).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Proje bilgileri geçersiz." });
      const { projectId } = parsed.data;

      const { data: project } = await supabaseAdmin
        .from("committee_projects")
        .select("id, committee_id, period_id, title, description, owner_id, status, starts_on, ends_on")
        .eq("id", projectId)
        .maybeSingle();
      if (!project) return res.status(404).json({ error: "Proje bulunamadı." });

      const auth = await requireCommitteeChair(req, project.committee_id);
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });
      if (project.period_id !== auth.periodId) {
        return res.status(409).json({ error: "Geçmiş dönemin projeleri değiştirilemez." });
      }

      if (req.method === "DELETE") {
        // Görevler ve ek satırları CASCADE ile gider; depodaki dosyaları önce temizle.
        const { data: projectTasks } = await supabaseAdmin
          .from("committee_tasks")
          .select("id")
          .eq("project_id", projectId);
        await removeTaskFiles((projectTasks ?? []).map((t) => t.id));

        const { error } = await supabaseAdmin.from("committee_projects").delete().eq("id", projectId);
        if (error) throw new Error(error.message);
        await logCommitteeAudit({
          committeeId: project.committee_id,
          periodId: project.period_id,
          actorId: auth.userId,
          entity: "proje",
          entityId: projectId,
          action: "sildi",
          summary: project.title,
        });
        return res.status(200).json({ ok: true });
      }

      const body = parsed.data as z.infer<typeof updateSchema>;
      const startsOn = body.startsOn !== undefined ? body.startsOn : project.starts_on;
      const endsOn = body.endsOn !== undefined ? body.endsOn : project.ends_on;
      if (datesInvalid(startsOn, endsOn)) {
        return res.status(400).json({ error: "Bitiş tarihi başlangıçtan önce olamaz." });
      }
      if (body.ownerId) {
        const members = await loadCommitteeMemberIds(project.committee_id, auth.periodId);
        if (!members.has(body.ownerId)) {
          return res.status(400).json({ error: "Proje sorumlusu komite üyesi olmalı." });
        }
      }

      const update: Database["public"]["Tables"]["committee_projects"]["Update"] = { updated_at: new Date().toISOString() };
      if (body.title !== undefined) update.title = body.title;
      if (body.description !== undefined) update.description = body.description || null;
      if (body.ownerId !== undefined) update.owner_id = body.ownerId;
      if (body.status !== undefined) update.status = body.status;
      if (body.startsOn !== undefined) update.starts_on = body.startsOn;
      if (body.endsOn !== undefined) update.ends_on = body.endsOn;

      const { error } = await supabaseAdmin.from("committee_projects").update(update).eq("id", projectId);
      if (error) throw new Error(error.message);
      const diff = auditDiff(project, update, ["title", "description", "owner_id", "status", "starts_on", "ends_on"]);
      if (diff) {
        await logCommitteeAudit({
          committeeId: project.committee_id,
          periodId: project.period_id,
          actorId: auth.userId,
          entity: "proje",
          entityId: projectId,
          action: body.status !== undefined && Object.keys(diff).length === 1 && diff.status ? "durum" : "guncelledi",
          summary: body.title ?? project.title,
          diff,
        });
      }
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error: unknown) {
    console.error("committee projects failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}
