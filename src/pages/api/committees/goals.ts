import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import type { Database } from "@/integrations/supabase/database.types";
import { isAuthError, requireCommitteeChair } from "@/lib/committeeAuth";
import { auditDiff } from "@/lib/committees/audit";
import { logCommitteeAudit } from "@/lib/committees/auditLog";
import { ACTIVITY_KINDS } from "@/lib/committees/calendar";
import { requireSignedIn } from "@/lib/requireMember";

// Yıllık hedefler: oluşturma (POST), düzenleme (PATCH), silme (DELETE) —
// yalnızca komite başkanı. Hedef yılı aktif dönemin içinde olmalı. İlerleme
// saklanmaz; faaliyetlerden hesaplanır (src/lib/committees/goals.ts).

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const fields = {
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).nullable(),
  targetCount: z.number().int().min(1).max(1000),
  activityKind: z.enum(ACTIVITY_KINDS as [string, ...string[]]).nullable(),
  yearStartsOn: dateSchema,
  yearEndsOn: dateSchema,
};

const createSchema = z.object({
  committeeId: z.string().uuid(),
  title: fields.title,
  description: fields.description.optional(),
  targetCount: fields.targetCount,
  activityKind: fields.activityKind.optional(),
  yearStartsOn: fields.yearStartsOn,
  yearEndsOn: fields.yearEndsOn,
});

const updateSchema = z.object({
  goalId: z.string().uuid(),
  title: fields.title.optional(),
  description: fields.description.optional(),
  targetCount: fields.targetCount.optional(),
  activityKind: fields.activityKind.optional(),
  yearStartsOn: fields.yearStartsOn.optional(),
  yearEndsOn: fields.yearEndsOn.optional(),
});

const deleteSchema = z.object({ goalId: z.string().uuid() });

function yearInvalid(
  startsOn: string,
  endsOn: string,
  period: { starts_on: string; ends_on: string },
): string | null {
  if (endsOn < startsOn) return "Hedef yılının bitişi başlangıcından önce olamaz.";
  if (startsOn < period.starts_on || endsOn > period.ends_on) return "Hedef yılı faaliyet döneminin içinde olmalı.";
  return null;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method === "POST") {
      const parsed = createSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Hedef bilgileri geçersiz." });
      const body = parsed.data;

      const auth = await requireCommitteeChair(req, body.committeeId);
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });
      const period = auth.access.period;
      if (!period) return res.status(409).json({ error: "Aktif bir faaliyet dönemi tanımlı değil." });

      const invalid = yearInvalid(body.yearStartsOn, body.yearEndsOn, period);
      if (invalid) return res.status(400).json({ error: invalid });

      const { data: goal, error } = await supabaseAdmin
        .from("committee_goals")
        .insert({
          committee_id: body.committeeId,
          period_id: auth.periodId,
          title: body.title,
          description: body.description || null,
          target_count: body.targetCount,
          activity_kind: body.activityKind ?? null,
          year_starts_on: body.yearStartsOn,
          year_ends_on: body.yearEndsOn,
          created_by: auth.userId,
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);

      await logCommitteeAudit({
        committeeId: body.committeeId,
        periodId: auth.periodId,
        actorId: auth.userId,
        entity: "hedef",
        entityId: goal.id,
        action: "olusturdu",
        summary: `${body.title} (${body.targetCount})`,
      });
      return res.status(200).json({ ok: true, id: goal.id });
    }

    if (req.method === "PATCH" || req.method === "DELETE") {
      const signedIn = await requireSignedIn(req);
      if (isAuthError(signedIn)) return res.status(signedIn.status).json({ error: signedIn.error });

      const parsed = (req.method === "PATCH" ? updateSchema : deleteSchema).safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Hedef bilgileri geçersiz." });
      const { goalId } = parsed.data;

      const { data: goal } = await supabaseAdmin
        .from("committee_goals")
        .select("id, committee_id, period_id, title, description, target_count, activity_kind, year_starts_on, year_ends_on")
        .eq("id", goalId)
        .maybeSingle();
      if (!goal) return res.status(404).json({ error: "Hedef bulunamadı." });

      const auth = await requireCommitteeChair(req, goal.committee_id);
      if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });
      if (goal.period_id !== auth.periodId || !auth.access.period) {
        return res.status(409).json({ error: "Geçmiş dönemin hedefleri değiştirilemez." });
      }

      if (req.method === "DELETE") {
        // Bağlı faaliyetler kalır; goal_id NULL olur.
        const { error } = await supabaseAdmin.from("committee_goals").delete().eq("id", goalId);
        if (error) throw new Error(error.message);
        await logCommitteeAudit({
          committeeId: goal.committee_id,
          periodId: goal.period_id,
          actorId: auth.userId,
          entity: "hedef",
          entityId: goalId,
          action: "sildi",
          summary: goal.title,
        });
        return res.status(200).json({ ok: true });
      }

      const body = parsed.data as z.infer<typeof updateSchema>;
      const invalid = yearInvalid(
        body.yearStartsOn ?? goal.year_starts_on,
        body.yearEndsOn ?? goal.year_ends_on,
        auth.access.period,
      );
      if (invalid) return res.status(400).json({ error: invalid });

      const update: Database["public"]["Tables"]["committee_goals"]["Update"] = { updated_at: new Date().toISOString() };
      if (body.title !== undefined) update.title = body.title;
      if (body.description !== undefined) update.description = body.description || null;
      if (body.targetCount !== undefined) update.target_count = body.targetCount;
      if (body.activityKind !== undefined) update.activity_kind = body.activityKind;
      if (body.yearStartsOn !== undefined) update.year_starts_on = body.yearStartsOn;
      if (body.yearEndsOn !== undefined) update.year_ends_on = body.yearEndsOn;

      const { error } = await supabaseAdmin.from("committee_goals").update(update).eq("id", goalId);
      if (error) throw new Error(error.message);

      const diff = auditDiff(goal, update, [
        "title",
        "description",
        "target_count",
        "activity_kind",
        "year_starts_on",
        "year_ends_on",
      ]);
      if (diff) {
        await logCommitteeAudit({
          committeeId: goal.committee_id,
          periodId: goal.period_id,
          actorId: auth.userId,
          entity: "hedef",
          entityId: goalId,
          action: "guncelledi",
          summary: body.title ?? goal.title,
          diff,
        });
      }
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error: unknown) {
    console.error("committee goals failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}
