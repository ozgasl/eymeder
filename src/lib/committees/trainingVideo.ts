// Komite eğitim videosu (kaynak ve yeniden üretim: docs/video/).
// Başlangıç saniyeleri sahne parçalarının gerçek sürelerinden hesaplandı;
// video yeniden üretilirse bunlar da güncellenmeli.

const SUPABASE_MEDIA_BASE =
  "https://hphimagmntysakwhwdss.supabase.co/storage/v1/object/public/media/committees";

export const TRAINING_VIDEO_SRC =
  process.env.NEXT_PUBLIC_TRAINING_VIDEO_URL ||
  `${SUPABASE_MEDIA_BASE}/komite-egitim.mp4`;
export const TRAINING_VIDEO_POSTER =
  process.env.NEXT_PUBLIC_TRAINING_VIDEO_POSTER_URL ||
  `${SUPABASE_MEDIA_BASE}/komite-egitim-poster.jpg`;

export interface TrainingChapter {
  start: number;
  title: string;
}

export const TRAINING_CHAPTERS: readonly TrainingChapter[] = [
  { start: 0, title: "Giriş" },
  { start: 51, title: "Başlarken: roller, komite sayfası" },
  { start: 127, title: "Projeler ve görevler" },
  { start: 266, title: "Toplantılar, faaliyetler, hedefler, üyeler" },
  { start: 422, title: "İşlerim, takvim, bildirimler" },
  { start: 511, title: "Yönetim Kurulu için" },
  { start: 574, title: "Çalışma ritmi ve sık sorulanlar" },
];

/** 127 → "2:07" */
export function formatChapterTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Oynatma konumunun düştüğü bölümün sırası (bölümler başlangıca göre sıralı). */
export function chapterIndexAt(seconds: number, chapters: readonly TrainingChapter[] = TRAINING_CHAPTERS): number {
  let index = 0;
  chapters.forEach((c, i) => {
    if (seconds >= c.start) index = i;
  });
  return index;
}
