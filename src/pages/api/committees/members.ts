import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, requireCommitteeChair } from "@/lib/committeeAuth";
import { logCommitteeAudit } from "@/lib/committees/auditLog";
import { committeeLink, notifyCommitteeUser } from "@/lib/committees/notify";

// Komiteye üye ekleme (POST) / çıkarma (DELETE). Kullanıcı kararı: üyeleri
// yalnızca komite başkanı yönetir. Başkanlık ise admin işi
// (/api/admin/committees/chair) — başkan burada kendini ya da başka bir
// başkanı çıkaramaz.
const bodySchema = z.object({
  committeeId: z.string().uuid(),
  userId: z.string().uuid(),
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST" && req.method !== "DELETE") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Geçersiz komite veya üye." });
  }
  const { committeeId, userId } = parsed.data;

  try {
    const auth = await requireCommitteeChair(req, committeeId);
    if (isAuthError(auth)) {
      return res.status(auth.status).json({ error: auth.error });
    }
    // YK asıl üyeleri YK komitesinde içerik girer ama üye yönetmez.
    if (!auth.permissions.canManageMembers) {
      return res.status(403).json({ error: "Üyeleri yalnızca komite başkanı veya admin yönetebilir." });
    }

    const { data: committee } = await supabaseAdmin
      .from("committees")
      .select("id, slug, name")
      .eq("id", committeeId)
      .maybeSingle();
    if (!committee) {
      return res.status(404).json({ error: "Komite bulunamadı." });
    }

    if (req.method === "POST") {
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name")
        .eq("id", userId)
        .maybeSingle();
      if (!profile) {
        return res.status(404).json({ error: "Üye platformda bulunamadı." });
      }

      const { error } = await supabaseAdmin.from("committee_members").insert({
        committee_id: committeeId,
        period_id: auth.periodId,
        user_id: userId,
        role: "uye",
        added_by: auth.userId,
      });
      if (error?.code === "23505") {
        return res.status(409).json({ error: "Bu kişi zaten komite üyesi." });
      }
      if (error) throw new Error(error.message);

      await notifyCommitteeUser({
        userId,
        type: "komite_uyelik",
        title: "Komiteye eklendiniz",
        message: `${committee.name} komitesine üye olarak eklendiniz.`,
        link: committeeLink(committee.slug),
      });
      await logCommitteeAudit({
        committeeId,
        periodId: auth.periodId,
        actorId: auth.userId,
        entity: "uye",
        entityId: userId,
        action: "ekledi",
        summary: profile.full_name ?? "Üye",
      });
      return res.status(200).json({ ok: true });
    }

    // DELETE
    const { data: row } = await supabaseAdmin
      .from("committee_members")
      .select("id, role, profile:profiles!committee_members_user_id_fkey(full_name)")
      .eq("committee_id", committeeId)
      .eq("period_id", auth.periodId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!row) {
      return res.status(404).json({ error: "Bu kişi komite üyesi değil." });
    }
    if (row.role === "baskan") {
      return res.status(409).json({ error: "Komite başkanı buradan çıkarılamaz; başkanlık admin panelinden değiştirilir." });
    }

    const { error } = await supabaseAdmin.from("committee_members").delete().eq("id", row.id);
    if (error) throw new Error(error.message);

    // Komiteden çıkan kişi görevleri artık göremez: bu komitedeki sorumluluklarını da kaldır.
    const { data: taskIds } = await supabaseAdmin
      .from("committee_tasks")
      .select("id")
      .eq("committee_id", committeeId)
      .eq("period_id", auth.periodId);
    if (taskIds && taskIds.length > 0) {
      const { error: aError } = await supabaseAdmin
        .from("committee_task_assignees")
        .delete()
        .eq("user_id", userId)
        .in("task_id", taskIds.map((t) => t.id));
      if (aError) console.error("committee assignee cleanup failed:", aError.message);
    }
    await logCommitteeAudit({
      committeeId,
      periodId: auth.periodId,
      actorId: auth.userId,
      entity: "uye",
      entityId: userId,
      action: "cikardi",
      summary: row.profile?.full_name ?? "Üye",
    });
    return res.status(200).json({ ok: true });
  } catch (error: unknown) {
    console.error("committee members failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}
