-- Komite & Proje Takip modülü — Faz 2: projeler, görevler, görev sorumluları.
-- Plan: docs/superpowers/plans/2026-12-04-komite-proje-takip.md (Bölüm 4)
--
-- Görünürlük Faz 1 ile aynı: can_view_committee() (komite üyesi, aktif dönem
-- YK + DK, admin). Yazma politikası YOK: proje/görev oluşturma-düzenleme
-- yalnızca komite başkanı, görev DURUMU başkan veya o göreve atanmış kişi —
-- bu ayrım kolon seviyesinde RLS ile güvenilir kurulamadığı için (kolon REVOKE
-- dersi) tamamı API route'larında (src/pages/api/committees/**).

CREATE TABLE IF NOT EXISTS public.committee_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  period_id uuid NOT NULL REFERENCES public.activity_periods(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 200),
  description text,
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'planlandi'
    CHECK (status IN ('planlandi', 'devam', 'beklemede', 'tamamlandi', 'iptal')),
  starts_on date,
  ends_on date,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT committee_projects_dates CHECK (starts_on IS NULL OR ends_on IS NULL OR ends_on >= starts_on)
);

CREATE INDEX IF NOT EXISTS committee_projects_committee_idx
  ON public.committee_projects (committee_id, period_id);

CREATE TABLE IF NOT EXISTS public.committee_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  period_id uuid NOT NULL REFERENCES public.activity_periods(id) ON DELETE CASCADE,
  -- Projesiz görev: komitenin genel işi.
  project_id uuid REFERENCES public.committee_projects(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 200),
  description text,
  status text NOT NULL DEFAULT 'yapilacak'
    CHECK (status IN ('yapilacak', 'devam', 'engelli', 'tamamlandi')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('dusuk', 'normal', 'yuksek')),
  starts_on date,
  due_on date,
  completed_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT committee_tasks_dates CHECK (starts_on IS NULL OR due_on IS NULL OR due_on >= starts_on),
  -- Tamamlanma zamanı yalnızca tamamlanmış görevde olur (API ayarlar).
  CONSTRAINT committee_tasks_completed CHECK ((status = 'tamamlandi') = (completed_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS committee_tasks_committee_idx ON public.committee_tasks (committee_id, period_id);
CREATE INDEX IF NOT EXISTS committee_tasks_project_idx ON public.committee_tasks (project_id);
CREATE INDEX IF NOT EXISTS committee_tasks_due_idx ON public.committee_tasks (due_on) WHERE status <> 'tamamlandi';

CREATE TABLE IF NOT EXISTS public.committee_task_assignees (
  task_id uuid NOT NULL REFERENCES public.committee_tasks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (task_id, user_id)
);

CREATE INDEX IF NOT EXISTS committee_task_assignees_user_idx ON public.committee_task_assignees (user_id);

-- ---------------------------------------------------------------------------
-- RLS: yalnızca okuma
-- ---------------------------------------------------------------------------

ALTER TABLE public.committee_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.committee_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.committee_task_assignees ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.committee_projects, public.committee_tasks, public.committee_task_assignees FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.committee_projects, public.committee_tasks, public.committee_task_assignees FROM authenticated;
GRANT SELECT ON public.committee_projects, public.committee_tasks, public.committee_task_assignees TO authenticated;

DROP POLICY IF EXISTS "read_visible_committee_projects" ON public.committee_projects;
CREATE POLICY "read_visible_committee_projects" ON public.committee_projects
  FOR SELECT TO authenticated
  USING (public.can_view_committee(auth.uid(), committee_id));

DROP POLICY IF EXISTS "read_visible_committee_tasks" ON public.committee_tasks;
CREATE POLICY "read_visible_committee_tasks" ON public.committee_tasks
  FOR SELECT TO authenticated
  USING (public.can_view_committee(auth.uid(), committee_id));

-- Sorumlu satırı, görevi görebilen herkese görünür. committee_tasks'ı sorgular
-- (başka tablo, kendi kendine referans değil) — o tablonun RLS'i de aynı kuralı
-- uygular, dolayısıyla görünmeyen görevin sorumlusu da görünmez.
DROP POLICY IF EXISTS "read_visible_task_assignees" ON public.committee_task_assignees;
CREATE POLICY "read_visible_task_assignees" ON public.committee_task_assignees
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.committee_tasks t
    WHERE t.id = committee_task_assignees.task_id
      AND public.can_view_committee(auth.uid(), t.committee_id)
  ));

-- ---------------------------------------------------------------------------
-- Başlangıç: komite metnindeki "özel proje"ler aktif dönemin ilk projeleri.
-- Başlık, açıklamadaki " — " öncesi kısım. Tekrar çalıştırılınca çoğalmaz.
-- ---------------------------------------------------------------------------

INSERT INTO public.committee_projects (committee_id, period_id, title, description, status)
SELECT c.id, p.id,
       btrim(split_part(c.special_project, ' — ', 1)),
       -- " — " sonrası açıklama; ilk harfi büyütülür ("deneyimli…" → "Deneyimli…").
       NULLIF(upper(left(d.rest, 1)) || substr(d.rest, 2), ''),
       'planlandi'
FROM public.committees c
CROSS JOIN public.activity_periods p
CROSS JOIN LATERAL (
  SELECT btrim(substr(c.special_project, length(split_part(c.special_project, ' — ', 1)) + 4)) AS rest
) d
WHERE p.is_active
  AND c.special_project IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.committee_projects x
    WHERE x.committee_id = c.id AND x.period_id = p.id
      AND x.title = btrim(split_part(c.special_project, ' — ', 1))
  );

NOTIFY pgrst, 'reload schema';
