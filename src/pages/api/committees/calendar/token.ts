import { randomBytes } from "crypto";
import type { NextApiRequest, NextApiResponse } from "next";
import { supabaseAdmin } from "@/integrations/supabase/admin";
import { loadCommitteeAccess } from "@/lib/committeeAuth";
import { hashFeedToken } from "@/lib/committees/feedToken";
import { siteBaseUrl } from "@/lib/committees/committeeMail";
import { hasCommitteeModuleAccess } from "@/lib/committees/permissions";
import { isAuthError, requireSignedIn } from "@/lib/requireMember";

// Kişisel takvim aboneliği bağlantısı. Token yalnızca oluşturulduğunda bir kez
// gösterilir; veritabanında SHA-256 özeti tutulur. Yeniden oluşturmak eskisini
// geçersiz kılar (bağlantı paylaşıldıysa iptal yolu bu).
//   GET    → { active, createdAt }
//   POST   → yeni bağlantı { url }
//   DELETE → aboneliği kapat

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!["GET", "POST", "DELETE"].includes(req.method ?? "")) {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const auth = await requireSignedIn(req);
    if (isAuthError(auth)) return res.status(auth.status).json({ error: auth.error });

    if (req.method === "GET") {
      const { data } = await supabaseAdmin
        .from("calendar_feed_tokens")
        .select("created_at")
        .eq("user_id", auth.userId)
        .is("revoked_at", null)
        .maybeSingle();
      return res.status(200).json({ active: !!data, createdAt: data?.created_at ?? null });
    }

    const now = new Date().toISOString();
    const { error: rError } = await supabaseAdmin
      .from("calendar_feed_tokens")
      .update({ revoked_at: now })
      .eq("user_id", auth.userId)
      .is("revoked_at", null);
    if (rError) throw new Error(rError.message);
    if (req.method === "DELETE") return res.status(200).json({ ok: true });

    const access = await loadCommitteeAccess(auth.userId);
    if (!hasCommitteeModuleAccess(access)) {
      return res.status(403).json({ error: "Komite takvimine erişiminiz yok." });
    }

    const token = randomBytes(32).toString("base64url");
    const { error } = await supabaseAdmin
      .from("calendar_feed_tokens")
      .insert({ user_id: auth.userId, token_hash: hashFeedToken(token) });
    if (error) throw new Error(error.message);

    const origin = siteBaseUrl();
    return res.status(200).json({ url: `${origin}/api/committees/calendar/feed/${token}.ics` });
  } catch (error: unknown) {
    console.error("calendar token failed:", error);
    return res.status(500).json({ error: "İşlem tamamlanamadı, lütfen tekrar deneyin." });
  }
}
