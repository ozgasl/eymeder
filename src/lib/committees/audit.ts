// Değişiklik geçmişinin saf kısmı: varlık/eylem adları, alan farkı ve
// okunabilir satır. Yazma sunucuda (auditLog.ts).

export type AuditEntity = "uye" | "proje" | "gorev" | "faaliyet" | "gundem" | "tutanak" | "karar" | "hedef";
export type AuditAction = "olusturdu" | "guncelledi" | "sildi" | "durum" | "yayinladi" | "ekledi" | "cikardi";

export const AUDIT_ENTITY_LABELS: Record<AuditEntity, string> = {
  uye: "Üye",
  proje: "Proje",
  gorev: "Görev",
  faaliyet: "Faaliyet",
  gundem: "Gündem",
  tutanak: "Tutanak",
  karar: "Karar",
  hedef: "Hedef",
};

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  olusturdu: "oluşturdu",
  guncelledi: "güncelledi",
  sildi: "sildi",
  durum: "durumunu değiştirdi",
  yayinladi: "yayınladı",
  ekledi: "ekledi",
  cikardi: "çıkardı",
};

export type AuditDiff = Record<string, [unknown, unknown]>;

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (a == null && b == null) return true;
  return JSON.stringify(a) === JSON.stringify(b);
};

/**
 * Yalnızca değişen alanlar: { alan: [eski, yeni] }. after'da olmayan alan
 * değişmemiş sayılır (PATCH'te gönderilmemiş). Değişiklik yoksa null.
 */
export function auditDiff(before: object, after: object, fields: readonly string[]): AuditDiff | null {
  const prev = before as Record<string, unknown>;
  const next = after as Record<string, unknown>;
  const diff: AuditDiff = {};
  for (const f of fields) {
    if (!(f in next)) continue;
    const a = prev[f] ?? null;
    const b = next[f] ?? null;
    if (!same(a, b)) diff[f] = [a, b];
  }
  return Object.keys(diff).length > 0 ? diff : null;
}

/** "Görev oluşturdu: Saha kirala" */
export function describeAudit(entry: { entity: string; action: string; summary: string }): string {
  const entity = AUDIT_ENTITY_LABELS[entry.entity as AuditEntity] ?? entry.entity;
  const action = AUDIT_ACTION_LABELS[entry.action as AuditAction] ?? entry.action;
  return entry.summary ? `${entity} ${action}: ${entry.summary}` : `${entity} ${action}`;
}

/** summary kolonu en çok 500 karakter. */
export function auditSummary(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > 500 ? `${clean.slice(0, 497)}...` : clean;
}

const FIELD_LABELS: Record<string, string> = {
  title: "başlık",
  description: "açıklama",
  project_id: "proje",
  priority: "öncelik",
  starts_on: "başlangıç",
  due_on: "son tarih",
  status: "durum",
  sorumlular: "sorumlular",
  kind: "tür",
  goal_id: "hedef",
  starts_at: "başlangıç",
  ends_at: "bitiş",
  all_day: "tüm gün",
  location: "yer",
  online_url: "bağlantı",
  owner_id: "proje sorumlusu",
  ends_on: "bitiş",
  target_count: "hedef sayısı",
  activity_kind: "faaliyet türü",
  year_starts_on: "yıl başı",
  year_ends_on: "yıl sonu",
  maddeler: "maddeler",
  kararlar: "kararlar",
};

/** "başlık, son tarih" — güncellemede hangi alanların değiştiği. */
export function changedFieldsText(diff: Record<string, unknown> | null | undefined): string | null {
  if (!diff) return null;
  const labels = Object.keys(diff)
    .map((k) => FIELD_LABELS[k])
    .filter((l): l is string => !!l);
  return labels.length > 0 ? labels.join(", ") : null;
}
