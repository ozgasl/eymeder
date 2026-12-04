import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, requireActivityChair } from "@/lib/committeeAuth";
import { logCommitteeAudit } from "@/lib/committees/auditLog";

// Toplantı gündemi: başkan tüm listeyi gönderir, liste olduğu gibi yazılır
// (sıra = dizideki sıra). Gündem kalemine başka tablo bağlanmadığı için
// "sil ve yeniden yaz" güvenli.

const bodySchema = z.object({
  activityId: z.string().uuid(),
  items: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(300),
        notes: z.string().trim().max(5000).nullable().optional(),
      }),
    )
    .max(50),
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Gündem geçersiz." });
  const { activityId, items } = parsed.data;

  try {
    const auth = await requireActivityChair(req, activityId);
    if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });

    const { data: previous } = await supabaseAdmin
      .from("meeting_agenda_items")
      .select("title, notes, position")
      .eq("activity_id", activityId)
      .order("position");

    const { error: dError } = await supabaseAdmin.from("meeting_agenda_items").delete().eq("activity_id", activityId);
    if (dError) throw new Error(dError.message);

    if (items.length > 0) {
      const { error } = await supabaseAdmin.from("meeting_agenda_items").insert(
        items.map((item, position) => ({ activity_id: activityId, position, title: item.title, notes: item.notes || null })),
      );
      if (error) {
        // Eski gündemi geri koy; yarım kalmasın.
        if (previous && previous.length > 0) {
          await supabaseAdmin.from("meeting_agenda_items").insert(previous.map((p) => ({ ...p, activity_id: activityId })));
        }
        throw new Error(error.message);
      }
    }
    await logCommitteeAudit({
      committeeId: auth.activity.committee_id,
      periodId: auth.activity.period_id,
      actorId: auth.userId,
      entity: "gundem",
      entityId: activityId,
      action: "guncelledi",
      summary: auth.activity.title,
      diff: { maddeler: [(previous ?? []).map((p) => p.title), items.map((i) => i.title)] },
    });
    return res.status(200).json({ ok: true });
  } catch (error: unknown) {
    console.error("meeting agenda failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}
