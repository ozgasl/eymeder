-- Çevrim içi etkinliklerin toplantı bağlantısı (Google Meet vb.).
-- Komite faaliyetinin online_url'i yayınlanan etkinliğe taşınır; önceden
-- yalnızca "Çevrim içi" etiketi gidiyordu, bağlantı etkinlik sayfasında görünmüyordu.

ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS online_url text
  CHECK (online_url IS NULL OR online_url ~* '^https?://');

-- Daha önce yayınlanmış faaliyetlerin bağlantısını etkinliğe aktar.
UPDATE public.events e
SET online_url = a.online_url
FROM public.committee_activities a
WHERE a.published_event_id = e.id
  AND a.online_url IS NOT NULL
  AND e.online_url IS NULL;
