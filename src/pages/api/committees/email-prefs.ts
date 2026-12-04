import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { loadCommitteeAccess } from "@/lib/committeeAuth";
import { prefsFromRow } from "@/lib/committees/emailPrefs";
import { hasCommitteeModuleAccess } from "@/lib/committees/permissions";
import { isAuthError, requireSignedIn } from "@/lib/requireMember";

// Komite e-posta tercihleri (Faz 5c). Kullanıcı yalnızca kendi tercihini
// okur ve değiştirir.
//   GET → { instant, digest, relevant }  (relevant: komite e-postası alabilecek biri mi)
//   PUT { instant, digest } → kaydet

const putSchema = z.object({ instant: z.boolean(), digest: z.boolean() });

async function isRelevant(userId: string): Promise<boolean> {
  const [access, { data: staff }] = await Promise.all([
    loadCommitteeAccess(userId),
    // Yayın onayı e-postaları yöneticilere ve moderatörlere gider.
    supabaseAdmin.from("roles").select("role").eq("user_id", userId).in("role", ["admin", "moderator"]).limit(1),
  ]);
  return hasCommitteeModuleAccess(access) || (staff ?? []).length > 0;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "PUT") return res.status(405).json({ error: "Method not allowed" });
  try {
    const auth = await requireSignedIn(req);
    if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });

    if (req.method === "GET") {
      const [{ data, error }, relevant] = await Promise.all([
        supabaseAdmin
          .from("committee_email_prefs")
          .select("instant_emails, daily_digest")
          .eq("user_id", auth.userId)
          .maybeSingle(),
        isRelevant(auth.userId),
      ]);
      if (error) throw new Error(error.message);
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json({ ...prefsFromRow(data), relevant });
    }

    const parsed = putSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Tercihler geçersiz." });
    const { error } = await supabaseAdmin.from("committee_email_prefs").upsert(
      {
        user_id: auth.userId,
        instant_emails: parsed.data.instant,
        daily_digest: parsed.data.digest,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (error) throw new Error(error.message);
    return res.status(200).json({ ok: true });
  } catch (error: unknown) {
    console.error("committee e-mail prefs failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}
