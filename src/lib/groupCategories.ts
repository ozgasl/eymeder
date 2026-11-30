import { TURKISH_CITIES } from "@/lib/turkishCities";
import { PROFESSION_GROUPS } from "@/lib/professionGroups";

// Group categories. The keys match the CHECK constraint on `groups.category`.
export const GROUP_CATEGORY_LABELS: Record<string, string> = {
  city: "Şehir",
  industry: "Sektör",
  interest: "İlgi Alanı",
  class_year: "Sınıf",
  other: "Diğer",
};

export const GROUP_CATEGORIES = Object.keys(GROUP_CATEGORY_LABELS);

/** Graduation years, newest first — same range the profile form offers. */
export function classYearOptions(now: Date = new Date()): string[] {
  return Array.from({ length: 60 }, (_, i) => String(now.getFullYear() - i));
}

export type CategoryDetailField =
  | { kind: "pick"; label: string; options: readonly string[]; placeholder: string; searchPlaceholder: string }
  | { kind: "text"; label: string; placeholder: string }
  | null;

/**
 * The second field shown once a category is chosen: which city, which
 * sector, which year, which topic. Null when the category needs no detail.
 */
export function categoryDetailField(category: string): CategoryDetailField {
  switch (category) {
    case "city":
      return { kind: "pick", label: "Şehir", options: TURKISH_CITIES, placeholder: "Şehir seçin", searchPlaceholder: "Şehir ara..." };
    case "industry":
      return { kind: "pick", label: "Sektör", options: PROFESSION_GROUPS, placeholder: "Sektör seçin", searchPlaceholder: "Sektör ara..." };
    case "class_year":
      return { kind: "pick", label: "Mezuniyet Yılı", options: classYearOptions(), placeholder: "Yıl seçin", searchPlaceholder: "Yıl ara..." };
    case "interest":
      return { kind: "text", label: "İlgi Alanı", placeholder: "Örn: Fotoğrafçılık, Koşu, Satranç" };
    default:
      return null;
  }
}

/** Badge text for a group: "Şehir · İstanbul", or just "Sektör" for old groups. */
export function groupCategoryLabel(category: string, detail?: string | null): string {
  const label = GROUP_CATEGORY_LABELS[category] ?? category;
  const trimmed = detail?.trim();
  return trimmed ? `${label} · ${trimmed}` : label;
}
