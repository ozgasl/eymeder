-- Security & data-integrity hardening (2026-12-13 audit).
--
-- Fully idempotent and non-breaking for existing production rows (new URL /
-- numeric CHECK constraints use NOT VALID so legacy rows never block migration,
-- while all new writes are enforced). Apply via Supabase SQL Editor or
-- `supabase db push`.

-- ---------------------------------------------------------------------------
-- 1. Store stock trigger: aggregate quantities per product/variant (SUM bug fix).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_product_stock_on_order()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF (NEW.status = 'confirmed' AND OLD.status = 'pending') THEN
    UPDATE public.product_variants v
    SET stock_quantity = GREATEST(v.stock_quantity - s.qty, 0), updated_at = NOW()
    FROM (
      SELECT variant_id, SUM(quantity)::int AS qty
      FROM public.order_items
      WHERE order_id = NEW.id AND variant_id IS NOT NULL
      GROUP BY variant_id
    ) s
    WHERE v.id = s.variant_id;

    UPDATE public.products p
    SET stock_quantity = GREATEST(p.stock_quantity - s.qty, 0), updated_at = NOW()
    FROM (
      SELECT product_id, SUM(quantity)::int AS qty
      FROM public.order_items
      WHERE order_id = NEW.id AND variant_id IS NULL
      GROUP BY product_id
    ) s
    WHERE p.id = s.product_id;
  END IF;

  IF (NEW.status = 'cancelled' AND OLD.status IN ('confirmed', 'processing', 'shipped')) THEN
    UPDATE public.product_variants v
    SET stock_quantity = v.stock_quantity + s.qty, updated_at = NOW()
    FROM (
      SELECT variant_id, SUM(quantity)::int AS qty
      FROM public.order_items
      WHERE order_id = NEW.id AND variant_id IS NOT NULL
      GROUP BY variant_id
    ) s
    WHERE v.id = s.variant_id;

    UPDATE public.products p
    SET stock_quantity = p.stock_quantity + s.qty, updated_at = NOW()
    FROM (
      SELECT product_id, SUM(quantity)::int AS qty
      FROM public.order_items
      WHERE order_id = NEW.id AND variant_id IS NULL
      GROUP BY product_id
    ) s
    WHERE p.id = s.product_id;
  END IF;

  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Orders & order_items: prevent empty/negative order totals & payment TOCTOU.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.init_order_total_zero()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.total_amount := 0;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS init_order_total_zero ON public.orders;
CREATE TRIGGER init_order_total_zero
  BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.init_order_total_zero();

CREATE OR REPLACE FUNCTION public.price_order_item()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  order_row record;
  product_row record;
BEGIN
  SELECT status, payment_provider INTO order_row FROM public.orders WHERE id = NEW.order_id;
  IF NOT FOUND OR order_row.status IS DISTINCT FROM 'pending' OR order_row.payment_provider IS NOT NULL THEN
    RAISE EXCEPTION 'Bu siparişe ürün eklenemez' USING ERRCODE = '42501';
  END IF;

  SELECT price, is_active INTO product_row FROM public.products WHERE id = NEW.product_id;
  IF NOT FOUND OR product_row.price IS NULL OR product_row.is_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Ürün bulunamadı veya satışta değil' USING ERRCODE = '23503';
  END IF;
  IF NEW.quantity IS NULL OR NEW.quantity < 1 THEN
    RAISE EXCEPTION 'Geçersiz adet' USING ERRCODE = '23514';
  END IF;

  NEW.unit_price  := product_row.price;
  NEW.total_price := product_row.price * NEW.quantity;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.price_order_item() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_total_amount_non_negative') THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_total_amount_non_negative CHECK (total_amount >= 0) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cart_items_quantity_positive') THEN
    ALTER TABLE public.cart_items
      ADD CONSTRAINT cart_items_quantity_positive CHECK (quantity > 0) NOT VALID;
  END IF;
END $$;

-- Extend store graduation year ceiling beyond 2027.
ALTER TABLE public.cart_items DROP CONSTRAINT IF EXISTS cart_items_graduation_year_check;
ALTER TABLE public.cart_items
  ADD CONSTRAINT cart_items_graduation_year_check
  CHECK (graduation_year IS NULL OR graduation_year BETWEEN 1992 AND 2050) NOT VALID;

ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_graduation_year_check;
ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_graduation_year_check
  CHECK (graduation_year IS NULL OR graduation_year BETWEEN 1992 AND 2050) NOT VALID;

