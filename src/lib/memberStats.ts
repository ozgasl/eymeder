// Admin overview helpers: KPI numbers and the member CSV export. Pure so the
// math is unit-tested; admin.tsx feeds them the already-loaded lists.

export interface MemberLike {
  full_name?: string | null;
  email?: string | null;
  phone?: string | null;
  graduation_year?: number | null;
  school_number?: string | null;
  membership_tier?: string | null;
  city?: string | null;
  country?: string | null;
  profession?: string | null;
  company?: string | null;
  avatar_url?: string | null;
  created_at?: string | null;
}

export interface OrderLike {
  status?: string | null;
  payment_status?: string | null;
}

export interface MemberStats {
  total: number;
  dernekUyesi: number;
  dernekUyesiRatio: number; // 0-100
  profileCompleteness: number; // 0-100 average
  newLast30Days: number;
  pendingOrders: number;
}

// Fields that make a profile useful in the directory / for networking.
const COMPLETENESS_FIELDS: (keyof MemberLike)[] = [
  "full_name",
  "graduation_year",
  "phone",
  "city",
  "profession",
  "company",
  "avatar_url",
];

export function profileCompleteness(member: MemberLike): number {
  const filled = COMPLETENESS_FIELDS.filter((key) => {
    const value = member[key];
    return value !== null && value !== undefined && String(value).trim() !== "";
  }).length;
  return Math.round((filled / COMPLETENESS_FIELDS.length) * 100);
}

export function computeMemberStats(
  members: MemberLike[],
  orders: OrderLike[],
  now: Date = new Date()
): MemberStats {
  const total = members.length;
  const dernekUyesi = members.filter((m) => m.membership_tier === "dernek_uyesi").length;
  const cutoff = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  const newLast30Days = members.filter((m) => {
    if (!m.created_at) return false;
    const t = new Date(m.created_at).getTime();
    return Number.isFinite(t) && t >= cutoff;
  }).length;
  const completenessSum = members.reduce((sum, m) => sum + profileCompleteness(m), 0);
  const pendingOrders = orders.filter(
    (o) => o.status === "pending" || (o.payment_status === "pending" && o.status !== "cancelled")
  ).length;

  return {
    total,
    dernekUyesi,
    dernekUyesiRatio: total ? Math.round((dernekUyesi / total) * 100) : 0,
    profileCompleteness: total ? Math.round(completenessSum / total) : 0,
    newLast30Days,
    pendingOrders,
  };
}

const TIER_LABEL: Record<string, string> = {
  dernek_uyesi: "Dernek Üyesi",
  mezun_uye: "Mezun Üye",
};

export const MEMBER_CSV_HEADERS = [
  "Ad Soyad",
  "E-posta",
  "Telefon",
  "Dönem",
  "Okul No",
  "Üyelik Tipi",
  "Şehir",
  "Ülke",
  "Meslek",
  "Şirket",
  "Kayıt Tarihi",
];

export function memberCsvRows(members: MemberLike[]): (string | number | null)[][] {
  return members.map((m) => [
    m.full_name ?? "",
    m.email ?? "",
    m.phone ?? "",
    m.graduation_year ?? "",
    m.school_number ?? "",
    m.membership_tier ? TIER_LABEL[m.membership_tier] ?? m.membership_tier : "",
    m.city ?? "",
    m.country ?? "",
    m.profession ?? "",
    m.company ?? "",
    m.created_at ? new Date(m.created_at).toLocaleDateString("tr-TR") : "",
  ]);
}
