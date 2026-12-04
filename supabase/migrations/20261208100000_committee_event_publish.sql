-- Komite & Proje Takip modülü — Faz 5a: faaliyeti sitenin /events sayfasına
-- yayınlama. Plan: docs/superpowers/plans/2026-12-04-komite-proje-takip.md
--
-- Akış: komite başkanı bir faaliyeti "Etkinliklere gönder"ir → API (service
-- role) onaysız bir events satırı açar (organizer = başkan) ve faaliyete
-- bağlar → admin/moderatör mevcut admin "Etkinlikler" sekmesinden onaylar →
-- etkinlik herkese görünür. Faaliyetin başlığı/zamanı/yeri değişince bağlı
-- etkinlik API'de güncellenir; faaliyet tek doğruluk kaynağıdır.
--
-- Geri alma:
--   DROP POLICY "committee_viewers_read_published_events" ON public.events;
--   DROP TRIGGER events_guard_member_update ON public.events;
--   DROP FUNCTION public.events_guard_member_update();
--   ALTER TABLE public.committee_activities DROP COLUMN published_event_id;

ALTER TABLE public.committee_activities
  ADD COLUMN IF NOT EXISTS published_event_id uuid REFERENCES public.events(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS committee_activities_published_event_idx
  ON public.committee_activities (published_event_id) WHERE published_event_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Etkinlik satırının korunması.
--
-- "organizer_update_events" politikası düzenleyicinin kendi etkinliğinin her
-- kolonunu değiştirmesine izin veriyor. Bugüne kadar düzenleyiciler zaten
-- staff'tı; komite başkanı ise staff değil ve bu politikayla kendi
-- etkinliğini onaylayabilirdi. Trigger:
--   * staff olmayan bir kullanıcının is_approved'ı değiştirmesini, ve
--   * komite faaliyetine bağlı bir etkinliği istemciden düzenlemesini
--     (komite sayfasından, API üzerinden düzenlenir)
-- engeller. Service role ve staff etkilenmez.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.events_guard_member_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(current_setting('role', true), '') NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  IF public.is_staff(auth.uid()) THEN
    RETURN NEW;
  END IF;
  IF NEW.is_approved IS DISTINCT FROM OLD.is_approved THEN
    RAISE EXCEPTION 'Etkinlik onayını yalnızca yönetim değiştirebilir.' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.committee_activities WHERE published_event_id = OLD.id) THEN
    RAISE EXCEPTION 'Komite etkinliği komite sayfasından düzenlenir.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.events_guard_member_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS events_guard_member_update ON public.events;
CREATE TRIGGER events_guard_member_update
  BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.events_guard_member_update();

-- ---------------------------------------------------------------------------
-- Komiteyi görebilen herkes (üyeler, YK/DK, admin) faaliyete bağlı etkinliği
-- onaylanmadan da görebilsin: faaliyet sayfasında "Onay bekliyor" durumu ve
-- katılımcı sayısı bu satırdan okunur. Mevcut politikalara eklenir (OR).
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "committee_viewers_read_published_events" ON public.events;
CREATE POLICY "committee_viewers_read_published_events" ON public.events
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.committee_activities a
      WHERE a.published_event_id = events.id
        AND public.can_view_committee(auth.uid(), a.committee_id)
    )
  );

NOTIFY pgrst, 'reload schema';
