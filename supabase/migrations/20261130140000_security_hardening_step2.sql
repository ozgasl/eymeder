-- Security hardening, step 2 (database side of the auth/order fixes).
--
-- Pairs with the API changes in the same commit: otpService now verifies
-- codes through otp_verify(), the auth routes rate-limit through
-- rate_limit_hit(), and reset-password ends old sessions through
-- revoke_user_sessions(). All three are callable by the service role only.

-- ---------------------------------------------------------------------------
-- 1. OTP verification in one locked step.
-- ---------------------------------------------------------------------------
-- The old code read attempts, compared, then wrote attempts + 1 from the value
-- it had read. Parallel guesses all read the same count, so the 5-attempt cap
-- never held, and a fresh code every 60 s reset it anyway. Here the latest
-- code row is locked (FOR UPDATE), so guesses on it are serialized, and a
-- per-address cap over the last hour (summed across codes) stops the
-- "request a new code, guess 5 more" loop.
CREATE OR REPLACE FUNCTION public.otp_verify(p_email text, p_purpose text, p_code_hash text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  r record;
  recent_attempts integer;
BEGIN
  SELECT id, code_hash, expires_at, attempts, consumed
    INTO r
    FROM otp_codes
   WHERE email = p_email AND purpose = p_purpose
   ORDER BY created_at DESC
   LIMIT 1
   FOR UPDATE;

  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF r.consumed THEN RETURN 'consumed'; END IF;
  IF r.expires_at < now() THEN RETURN 'expired'; END IF;

  -- Read after taking the lock, so it sees every committed guess.
  SELECT coalesce(sum(attempts), 0) INTO recent_attempts
    FROM otp_codes
   WHERE email = p_email AND purpose = p_purpose
     AND created_at > now() - interval '1 hour';

  IF r.attempts >= 5 OR recent_attempts >= 10 THEN RETURN 'locked'; END IF;

  IF r.code_hash = p_code_hash THEN
    UPDATE otp_codes SET attempts = attempts + 1, consumed = true WHERE id = r.id;
    RETURN 'ok';
  END IF;

  UPDATE otp_codes SET attempts = attempts + 1 WHERE id = r.id;
  RETURN 'invalid';
END;
$function$;

REVOKE ALL ON FUNCTION public.otp_verify(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.otp_verify(text, text, text) TO service_role;

-- ---------------------------------------------------------------------------
-- 2. Fixed-window rate limiter for the public auth endpoints.
-- ---------------------------------------------------------------------------
-- Buckets are opaque strings built by the API ("otp-request:ip:<sha256>",
-- "otp-request:global"); client IPs are only ever stored hashed, and rows are
-- pruned after two days.
CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  bucket       text        NOT NULL,
  window_start timestamptz NOT NULL,
  hits         integer     NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, window_start)
);
ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.api_rate_limits FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.rate_limit_hit(p_bucket text, p_limit integer, p_window_seconds integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  ws timestamptz := to_timestamp(floor(extract(epoch FROM now()) / p_window_seconds) * p_window_seconds);
  n integer;
BEGIN
  INSERT INTO api_rate_limits (bucket, window_start, hits)
  VALUES (p_bucket, ws, 1)
  ON CONFLICT (bucket, window_start) DO UPDATE SET hits = api_rate_limits.hits + 1
  RETURNING hits INTO n;

  IF random() < 0.02 THEN
    DELETE FROM api_rate_limits WHERE window_start < now() - interval '2 days';
  END IF;

  RETURN n <= p_limit;
END;
$function$;

REVOKE ALL ON FUNCTION public.rate_limit_hit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_limit_hit(text, integer, integer) TO service_role;

-- ---------------------------------------------------------------------------
-- 3. End every session of a user (after a password reset).
-- ---------------------------------------------------------------------------
-- refresh_tokens cascade from sessions, so a stolen session can no longer be
-- refreshed once the owner has reset their password.
CREATE OR REPLACE FUNCTION public.revoke_user_sessions(p_user_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  DELETE FROM auth.sessions WHERE user_id = p_user_id;
$function$;

REVOKE ALL ON FUNCTION public.revoke_user_sessions(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_user_sessions(uuid) TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Order prices come from the database, not the browser.
-- ---------------------------------------------------------------------------
-- createOrder computed total_amount and unit_price in the client, so a member
-- could insert an order (and its items) at any price, and payment initialize
-- charges orders.total_amount. Now every item is priced from products.price,
-- items can only be added while the order is pending, and the order total is
-- recomputed from its items after every insert.
CREATE OR REPLACE FUNCTION public.price_order_item()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  order_status text;
  product_price numeric;
BEGIN
  SELECT status INTO order_status FROM orders WHERE id = NEW.order_id;
  IF order_status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'Bu siparişe ürün eklenemez' USING ERRCODE = '42501';
  END IF;

  SELECT price INTO product_price FROM products WHERE id = NEW.product_id;
  IF product_price IS NULL THEN
    RAISE EXCEPTION 'Ürün bulunamadı' USING ERRCODE = '23503';
  END IF;
  IF NEW.quantity IS NULL OR NEW.quantity < 1 THEN
    RAISE EXCEPTION 'Geçersiz adet' USING ERRCODE = '23514';
  END IF;

  NEW.unit_price  := product_price;
  NEW.total_price := product_price * NEW.quantity;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS price_order_item ON public.order_items;
CREATE TRIGGER price_order_item
  BEFORE INSERT ON public.order_items
  FOR EACH ROW EXECUTE FUNCTION public.price_order_item();

-- SECURITY DEFINER: runs as the owner, so protect_order_member_updates (which
-- only restricts the authenticated/anon roles) lets this one write through.
CREATE OR REPLACE FUNCTION public.recompute_order_totals()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  UPDATE orders o
     SET total_amount = s.total
    FROM (
      SELECT oi.order_id, sum(oi.total_price) AS total
        FROM order_items oi
       WHERE oi.order_id IN (SELECT DISTINCT order_id FROM new_items)
       GROUP BY oi.order_id
    ) s
   WHERE o.id = s.order_id;
  RETURN NULL;
END;
$function$;

DROP TRIGGER IF EXISTS recompute_order_totals ON public.order_items;
CREATE TRIGGER recompute_order_totals
  AFTER INSERT ON public.order_items
  REFERENCING NEW TABLE AS new_items
  FOR EACH STATEMENT EXECUTE FUNCTION public.recompute_order_totals();

REVOKE ALL ON FUNCTION public.price_order_item() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.recompute_order_totals() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Message receivers may only mark a message read.
-- ---------------------------------------------------------------------------
-- "Users can update their received messages" has no column limit, so a
-- receiver could rewrite the text or the sender of a message they got.
CREATE OR REPLACE FUNCTION public.protect_message_updates()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user IN ('authenticated', 'anon')
     AND (to_jsonb(NEW) - 'read') IS DISTINCT FROM (to_jsonb(OLD) - 'read') THEN
    RAISE EXCEPTION 'Mesajda yalnızca okundu bilgisi değiştirilebilir' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS protect_message_updates ON public.messages;
CREATE TRIGGER protect_message_updates
  BEFORE UPDATE ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.protect_message_updates();

-- ---------------------------------------------------------------------------
-- 6. Role helpers answer only about the caller.
-- ---------------------------------------------------------------------------
-- They are SECURITY DEFINER and exposed as RPCs, so anyone (even logged out)
-- could ask is_dernek_uyesi('<any member id>') and learn who pays dues or who
-- is staff. Every policy and function calls them with auth.uid(), so limiting
-- them to the caller's own id changes nothing there; the service role (server
-- code) and direct database sessions may still ask about anyone.
-- current_setting('role') is the role PostgREST switched to (anon /
-- authenticated / service_role); unlike current_user it is not replaced by
-- the function owner inside SECURITY DEFINER, and unlike auth.role() it does
-- not depend on the JWT claims being present.
CREATE OR REPLACE FUNCTION public.is_admin(check_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (check_user_id = auth.uid() OR current_setting('role', true) NOT IN ('anon', 'authenticated'))
     AND EXISTS (SELECT 1 FROM roles WHERE user_id = check_user_id AND role = 'admin');
$function$;

CREATE OR REPLACE FUNCTION public.is_staff(check_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (check_user_id = auth.uid() OR current_setting('role', true) NOT IN ('anon', 'authenticated'))
     AND EXISTS (SELECT 1 FROM roles WHERE user_id = check_user_id AND role IN ('admin', 'moderator'));
$function$;

CREATE OR REPLACE FUNCTION public.is_dernek_uyesi(check_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (check_user_id = auth.uid() OR current_setting('role', true) NOT IN ('anon', 'authenticated'))
     AND EXISTS (SELECT 1 FROM profiles WHERE id = check_user_id AND membership_tier = 'dernek_uyesi');
$function$;

CREATE OR REPLACE FUNCTION public.is_group_member(p_group_id uuid, p_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (p_user_id = auth.uid() OR current_setting('role', true) NOT IN ('anon', 'authenticated'))
     AND EXISTS (SELECT 1 FROM group_members WHERE group_id = p_group_id AND user_id = p_user_id);
$function$;

NOTIFY pgrst, 'reload schema';
