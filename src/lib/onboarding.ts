import { profileCompleteness, type MemberLike } from "./memberStats";

// Threshold at or above which an existing member's profile is considered
// already well-populated, so we never auto-pop the onboarding modal on them.
export const ONBOARDING_AUTO_OPEN_MAX_COMPLETENESS = 85;

export const SUGGESTED_MENTORSHIP_AREAS = [
  "Kariyer Planlama",
  "Yazılım & Teknoloji",
  "Girişimcilik",
  "Finans & Yatırım",
  "Pazarlama & Satış",
  "Yurt Dışı Eğitim / Kariyer",
] as const;

const FIELD_LABELS: ReadonlyArray<{ key: keyof MemberLike; label: string }> = [
  { key: "full_name", label: "Ad Soyad" },
  { key: "graduation_year", label: "Mezuniyet Yılı" },
  { key: "phone", label: "Telefon" },
  { key: "city", label: "Şehir" },
  { key: "profession", label: "Meslek" },
  { key: "company", label: "Şirket / Kurum" },
  { key: "avatar_url", label: "Profil Fotoğrafı" },
];

export function missingCompletenessLabels(member: MemberLike | null | undefined): string[] {
  if (!member) return FIELD_LABELS.map((f) => f.label);
  return FIELD_LABELS.filter(({ key }) => {
    const value = member[key];
    return value === null || value === undefined || String(value).trim() === "";
  }).map((f) => f.label);
}

export function onboardingStorageKey(userId: string): string {
  return `eymeder:onboarding:v1:${userId}`;
}

export function shouldAutoOpenOnboarding(
  profile: MemberLike | null | undefined,
  alreadyDismissedOrCompleted: boolean
): boolean {
  if (alreadyDismissedOrCompleted) return false;
  if (!profile) return false;
  return profileCompleteness(profile) < ONBOARDING_AUTO_OPEN_MAX_COMPLETENESS;
}
