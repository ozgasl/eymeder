-- Security hardening, step 1 (database only).
--
-- Found in the 2026-11-30 audit of the live project. Each block is
-- independent; together they close every hole that RLS alone can close.

-- ---------------------------------------------------------------------------
-- 1. profiles: drop the legacy policies that were never in this repo.
-- ---------------------------------------------------------------------------
-- Production still carried three policies from the original scaffold.
-- 20260911100000/20260911130000 assumed the table had none, so they never
-- dropped them. "Public profiles are viewable by everyone" is USING (true) for
-- every role, so the anon key (shipped in every browser bundle) could read
-- every member's e-mail, phone and school number. Policies are OR'ed, which
-- made the narrowed authenticated_read_profiles meaningless.
-- What remains is what the repo intended: authenticated_read_profiles (own
-- row, dernek üyesi, staff) and users_update_own_profile. Rows are created by
-- handle_new_user(), so no INSERT policy is needed.
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;

-- email is the identity key for password reset, signup and the Fonzip
-- contact fallback; a member must not be able to point it at someone else's
-- address. fonzip_debt_status is written by the Fonzip sync only.
CREATE OR REPLACE FUNCTION public.protect_system_owned_profile_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  -- Only what reaches the database through PostgREST as a member. The service
  -- role (admin API routes: membership-tier, recheck-fonzip, verify-code) has
  -- to be able to set every one of these.
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.membership_tier           := OLD.membership_tier;
    NEW.fonzip_membership_status  := OLD.fonzip_membership_status;
    NEW.fonzip_tags               := OLD.fonzip_tags;
    NEW.fonzip_checked_at         := OLD.fonzip_checked_at;
    NEW.fonzip_debt_status        := OLD.fonzip_debt_status;
    -- graduation_year and school_number decide the Fonzip membership_no, and
    -- graduation_year is a deliberate single source that the profile page
    -- shows read-only. Editing either would silently re-point a member at
    -- someone else's Fonzip record.
    NEW.graduation_year           := OLD.graduation_year;
    NEW.school_number             := OLD.school_number;
    NEW.email                     := OLD.email;
  END IF;

  RETURN NEW;
END;
$function$;

-- ---------------------------------------------------------------------------
-- 2. group_members: no self-join to private groups, no self-made admins.
-- ---------------------------------------------------------------------------
-- The old check was only auth.uid() = user_id, so anyone could join a private
-- group (and then read its posts and members) with any role.
DROP POLICY IF EXISTS "auth_join_group" ON public.group_members;
CREATE POLICY "auth_join_group" ON public.group_members
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND (
      -- anyone may join a public group, as a plain member
      (role = 'member' AND NOT EXISTS (
        SELECT 1 FROM public.groups g WHERE g.id = group_id AND g.is_private))
      -- the creator joins their own group (as admin, see groupService.createGroup)
      OR EXISTS (
        SELECT 1 FROM public.groups g WHERE g.id = group_id AND g.created_by = auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 3. No posting in someone else's name.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "auth_insert_posts" ON public.posts;
CREATE POLICY "auth_insert_posts" ON public.posts
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "auth_insert_comments" ON public.post_comments;
CREATE POLICY "auth_insert_comments" ON public.post_comments
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "auth_insert_likes" ON public.post_likes;
CREATE POLICY "auth_insert_likes" ON public.post_likes
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "member_create_posts" ON public.group_posts;
CREATE POLICY "member_create_posts" ON public.group_posts
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.group_members gm
      WHERE gm.group_id = group_posts.group_id AND gm.user_id = auth.uid())
  );

-- ---------------------------------------------------------------------------
-- 4. notifications: signed-in only, and only in-app links.
-- ---------------------------------------------------------------------------
-- Was WITH CHECK (true) for every role: anyone, even logged out, could drop a
-- notification with an external (phishing) link on any member. The client
-- still has to notify other members (mentorship), so the target stays free;
-- the link is limited to a same-site path ("/x", not "//host" or "/\host").
DROP POLICY IF EXISTS "System can create notifications" ON public.notifications;
CREATE POLICY "authenticated_create_notifications" ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (link IS NULL OR link ~ '^/([^/\\]|$)');

-- ---------------------------------------------------------------------------
-- 5. orders: members cannot mark their own order paid or change its amount.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "users_create_own_orders" ON public.orders;
CREATE POLICY "users_create_own_orders" ON public.orders
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND payment_status = 'pending'
    AND paid_at IS NULL
  );

-- users_update_own_orders stays (cancel, payment proof), but a member may only
-- touch payment_proof_url / updated_at and move status pending -> cancelled.
-- Staff (admin_update_orders) and the service role are unaffected.
CREATE OR REPLACE FUNCTION public.protect_order_member_updates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  free_cols CONSTANT text[] := ARRAY['status', 'payment_proof_url', 'updated_at'];
BEGIN
  IF current_user IN ('authenticated', 'anon') AND NOT public.is_staff(auth.uid()) THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       AND NOT (OLD.status = 'pending' AND NEW.status = 'cancelled') THEN
      RAISE EXCEPTION 'Sipariş durumu değiştirilemez' USING ERRCODE = '42501';
    END IF;
    IF (to_jsonb(NEW) - free_cols) IS DISTINCT FROM (to_jsonb(OLD) - free_cols) THEN
      RAISE EXCEPTION 'Bu sipariş alanları değiştirilemez' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS protect_order_member_updates ON public.orders;
CREATE TRIGGER protect_order_member_updates
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.protect_order_member_updates();

-- ---------------------------------------------------------------------------
-- 6. roles: no public list of who is admin.
-- ---------------------------------------------------------------------------
-- Members read their own row (Navigation, useAccessControl); the admin panel
-- reads everyone's as staff. Policies elsewhere that do EXISTS (SELECT FROM
-- roles WHERE user_id = auth.uid() ...) only ever need the caller's own row.
DROP POLICY IF EXISTS "Anyone can view roles" ON public.roles;
CREATE POLICY "read_own_or_staff_roles" ON public.roles
  FOR SELECT
  USING (user_id = auth.uid() OR public.is_staff(auth.uid()));

-- ---------------------------------------------------------------------------
-- 7. Gallery like counters: not callable logged out.
-- ---------------------------------------------------------------------------
ALTER FUNCTION public.increment_media_likes(uuid) SET search_path = public;
ALTER FUNCTION public.decrement_media_likes(uuid) SET search_path = public;
REVOKE EXECUTE ON FUNCTION public.increment_media_likes(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.decrement_media_likes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_media_likes(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.decrement_media_likes(uuid) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
