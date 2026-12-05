-- Ana sayfa menü kartlarındaki "yenilik" satırları için sayılar:
-- son 14 günde eklenenler, Etkinlikler için önümüzdeki 30 günde olacaklar,
-- Mentorluk için toplam mentor sayısı.
--
-- Neden SECURITY DEFINER: yalnızca sayı döner, satır döndürmez. Filtreler
-- (onaylı / aktif / yayınlanmış / özel değil) burada sabit yazılı; çünkü RLS
-- staff ve organizatöre onaysız etkinliği, pasif ilanı, yayınlanmamış haberi de
-- gösterir ve RLS'e güvenen bir sayım admin için farklı sonuç verirdi.
-- member_profiles görünümü is_mentor dışında maskeli alanlara ihtiyaç duymaz;
-- mentor sayısı doğrudan profiles'tan sayılır.
--
-- Geri alma: DROP FUNCTION public.get_home_highlights();
CREATE OR REPLACE FUNCTION public.get_home_highlights()
RETURNS TABLE (
  new_products integer,
  upcoming_events integer,
  new_jobs integer,
  new_media integer,
  new_news integer,
  new_testimonials integer,
  new_groups integer,
  mentor_count integer,
  new_brands integer
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    (SELECT count(*)::int FROM products
       WHERE is_active = true AND created_at >= now() - interval '14 days'),
    (SELECT count(*)::int FROM events
       WHERE is_approved = true
         AND event_date >= now() AND event_date < now() + interval '1 month'),
    (SELECT count(*)::int FROM job_postings
       WHERE is_active = true AND created_at >= now() - interval '14 days'
         AND (application_deadline IS NULL OR application_deadline >= now())),
    (SELECT count(*)::int FROM media_gallery
       WHERE created_at >= now() - interval '14 days'),
    (SELECT count(*)::int FROM news
       WHERE published = true AND created_at >= now() - interval '14 days'),
    (SELECT count(*)::int FROM testimonials
       WHERE approved = true AND created_at >= now() - interval '14 days'),
    (SELECT count(*)::int FROM groups
       WHERE COALESCE(is_private, false) = false
         AND created_at >= now() - interval '14 days'),
    (SELECT count(*)::int FROM profiles WHERE is_mentor = true),
    (SELECT count(*)::int FROM brands
       WHERE is_active = true AND created_at >= now() - interval '14 days')
  WHERE auth.uid() IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.get_home_highlights() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_home_highlights() TO authenticated;
