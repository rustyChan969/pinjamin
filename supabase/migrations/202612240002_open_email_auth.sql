-- pinjam.in Phase 1 follow-up migration: open email authentication (Google + Email OTP).
-- Allows any valid email address (Gmail, campus email, etc.) instead of restricting to @student.ums.ac.id.
-- Keeps NIM auto-populated for @student.ums.ac.id emails and optional ('') for general emails.

-- =============================================================================
-- 1. RELAX PROFILES EMAIL & NIM CONSTRAINTS
-- =============================================================================

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_email_ums_check,
  DROP CONSTRAINT IF EXISTS profiles_nim_normalized_check;

ALTER TABLE public.profiles
  ALTER COLUMN nim SET DEFAULT '';

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_email_valid_check CHECK (
    lower(btrim(email)) ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
    AND email = lower(btrim(email))
  ),
  ADD CONSTRAINT profiles_nim_length_check CHECK (
    char_length(nim) <= 32 AND nim = btrim(nim)
  );

-- =============================================================================
-- 2. UPDATE RLS POLICIES TO ACCEPT ANY VALID AUTHENTICATED PROFILE EMAIL
-- =============================================================================

ALTER POLICY items_insert_donation
  ON public.items
  WITH CHECK (
    status = 'published'
    AND donor_id = (select auth.uid())
    AND quantity_total >= 1
    AND quantity_total <= 100
    AND quantity_available = quantity_total
    AND quantity_quarantined = 0
    AND photo_url IS NOT NULL
    AND char_length(photo_url) <= 2048
    AND photo_url ~* '^https?://[^/?#[:space:][:cntrl:]]+([/?#][^[:space:][:cntrl:]]*)?$'
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (select auth.uid())
        AND lower(btrim(p.email)) ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
    )
  );

ALTER POLICY item_photos_authenticated_insert
  ON storage.objects
  WITH CHECK (
    bucket_id = 'item-photos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (select auth.uid())
        AND lower(btrim(p.email)) ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
    )
  );

ALTER POLICY item_photos_authenticated_update
  ON storage.objects
  USING (
    bucket_id = 'item-photos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (select auth.uid())
        AND lower(btrim(p.email)) ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
    )
  )
  WITH CHECK (
    bucket_id = 'item-photos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (select auth.uid())
        AND lower(btrim(p.email)) ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
    )
  );

-- =============================================================================
-- 3. UPDATE AUTH TRIGGER FUNCTION (AUTO-CREATE PROFILE FOR ANY VALID EMAIL)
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

  IF v_email ~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$' THEN
    v_nim := left(lower(split_part(v_email, '@', 1)), 32);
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

-- Backfill profiles for any existing auth.users rows with valid emails that missed profile creation.
INSERT INTO public.profiles (id, email, nim, full_name, role)
SELECT
  u.id,
  lower(btrim(u.email)),
  CASE
    WHEN lower(btrim(u.email)) ~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$'
      THEN left(lower(split_part(lower(btrim(u.email)), '@', 1)), 32)
    ELSE ''
  END,
  left(
    btrim(
      COALESCE(
        NULLIF(btrim(u.raw_user_meta_data->>'full_name'), ''),
        NULLIF(btrim(u.raw_user_meta_data->>'name'), ''),
        ''
      )
    ),
    120
  ),
  'student'
FROM auth.users u
WHERE u.email IS NOT NULL
  AND lower(btrim(u.email)) ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- 4. UPDATE ATOMIC RPCS TO ACCEPT ANY VALID AUTHENTICATED PROFILE EMAIL
-- =============================================================================

