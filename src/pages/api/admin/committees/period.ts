import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { isAuthError, requireCommitteeAdmin } from "@/lib/committeeAuth";

// Aktif faaliyet döneminin adını ve tarihlerini düzeltir. Yeni dönem açmak
// (YK seçimi sonrası) bu fazda yok: o zaman kadro ve üyelikler de yeni döneme
// taşınmalı, ayrı bir akış olarak ele alınacak.
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const bodySchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    starts_on: isoDate,
    ends_on: isoDate,
  })
  .refine((v) => v.ends_on > v.starts_on, "Bitiş tarihi başlangıçtan sonra olmalı.");

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || "Geçersiz dönem bilgisi." });
  }

  try {
    const auth = await requireCommitteeAdmin(req);
    if (isAuthError(auth)) {
      return res.status(auth.status).json({ error: auth.error });
    }
    if (!auth.access.period) {
      return res.status(409).json({ error: "Aktif bir faaliyet dönemi tanımlı değil." });
    }

    const { error } = await supabaseAdmin
      .from("activity_periods")
      .update(parsed.data)
      .eq("id", auth.access.period.id);
    if (error) throw new Error(error.message);
    return res.status(200).json({ ok: true });
  } catch (error: unknown) {
    console.error("update period failed:", error);
    return res.status(500).json({ error: "Dönem güncellenemedi." });
  }
}
