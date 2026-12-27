-- Support UMS student email format for angkatan 26+ (e.g. say22777@student.ums.ac.id).
-- 1. Only auto-populate profiles.nim when @student.ums.ac.id local part matches 1 letter + 9 digits (e.g. l200250268).
-- 2. Clear legacy non-NIM prefixes already stored on @student.ums.ac.id profiles so students are prompted to enter their real NIM.
-- 3. Allow authenticated @student.ums.ac.id users to set their valid NIM once when blank or previously invalid, keeping it immutable thereafter.

-- =============================================================================
-- 1. UPDATE AUTH TRIGGER TO AUTO-FILL NIM ONLY FOR 1-LETTER + 9-DIGIT PREFIXES
-- =============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_ums_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_email text;
  v_nim text;
  v_full_name text;
BEGIN
  IF NEW.email IS NULL THEN
    RETURN NEW;
  END IF;

  v_email := lower(btrim(NEW.email));

  IF v_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' THEN
    RETURN NEW;
  END IF;

  IF v_email ~ '^[a-z][0-9]{9}@student\.ums\.ac\.id$' THEN
    v_nim := lower(split_part(v_email, '@', 1));
  ELSE
    v_nim := '';
  END IF;

  -- Display name hint only; never used for authorization decisions.
  v_full_name := left(
    btrim(
      COALESCE(
        NULLIF(btrim(NEW.raw_user_meta_data->>'full_name'), ''),
        NULLIF(btrim(NEW.raw_user_meta_data->>'name'), ''),
        ''
      )
    ),
    120
  );

  INSERT INTO public.profiles (id, email, nim, full_name, role)
  VALUES (NEW.id, v_email, v_nim, v_full_name, 'student')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_ums_user() FROM PUBLIC, anon, authenticated;

-- =============================================================================
-- 2. CLEAN UP EXISTING NON-NIM PREFIXES ON @student.ums.ac.id PROFILES
-- =============================================================================

UPDATE public.profiles
SET nim = ''
WHERE lower(btrim(email)) ~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$'
  AND nim <> ''
  AND lower(btrim(nim)) !~ '^[a-z][0-9]{9}$';

-- Prevent two accounts from claiming the same non-empty student NIM.
CREATE UNIQUE INDEX IF NOT EXISTS profiles_nim_unique_valid_idx
  ON public.profiles (lower(nim))
  WHERE nim <> '';

-- =============================================================================
-- 3. ALLOW ONE-TIME VALID NIM COMPLETION FOR @student.ums.ac.id ACCOUNTS
-- =============================================================================

REVOKE UPDATE ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT UPDATE (full_name, nim) ON TABLE public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.prevent_profile_immutable_field_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_is_ums_email boolean;
  v_old_nim_valid boolean;
  v_new_nim_valid boolean;
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'IMMUTABLE_PROFILE_FIELD' USING ERRCODE = '42501';
    END IF;

    IF NEW.nim IS DISTINCT FROM OLD.nim THEN
      v_is_ums_email := lower(btrim(OLD.email)) ~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$';
      v_old_nim_valid := lower(btrim(COALESCE(OLD.nim, ''))) ~ '^[a-z][0-9]{9}$';
      v_new_nim_valid :=
        NEW.nim IS NOT NULL
        AND NEW.nim = lower(btrim(NEW.nim))
        AND NEW.nim ~ '^[a-z][0-9]{9}$';

      IF NOT v_is_ums_email OR v_old_nim_valid OR NOT v_new_nim_valid THEN
        RAISE EXCEPTION 'IMMUTABLE_PROFILE_FIELD' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_profile_immutable_field_update() FROM PUBLIC, anon, authenticated;
