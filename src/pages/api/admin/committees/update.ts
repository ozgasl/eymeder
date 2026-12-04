import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, requireCommitteeAdmin } from "@/lib/committeeAuth";

// Komite tanımını günceller (ad, amaç, görevler, hedef, özel proje, renk,
// WhatsApp linki, sıra, aktiflik). Slug değişmez: bildirim linkleri ona bağlı.
const optionalText = z
  .string()
  .trim()
  .max(2000)
  .transform((v) => (v === "" ? null : v))
  .nullable();

const fieldsSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    purpose: optionalText,
    duties: z.array(z.string().trim().min(1).max(300)).max(40),
    annual_goal: optionalText,
    special_project: optionalText,
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    whatsapp_link: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .refine((v) => v === null || /^https:\/\/\S+$/.test(v), "Link https:// ile başlamalı."),
    sort_order: z.number().int().min(0).max(1000),
    is_active: z.boolean(),
  })
  .partial();

const bodySchema = z.object({
  committeeId: z.string().uuid(),
  fields: fieldsSchema,
});

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return res.status(400).json({ error: `Geçersiz alan: ${first?.path.join(".") || "gövde"}` });
  }

  try {
    const auth = await requireCommitteeAdmin(req);
    if (isAuthError(auth)) {
      return res.status(auth.status).json({ error: auth.error });
    }

    const { committeeId, fields } = parsed.data;
    if (Object.keys(fields).length === 0) {
      return res.status(400).json({ error: "Güncellenecek alan yok." });
    }

    const { data, error } = await supabaseAdmin
      .from("committees")
      .update({ ...fields, updated_at: new Date().toISOString() })
      .eq("id", committeeId)
      .select("id")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return res.status(404).json({ error: "Komite bulunamadı." });

    return res.status(200).json({ ok: true });
  } catch (error: unknown) {
    console.error("update committee failed:", error);
    return res.status(500).json({ error: "Komite güncellenemedi." });
  }
}
