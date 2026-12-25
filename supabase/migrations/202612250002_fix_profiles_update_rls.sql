-- Fix 42P17 infinite recursion on public.profiles UPDATE RLS policy.
-- Replaces self-referencing subqueries in profiles_update_own_full_name WITH CHECK
-- with a direct ownership check, backed by column-level UPDATE grants and a
-- BEFORE UPDATE immutability trigger (defense-in-depth, zero RLS recursion).

ALTER POLICY profiles_update_own_full_name
  ON public.profiles
  USING (id = (select auth.uid()))
  WITH CHECK (id = (select auth.uid()));

-- Re-affirm least-privilege column-level UPDATE grant on profiles.
REVOKE UPDATE ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT UPDATE (full_name) ON TABLE public.profiles TO authenticated;

-- Defense-in-depth: block authenticated/anon updates to immutable profile columns
-- via OLD/NEW comparison (no self-query, zero RLS recursion).
CREATE OR REPLACE FUNCTION public.prevent_profile_immutable_field_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.nim IS DISTINCT FROM OLD.nim
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'IMMUTABLE_PROFILE_FIELD' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_profile_immutable_field_update() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_profiles_prevent_immutable_update ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_immutable_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_profile_immutable_field_update();
