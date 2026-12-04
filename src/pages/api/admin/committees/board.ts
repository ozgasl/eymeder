import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, requireCommitteeAdmin } from "@/lib/committeeAuth";

// Aktif dönemin kurul kadrosu: ekleme (POST) / çıkarma (DELETE). YK ve DK'da
// (asıl veya yedek) yer alan herkes tüm komiteleri salt-okunur görür.
const addSchema = z.object({
  userId: z.string().uuid(),
  organ: z.enum(["yonetim", "denetim"]),
  title: z.enum(["baskan", "baskan_yardimcisi", "sekreter", "sayman", "asil_uye", "yedek_uye"]),
});
const removeSchema = z.object({ positionId: z.string().uuid() });

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST" && req.method !== "DELETE") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const auth = await requireCommitteeAdmin(req);
    if (isAuthError(auth)) {
      return res.status(auth.status).json({ error: auth.error });
    }
    const period = auth.access.period;
    if (!period) {
      return res.status(409).json({ error: "Aktif bir faaliyet dönemi tanımlı değil." });
    }

    if (req.method === "DELETE") {
      const parsed = removeSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: "Geçersiz kayıt." });
      const { error } = await supabaseAdmin
        .from("board_positions")
        .delete()
        .eq("id", parsed.data.positionId)
        .eq("period_id", period.id);
      if (error) throw new Error(error.message);
      return res.status(200).json({ ok: true });
    }

    const parsed = addSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Geçersiz kişi, kurul veya unvan." });
    const { userId, organ, title } = parsed.data;

    const { data: profile } = await supabaseAdmin.from("profiles").select("id").eq("id", userId).maybeSingle();
    if (!profile) return res.status(404).json({ error: "Kişi platformda bulunamadı." });

    const { error } = await supabaseAdmin
      .from("board_positions")
      .insert({ period_id: period.id, user_id: userId, organ, title });
    if (error?.code === "23505") {
      return res.status(409).json({ error: "Bu kişi bu kurulda zaten kayıtlı." });
    }
    if (error) throw new Error(error.message);
    return res.status(200).json({ ok: true });
  } catch (error: unknown) {
    console.error("board positions failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı." });
  }
}
