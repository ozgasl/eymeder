// Komite e-posta tercihleri (Faz 5c). Saf kurallar: hangi kullanıcıya hangi
// tür e-posta gider, e-postanın altındaki tercih bağlantısı. Uygulama içi
// bildirimler tercihten etkilenmez.

export type EmailKind = "instant" | "digest";

export interface EmailPrefs {
  /** Görev atama, toplantı daveti/değişikliği, tutanak, yayın onayı… */
  instant: boolean;
  /** Sabah özeti (gecikmiş/yaklaşan görevler, yarınki toplantılar). */
  digest: boolean;
}

export interface EmailPrefsRow {
  user_id: string;
  instant_emails: boolean;
  daily_digest: boolean;
}

/** Satırı olmayan kullanıcı: ikisi de açık. */
export const DEFAULT_EMAIL_PREFS: EmailPrefs = { instant: true, digest: true };

/** Profil sayfasındaki tercih kartı (e-postaların altındaki bağlantı). */
export const EMAIL_PREFS_ANCHOR = "e-posta-tercihleri";
export const EMAIL_PREFS_PATH = `/profile#${EMAIL_PREFS_ANCHOR}`;

export function prefsFromRow(row: Pick<EmailPrefsRow, "instant_emails" | "daily_digest"> | null | undefined): EmailPrefs {
  if (!row) return { ...DEFAULT_EMAIL_PREFS };
  return { instant: row.instant_emails, digest: row.daily_digest };
}

export function wantsEmail(prefs: EmailPrefs | undefined, kind: EmailKind): boolean {
  return (prefs ?? DEFAULT_EMAIL_PREFS)[kind];
}

/** Tercih satırlarına göre bu türde e-posta almak isteyenler (sıra korunur, tekrarsız). */
export function filterByPrefs(userIds: Iterable<string>, rows: readonly EmailPrefsRow[], kind: EmailKind): string[] {
  const prefs = new Map(rows.map((r) => [r.user_id, prefsFromRow(r)]));
  return [...new Set(userIds)].filter((id) => wantsEmail(prefs.get(id), kind));
}

/** E-posta metninin sonuna tercih bağlantısı. */
export function withPrefsFooter(text: string, prefsUrl: string): string {
  return `${text.replace(/\s+$/, "")}\nBu e-postaları kapatmak için: ${prefsUrl}`;
}
