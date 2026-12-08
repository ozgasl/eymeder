-- YK asıl kadrosu (başkan, başkan yardımcıları, sekreter, sayman, asıl üye)
-- Yönetim Kurulu komitesinde (is_board_committee) içerik girer: toplantı,
-- görev, faaliyet, proje, hedef. Yedek üyeler ve Denetim Kurulu hariç.
-- Kural permissions.ts'te; yazma API route'larından geçer. Burada yalnızca:
--  1) my_committee_access() client'a YK komitesinin id'sini de verir,
--  2) taslak tutanağı YK asıl kadrosu da okuyabilir.

CREATE OR REPLACE FUNCTION public.is_board_core_member(check_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (check_user_id = auth.uid() OR current_setting('role', true) NOT IN ('anon', 'authenticated'))
     AND EXISTS (
       SELECT 1 FROM board_positions bp
       JOIN activity_periods p ON p.id = bp.period_id AND p.is_active
       WHERE bp.user_id = check_user_id AND bp.organ = 'yonetim' AND bp.title <> 'yedek_uye'
     );
$function$;

REVOKE EXECUTE ON FUNCTION public.is_board_core_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_board_core_member(uuid) TO authenticated;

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
    ), '[]'::jsonb),
    'board_committee_ids', COALESCE((
      SELECT jsonb_agg(c.id) FROM committees c WHERE c.is_board_committee
    ), '[]'::jsonb)
  )
  FROM (SELECT 1) AS one
  LEFT JOIN activity_periods p ON p.is_active
  WHERE auth.uid() IS NOT NULL;
$function$;

DROP POLICY IF EXISTS "read_visible_meeting_minutes" ON public.meeting_minutes;
CREATE POLICY "read_visible_meeting_minutes" ON public.meeting_minutes
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_activities a
    WHERE a.id = meeting_minutes.activity_id
      AND public.can_view_committee(auth.uid(), a.committee_id)
      AND (meeting_minutes.published_at IS NOT NULL
           OR public.is_committee_chair(auth.uid(), a.committee_id)
           OR EXISTS (SELECT 1 FROM public.roles r WHERE r.user_id = auth.uid() AND r.role = 'admin')
           OR (public.is_board_core_member(auth.uid())
               AND EXISTS (SELECT 1 FROM public.committees c WHERE c.id = a.committee_id AND c.is_board_committee)))
  ));

NOTIFY pgrst, 'reload schema';