-- ---------------------------------------------------------------------------
-- 3. Committee-published events: block direct PostgREST DELETE by non-staff.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.events_guard_member_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF coalesce(current_setting('role', true), '') NOT IN ('anon', 'authenticated') THEN
    RETURN OLD;
  END IF;
  IF public.is_staff(auth.uid()) THEN
    RETURN OLD;
  END IF;
  IF EXISTS (SELECT 1 FROM public.committee_activities WHERE published_event_id = OLD.id) THEN
    RAISE EXCEPTION 'Komite etkinliği yalnızca komite sayfasından kaldırılabilir.' USING ERRCODE = '42501';
  END IF;
  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.events_guard_member_delete() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS events_guard_member_delete ON public.events;
CREATE TRIGGER events_guard_member_delete
  BEFORE DELETE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.events_guard_member_delete();

-- ---------------------------------------------------------------------------
-- 4. Testimonials: block self-approval/self-featuring and allow owner/staff reads.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "public_read_approved_testimonials" ON public.testimonials;
CREATE POLICY "read_testimonials" ON public.testimonials
  FOR SELECT
  USING (
    approved = true
    OR auth.uid() = user_id
    OR public.is_staff(auth.uid())
  );

DROP POLICY IF EXISTS "auth_insert_testimonial" ON public.testimonials;
CREATE POLICY "auth_insert_testimonial" ON public.testimonials
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND approved = false
    AND featured = false
  );

DROP POLICY IF EXISTS "staff_manage_testimonials" ON public.testimonials;
CREATE POLICY "staff_manage_testimonials" ON public.testimonials
  FOR ALL TO authenticated
  USING (public.is_staff(auth.uid()))
  WITH CHECK (public.is_staff(auth.uid()));

CREATE OR REPLACE FUNCTION public.protect_testimonial_moderation_cols()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND NOT public.is_staff(auth.uid()) THEN
    NEW.approved := OLD.approved;
    NEW.featured := OLD.featured;
    NEW.user_id  := OLD.user_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_testimonial_moderation_cols ON public.testimonials;
CREATE TRIGGER protect_testimonial_moderation_cols
  BEFORE UPDATE ON public.testimonials
  FOR EACH ROW EXECUTE FUNCTION public.protect_testimonial_moderation_cols();

-- ---------------------------------------------------------------------------
-- 5. Job applications: applicants cannot self-accept; posters & staff can review.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Posters and staff can update applications" ON public.job_applications;
CREATE POLICY "Posters and staff can update applications" ON public.job_applications
  FOR UPDATE TO authenticated
  USING (
    public.is_staff(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.job_postings jp
      WHERE jp.id = job_applications.job_id AND jp.posted_by = auth.uid()
    )
  );

CREATE OR REPLACE FUNCTION public.protect_job_application_updates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  is_poster boolean;
BEGIN
  IF current_user IN ('authenticated', 'anon') AND NOT public.is_staff(auth.uid()) THEN
    SELECT EXISTS (
      SELECT 1 FROM public.job_postings jp
      WHERE jp.id = OLD.job_id AND jp.posted_by = auth.uid()
    ) INTO is_poster;

    IF NOT is_poster THEN
      -- Applicants may not tamper with status, job_id, or applicant_id.
      NEW.status       := OLD.status;
      NEW.job_id       := OLD.job_id;
      NEW.applicant_id := OLD.applicant_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_job_application_updates ON public.job_applications;
CREATE TRIGGER protect_job_application_updates
  BEFORE UPDATE ON public.job_applications
  FOR EACH ROW EXECUTE FUNCTION public.protect_job_application_updates();

-- ---------------------------------------------------------------------------
-- 6. payment_links: remove anonymous bulk read exposure.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "public_view_active_links" ON public.payment_links;

-- ---------------------------------------------------------------------------
-- 7. group_post_likes: enforce private group membership (matches 20260911160000).
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "public_read_group_likes" ON public.group_post_likes;
CREATE POLICY "read_group_post_likes" ON public.group_post_likes
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.group_posts gp
      JOIN public.groups g ON g.id = gp.group_id
      WHERE gp.id = group_post_likes.post_id
        AND (NOT g.is_private OR public.is_group_member(g.id, auth.uid()))
    )
  );

DROP POLICY IF EXISTS "auth_like_group_posts" ON public.group_post_likes;
CREATE POLICY "auth_like_group_posts" ON public.group_post_likes
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1
      FROM public.group_posts gp
      JOIN public.groups g ON g.id = gp.group_id
      WHERE gp.id = group_post_likes.post_id
        AND (NOT g.is_private OR public.is_group_member(g.id, auth.uid()))
    )
  );

