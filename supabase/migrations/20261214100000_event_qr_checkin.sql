-- Phase 4.1: Event QR check-in & event_attendees privacy hardening
--
-- 1. Privacy: `event_attendees` previously had `public_read_attendees` (`FOR SELECT USING (true)`
--    granted to `public`, i.e. `anon` + `authenticated`), allowing unauthenticated requests to
--    scrape who is attending which event. Restrict SELECT to `authenticated` users only.
--    Public event detail pages still load `events` rows for unauthenticated visitors; the nested
--    `event_attendees` array simply resolves to `[]` until sign-in.
-- 2. Check-in columns: `checked_in_at` and `checked_in_by` on `event_attendees`.
-- 3. Integrity trigger: members can update their own RSVP `status`, so a trigger prevents
--    non-organizers/non-staff from forging or clearing `checked_in_at` / `checked_in_by`.
-- 4. `check_in_event_attendee` SECURITY DEFINER RPC: lets event organizers, committee chairs of
--    linked committee events, and staff check in (or undo check-in for) attendees by QR token
--    (`EYM-EVT:<event_id>:<member_qr>` or `EYMDER-XXXXXXXX`) or by `user_id`.

-- 1. Restrict event_attendees SELECT to authenticated members
DROP POLICY IF EXISTS "public_read_attendees" ON public.event_attendees;
DROP POLICY IF EXISTS "authenticated_read_attendees" ON public.event_attendees;

CREATE POLICY "authenticated_read_attendees"
  ON public.event_attendees
  FOR SELECT
  TO authenticated
  USING (true);

-- 2. Add check-in tracking columns
ALTER TABLE public.event_attendees
  ADD COLUMN IF NOT EXISTS checked_in_at timestamptz,
  ADD COLUMN IF NOT EXISTS checked_in_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_event_attendees_checked_in
  ON public.event_attendees (event_id, checked_in_at)
  WHERE checked_in_at IS NOT NULL;

