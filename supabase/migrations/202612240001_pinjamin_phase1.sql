-- pinjam.in Phase 1 schema, RLS policies, storage bucket, auth trigger, and atomic RPCs.
-- Target: Supabase Postgres (Asia/Jakarta calendar rules for due_date and reminders).
--
-- Security invariants:
--   - RLS enabled on all 5 public tables.
--   - Policies target explicit roles (TO anon / TO authenticated) and wrap (select auth.uid()).
--   - No auth.role() and no user_metadata authorization checks anywhere.
--   - Direct mutations on loans, loan_items, and item stock are denied; use RPCs.
--   - reminder_logs has zero anon/authenticated grants or policies (service role only).
--   - SECURITY DEFINER functions set search_path = '' and revoke PUBLIC/anon EXECUTE.

-- =============================================================================
-- 1. TABLES & INTEGRITY CONSTRAINTS
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  email text NOT NULL,
  nim text NOT NULL,
  full_name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'student',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_email_key UNIQUE (email),
  CONSTRAINT profiles_email_ums_check CHECK (
    lower(btrim(email)) ~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$'
    AND email = lower(btrim(email))
  ),
  CONSTRAINT profiles_nim_normalized_check CHECK (
    btrim(nim) <> '' AND nim = lower(split_part(email, '@', 1))
  ),
  CONSTRAINT profiles_full_name_length_check CHECK (char_length(full_name) <= 120),
  CONSTRAINT profiles_role_check CHECK (role IN ('student', 'admin'))
);

CREATE TABLE IF NOT EXISTS public.items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL,
  description text,
  condition text NOT NULL,
  photo_url text,
  quantity_total integer NOT NULL DEFAULT 1,
  quantity_available integer NOT NULL DEFAULT 1,
  quantity_quarantined integer NOT NULL DEFAULT 0,
  donor_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'published',
  location_label text NOT NULL DEFAULT 'Rak Utama',
  locker_slot_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT items_name_length_check CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  CONSTRAINT items_category_check CHECK (
    category IN (
      'Elektronik & Kabel',
      'Alat Tulis & Kuliah',
      'Perlengkapan Harian',
      'Lainnya'
    )
  ),
  CONSTRAINT items_description_length_check CHECK (
    description IS NULL OR char_length(description) <= 500
  ),
  CONSTRAINT items_condition_check CHECK (
    condition IN ('Baru', 'Baik / Layak Pakai', 'Cukup Baik')
  ),
  CONSTRAINT items_photo_url_http_check CHECK (
    photo_url IS NULL
    OR (
      char_length(photo_url) <= 2048
      AND photo_url ~* '^https?://[^/?#[:space:][:cntrl:]]+([/?#][^[:space:][:cntrl:]]*)?$'
    )
  ),
  CONSTRAINT items_quantity_total_check CHECK (quantity_total >= 1 AND quantity_total <= 100),
  CONSTRAINT items_quantity_available_check CHECK (quantity_available >= 0),
  CONSTRAINT items_quantity_quarantined_check CHECK (quantity_quarantined >= 0),
  CONSTRAINT items_quantity_sum_check CHECK (
    quantity_available + quantity_quarantined <= quantity_total
  ),
  CONSTRAINT items_status_check CHECK (
    status IN ('published', 'pending_review', 'archived')
  ),
  CONSTRAINT items_location_label_nonempty_check CHECK (
    char_length(btrim(location_label)) BETWEEN 1 AND 80
  )
);

