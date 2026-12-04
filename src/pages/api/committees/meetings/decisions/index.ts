import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, requireActivityChair } from "@/lib/committeeAuth";
import { logCommitteeAudit } from "@/lib/committees/auditLog";

// Toplantı kararları: başkan tüm listeyi gönderir. Var olan kararlar id ile
// güncellenir (göreve bağlantısı korunur), listede olmayanlar silinir, id'siz
// olanlar eklenir. Sıra = dizideki sıra.

const bodySchema = z.object({
  activityId: z.string().uuid(),
  decisions: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        text: z.string().trim().min(1).max(2000),
      }),
    )
    .max(100),
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Kararlar geçersiz." });
  const { activityId, decisions } = parsed.data;

  try {
    const auth = await requireActivityChair(req, activityId);
    if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });

    const { data: current } = await supabaseAdmin.from("meeting_decisions").select("id").eq("activity_id", activityId);
    const currentIds = new Set((current ?? []).map((d) => d.id));
    const keptIds = new Set(decisions.flatMap((d) => (d.id ? [d.id] : [])));
    if ([...keptIds].some((id) => !currentIds.has(id))) {
      return res.status(400).json({ error: "Karar bu toplantıya ait değil." });
    }

    const removed = [...currentIds].filter((id) => !keptIds.has(id));
    if (removed.length > 0) {
      const { error } = await supabaseAdmin.from("meeting_decisions").delete().in("id", removed);
      if (error) throw new Error(error.message);
    }

    for (const [position, decision] of decisions.entries()) {
      const { error } = decision.id
        ? await supabaseAdmin.from("meeting_decisions").update({ text: decision.text, position }).eq("id", decision.id)
        : await supabaseAdmin.from("meeting_decisions").insert({ activity_id: activityId, text: decision.text, position });
      if (error) throw new Error(error.message);
    }
    await logCommitteeAudit({
      committeeId: auth.activity.committee_id,
      periodId: auth.activity.period_id,
      actorId: auth.userId,
      entity: "karar",
      entityId: activityId,
      action: "guncelledi",
      summary: auth.activity.title,
      diff: { kararlar: decisions.map((d) => d.text) },
    });
    return res.status(200).json({ ok: true });
  } catch (error: unknown) {
    console.error("meeting decisions failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}
