-- Komite & Proje Takip modülü — Faz 1: dönem, kurul kadrosu, komiteler, üyelik.
-- Plan: docs/superpowers/plans/2026-12-04-komite-proje-takip.md
--
-- Görünürlük kuralı (kullanıcı kararı, 2026-12-04): bir komiteyi ve içeriğini
-- yalnızca o komitenin aktif dönem üyeleri, aktif dönemin YK + DK kadrosu (asıl
-- ve yedek) ve platform adminleri (roles.role = 'admin') görür.
--
-- Yazma: bu tablolara authenticated için HİÇ INSERT/UPDATE/DELETE politikası
-- yok. Tüm yazma işlemleri service-role kullanan API route'larından geçer
-- (src/pages/api/committees/**, src/pages/api/admin/committees/**), yetki orada
-- src/lib/committeeAuth.ts ile kontrol edilir (brand_code_usages deseni).
--
-- Kişisel veri (kurul kadrosu, komite üyeleri) bu migration'da YOK; tek
-- seferlik SQL ile ya da admin panelinden girilir.

-- ---------------------------------------------------------------------------
-- 1. Tablolar
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.activity_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT activity_periods_dates CHECK (ends_on > starts_on)
);

-- Aynı anda tek aktif dönem.
CREATE UNIQUE INDEX IF NOT EXISTS activity_periods_one_active
  ON public.activity_periods (is_active) WHERE is_active;

CREATE TABLE IF NOT EXISTS public.board_positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid NOT NULL REFERENCES public.activity_periods(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  organ text NOT NULL CHECK (organ IN ('yonetim', 'denetim')),
  title text NOT NULL CHECK (title IN ('baskan', 'baskan_yardimcisi', 'sekreter', 'sayman', 'asil_uye', 'yedek_uye')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT board_positions_unique UNIQUE (period_id, organ, user_id)
);

CREATE INDEX IF NOT EXISTS board_positions_user_idx ON public.board_positions (user_id, period_id);

CREATE TABLE IF NOT EXISTS public.committees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL,
  purpose text,
  duties text[] NOT NULL DEFAULT '{}',
  annual_goal text,
  special_project text,
  color text NOT NULL DEFAULT '#64748b' CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  whatsapp_link text CHECK (whatsapp_link IS NULL OR whatsapp_link ~ '^https://'),
  sort_order integer NOT NULL DEFAULT 0,
  -- "Yönetim Kurulu / Genel İşler": komiteye bağlı olmayan dernek işleri.
  is_board_committee boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.committee_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  period_id uuid NOT NULL REFERENCES public.activity_periods(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'uye' CHECK (role IN ('baskan', 'uye')),
  added_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT committee_members_unique UNIQUE (committee_id, period_id, user_id)
);

-- Komite başına dönemde tek başkan.
CREATE UNIQUE INDEX IF NOT EXISTS committee_members_one_chair
  ON public.committee_members (committee_id, period_id) WHERE role = 'baskan';
CREATE INDEX IF NOT EXISTS committee_members_user_idx ON public.committee_members (user_id, period_id);

-- ---------------------------------------------------------------------------
-- 2. Yetki yardımcıları
-- ---------------------------------------------------------------------------
-- SECURITY DEFINER: politikalar bu tabloları kendi içinden sorgulasaydı RLS
-- kendini tekrar çağırırdı (42P17). Guard, security_hardening_step2 ile aynı:
-- bir kullanıcı yalnızca kendi yetkisini sorabilir; service role ve doğrudan
-- veritabanı oturumları herkesi sorabilir.

CREATE OR REPLACE FUNCTION public.active_period_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT id FROM activity_periods WHERE is_active LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.can_view_all_committees(check_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (check_user_id = auth.uid() OR current_setting('role', true) NOT IN ('anon', 'authenticated'))
     AND (
       EXISTS (SELECT 1 FROM roles WHERE user_id = check_user_id AND role = 'admin')
       OR EXISTS (
         SELECT 1 FROM board_positions bp
         JOIN activity_periods p ON p.id = bp.period_id AND p.is_active
         WHERE bp.user_id = check_user_id
       )
     );
$function$;

CREATE OR REPLACE FUNCTION public.is_committee_member(check_user_id uuid, check_committee_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (check_user_id = auth.uid() OR current_setting('role', true) NOT IN ('anon', 'authenticated'))
     AND EXISTS (
       SELECT 1 FROM committee_members cm
       JOIN activity_periods p ON p.id = cm.period_id AND p.is_active
       WHERE cm.user_id = check_user_id AND cm.committee_id = check_committee_id
     );
$function$;

CREATE OR REPLACE FUNCTION public.is_committee_chair(check_user_id uuid, check_committee_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (check_user_id = auth.uid() OR current_setting('role', true) NOT IN ('anon', 'authenticated'))
     AND EXISTS (
       SELECT 1 FROM committee_members cm
       JOIN activity_periods p ON p.id = cm.period_id AND p.is_active
       WHERE cm.user_id = check_user_id AND cm.committee_id = check_committee_id AND cm.role = 'baskan'
     );
$function$;

CREATE OR REPLACE FUNCTION public.can_view_committee(check_user_id uuid, check_committee_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT public.can_view_all_committees(check_user_id)
      OR public.is_committee_member(check_user_id, check_committee_id);
$function$;

-- Oturumdaki kullanıcının modüldeki konumu, tek çağrıda (menü ve sayfalar).
-- Aktif dönem yoksa period alanları null, listeler boş döner.
CREATE OR REPLACE FUNCTION public.my_committee_access()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
    'period', CASE WHEN p.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', p.id, 'name', p.name, 'starts_on', p.starts_on, 'ends_on', p.ends_on) END,
    'is_admin', EXISTS (SELECT 1 FROM roles WHERE user_id = auth.uid() AND role = 'admin'),
    'board', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('organ', bp.organ, 'title', bp.title))
      FROM board_positions bp WHERE bp.period_id = p.id AND bp.user_id = auth.uid()
    ), '[]'::jsonb),
    'memberships', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('committee_id', cm.committee_id, 'role', cm.role))
      FROM committee_members cm WHERE cm.period_id = p.id AND cm.user_id = auth.uid()
    ), '[]'::jsonb)
  )
  FROM (SELECT 1) AS one
  LEFT JOIN activity_periods p ON p.is_active
  WHERE auth.uid() IS NOT NULL;
$function$;

REVOKE EXECUTE ON FUNCTION public.active_period_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_view_all_committees(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_committee_member(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_committee_chair(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_view_committee(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.my_committee_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.active_period_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_all_committees(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_committee_member(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_committee_chair(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_committee(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_committee_access() TO authenticated;

-- Başkan atama tek transaction'da: eski başkan üyeye düşer (komiteyi görmeye
-- devam eder), yenisi üye değilse eklenir, üyeyse terfi eder. İki ayrı API
-- çağrısı arasında hata olursa komite başkansız kalırdı. p_user_id NULL ise
-- yalnızca mevcut başkanlık kaldırılır. Sadece service role (admin API route'u).
CREATE OR REPLACE FUNCTION public.set_committee_chair(p_committee_id uuid, p_user_id uuid, p_actor_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_period uuid := (SELECT id FROM activity_periods WHERE is_active LIMIT 1);
BEGIN
  IF v_period IS NULL THEN
    RAISE EXCEPTION 'Aktif faaliyet dönemi yok.';
  END IF;

  UPDATE committee_members SET role = 'uye'
  WHERE committee_id = p_committee_id AND period_id = v_period AND role = 'baskan'
    AND (p_user_id IS NULL OR user_id <> p_user_id);

  IF p_user_id IS NOT NULL THEN
    INSERT INTO committee_members (committee_id, period_id, user_id, role, added_by)
    VALUES (p_committee_id, v_period, p_user_id, 'baskan', p_actor_id)
    ON CONFLICT (committee_id, period_id, user_id) DO UPDATE SET role = 'baskan';
  END IF;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.set_committee_chair(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_committee_chair(uuid, uuid, uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- 3. RLS: yalnızca okuma politikaları
-- ---------------------------------------------------------------------------

ALTER TABLE public.activity_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.board_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.committees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.committee_members ENABLE ROW LEVEL SECURITY;

-- Yazma tamamen sunucuda; client'ın elinde kalan tablo yetkisi sadece SELECT.
REVOKE ALL ON public.activity_periods, public.board_positions, public.committees, public.committee_members FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.activity_periods, public.board_positions, public.committees, public.committee_members FROM authenticated;
GRANT SELECT ON public.activity_periods, public.board_positions, public.committees, public.committee_members TO authenticated;

DROP POLICY IF EXISTS "authenticated_read_periods" ON public.activity_periods;
CREATE POLICY "authenticated_read_periods" ON public.activity_periods
  FOR SELECT TO authenticated USING (true);

-- Kendi kurul görevin, ya da tüm komiteleri görebiliyorsan bütün kadro.
DROP POLICY IF EXISTS "read_board_positions" ON public.board_positions;
CREATE POLICY "read_board_positions" ON public.board_positions
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.can_view_all_committees(auth.uid()));

DROP POLICY IF EXISTS "read_visible_committees" ON public.committees;
CREATE POLICY "read_visible_committees" ON public.committees
  FOR SELECT TO authenticated
  USING (public.can_view_committee(auth.uid(), id));

DROP POLICY IF EXISTS "read_visible_committee_members" ON public.committee_members;
CREATE POLICY "read_visible_committee_members" ON public.committee_members
  FOR SELECT TO authenticated
  USING (public.can_view_committee(auth.uid(), committee_id));

-- ---------------------------------------------------------------------------
-- 4. Başlangıç verisi (kişisel veri içermez)
-- ---------------------------------------------------------------------------

INSERT INTO public.activity_periods (name, starts_on, ends_on, is_active)
SELECT '2026–2028 Dönemi', DATE '2026-09-19', DATE '2028-09-19', true
WHERE NOT EXISTS (SELECT 1 FROM public.activity_periods);

INSERT INTO public.committees (slug, name, purpose, duties, annual_goal, special_project, color, sort_order, is_board_committee) VALUES
('yonetim-kurulu', 'Yönetim Kurulu / Genel İşler',
 'Herhangi bir komiteye bağlı olmayan genel dernek işlerinin Yönetim Kurulu tarafından planlanması ve takibi.',
 '{}', NULL, NULL, '#1e3a8a', 0, true),
('sosyal-etkinlikler', 'Sosyal Etkinlikler',
 'Mezunların sosyal bağlarını güçlendirmek ve düzenli buluşma ortamları yaratmak.',
 ARRAY['MezunFest organizasyonu', 'Mezun buluşmaları', 'Kahvaltı, yemek ve piknik organizasyonları', 'Gezi ve seyahat organizasyonları', 'Özel gün etkinlikleri', 'Yeni mezun karşılama organizasyonları', 'Dönem/sınıf buluşmalarına destek'],
 'En az 4 büyük + 6 küçük sosyal organizasyon.', NULL, '#e11d48', 1, false),
('networking-is-gelistirme', 'Networking & İş Geliştirme',
 'EYMEDER''i mezunların birbirleriyle iş bağlantısı kurabildiği güçlü bir profesyonel network haline getirmek.',
 ARRAY['Mezunların meslek ve sektör bilgilerini organize etmek', 'Mezun şirketleri arasında B2B bağlantılar oluşturmak', 'Mezundan mezuna hizmet/ürün kullanımını teşvik etmek', 'İş insanları buluşmaları düzenlemek', 'Sektörel networking toplantıları yapmak', 'Mezunların birbirlerine referans olabileceği sistemler geliştirmek'],
 'En az 4 networking buluşması + 2 büyük iş dünyası etkinliği.', NULL, '#2563eb', 2, false),
('kariyer-mentorluk', 'Kariyer & Mentorluk',
 'Özellikle genç mezunların kariyer gelişimine katkı sağlamak.',
 ARRAY['Mentor–mentee programı oluşturmak', 'Mezunların kariyer deneyimlerinden yararlanmak', 'Staj olanakları oluşturmak', 'İş ilanlarını mezunlarla paylaşmak', 'CV ve mülakat eğitimleri', 'Kariyer söyleşileri', 'Üniversite öğrencilerine kariyer desteği'],
 NULL, 'EYMEDER Mentor Programı — deneyimli mezun → genç mezun/öğrenci eşleştirmesi.', '#7c3aed', 3, false),
('genc-mezunlar', 'Genç Mezunlar',
 'Genç mezunların EYMEDER''e aktif şekilde katılmasını sağlamak.',
 ARRAY['Üniversite ve yeni mezunlarla iletişim', 'Genç mezun buluşmaları', 'Gençlere yönelik sosyal etkinlikler', 'Kariyer ve girişimcilik faaliyetleri', 'Genç mezunların yönetim süreçlerine katılımı', 'Gençlerin kendi projelerini geliştirmelerine destek'],
 'EYMEDER''in gelecekteki yönetici ve gönüllü kadrosunu oluşturmak.', NULL, '#0891b2', 4, false),
('kultur-sanat', 'Kültür & Sanat',
 'Mezunların kültür ve sanat alanındaki ilgi ve yeteneklerini bir araya getirmek.',
 ARRAY['Tiyatro', 'Sinema', 'Konser', 'Sergi', 'Edebiyat buluşmaları', 'Söyleşiler', 'Karaoke gibi sosyal sanat etkinlikleri', 'Mezun sanatçıların tanıtılması'],
 NULL, 'EYB Mezunları Kültür-Sanat Buluşmaları', '#c026d3', 5, false),
('spor', 'Spor ve Sportif Etkinlikler',
 'Mezunları spor aracılığıyla bir araya getirmek.',
 ARRAY['Futbol turnuvaları', 'Basketbol', 'Tenis', 'Padel', 'Koşu', 'Yürüyüş', 'Bisiklet', 'Yüzme', 'Mezunlar arası spor organizasyonları', 'EYB Walkers / EYB Runners gibi oluşumlar'],
 'En az 4 spor organizasyonu + düzenli yürüyüş/koşu grupları.', NULL, '#16a34a', 6, false),
('iletisim-sosyal-medya', 'İletişim & Sosyal Medya',
 'EYMEDER''in iletişim gücünü ve dijital görünürlüğünü artırmak.',
 ARRAY['Instagram', 'LinkedIn', 'Web sitesi', 'WhatsApp iletişim grupları', 'Haber ve duyurular', 'Mezun başarı hikâyeleri', 'Etkinlik fotoğraf/video içerikleri', 'Aylık dijital bülten'],
 NULL, 'EYB Mezun Hikâyeleri — her ay bir mezunun hikâyesinin paylaşılması.', '#ea580c', 7, false),
('dijital-network-teknoloji', 'Dijital Network & Teknoloji',
 'EYMEDER''in dijital mezun ağı ve teknolojik altyapısını geliştirmek.',
 ARRAY['Mezunlar web app''inin geliştirilmesi', 'Üye profilleri', 'Mezun rehberi', 'Sektör/meslek veri tabanı', 'Etkinlik kayıt sistemi', 'Dijital iletişim', 'Mezunların birbirini bulabileceği network altyapısı', 'Yeni teknolojilerin dernek faaliyetlerinde kullanılması'],
 NULL, NULL, '#4f46e5', 8, false),
('uye-iliskileri', 'Üye İlişkileri & Üyelik',
 'EYMEDER''in üye sayısını ve üyelerin dernekle olan bağını artırmak.',
 ARRAY['Yeni mezunların derneğe kazandırılması', 'Üyelik başvurularının takibi', 'Üye memnuniyeti', 'Üye iletişimi', 'Aidat süreçlerine destek', 'Üyelere özel avantajlar geliştirmek', 'Uzun süredir iletişim kurulmamış mezunlara ulaşmak'],
 NULL, 'Her Mezuna Ulaşalım', '#0d9488', 9, false),
('okul-mezun-iliskileri', 'Okul & Mezun İlişkileri',
 'EYMEDER ile Eyüboğlu Eğitim Kurumları arasındaki bağı güçlendirmek.',
 ARRAY['Okul yönetimiyle koordinasyon', 'Mevcut öğrencilerle mezunları buluşturmak', 'Kariyer günleri', 'Mezun konuşmacılar', 'Öğrencilere mentorluk', 'Okul etkinliklerine mezun katılımı', 'Mezunların okula katkı sağlayabileceği projeler'],
 NULL, 'Mezundan Öğrenciye — mezunların mevcut Eyüboğlu öğrencilerine deneyimlerini aktardığı bir sistem.', '#ca8a04', 10, false),
('sponsorluk-kurumsal-iliskiler', 'Sponsorluk & Kurumsal İlişkiler',
 'EYMEDER''in projeleri için sürdürülebilir kaynaklar ve kurumsal iş birlikleri oluşturmak.',
 ARRAY['Sponsorluk dosyaları hazırlamak', 'Kurumsal sponsorlarla görüşmek', 'Mezun şirketlerinden destek almak', 'Etkinlik sponsorları bulmak', 'Marka iş birlikleri oluşturmak', 'Üyelere özel kurumsal avantajlar geliştirmek'],
 NULL, 'EYB Business Network — EYB mezunu iş insanları ve şirketlerinin yer aldığı kurumsal network.', '#475569', 11, false),
('sosyal-sorumluluk', 'Sosyal Sorumluluk',
 'EYMEDER''in topluma ve ihtiyaç sahibi öğrencilere yönelik sosyal katkısını artırmak.',
 ARRAY['Burs projeleri', 'Eğitim desteği', 'Bağış kampanyaları', 'Sosyal yardım projeleri', 'Afet dönemlerinde yardım organizasyonları', 'Çocuklara ve gençlere yönelik sosyal projeler', 'Mezunların gönüllü olarak katılabileceği çalışmalar'],
 NULL, 'EYB Mezunları Sosyal Sorumluluk Fonu', '#dc2626', 12, false),
('egitim-akademik-gelisim', 'Eğitim & Akademik Gelişim',
 'Mezunlarımızın bilgi, deneyim ve uzmanlıklarını öğrencilerimiz, velilerimiz ve diğer mezunlarımızla buluşturmak.',
 ARRAY['Mesleki gelişim eğitimleri', 'Kişisel gelişim eğitimleri', 'Teknoloji ve yapay zekâ eğitimleri', 'Liderlik eğitimleri', 'Ebeveynlik eğitimleri', 'Kariyer planlama eğitimleri', 'Atölyeler ve deneyim paylaşımı etkinlikleri'],
 NULL, NULL, '#9333ea', 13, false)
ON CONFLICT (slug) DO NOTHING;

NOTIFY pgrst, 'reload schema';