CREATE OR REPLACE FUNCTION public.create_loan(
  p_items jsonb,
  p_due_date date,
  p_notes text DEFAULT NULL,
  p_full_name text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_auth_email text;
  v_profile_email text;
  v_profile_full_name text;
  v_clean_input_name text;
  v_effective_name text;
  v_clean_notes text;
  v_now timestamptz;
  v_today_wib date;
  v_elem jsonb;
  v_item_id_text text;
  v_qty_text text;
  v_item_count integer;
  v_distinct_count integer;
  v_requested_units bigint := 0;
  v_active_units integer := 0;
  v_req record;
  v_item record;
  v_loan_id uuid;
  v_loan_code text;
  v_bytes bytea;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_constraint text;
  v_inserted boolean := false;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED_DOMAIN' USING ERRCODE = 'P0001';
  END IF;

  SELECT lower(btrim(u.email))
    INTO v_auth_email
  FROM auth.users u
  WHERE u.id = v_user_id;

  IF v_auth_email IS NULL OR v_auth_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' THEN
    RAISE EXCEPTION 'UNAUTHORIZED_DOMAIN' USING ERRCODE = 'P0001';
  END IF;

  SELECT p.email, p.full_name
    INTO v_profile_email, v_profile_full_name
  FROM public.profiles p
  WHERE p.id = v_user_id
  FOR UPDATE;

  IF NOT FOUND
     OR lower(btrim(v_profile_email)) !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$'
     OR lower(btrim(v_profile_email)) <> v_auth_email THEN
    RAISE EXCEPTION 'UNAUTHORIZED_DOMAIN' USING ERRCODE = 'P0001';
  END IF;

  v_clean_input_name := NULLIF(btrim(COALESCE(p_full_name, '')), '');
  IF v_clean_input_name IS NOT NULL THEN
    IF char_length(v_clean_input_name) < 2 OR char_length(v_clean_input_name) > 120 THEN
      RAISE EXCEPTION 'FULL_NAME_REQUIRED' USING ERRCODE = 'P0001';
    END IF;
    v_effective_name := v_clean_input_name;
  ELSE
    v_effective_name := btrim(COALESCE(v_profile_full_name, ''));
    IF char_length(v_effective_name) < 2 OR char_length(v_effective_name) > 120 THEN
      RAISE EXCEPTION 'FULL_NAME_REQUIRED' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  v_clean_notes := NULLIF(btrim(COALESCE(p_notes, '')), '');
  IF v_clean_notes IS NOT NULL AND char_length(v_clean_notes) > 500 THEN
    RAISE EXCEPTION 'INVALID_ITEMS' USING ERRCODE = 'P0001';
  END IF;

  v_now := now();
  v_today_wib := (v_now AT TIME ZONE 'Asia/Jakarta')::date;

  IF EXISTS (
    SELECT 1
    FROM public.loans l
    WHERE l.borrower_id = v_user_id
      AND l.status IN ('active', 'partially_returned')
      AND l.due_date < v_today_wib
  ) THEN
    RAISE EXCEPTION 'OVERDUE_BLOCKED' USING ERRCODE = 'P0001';
  END IF;

  IF p_due_date IS NULL
     OR p_due_date < v_today_wib
     OR p_due_date > v_today_wib + 3 THEN
    RAISE EXCEPTION 'INVALID_DUE_DATE' USING ERRCODE = 'P0001';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_ITEMS' USING ERRCODE = 'P0001';
  END IF;

  v_item_count := jsonb_array_length(p_items);
  IF v_item_count < 1 OR v_item_count > 20 THEN
    RAISE EXCEPTION 'INVALID_ITEMS' USING ERRCODE = 'P0001';
  END IF;

  FOR v_elem IN SELECT elem FROM jsonb_array_elements(p_items) AS elem
  LOOP
    IF jsonb_typeof(v_elem) <> 'object' THEN
      RAISE EXCEPTION 'INVALID_ITEMS' USING ERRCODE = 'P0001';
    END IF;

    v_item_id_text := v_elem->>'item_id';
    IF v_item_id_text IS NULL
       OR COALESCE(jsonb_typeof(v_elem->'item_id'), '') <> 'string'
       OR v_item_id_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'INVALID_ITEMS' USING ERRCODE = 'P0001';
    END IF;

    v_qty_text := v_elem->>'quantity';
    IF COALESCE(jsonb_typeof(v_elem->'quantity'), '') <> 'number'
       OR v_qty_text IS NULL
       OR v_qty_text !~ '^[1-9][0-9]{0,5}$' THEN
      RAISE EXCEPTION 'INVALID_ITEMS' USING ERRCODE = 'P0001';
    END IF;

    v_requested_units := v_requested_units + v_qty_text::bigint;
  END LOOP;

  SELECT COUNT(DISTINCT (elem->>'item_id')::uuid)
    INTO v_distinct_count
  FROM jsonb_array_elements(p_items) AS elem;

  IF v_distinct_count <> v_item_count THEN
    RAISE EXCEPTION 'INVALID_ITEMS' USING ERRCODE = 'P0001';
  END IF;

  SELECT COALESCE(SUM(li.quantity), 0)::integer
    INTO v_active_units
  FROM public.loan_items li
  JOIN public.loans l ON l.id = li.loan_id
  WHERE l.borrower_id = v_user_id
    AND l.status IN ('active', 'partially_returned')
    AND li.return_status = 'borrowed';

  IF v_active_units + v_requested_units > 3 THEN
    RAISE EXCEPTION 'QUOTA_EXCEEDED' USING ERRCODE = 'P0001';
  END IF;

  FOR v_req IN
    SELECT (elem->>'item_id')::uuid AS item_id,
           (elem->>'quantity')::integer AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    ORDER BY (elem->>'item_id')::uuid
  LOOP
    SELECT i.id, i.name, i.status, i.quantity_available
      INTO v_item
    FROM public.items i
    WHERE i.id = v_req.item_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ITEM_NOT_FOUND:%', v_req.item_id::text
        USING ERRCODE = 'P0001';
    END IF;

    IF v_item.status <> 'published' THEN
      RAISE EXCEPTION 'ITEM_NOT_FOUND:%', v_item.name
        USING ERRCODE = 'P0001';
    END IF;

    IF v_item.quantity_available < v_req.quantity THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK:%', v_item.name
        USING ERRCODE = 'P0001';
    END IF;
  END LOOP;

  IF v_clean_input_name IS NOT NULL AND v_clean_input_name IS DISTINCT FROM v_profile_full_name THEN
    UPDATE public.profiles
    SET full_name = v_clean_input_name
    WHERE id = v_user_id;
  END IF;

  FOR v_attempt IN 1..20 LOOP
    v_bytes := pg_catalog.decode(
      pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''),
      'hex'
    );
    v_loan_code := 'PJM-'
      || pg_catalog.substr(v_alphabet, (pg_catalog.get_byte(v_bytes, 0) % 32) + 1, 1)
      || pg_catalog.substr(v_alphabet, (pg_catalog.get_byte(v_bytes, 1) % 32) + 1, 1)
      || pg_catalog.substr(v_alphabet, (pg_catalog.get_byte(v_bytes, 2) % 32) + 1, 1)
      || pg_catalog.substr(v_alphabet, (pg_catalog.get_byte(v_bytes, 3) % 32) + 1, 1);

    BEGIN
      INSERT INTO public.loans (
        borrower_id,
        loan_code,
        due_date,
        notes,
        status,
        borrowed_at
      )
      VALUES (
        v_user_id,
        v_loan_code,
        p_due_date,
        v_clean_notes,
        'active',
        v_now
      )
      RETURNING id INTO v_loan_id;

      v_inserted := true;
      EXIT;
    EXCEPTION
      WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
        IF v_constraint <> 'loans_loan_code_key' THEN
          RAISE;
        END IF;
    END;
  END LOOP;

  IF NOT v_inserted THEN
    RAISE EXCEPTION 'LOAN_CODE_GENERATION_FAILED' USING ERRCODE = 'P0001';
  END IF;

  FOR v_req IN
    SELECT (elem->>'item_id')::uuid AS item_id,
           (elem->>'quantity')::integer AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    ORDER BY (elem->>'item_id')::uuid
  LOOP
    INSERT INTO public.loan_items (loan_id, item_id, quantity, return_status)
    VALUES (v_loan_id, v_req.item_id, v_req.quantity, 'borrowed');

    UPDATE public.items
    SET quantity_available = quantity_available - v_req.quantity
    WHERE id = v_req.item_id;
  END LOOP;

  RETURN jsonb_build_object(
    'loan_id', v_loan_id,
    'loan_code', v_loan_code,
    'due_date', p_due_date,
    'borrowed_at', v_now
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_loan(p_loan_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_auth_email text;
  v_loan record;
  v_now timestamptz;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED_DOMAIN' USING ERRCODE = 'P0001';
  END IF;

  SELECT lower(btrim(u.email))
    INTO v_auth_email
  FROM auth.users u
  WHERE u.id = v_user_id;

  IF v_auth_email IS NULL OR v_auth_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' THEN
    RAISE EXCEPTION 'UNAUTHORIZED_DOMAIN' USING ERRCODE = 'P0001';
  END IF;

  IF p_loan_id IS NULL THEN
    RAISE EXCEPTION 'LOAN_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  SELECT l.id, l.borrower_id, l.loan_code, l.status, l.borrowed_at
    INTO v_loan
  FROM public.loans l
  WHERE l.id = p_loan_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'LOAN_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  IF v_loan.borrower_id <> v_user_id THEN
    RAISE EXCEPTION 'LOAN_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  IF v_loan.status = 'cancelled' THEN
    RAISE EXCEPTION 'LOAN_ALREADY_CANCELLED' USING ERRCODE = 'P0001';
  END IF;

  IF v_loan.status <> 'active'
     OR EXISTS (
       SELECT 1
       FROM public.loan_items li
       WHERE li.loan_id = v_loan.id
         AND li.return_status = 'returned'
     ) THEN
    RAISE EXCEPTION 'LOAN_ALREADY_RETURNED' USING ERRCODE = 'P0001';
  END IF;

  v_now := now();
  IF v_now - v_loan.borrowed_at > interval '15 minutes' THEN
    RAISE EXCEPTION 'CANCEL_WINDOW_EXPIRED' USING ERRCODE = 'P0001';
  END IF;

  PERFORM 1
  FROM public.items i
  WHERE i.id IN (
    SELECT li.item_id
    FROM public.loan_items li
    WHERE li.loan_id = v_loan.id
  )
  ORDER BY i.id
  FOR UPDATE;

  UPDATE public.items i
  SET quantity_available = i.quantity_available + li.quantity
  FROM public.loan_items li
  WHERE li.loan_id = v_loan.id
    AND i.id = li.item_id;

  UPDATE public.loans
  SET status = 'cancelled',
      cancelled_at = v_now
  WHERE id = v_loan.id;

  RETURN jsonb_build_object(
    'loan_id', v_loan.id,
    'loan_code', v_loan.loan_code,
    'status', 'cancelled',
    'cancelled_at', v_now
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.return_loan_items(
  p_loan_id uuid,
  p_returns jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_auth_email text;
  v_loan record;
  v_elem jsonb;
  v_return_count integer;
  v_distinct_count integer;
  v_li_id_text text;
  v_condition text;
  v_notes text;
  v_photo_url text;
  v_li record;
  v_matched_count integer := 0;
  v_now timestamptz;
  v_has_damaged boolean := false;
  v_returned_items jsonb := '[]'::jsonb;
  v_item_name text;
  v_remaining_borrowed integer;
  v_new_loan_status text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED_DOMAIN' USING ERRCODE = 'P0001';
  END IF;

  SELECT lower(btrim(u.email))
    INTO v_auth_email
  FROM auth.users u
  WHERE u.id = v_user_id;

  IF v_auth_email IS NULL OR v_auth_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' THEN
    RAISE EXCEPTION 'UNAUTHORIZED_DOMAIN' USING ERRCODE = 'P0001';
  END IF;

  IF p_loan_id IS NULL THEN
    RAISE EXCEPTION 'LOAN_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  SELECT l.id, l.borrower_id, l.status
    INTO v_loan
  FROM public.loans l
  WHERE l.id = p_loan_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'LOAN_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  IF v_loan.borrower_id <> v_user_id THEN
    RAISE EXCEPTION 'LOAN_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  IF v_loan.status = 'cancelled' THEN
    RAISE EXCEPTION 'LOAN_ALREADY_CANCELLED' USING ERRCODE = 'P0001';
  END IF;

  IF v_loan.status NOT IN ('active', 'partially_returned') THEN
    RAISE EXCEPTION 'LOAN_ALREADY_RETURNED' USING ERRCODE = 'P0001';
  END IF;

  IF p_returns IS NULL OR jsonb_typeof(p_returns) <> 'array' THEN
    RAISE EXCEPTION 'INVALID_RETURN_ITEMS' USING ERRCODE = 'P0001';
  END IF;

  v_return_count := jsonb_array_length(p_returns);
  IF v_return_count < 1 OR v_return_count > 3 THEN
    RAISE EXCEPTION 'INVALID_RETURN_ITEMS' USING ERRCODE = 'P0001';
  END IF;

  FOR v_elem IN SELECT elem FROM jsonb_array_elements(p_returns) AS elem
  LOOP
    IF jsonb_typeof(v_elem) <> 'object' THEN
      RAISE EXCEPTION 'INVALID_RETURN_ITEMS' USING ERRCODE = 'P0001';
    END IF;

    v_li_id_text := v_elem->>'loan_item_id';
    IF v_li_id_text IS NULL
       OR COALESCE(jsonb_typeof(v_elem->'loan_item_id'), '') <> 'string'
       OR v_li_id_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'INVALID_RETURN_ITEMS' USING ERRCODE = 'P0001';
    END IF;

    IF COALESCE(jsonb_typeof(v_elem->'condition'), '') <> 'string' THEN
      RAISE EXCEPTION 'INVALID_RETURN_ITEMS' USING ERRCODE = 'P0001';
    END IF;
    v_condition := v_elem->>'condition';
    IF COALESCE(v_condition, '') NOT IN ('good', 'damaged') THEN
      RAISE EXCEPTION 'INVALID_RETURN_ITEMS' USING ERRCODE = 'P0001';
    END IF;

    IF v_elem ? 'notes' AND jsonb_typeof(v_elem->'notes') NOT IN ('string', 'null') THEN
      RAISE EXCEPTION 'INVALID_RETURN_ITEMS' USING ERRCODE = 'P0001';
    END IF;
    v_notes := NULLIF(btrim(COALESCE(v_elem->>'notes', '')), '');
    IF v_notes IS NOT NULL AND char_length(v_notes) > 500 THEN
      RAISE EXCEPTION 'INVALID_RETURN_ITEMS' USING ERRCODE = 'P0001';
    END IF;
    IF v_condition = 'damaged' AND v_notes IS NULL THEN
      RAISE EXCEPTION 'INVALID_RETURN_NOTES' USING ERRCODE = 'P0001';
    END IF;

    IF v_elem ? 'photo_url' AND jsonb_typeof(v_elem->'photo_url') NOT IN ('string', 'null') THEN
      RAISE EXCEPTION 'INVALID_RETURN_ITEMS' USING ERRCODE = 'P0001';
    END IF;
    v_photo_url := NULLIF(btrim(COALESCE(v_elem->>'photo_url', '')), '');
    IF v_photo_url IS NOT NULL
       AND (
         char_length(v_photo_url) > 2048
         OR v_photo_url !~* '^https?://[^/?#[:space:][:cntrl:]]+([/?#][^[:space:][:cntrl:]]*)?$'
       ) THEN
      RAISE EXCEPTION 'INVALID_RETURN_ITEMS' USING ERRCODE = 'P0001';
    END IF;
  END LOOP;

  SELECT COUNT(DISTINCT (elem->>'loan_item_id')::uuid)
    INTO v_distinct_count
  FROM jsonb_array_elements(p_returns) AS elem;

  IF v_distinct_count <> v_return_count THEN
    RAISE EXCEPTION 'INVALID_RETURN_ITEMS' USING ERRCODE = 'P0001';
  END IF;

  FOR v_li IN
    SELECT li.id, li.item_id, li.quantity, li.return_status
    FROM public.loan_items li
    WHERE li.loan_id = v_loan.id
      AND li.id IN (
        SELECT (elem->>'loan_item_id')::uuid
        FROM jsonb_array_elements(p_returns) AS elem
      )
    ORDER BY li.id
    FOR UPDATE
  LOOP
    v_matched_count := v_matched_count + 1;
    IF v_li.return_status <> 'borrowed' THEN
      RAISE EXCEPTION 'LOAN_ALREADY_RETURNED' USING ERRCODE = 'P0001';
    END IF;
  END LOOP;

  IF v_matched_count <> v_return_count THEN
    RAISE EXCEPTION 'LOAN_ITEM_NOT_FOUND' USING ERRCODE = 'P0001';
  END IF;

  PERFORM 1
  FROM public.items i
  WHERE i.id IN (
    SELECT li.item_id
    FROM public.loan_items li
    WHERE li.loan_id = v_loan.id
      AND li.id IN (
        SELECT (elem->>'loan_item_id')::uuid
        FROM jsonb_array_elements(p_returns) AS elem
      )
  )
  ORDER BY i.id
  FOR UPDATE;

  v_now := now();

  FOR v_li IN
    SELECT li.id AS loan_item_id,
           li.item_id,
           li.quantity,
           elem->>'condition' AS condition,
           NULLIF(btrim(COALESCE(elem->>'notes', '')), '') AS notes,
           NULLIF(btrim(COALESCE(elem->>'photo_url', '')), '') AS photo_url
    FROM jsonb_array_elements(p_returns) AS elem
    JOIN public.loan_items li
      ON li.id = (elem->>'loan_item_id')::uuid
     AND li.loan_id = v_loan.id
    ORDER BY li.id
  LOOP
    SELECT i.name
      INTO v_item_name
    FROM public.items i
    WHERE i.id = v_li.item_id;

    IF v_li.condition = 'good' THEN
      UPDATE public.items
      SET quantity_available = quantity_available + v_li.quantity
      WHERE id = v_li.item_id;
    ELSE
      UPDATE public.items
      SET quantity_quarantined = quantity_quarantined + v_li.quantity
      WHERE id = v_li.item_id;
      v_has_damaged := true;
    END IF;

    UPDATE public.loan_items
    SET return_status = 'returned',
        return_condition = v_li.condition,
        return_notes = v_li.notes,
        return_photo_url = v_li.photo_url,
        returned_at = v_now
    WHERE id = v_li.loan_item_id;

    v_returned_items := v_returned_items || jsonb_build_array(
      jsonb_build_object(
        'loan_item_id', v_li.loan_item_id,
        'item_id', v_li.item_id,
        'item_name', v_item_name,
        'quantity', v_li.quantity,
        'condition', v_li.condition,
        'notes', v_li.notes,
        'photo_url', v_li.photo_url,
        'returned_at', v_now
      )
    );
  END LOOP;

  SELECT COUNT(*)
    INTO v_remaining_borrowed
  FROM public.loan_items li
  WHERE li.loan_id = v_loan.id
    AND li.return_status = 'borrowed';

  IF v_remaining_borrowed = 0 THEN
    v_new_loan_status := 'completed';
    UPDATE public.loans
    SET status = 'completed',
        completed_at = v_now
    WHERE id = v_loan.id;
  ELSE
    v_new_loan_status := 'partially_returned';
    UPDATE public.loans
    SET status = 'partially_returned'
    WHERE id = v_loan.id;
  END IF;

  RETURN jsonb_build_object(
    'loan_status', v_new_loan_status,
    'returned_items', v_returned_items,
    'has_damaged', v_has_damaged
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_loan(jsonb, date, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_loan(jsonb, date, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.cancel_loan(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_loan(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.return_loan_items(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.return_loan_items(uuid, jsonb) TO authenticated;
