// KVKK Madde 11 — "Verilerimi İndir": assembles the member's own data into a
// single JSON document. Pure so it can be unit-tested; fetching happens in
// PrivacyDataCard using RLS-scoped queries (only the user's own rows).

export const PERSONAL_DATA_SECTIONS = [
  "profile",
  "universities",
  "orders",
  "order_items",
  "job_applications",
  "mentorship_requests",
  "event_attendance",
  "connections",
  "posts",
  "testimonials",
  "messages",
  "notifications",
] as const;

export type PersonalDataSection = (typeof PERSONAL_DATA_SECTIONS)[number];

export interface PersonalDataExport {
  generated_at: string;
  legal_basis: string;
  user_id: string;
  data: Record<PersonalDataSection, unknown>;
  errors: PersonalDataSection[];
}

export function buildPersonalDataExport(
  userId: string,
  sections: Partial<Record<PersonalDataSection, { data: unknown; error?: unknown }>>,
  now: Date = new Date()
): PersonalDataExport {
  const data = {} as Record<PersonalDataSection, unknown>;
  const errors: PersonalDataSection[] = [];
  for (const key of PERSONAL_DATA_SECTIONS) {
    const entry = sections[key];
    if (!entry || entry.error) {
      if (entry?.error) errors.push(key);
      data[key] = key === "profile" ? null : [];
      continue;
    }
    data[key] = entry.data ?? (key === "profile" ? null : []);
  }
  return {
    generated_at: now.toISOString(),
    legal_basis: "6698 sayılı KVKK Madde 11 — kişisel verilere erişim hakkı",
    user_id: userId,
    data,
    errors,
  };
}

export function personalDataFileName(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `eymeder-verilerim-${y}-${m}-${d}.json`;
}
