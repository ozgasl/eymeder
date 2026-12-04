-- Komite & Proje Takip modülü — Faz 5b: görev yorumları ve dosya ekleri.
-- Plan: docs/superpowers/plans/2026-12-04-komite-proje-takip.md
--
-- Görünürlük önceki fazlarla aynı: can_view_committee() (komite üyeleri,
-- YK/DK, admin). Yazma politikası YOK; yorum ve ek işlemleri API
-- route'larında (service role): yazan/yükleyen komite üyesi olmalı.
--
-- Dosyalar "committee-files" adlı ÖZEL bucket'ta. storage.objects üzerinde
-- bu bucket için hiçbir politika yok: istemci dosyayı ne listeleyebilir ne
-- indirebilir. Yükleme ve indirme, API yetkiyi kontrol ettikten sonra
-- verdiği kısa ömürlü imzalı URL'lerle yapılır. Sınırlar bucket'ta da
-- tanımlı (istemci imzalı URL'le başka bir dosya göndermeye kalkarsa).
--
-- Geri alma:
--   DROP TABLE public.committee_task_attachments, public.committee_task_comments;
--   (bucket'taki dosyalar Storage'dan silinmeli, sonra) DELETE FROM storage.buckets WHERE id = 'committee-files';

CREATE TABLE IF NOT EXISTS public.committee_task_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.committee_tasks(id) ON DELETE CASCADE,
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz
);
CREATE INDEX IF NOT EXISTS committee_task_comments_task_idx ON public.committee_task_comments (task_id, created_at);

CREATE TABLE IF NOT EXISTS public.committee_task_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.committee_tasks(id) ON DELETE CASCADE,
  committee_id uuid NOT NULL REFERENCES public.committees(id) ON DELETE CASCADE,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  file_name text NOT NULL CHECK (length(btrim(file_name)) BETWEEN 1 AND 255),
  storage_path text NOT NULL UNIQUE,
  size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
  mime_type text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS committee_task_attachments_task_idx ON public.committee_task_attachments (task_id, created_at);

ALTER TABLE public.committee_task_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.committee_task_attachments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.committee_task_comments, public.committee_task_attachments FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.committee_task_comments, public.committee_task_attachments FROM authenticated;
GRANT SELECT ON public.committee_task_comments, public.committee_task_attachments TO authenticated;

DROP POLICY IF EXISTS "read_visible_committee_task_comments" ON public.committee_task_comments;
CREATE POLICY "read_visible_committee_task_comments" ON public.committee_task_comments
  FOR SELECT TO authenticated
  USING (public.can_view_committee(auth.uid(), committee_id));

DROP POLICY IF EXISTS "read_visible_committee_task_attachments" ON public.committee_task_attachments;
CREATE POLICY "read_visible_committee_task_attachments" ON public.committee_task_attachments
  FOR SELECT TO authenticated
  USING (public.can_view_committee(auth.uid(), committee_id));

-- ---------------------------------------------------------------------------
-- Özel bucket: 10 MB, belge ve görsel türleri. Politika eklenmez (bkz. üst not).
-- ---------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'committee-files',
  'committee-files',
  false,
  10485760,
  ARRAY[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'text/plain',
    'text/csv',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.oasis.opendocument.text',
    'application/vnd.oasis.opendocument.spreadsheet',
    'application/vnd.oasis.opendocument.presentation'
  ]
)
ON CONFLICT (id) DO UPDATE
  SET public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

NOTIFY pgrst, 'reload schema';
