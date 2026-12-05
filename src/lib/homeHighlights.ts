// Ana sayfa menü kartlarının altındaki "yenilik" satırı. Sayı 0 / bilinmiyorsa
// null döner: satır hiç gösterilmez, kartın normal açıklaması kalır.

export interface HomeHighlights {
  new_products: number;
  upcoming_events: number;
  new_jobs: number;
  new_media: number;
  new_news: number;
  new_testimonials: number;
  new_groups: number;
  mentor_count: number;
  new_brands: number;
}

export type HighlightKey = keyof HomeHighlights;

const TEMPLATES: Record<HighlightKey, (n: number) => string> = {
  new_products: (n) => `${n} yeni ürün eklendi`,
  upcoming_events: (n) => `Önümüzdeki 1 ay içinde ${n} etkinlik`,
  new_jobs: (n) => `${n} yeni ilan eklendi`,
  new_media: (n) => `${n} yeni görsel eklendi`,
  new_news: (n) => `${n} yeni haber eklendi`,
  new_testimonials: (n) => `${n} yeni hikaye eklendi`,
  new_groups: (n) => `${n} yeni grup açıldı`,
  mentor_count: (n) => `${n} mentor sizi bekliyor`,
  new_brands: (n) => `${n} yeni anlaşmalı marka`,
};

export function highlightText(
  highlights: HomeHighlights | null | undefined,
  key: HighlightKey | undefined,
): string | null {
  if (!highlights || !key) return null;
  const n = highlights[key];
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0) return null;
  return TEMPLATES[key](n);
}
