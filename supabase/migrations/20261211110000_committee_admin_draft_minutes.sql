-- Admin tüm komitelerde başkanla aynı yazma yetkisine sahip (permissions.ts,
-- 2026-12-08). Yazma zaten API route'larından service role ile geçiyor; tek
-- eksik, taslak tutanağı client'tan okuyabilmek: RLS'te yalnızca başkan görüyordu.
DROP POLICY IF EXISTS "read_visible_meeting_minutes" ON public.meeting_minutes;
CREATE POLICY "read_visible_meeting_minutes" ON public.meeting_minutes
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_activities a
    WHERE a.id = meeting_minutes.activity_id
      AND public.can_view_committee(auth.uid(), a.committee_id)
      AND (meeting_minutes.published_at IS NOT NULL
           OR public.is_committee_chair(auth.uid(), a.committee_id)
           OR EXISTS (SELECT 1 FROM public.roles r WHERE r.user_id = auth.uid() AND r.role = 'admin'))
  ));

NOTIFY pgrst, 'reload schema';
