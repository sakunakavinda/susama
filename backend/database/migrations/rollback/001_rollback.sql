-- Rollback 001: Remove order stock tracking columns
ALTER TABLE orders
  DROP COLUMN cancelled_at,
  DROP COLUMN confirmed_at,
  DROP COLUMN stock_restored,
  DROP COLUMN stock_deducted;
