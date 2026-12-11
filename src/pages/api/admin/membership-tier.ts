import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { requireStaff } from "@/lib/requireStaff";

const bodySchema = z.object({
  userId: z.string().uuid(),
  tier: z.enum(["dernek_uyesi", "mezun_uye"]),
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const auth = await requireStaff(req);
  if ("error" in auth) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Geçersiz kullanıcı veya üyelik tipi." });
  }
  const { userId, tier } = parsed.data;

  const { error } = await supabaseAdmin
    .from("profiles")
    .update({ membership_tier: tier })
    .eq("id", userId);

  if (error) {
    console.error("membership-tier update failed:", error.message);
    return res.status(500).json({ error: "Üyelik tipi güncellenemedi." });
  }

  return res.status(200).json({ success: true, tier });
}