-- 3. Helper: can a user manage check-ins for a given event?
CREATE OR REPLACE FUNCTION public.can_manage_event_checkin(p_user_id uuid, p_event_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    p_user_id IS NOT NULL AND (
      public.is_staff(p_user_id)
      OR EXISTS (
        SELECT 1 FROM public.events e
        WHERE e.id = p_event_id AND e.organizer_id = p_user_id
      )
      OR EXISTS (
        SELECT 1 FROM public.committee_activities ca
        WHERE ca.published_event_id = p_event_id
          AND public.is_committee_chair(p_user_id, ca.committee_id)
      )
    ),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.can_manage_event_checkin(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_event_checkin(uuid, uuid) TO authenticated;

-- 4. Trigger guarding checked_in_at / checked_in_by against self-modification via RSVP upsert
CREATE OR REPLACE FUNCTION public.protect_event_attendee_checkin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('eymeder.checkin_rpc', true) = '1' THEN
    RETURN NEW;
  END IF;

  IF public.can_manage_event_checkin(auth.uid(), COALESCE(NEW.event_id, OLD.event_id)) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.checked_in_at := NULL;
    NEW.checked_in_by := NULL;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.checked_in_at := OLD.checked_in_at;
    NEW.checked_in_by := OLD.checked_in_by;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_event_attendee_checkin ON public.event_attendees;
CREATE TRIGGER trg_protect_event_attendee_checkin
  BEFORE INSERT OR UPDATE ON public.event_attendees
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_event_attendee_checkin();

-- 5. RPC for QR / manual check-in (and undo)
CREATE OR REPLACE FUNCTION public.check_in_event_attendee(
  p_event_id uuid,
  p_qr_token text DEFAULT NULL,
  p_attendee_user_id uuid DEFAULT NULL,
  p_undo boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_target_user_id uuid;
  v_trimmed text;
  v_rest text;
  v_sep int;
  v_ticket_event text;
  v_member_qr text;
  v_existing record;
  v_profile record;
  v_now timestamptz := now();
BEGIN
  IF v_actor IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'unauthenticated', 'error', 'Oturum açmanız gerekiyor.');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.events WHERE id = p_event_id) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'event_not_found', 'error', 'Etkinlik bulunamadı.');
  END IF;

  IF NOT public.can_manage_event_checkin(v_actor, p_event_id) THEN
    RETURN jsonb_build_object('ok', false, 'code', 'forbidden', 'error', 'Bu etkinlikte giriş kontrolü yetkiniz yok.');
  END IF;

  -- Resolve attendee either by QR token or explicit user_id
  IF p_qr_token IS NOT NULL AND btrim(p_qr_token) <> '' THEN
    v_trimmed := btrim(p_qr_token);
    IF upper(v_trimmed) LIKE 'EYM-EVT:%' THEN
      v_rest := substr(v_trimmed, 9);
      v_sep := strpos(v_rest, ':');
      IF v_sep = 0 THEN
        RETURN jsonb_build_object('ok', false, 'code', 'invalid_qr', 'error', 'Geçersiz etkinlik bileti kodu.');
      END IF;
      v_ticket_event := btrim(substr(v_rest, 1, v_sep - 1));
      v_member_qr := upper(btrim(substr(v_rest, v_sep + 1)));
      IF lower(v_ticket_event) <> lower(p_event_id::text) THEN
        RETURN jsonb_build_object('ok', false, 'code', 'wrong_event', 'error', 'Bu QR bilet başka bir etkinliğe ait.');
      END IF;
    ELSE
      v_member_qr := upper(v_trimmed);
    END IF;

    SELECT q.user_id INTO v_target_user_id
    FROM public.user_qr_codes q
    WHERE upper(q.qr_code) = v_member_qr
    LIMIT 1;

    IF v_target_user_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'code', 'member_not_found', 'error', 'Bu QR koda ait üye bulunamadı.');
    END IF;
  ELSIF p_attendee_user_id IS NOT NULL THEN
    v_target_user_id := p_attendee_user_id;
  ELSE
    RETURN jsonb_build_object('ok', false, 'code', 'missing_target', 'error', 'QR kod veya katılımcı bilgisi gerekli.');
  END IF;

  SELECT id, full_name, graduation_year INTO v_profile
  FROM public.profiles
  WHERE id = v_target_user_id;

  IF v_profile.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'member_not_found', 'error', 'Üye kaydı bulunamadı.');
  END IF;

  PERFORM set_config('eymeder.checkin_rpc', '1', true);

  SELECT id, status, checked_in_at INTO v_existing
  FROM public.event_attendees
  WHERE event_id = p_event_id AND user_id = v_target_user_id;

  IF p_undo THEN
    IF v_existing.id IS NOT NULL THEN
      UPDATE public.event_attendees
      SET checked_in_at = NULL, checked_in_by = NULL
      WHERE id = v_existing.id;
    END IF;
    PERFORM set_config('eymeder.checkin_rpc', '0', true);
    RETURN jsonb_build_object(
      'ok', true,
      'code', 'undone',
      'user_id', v_profile.id,
      'full_name', COALESCE(v_profile.full_name, 'Üye'),
      'graduation_year', v_profile.graduation_year,
      'checked_in_at', NULL
    );
  END IF;

  IF v_existing.id IS NOT NULL AND v_existing.checked_in_at IS NOT NULL THEN
    PERFORM set_config('eymeder.checkin_rpc', '0', true);
    RETURN jsonb_build_object(
      'ok', true,
      'code', 'already_checked_in',
      'already_checked_in', true,
      'walk_in', false,
      'user_id', v_profile.id,
      'full_name', COALESCE(v_profile.full_name, 'Üye'),
      'graduation_year', v_profile.graduation_year,
      'checked_in_at', v_existing.checked_in_at
    );
  END IF;

  IF v_existing.id IS NOT NULL THEN
    UPDATE public.event_attendees
    SET status = 'attending',
        checked_in_at = v_now,
        checked_in_by = v_actor
    WHERE id = v_existing.id;
    PERFORM set_config('eymeder.checkin_rpc', '0', true);

    RETURN jsonb_build_object(
      'ok', true,
      'code', 'checked_in',
      'already_checked_in', false,
      'walk_in', false,
      'user_id', v_profile.id,
      'full_name', COALESCE(v_profile.full_name, 'Üye'),
      'graduation_year', v_profile.graduation_year,
      'checked_in_at', v_now
    );
  ELSE
    INSERT INTO public.event_attendees (event_id, user_id, status, checked_in_at, checked_in_by)
    VALUES (p_event_id, v_target_user_id, 'attending', v_now, v_actor);
    PERFORM set_config('eymeder.checkin_rpc', '0', true);

    RETURN jsonb_build_object(
      'ok', true,
      'code', 'checked_in',
      'already_checked_in', false,
      'walk_in', true,
      'user_id', v_profile.id,
      'full_name', COALESCE(v_profile.full_name, 'Üye'),
      'graduation_year', v_profile.graduation_year,
      'checked_in_at', v_now
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.check_in_event_attendee(uuid, text, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_in_event_attendee(uuid, text, uuid, boolean) TO authenticated;
