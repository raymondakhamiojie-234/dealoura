-- =====================================================================
-- Phase 18: QA security fixes (run once in the Supabase SQL editor)
-- 1. Stop users promoting themselves to admin / verified via the API
-- 2. Hide email addresses from public reads of user_profiles
-- 3. Replace usernames that are email addresses + block them going forward
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Privileged columns can only be changed by an admin.
--    (The old policy "Users can update own profile" let anyone with the
--    anon key run: update user_profiles set role='admin', is_trusted=true ...)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND role = 'admin') $$;

CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  -- auth.uid() is NULL for the service role / SQL editor: allow those.
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.is_verified IS DISTINCT FROM OLD.is_verified
       OR NEW.verification_level IS DISTINCT FROM OLD.verification_level
       OR NEW.is_trusted IS DISTINCT FROM OLD.is_trusted
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Not allowed to change privileged profile fields';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_profile_privileged_columns ON public.user_profiles;
CREATE TRIGGER protect_profile_privileged_columns
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_columns();

-- Admins need to update other users' verification level (admin approvals).
DROP POLICY IF EXISTS "Admins can update any profile" ON public.user_profiles;
CREATE POLICY "Admins can update any profile" ON public.user_profiles
  FOR UPDATE USING (public.is_admin());

-- Users may only create their own profile row, as a buyer, unverified.
DROP POLICY IF EXISTS "Users can insert own profile" ON public.user_profiles;
CREATE POLICY "Users can insert own profile" ON public.user_profiles
  FOR INSERT WITH CHECK (
    auth.uid() = id AND role = 'buyer'
    AND COALESCE(is_verified, false) = false
    AND COALESCE(is_trusted, false) = false
    AND COALESCE(verification_level, 1) = 1
  );

-- ---------------------------------------------------------------------
-- 2. Column-level SELECT: everything except email is readable.
--    Done dynamically so any extra columns you added later keep working.
-- ---------------------------------------------------------------------
REVOKE SELECT ON public.user_profiles FROM anon, authenticated;
DO $$
DECLARE cols text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ')
    INTO cols
    FROM information_schema.columns
   WHERE table_schema = 'public' AND table_name = 'user_profiles' AND column_name <> 'email';
  EXECUTE format('GRANT SELECT (%s) ON public.user_profiles TO anon, authenticated', cols);
END $$;

-- Email lookup for notifications: only yourself, an admin, or someone you
-- are actually dealing with (conversation, offer or transaction).
CREATE OR REPLACE FUNCTION public.get_contact_email(target uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT up.email
    FROM public.user_profiles up
   WHERE up.id = target
     AND auth.uid() IS NOT NULL
     AND (
       auth.uid() = target
       OR public.is_admin()
       OR EXISTS (SELECT 1 FROM public.conversations c
                   WHERE (c.buyer_id = auth.uid() AND c.seller_id = target)
                      OR (c.seller_id = auth.uid() AND c.buyer_id = target))
       OR EXISTS (SELECT 1 FROM public.transactions t
                   WHERE (t.buyer_id = auth.uid() AND t.seller_id = target)
                      OR (t.seller_id = auth.uid() AND t.buyer_id = target))
       OR EXISTS (SELECT 1 FROM public.offers o JOIN public.listings l ON l.id = o.listing_id
                   WHERE (o.buyer_id = auth.uid() AND l.seller_id = target)
                      OR (l.seller_id = auth.uid() AND o.buyer_id = target))
     );
$$;
REVOKE ALL ON FUNCTION public.get_contact_email(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_contact_email(uuid) TO authenticated;

-- ---------------------------------------------------------------------
-- 3. Usernames that are email addresses -> user_<first 8 of id>
-- ---------------------------------------------------------------------
UPDATE public.user_profiles
   SET username = 'user_' || substr(id::text, 1, 8),
       updated_at = NOW()
 WHERE username LIKE '%@%';

ALTER TABLE public.user_profiles DROP CONSTRAINT IF EXISTS username_not_email;
ALTER TABLE public.user_profiles
  ADD CONSTRAINT username_not_email CHECK (position('@' in username) = 0);

-- New sign-ups: never fall back to an email-shaped username.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  wanted text := new.raw_user_meta_data->>'username';
BEGIN
  IF wanted IS NULL OR wanted = '' OR position('@' in wanted) > 0
     OR EXISTS (SELECT 1 FROM public.user_profiles WHERE lower(username) = lower(wanted)) THEN
    wanted := 'user_' || substr(new.id::text, 1, 8);
  END IF;

  INSERT INTO public.user_profiles (id, username, full_name, avatar_url, role, email)
  VALUES (
    new.id,
    wanted,
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'avatar_url',
    'buyer',
    new.email
  );
  RETURN new;
END;
$$;
