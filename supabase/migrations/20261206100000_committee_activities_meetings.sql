-- Komite & Proje Takip modülü — Faz 3: faaliyetler (takvim), toplantı gündemi,
-- yoklama, tutanak, kararlar ve kişisel ICS takvim aboneliği.
-- Plan: docs/superpowers/plans/2026-12-04-komite-proje-takip.md (Bölüm 4, Faz 3)
--
-- Görünürlük Faz 1–2 ile aynı: can_view_committee(). Tek istisna tutanak
-- taslağı: yayınlanana kadar yalnızca komite başkanı görür (karar F: başkanın
-- yayınlaması yeterli). Yazma politikası YOK; tüm yazmalar API route'larında.

-- ---------------------------------------------------------------------------
-- Faaliyetler: takvimin ana kaynağı. Toplantı da bir faaliyettir (kind).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.committee_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  period_id uuid NOT NULL REFERENCES public.activity_periods(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.committee_projects(id) ON DELETE SET NULL,
  kind text NOT NULL DEFAULT 'toplanti'
    CHECK (kind IN ('toplanti', 'organizasyon_buyuk', 'organizasyon_kucuk', 'etkinlik', 'son_tarih', 'diger')),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 200),
  description text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  -- Tüm gün: starts_at/ends_at İstanbul gece yarısı; ends_at son günün başı (dahil).
  all_day boolean NOT NULL DEFAULT false,
  location text CHECK (location IS NULL OR length(location) <= 300),
  online_url text CHECK (online_url IS NULL OR online_url ~* '^https?://'),
  status text NOT NULL DEFAULT 'planlandi' CHECK (status IN ('planlandi', 'gerceklesti', 'iptal')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT committee_activities_dates CHECK (ends_at IS NULL OR ends_at >= starts_at)
);

CREATE INDEX IF NOT EXISTS committee_activities_committee_idx ON public.committee_activities (committee_id, period_id);
CREATE INDEX IF NOT EXISTS committee_activities_starts_idx ON public.committee_activities (starts_at);

-- ---------------------------------------------------------------------------
-- Toplantı alt tabloları (activity_id → committee_activities)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.meeting_agenda_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id uuid NOT NULL REFERENCES public.committee_activities(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 300),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS meeting_agenda_items_activity_idx ON public.meeting_agenda_items (activity_id, position);

CREATE TABLE IF NOT EXISTS public.meeting_attendees (
  activity_id uuid NOT NULL REFERENCES public.committee_activities(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  attendance text NOT NULL DEFAULT 'davetli'
    CHECK (attendance IN ('davetli', 'katildi', 'mazeretli', 'katilmadi')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (activity_id, user_id)
);
CREATE INDEX IF NOT EXISTS meeting_attendees_user_idx ON public.meeting_attendees (user_id);

CREATE TABLE IF NOT EXISTS public.meeting_minutes (
  activity_id uuid PRIMARY KEY REFERENCES public.committee_activities(id) ON DELETE CASCADE,
  body text NOT NULL DEFAULT '' CHECK (length(body) <= 50000),
  published_at timestamptz,
  published_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.meeting_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id uuid NOT NULL REFERENCES public.committee_activities(id) ON DELETE CASCADE,
  position integer NOT NULL DEFAULT 0,
  text text NOT NULL CHECK (length(btrim(text)) BETWEEN 1 AND 2000),
  -- "Göreve dönüştür": oluşturulan görev. Görev silinirse bağlantı kalkar.
  task_id uuid REFERENCES public.committee_tasks(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS meeting_decisions_activity_idx ON public.meeting_decisions (activity_id, position);

-- Görevin hangi karardan doğduğu (karar silinirse bağlantı kalkar).
ALTER TABLE public.committee_tasks
  ADD COLUMN IF NOT EXISTS source_decision_id uuid REFERENCES public.meeting_decisions(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------------
-- Kişisel ICS aboneliği: token'ın kendisi saklanmaz, yalnızca SHA-256 özeti.
-- Hiçbir client rolü erişemez; yalnızca API (service role).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.calendar_feed_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
-- Kişi başına tek geçerli token.
CREATE UNIQUE INDEX IF NOT EXISTS calendar_feed_tokens_active_user
  ON public.calendar_feed_tokens (user_id) WHERE revoked_at IS NULL;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

ALTER TABLE public.committee_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_agenda_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_attendees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_minutes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_feed_tokens ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.committee_activities, public.meeting_agenda_items, public.meeting_attendees,
  public.meeting_minutes, public.meeting_decisions, public.calendar_feed_tokens FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.committee_activities, public.meeting_agenda_items,
  public.meeting_attendees, public.meeting_minutes, public.meeting_decisions FROM authenticated;
REVOKE ALL ON public.calendar_feed_tokens FROM authenticated;
GRANT SELECT ON public.committee_activities, public.meeting_agenda_items, public.meeting_attendees,
  public.meeting_minutes, public.meeting_decisions TO authenticated;

DROP POLICY IF EXISTS "read_visible_committee_activities" ON public.committee_activities;
CREATE POLICY "read_visible_committee_activities" ON public.committee_activities
  FOR SELECT TO authenticated
  USING (public.can_view_committee(auth.uid(), committee_id));

-- Alt tablolar parent üzerinden (başka tablo; self-reference yok — 42P17 dersi).
DROP POLICY IF EXISTS "read_visible_meeting_agenda" ON public.meeting_agenda_items;
CREATE POLICY "read_visible_meeting_agenda" ON public.meeting_agenda_items
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_activities a
    WHERE a.id = meeting_agenda_items.activity_id
      AND public.can_view_committee(auth.uid(), a.committee_id)
  ));

DROP POLICY IF EXISTS "read_visible_meeting_attendees" ON public.meeting_attendees;
CREATE POLICY "read_visible_meeting_attendees" ON public.meeting_attendees
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_activities a
    WHERE a.id = meeting_attendees.activity_id
      AND public.can_view_committee(auth.uid(), a.committee_id)
  ));

DROP POLICY IF EXISTS "read_visible_meeting_decisions" ON public.meeting_decisions;
CREATE POLICY "read_visible_meeting_decisions" ON public.meeting_decisions
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_activities a
    WHERE a.id = meeting_decisions.activity_id
      AND public.can_view_committee(auth.uid(), a.committee_id)
  ));

-- Tutanak: yayınlanmışsa komiteyi gören herkes, taslaksa yalnızca başkan.
DROP POLICY IF EXISTS "read_visible_meeting_minutes" ON public.meeting_minutes;
CREATE POLICY "read_visible_meeting_minutes" ON public.meeting_minutes
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_activities a
    WHERE a.id = meeting_minutes.activity_id
      AND public.can_view_committee(auth.uid(), a.committee_id)
      AND (meeting_minutes.published_at IS NOT NULL
           OR public.is_committee_chair(auth.uid(), a.committee_id))
  ));

-- calendar_feed_tokens: politika yok → RLS açıkken client hiçbir satır göremez.

NOTIFY pgrst, 'reload schema';
