-- Komite & Proje Takip modülü — Faz 5c: kullanıcı bazında e-posta tercihleri.
-- Plan: docs/superpowers/plans/2026-12-04-komite-proje-takip.md
--
-- İki ayrı anahtar: anlık e-postalar (görev atama, toplantı daveti, tutanak,
-- yayın onayı…) ve sabah özeti (cron). Uygulama içi bildirimler etkilenmez.
-- Satır yoksa ikisi de AÇIK sayılır (varsayılan davranış bugünküyle aynı).
--
-- Kullanıcı yalnızca kendi satırını okur; yazma /api/committees/email-prefs
-- üzerinden (service role). Gönderim kodu service role ile okur.
--
-- Geri alma: DROP TABLE public.committee_email_prefs;

CREATE TABLE IF NOT EXISTS public.committee_email_prefs (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  instant_emails boolean NOT NULL DEFAULT true,
  daily_digest boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.committee_email_prefs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.committee_email_prefs FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.committee_email_prefs FROM authenticated;
GRANT SELECT ON public.committee_email_prefs TO authenticated;

DROP POLICY IF EXISTS "read_own_committee_email_prefs" ON public.committee_email_prefs;
CREATE POLICY "read_own_committee_email_prefs" ON public.committee_email_prefs
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

NOTIFY pgrst, 'reload schema';
