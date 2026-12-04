-- Komite & Proje Takip modülü — Faz 4: yıllık hedefler, değişiklik geçmişi
-- (audit log) ve günlük özet e-postasının tekrar gönderim kilidi.
-- Plan: docs/superpowers/plans/2026-12-04-komite-proje-takip.md (Bölüm 4, Faz 4)
--
-- Görünürlük önceki fazlarla aynı: can_view_committee(). Yazma politikası YOK;
-- tüm yazmalar API route'larında (service role).

-- ---------------------------------------------------------------------------
-- Hedefler. İlerleme saklanmaz, hesaplanır (src/lib/committees/goals.ts):
--   * goal_id ile bu hedefe bağlanmış "gerçekleşti" faaliyetler, ve
--   * activity_kind doluysa, hiçbir hedefe bağlanmamış, aynı türde ve hedef
--     yılı içinde başlamış "gerçekleşti" faaliyetler.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.committee_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  period_id uuid NOT NULL REFERENCES public.activity_periods(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 200),
  description text CHECK (description IS NULL OR length(description) <= 2000),
  target_count integer NOT NULL CHECK (target_count BETWEEN 1 AND 1000),
  activity_kind text
    CHECK (activity_kind IS NULL OR activity_kind IN ('toplanti', 'organizasyon_buyuk', 'organizasyon_kucuk', 'etkinlik', 'son_tarih', 'diger')),
  year_starts_on date NOT NULL,
  year_ends_on date NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT committee_goals_dates CHECK (year_ends_on >= year_starts_on)
);
CREATE INDEX IF NOT EXISTS committee_goals_committee_idx ON public.committee_goals (committee_id, period_id);

ALTER TABLE public.committee_activities
  ADD COLUMN IF NOT EXISTS goal_id uuid REFERENCES public.committee_goals(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS committee_activities_goal_idx ON public.committee_activities (goal_id) WHERE goal_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Değişiklik geçmişi: kim, neyi, ne zaman. Yalnızca eklenir (UPDATE trigger ile
-- engellenir; DELETE komite silinince CASCADE için açık). summary silinen
-- kaydın adını da korur.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.committee_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  period_id uuid REFERENCES public.activity_periods(id) ON DELETE SET NULL,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  entity text NOT NULL
    CHECK (entity IN ('uye', 'proje', 'gorev', 'faaliyet', 'gundem', 'tutanak', 'karar', 'hedef')),
  entity_id uuid,
  action text NOT NULL
    CHECK (action IN ('olusturdu', 'guncelledi', 'sildi', 'durum', 'yayinladi', 'ekledi', 'cikardi')),
  summary text NOT NULL CHECK (length(summary) <= 500),
  diff jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS committee_audit_log_committee_idx ON public.committee_audit_log (committee_id, created_at DESC);
CREATE INDEX IF NOT EXISTS committee_audit_log_created_idx ON public.committee_audit_log (created_at DESC);

CREATE OR REPLACE FUNCTION public.committee_audit_log_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'committee_audit_log is append-only';
END;
$$;

DROP TRIGGER IF EXISTS committee_audit_log_no_update ON public.committee_audit_log;
CREATE TRIGGER committee_audit_log_no_update
  BEFORE UPDATE ON public.committee_audit_log
  FOR EACH ROW EXECUTE FUNCTION public.committee_audit_log_immutable();

-- ---------------------------------------------------------------------------
-- Günlük özet kilidi: cron aynı gün iki kez çağrılırsa ikinci çağrı ilk
-- satırı ekleyemez ve hiçbir şey göndermez. Yalnızca sunucu kullanır.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.committee_digest_runs (
  run_on date PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  emails_sent integer,
  notifications_sent integer
);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

ALTER TABLE public.committee_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.committee_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.committee_digest_runs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.committee_goals, public.committee_audit_log, public.committee_digest_runs FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.committee_goals, public.committee_audit_log FROM authenticated;
REVOKE ALL ON public.committee_digest_runs FROM authenticated;
GRANT SELECT ON public.committee_goals, public.committee_audit_log TO authenticated;

DROP POLICY IF EXISTS "read_visible_committee_goals" ON public.committee_goals;
CREATE POLICY "read_visible_committee_goals" ON public.committee_goals
  FOR SELECT TO authenticated
  USING (public.can_view_committee(auth.uid(), committee_id));

DROP POLICY IF EXISTS "read_visible_committee_audit_log" ON public.committee_audit_log;
CREATE POLICY "read_visible_committee_audit_log" ON public.committee_audit_log
  FOR SELECT TO authenticated
  USING (public.can_view_committee(auth.uid(), committee_id));

-- committee_digest_runs: politika yok → client hiçbir satır göremez.

-- ---------------------------------------------------------------------------
-- Başlangıç hedefleri (komite metinlerindeki yıllık hedefler). Aktif dönemin
-- iki yılı için ayrı ayrı; kişisel veri içermez. Tekrar çalıştırılırsa aynı
-- (komite, dönem, başlık, yıl başı) varsa eklenmez.
-- ---------------------------------------------------------------------------

WITH p AS (
  SELECT id, starts_on, ends_on FROM public.activity_periods WHERE is_active LIMIT 1
),
years AS (
  SELECT p.id AS period_id, p.starts_on AS ys, (p.starts_on + interval '1 year' - interval '1 day')::date AS ye, 0 AS y
  FROM p
  UNION ALL
  SELECT p.id, (p.starts_on + interval '1 year')::date, p.ends_on, 1
  FROM p
  WHERE (p.starts_on + interval '1 year')::date <= p.ends_on
),
seed (slug, title, target_count, activity_kind, sort_order) AS (
  VALUES
    ('sosyal-etkinlikler', 'Büyük sosyal organizasyon', 4, 'organizasyon_buyuk', 1),
    ('sosyal-etkinlikler', 'Küçük sosyal organizasyon', 6, 'organizasyon_kucuk', 2),
    ('networking-is-gelistirme', 'Networking buluşması', 4, 'etkinlik', 1),
    ('networking-is-gelistirme', 'Büyük iş dünyası etkinliği', 2, 'organizasyon_buyuk', 2),
    ('spor', 'Spor organizasyonu', 4, NULL, 1),
    ('iletisim-sosyal-medya', 'EYB Mezun Hikâyeleri paylaşımı', 12, NULL, 1)
)
INSERT INTO public.committee_goals (committee_id, period_id, title, target_count, activity_kind, year_starts_on, year_ends_on, sort_order)
SELECT c.id, years.period_id, seed.title, seed.target_count, seed.activity_kind, years.ys, years.ye, seed.sort_order + years.y * 10
FROM seed
JOIN public.committees c ON c.slug = seed.slug
CROSS JOIN years
WHERE NOT EXISTS (
  SELECT 1 FROM public.committee_goals g
  WHERE g.committee_id = c.id AND g.period_id = years.period_id
    AND g.title = seed.title AND g.year_starts_on = years.ys
);

NOTIFY pgrst, 'reload schema';
