import type { NextApiRequest, NextApiResponse } from "next";
import { requireStaff } from "@/lib/requireStaff";
import { NameCheckError, runNameCheck } from "@/lib/fonzipNameCheck";

// Pages through every Fonzip user; read-only.
export const config = { maxDuration: 60 };

// Staff only, read-only: how today's members compare with their Fonzip
// record by name. Writes nothing.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const auth = await requireStaff(req);
  if ("error" in auth) {
    return res.status(auth.status).json({ error: auth.error });
  }

  try {
    return res.status(200).json(await runNameCheck());
  } catch (err: any) {
    if (err instanceof NameCheckError) return res.status(err.status).json({ error: err.message });
    return res.status(502).json({ error: `Fonzip isim kontrolü başarısız: ${err?.message ?? "bilinmeyen hata"}` });
  }
}