CREATE TABLE IF NOT EXISTS public.loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  borrower_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  loan_code text NOT NULL,
  due_date date NOT NULL,
  notes text,
  status text NOT NULL DEFAULT 'active',
  borrowed_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  cancelled_at timestamptz,
  CONSTRAINT loans_loan_code_key UNIQUE (loan_code),
  CONSTRAINT loans_loan_code_format_check CHECK (loan_code ~ '^PJM-[0-9A-Z]{4,8}$'),
  CONSTRAINT loans_notes_length_check CHECK (notes IS NULL OR char_length(notes) <= 500),
  CONSTRAINT loans_status_check CHECK (
    status IN ('active', 'partially_returned', 'completed', 'cancelled')
  ),
  CONSTRAINT loans_due_date_bounds_check CHECK (
    due_date >= (borrowed_at AT TIME ZONE 'Asia/Jakarta')::date
    AND due_date <= (borrowed_at AT TIME ZONE 'Asia/Jakarta')::date + 3
  ),
  CONSTRAINT loans_status_timestamps_check CHECK (
    (status IN ('active', 'partially_returned') AND completed_at IS NULL AND cancelled_at IS NULL)
    OR (status = 'completed' AND completed_at IS NOT NULL AND cancelled_at IS NULL)
    OR (status = 'cancelled' AND cancelled_at IS NOT NULL AND completed_at IS NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.loan_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid NOT NULL REFERENCES public.loans (id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.items (id) ON DELETE RESTRICT,
  quantity integer NOT NULL,
  return_status text NOT NULL DEFAULT 'borrowed',
  return_condition text,
  return_notes text,
  return_photo_url text,
  returned_at timestamptz,
  CONSTRAINT loan_items_loan_item_unique UNIQUE (loan_id, item_id),
  CONSTRAINT loan_items_quantity_check CHECK (quantity BETWEEN 1 AND 3),
  CONSTRAINT loan_items_return_status_check CHECK (
    return_status IN ('borrowed', 'returned')
  ),
  CONSTRAINT loan_items_return_condition_check CHECK (
    return_condition IS NULL OR return_condition IN ('good', 'damaged')
  ),
  CONSTRAINT loan_items_return_notes_length_check CHECK (
    return_notes IS NULL OR char_length(return_notes) <= 500
  ),
  CONSTRAINT loan_items_return_photo_url_http_check CHECK (
    return_photo_url IS NULL
    OR (
      char_length(return_photo_url) <= 2048
      AND return_photo_url ~* '^https?://[^/?#[:space:][:cntrl:]]+([/?#][^[:space:][:cntrl:]]*)?$'
    )
  ),
  CONSTRAINT loan_items_returned_state_check CHECK (
    (return_status = 'borrowed' AND return_condition IS NULL AND returned_at IS NULL)
    OR (
      return_status = 'returned'
      AND return_condition IS NOT NULL
      AND returned_at IS NOT NULL
      AND (
        return_condition = 'good'
        OR (return_notes IS NOT NULL AND btrim(return_notes) <> '')
      )
    )
  )
);

CREATE TABLE IF NOT EXISTS public.reminder_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_id uuid NOT NULL REFERENCES public.loans (id) ON DELETE CASCADE,
  reminder_type text NOT NULL,
  sent_for_date date NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  provider_message_id text,
  CONSTRAINT reminder_logs_unique_key UNIQUE (loan_id, reminder_type, sent_for_date),
  CONSTRAINT reminder_logs_type_check CHECK (
    reminder_type IN ('h_minus_1', 'due_today', 'overdue')
  )
);

-- =============================================================================
-- 2. INDEXES (QUERY PATHS & FOREIGN KEYS)
-- =============================================================================

CREATE INDEX IF NOT EXISTS items_status_category_idx
  ON public.items (status, category);

CREATE INDEX IF NOT EXISTS items_donor_id_idx
  ON public.items (donor_id);

CREATE INDEX IF NOT EXISTS loans_borrower_id_status_idx
  ON public.loans (borrower_id, status);

CREATE INDEX IF NOT EXISTS loans_status_due_date_idx
  ON public.loans (status, due_date);

CREATE INDEX IF NOT EXISTS loan_items_loan_id_idx
  ON public.loan_items (loan_id);

CREATE INDEX IF NOT EXISTS loan_items_item_id_idx
  ON public.loan_items (item_id);

-- =============================================================================
-- 3. LEAST-PRIVILEGE GRANTS & ROW LEVEL SECURITY
-- =============================================================================

REVOKE ALL ON TABLE
  public.profiles,
  public.items,
  public.loans,
  public.loan_items,
  public.reminder_logs
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (full_name) ON TABLE public.profiles TO authenticated;

GRANT SELECT ON TABLE public.items TO anon, authenticated;
GRANT INSERT (
  name,
  category,
  description,
  condition,
  photo_url,
  quantity_total,
  quantity_available,
  quantity_quarantined,
  donor_id,
  status,
  location_label
) ON TABLE public.items TO authenticated;

GRANT SELECT ON TABLE public.loans TO authenticated;
GRANT SELECT ON TABLE public.loan_items TO authenticated;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_logs ENABLE ROW LEVEL SECURITY;

-- profiles: students read own row and may only update their own full_name.
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id = (select auth.uid()));

DROP POLICY IF EXISTS profiles_update_own_full_name ON public.profiles;
CREATE POLICY profiles_update_own_full_name
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (id = (select auth.uid()))
  WITH CHECK (
    id = (select auth.uid())
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = (select auth.uid()))
    AND email = (SELECT p.email FROM public.profiles p WHERE p.id = (select auth.uid()))
    AND nim = (SELECT p.nim FROM public.profiles p WHERE p.id = (select auth.uid()))
  );

