-- Composite indexes matching catalog, account history, and donation history query sort orders.
-- Safe and idempotent; improves scalability as catalog and loan history grow.

CREATE INDEX IF NOT EXISTS items_published_created_at_idx
  ON public.items (created_at DESC)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS items_donor_created_at_idx
  ON public.items (donor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS loans_borrower_status_borrowed_at_idx
  ON public.loans (borrower_id, status, borrowed_at DESC);