-- ---------------------------------------------------------------------------
-- 8. Connections, mentorship_requests, posts: prevent self-forged states.
-- ---------------------------------------------------------------------------
-- Drop duplicate legacy policies on connections and require pending status on insert.
DROP POLICY IF EXISTS "Users can create connection requests" ON public.connections;
DROP POLICY IF EXISTS "users_can_create_connection_requests" ON public.connections;
DROP POLICY IF EXISTS "Users can send connection requests" ON public.connections;
CREATE POLICY "Users can send connection requests" ON public.connections
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = requester_id AND status = 'pending');

DROP POLICY IF EXISTS "dernek_uyesi_create_mentorship_requests" ON public.mentorship_requests;
CREATE POLICY "dernek_uyesi_create_mentorship_requests" ON public.mentorship_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = mentee_id
    AND status = 'pending'
    AND (public.is_dernek_uyesi(auth.uid()) OR public.is_staff(auth.uid()))
  );

CREATE OR REPLACE FUNCTION public.protect_post_pin()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND NOT public.is_staff(auth.uid()) THEN
    IF TG_OP = 'INSERT' THEN
      NEW.is_pinned := false;
    ELSE
      NEW.is_pinned := OLD.is_pinned;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_post_pin ON public.posts;
CREATE TRIGGER protect_post_pin
  BEFORE INSERT OR UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.protect_post_pin();

-- ---------------------------------------------------------------------------
-- 9. SECURITY DEFINER functions: pin search_path = public.
-- ---------------------------------------------------------------------------
ALTER FUNCTION public.create_member_role() SET search_path = public;
ALTER FUNCTION public.generate_user_qr_code() SET search_path = public;

-- ---------------------------------------------------------------------------
-- 10. URL scheme constraints (NOT VALID: protects all new writes without
--     failing on legacy rows).
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'groups_external_link_http_check') THEN
    ALTER TABLE public.groups
      ADD CONSTRAINT groups_external_link_http_check
      CHECK (external_link IS NULL OR external_link = '' OR external_link ~* '^https?://') NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_social_urls_http_check') THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_social_urls_http_check
      CHECK (
        (linkedin_url  IS NULL OR linkedin_url  = '' OR linkedin_url  ~* '^https?://') AND
        (twitter_url   IS NULL OR twitter_url   = '' OR twitter_url   ~* '^https?://') AND
        (instagram_url IS NULL OR instagram_url = '' OR instagram_url ~* '^https?://') AND
        (facebook_url  IS NULL OR facebook_url  = '' OR facebook_url  ~* '^https?://')
      ) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'brands_urls_http_check') THEN
    ALTER TABLE public.brands
      ADD CONSTRAINT brands_urls_http_check
      CHECK (
        (website_url   IS NULL OR website_url   = '' OR website_url   ~* '^https?://') AND
        (instagram_url IS NULL OR instagram_url = '' OR instagram_url ~* '^https?://') AND
        (twitter_url   IS NULL OR twitter_url   = '' OR twitter_url   ~* '^https?://')
      ) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_payment_proof_http_check') THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_payment_proof_http_check
      CHECK (payment_proof_url IS NULL OR payment_proof_url = '' OR payment_proof_url ~* '^https?://') NOT VALID;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 11. KVKK consent audit trail columns on profiles (nullable; writeable by
--     service role once enabled in verify-code.ts).
-- ---------------------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS kvkk_accepted_at timestamptz;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS kvkk_policy_version text;

-- ---------------------------------------------------------------------------
-- 12. Missing query & FK indexes for directory, store, and committee views.
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_profiles_graduation_year ON public.profiles(graduation_year);
CREATE INDEX IF NOT EXISTS idx_profiles_is_mentor       ON public.profiles(is_mentor) WHERE is_mentor = true;
CREATE INDEX IF NOT EXISTS idx_profiles_city            ON public.profiles(city);
CREATE INDEX IF NOT EXISTS idx_profiles_created_at      ON public.profiles(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_order_items_variant_id   ON public.order_items(variant_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_product_id    ON public.cart_items(product_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_variant_id    ON public.cart_items(variant_id);

CREATE INDEX IF NOT EXISTS idx_committee_projects_period   ON public.committee_projects(period_id);
CREATE INDEX IF NOT EXISTS idx_committee_tasks_period      ON public.committee_tasks(period_id);
CREATE INDEX IF NOT EXISTS idx_committee_activities_period ON public.committee_activities(period_id);
CREATE INDEX IF NOT EXISTS idx_committee_members_period    ON public.committee_members(period_id);
CREATE INDEX IF NOT EXISTS idx_committee_goals_period      ON public.committee_goals(period_id);

NOTIFY pgrst, 'reload schema';
