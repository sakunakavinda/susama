-- Migration 001: Add order stock tracking & lifecycle timestamp columns
-- Target: MariaDB 10.4.28 (susama_dev_db)
-- Note: Existing rows default to stock_deducted = 0, stock_restored = 0.
-- Do NOT automatically deduct or restore stock for historical orders.

ALTER TABLE orders
  ADD COLUMN stock_deducted TINYINT(1) NOT NULL DEFAULT 0 AFTER order_status,
  ADD COLUMN stock_restored TINYINT(1) NOT NULL DEFAULT 0 AFTER stock_deducted,
  ADD COLUMN confirmed_at DATETIME NULL AFTER updated_at,
  ADD COLUMN cancelled_at DATETIME NULL AFTER confirmed_at;