-- items: published catalog is publicly readable; valid UMS students may donate.
DROP POLICY IF EXISTS items_select_published ON public.items;
DROP POLICY IF EXISTS items_select_own_donations ON public.items;
DROP POLICY IF EXISTS items_select_published_anon ON public.items;
DROP POLICY IF EXISTS items_select_authenticated ON public.items;

CREATE POLICY items_select_published_anon
  ON public.items
  FOR SELECT
  TO anon
  USING (status = 'published');

CREATE POLICY items_select_authenticated
  ON public.items
  FOR SELECT
  TO authenticated
  USING (status = 'published' OR donor_id = (select auth.uid()));

DROP POLICY IF EXISTS items_insert_donation ON public.items;
CREATE POLICY items_insert_donation
  ON public.items
  FOR INSERT
  TO authenticated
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
        AND lower(btrim(p.email)) ~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$'
    )
  );

-- loans & loan_items: borrower-only reads; all mutations go through RPCs.
DROP POLICY IF EXISTS loans_select_own ON public.loans;
CREATE POLICY loans_select_own
  ON public.loans
  FOR SELECT
  TO authenticated
  USING (borrower_id = (select auth.uid()));

DROP POLICY IF EXISTS loan_items_select_own ON public.loan_items;
CREATE POLICY loan_items_select_own
  ON public.loan_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.loans l
      WHERE l.id = loan_items.loan_id
        AND l.borrower_id = (select auth.uid())
    )
  );

-- reminder_logs: intentionally zero policies and zero grants for anon/authenticated.

-- =============================================================================
-- 4. AUTH TRIGGER (CREATE PROFILE FOR @student.ums.ac.id ONLY)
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

  IF v_email !~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$' THEN
    RETURN NEW;
  END IF;

  v_nim := lower(split_part(v_email, '@', 1));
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_ums_user();

-- =============================================================================
-- 5. ATOMIC TRANSACTIONAL RPCS
-- =============================================================================

-- Canonical p_items element: {"item_id": "<uuid>", "quantity": <integer >= 1>}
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

  IF v_auth_email IS NULL OR v_auth_email !~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$' THEN
    RAISE EXCEPTION 'UNAUTHORIZED_DOMAIN' USING ERRCODE = 'P0001';
  END IF;

  -- Lock profile first to serialize concurrent checkout attempts by the same student.
  SELECT p.email, p.full_name
    INTO v_profile_email, v_profile_full_name
  FROM public.profiles p
  WHERE p.id = v_user_id
  FOR UPDATE;

  IF NOT FOUND
     OR lower(btrim(v_profile_email)) !~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$'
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

  -- Lock requested items strictly in ascending id order to prevent deadlocks.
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

  -- Generate unambiguous PJM-XXXX loan code using 4 random bytes (256 % 32 = 0).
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

  IF v_auth_email IS NULL OR v_auth_email !~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$' THEN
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

  -- Lock associated items in ascending id order to prevent deadlocks.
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

-- Canonical p_returns element:
-- {"loan_item_id": "<uuid>", "condition": "good" | "damaged", "notes": "<text|null>", "photo_url": "<http(s)|null>"}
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

  IF v_auth_email IS NULL OR v_auth_email !~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$' THEN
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

  -- Lock target loan_items in ascending id order.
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

  -- Lock associated items in ascending id order before mutating quantities.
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

-- =============================================================================
-- 6. STORAGE BUCKET & POLICIES (item-photos)
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'item-photos',
  'item-photos',
  true,
  1048576,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS item_photos_public_select ON storage.objects;
CREATE POLICY item_photos_public_select
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'item-photos');

DROP POLICY IF EXISTS item_photos_authenticated_insert ON storage.objects;
CREATE POLICY item_photos_authenticated_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'item-photos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (select auth.uid())
        AND lower(btrim(p.email)) ~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$'
    )
  );

DROP POLICY IF EXISTS item_photos_authenticated_update ON storage.objects;
CREATE POLICY item_photos_authenticated_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'item-photos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (select auth.uid())
        AND lower(btrim(p.email)) ~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$'
    )
  )
  WITH CHECK (
    bucket_id = 'item-photos'
    AND (storage.foldername(name))[1] = (select auth.uid())::text
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (select auth.uid())
        AND lower(btrim(p.email)) ~ '^[a-z0-9._%+-]+@student\.ums\.ac\.id$'
    )
  );
