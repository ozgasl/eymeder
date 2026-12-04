import { supabaseAdmin } from "@/integrations/supabase/admin";
import { sendPlainEmails } from "@/lib/mailer";
import { absoluteUrl, type EmailContent } from "./emails";
import { EMAIL_PREFS_PATH, filterByPrefs, withPrefsFooter, type EmailKind, type EmailPrefsRow } from "./emailPrefs";

// Komite e-postalarının gönderimi (sunucu). Uygulama içi bildirimin yanında
// gider; e-posta gönderilemedi diye işlem geri alınmaz, yalnızca loglanır.
// Kişinin e-posta tercihi (Faz 5c) burada uygulanır; her e-postanın altında
// tercih bağlantısı olur.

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

/**
 * Bu türde e-posta almak isteyenler. Tercihler okunamazsa (ör. tablo henüz
 * yok) herkese gönderilir: varsayılan zaten "açık".
 */
export async function filterEmailRecipients(userIds: Iterable<string>, kind: EmailKind): Promise<string[]> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return [];
  const { data, error } = await supabaseAdmin
    .from("committee_email_prefs")
    .select("user_id, instant_emails, daily_digest")
    .in("user_id", ids);
  if (error) {
    console.error("e-mail preference lookup failed:", error.message);
    return ids;
  }
  return filterByPrefs(ids, (data ?? []) as EmailPrefsRow[], kind);
}

/** E-posta metnine tercih bağlantısını ekler. */
export const withPrefsLink = (text: string) => withPrefsFooter(text, siteLink(EMAIL_PREFS_PATH));

/** Aynı e-postayı birden çok kişiye (her birine ayrı); işlemi yapan kişi hariç. */
export async function emailCommitteeUsers(
  userIds: Iterable<string>,
  content: EmailContent,
  exceptUserId?: string,
): Promise<void> {
  try {
    const ids = await filterEmailRecipients(
      [...new Set(userIds)].filter((id) => id !== exceptUserId),
      "instant",
    );
    if (ids.length === 0) return;
    const emails = await loadUserEmails(ids);
    const text = withPrefsLink(content.text);
    await sendPlainEmails([...emails.values()].map((to) => ({ to, subject: content.subject, text })));
  } catch (e) {
    console.error("committee e-mail failed:", (e as Error).message);
  }
}
