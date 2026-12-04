import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, requireCommitteeAdmin } from "@/lib/committeeAuth";
import { committeeLink, notifyCommitteeUser } from "@/lib/committees/notify";

// Aktif dönemde komite başkanını atar / değiştirir / kaldırır (userId null).
// İş set_committee_chair() içinde tek transaction'da yapılır: eski başkan
// üyeliğe düşer, yeni başkan üye değilse eklenir.
const bodySchema = z.object({
  committeeId: z.string().uuid(),
  userId: z.string().uuid().nullable(),
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Geçersiz komite veya kişi." });
  }
  const { committeeId, userId } = parsed.data;

  try {
    const auth = await requireCommitteeAdmin(req);
    if (isAuthError(auth)) {
      return res.status(auth.status).json({ error: auth.error });
    }
    if (!auth.access.period) {
      return res.status(409).json({ error: "Aktif bir faaliyet dönemi tanımlı değil." });
    }

    const { data: committee } = await supabaseAdmin
      .from("committees")
      .select("id, slug, name")
      .eq("id", committeeId)
      .maybeSingle();
    if (!committee) {
      return res.status(404).json({ error: "Komite bulunamadı." });
    }

    if (userId) {
      const { data: profile } = await supabaseAdmin.from("profiles").select("id").eq("id", userId).maybeSingle();
      if (!profile) {
        return res.status(404).json({ error: "Kişi platformda bulunamadı." });
      }
    }

    const { error } = await supabaseAdmin.rpc("set_committee_chair", {
      p_committee_id: committeeId,
      p_user_id: userId,
      p_actor_id: auth.userId,
    });
    if (error) throw new Error(error.message);

    if (userId) {
      await notifyCommitteeUser({
        userId,
        type: "komite_baskanlik",
        title: "Komite başkanı olarak atandınız",
        message: `${committee.name} komitesinin başkanı olarak atandınız. Üyeleri komite sayfasından ekleyebilirsiniz.`,
        link: committeeLink(committee.slug),
      });
    }
    return res.status(200).json({ ok: true });
  } catch (error: unknown) {
    console.error("set committee chair failed:", error);
    return res.status(500).json({ error: "Başkan atanamadı, lütfen tekrar deneyin." });
  }
}
