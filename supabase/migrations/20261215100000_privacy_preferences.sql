-- Faz 4.3: üye gizlilik tercihleri (e-posta / telefon paylaşımı).
-- Varsayılan TRUE: mevcut davranış korunur; üye isterse kapatır.
-- Kendisi ve yönetim (is_staff) her zaman görür.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS show_email boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS show_phone boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.member_sees_contact(profile_id uuid, shared boolean)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.member_sees_full_profile(profile_id)
    AND (
      COALESCE(shared, true)
      OR profile_id = auth.uid()
      OR public.is_staff(auth.uid())
    );
$$;

REVOKE ALL ON FUNCTION public.member_sees_contact(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_sees_contact(uuid, boolean) TO authenticated;

CREATE OR REPLACE VIEW public.member_profiles AS
SELECT id,
    full_name,
    graduation_year,
    is_mentor,
    created_at,
    avatar_url,
        CASE
            WHEN member_sees_contact(id, p.show_email) THEN email
            ELSE NULL::text
        END AS email,
        CASE
            WHEN member_sees_contact(id, p.show_phone) THEN phone
            ELSE NULL::text
        END AS phone,
        CASE
            WHEN member_sees_full_profile(id) THEN bio
            ELSE NULL::text
        END AS bio,
        CASE
            WHEN member_sees_full_profile(id) THEN city
            ELSE NULL::text
        END AS city,
        CASE
            WHEN member_sees_full_profile(id) THEN country
            ELSE NULL::text
        END AS country,
        CASE
            WHEN member_sees_full_profile(id) THEN company
            ELSE NULL::text
        END AS company,
        CASE
            WHEN member_sees_full_profile(id) THEN profession
            ELSE NULL::text
        END AS profession,
        CASE
            WHEN member_sees_full_profile(id) THEN department
            ELSE NULL::text
        END AS department,
        CASE
            WHEN member_sees_full_profile(id) THEN high_school_graduation_year
            ELSE NULL::integer
        END AS high_school_graduation_year,
        CASE
            WHEN member_sees_full_profile(id) THEN linkedin_url
            ELSE NULL::text
        END AS linkedin_url,
        CASE
            WHEN member_sees_full_profile(id) THEN twitter_url
            ELSE NULL::text
        END AS twitter_url,
        CASE
            WHEN member_sees_full_profile(id) THEN instagram_url
            ELSE NULL::text
        END AS instagram_url,
        CASE
            WHEN member_sees_full_profile(id) THEN facebook_url
            ELSE NULL::text
        END AS facebook_url,
        CASE
            WHEN member_sees_full_profile(id) THEN mentor_bio
            ELSE NULL::text
        END AS mentor_bio,
        CASE
            WHEN member_sees_full_profile(id) THEN mentorship_areas
            ELSE NULL::text[]
        END AS mentorship_areas,
        CASE
            WHEN member_sees_full_profile(id) THEN membership_tier
            ELSE NULL::text
        END AS membership_tier,
        CASE
            WHEN member_sees_full_profile(id) THEN school_number
            ELSE NULL::text
        END AS school_number,
        CASE
            WHEN member_sees_full_profile(id) THEN fonzip_membership_status
            ELSE NULL::text
        END AS fonzip_membership_status,
        CASE
            WHEN member_sees_full_profile(id) THEN fonzip_tags
            ELSE NULL::text
        END AS fonzip_tags,
        CASE
            WHEN member_sees_full_profile(id) THEN fonzip_checked_at
            ELSE NULL::timestamp with time zone
        END AS fonzip_checked_at,
        CASE
            WHEN member_sees_full_profile(id) THEN profession_group
            ELSE NULL::text
        END AS profession_group,
        CASE
            WHEN member_sees_full_profile(id) THEN updated_at
            ELSE NULL::timestamp with time zone
        END AS updated_at
   FROM profiles p
  WHERE (auth.uid() IS NOT NULL);
