import { supabaseAdmin } from "@/integrations/supabase/admin";
import { sendPlainEmails } from "@/lib/mailer";
import { absoluteUrl, type EmailContent } from "./emails";

// Komite e-postalarının gönderimi (sunucu). Uygulama içi bildirimin yanında
// gider; e-posta gönderilemedi diye işlem geri alınmaz, yalnızca loglanır.

const DEFAULT_SITE_URL = "https://network.eymeder.com";

export function siteBaseUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL;
}

export const siteLink = (path: string) => absoluteUrl(path, siteBaseUrl());

/** Kullanıcı id → e-posta (profilinde e-postası olanlar). */
export async function loadUserEmails(userIds: Iterable<string>): Promise<Map<string, string>> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return new Map();
  const { data, error } = await supabaseAdmin.from("profiles").select("id, email").in("id", ids);
  if (error) throw new Error(error.message);
  return new Map((data ?? []).filter((p) => !!p.email?.trim()).map((p) => [p.id, (p.email as string).trim()]));
}

/** Aynı e-postayı birden çok kişiye (her birine ayrı); işlemi yapan kişi hariç. */
export async function emailCommitteeUsers(
  userIds: Iterable<string>,
  content: EmailContent,
  exceptUserId?: string,
): Promise<void> {
  try {
    const ids = [...new Set(userIds)].filter((id) => id !== exceptUserId);
    if (ids.length === 0) return;
    const emails = await loadUserEmails(ids);
    await sendPlainEmails([...emails.values()].map((to) => ({ to, subject: content.subject, text: content.text })));
  } catch (e) {
    console.error("committee e-mail failed:", (e as Error).message);
  }
}
