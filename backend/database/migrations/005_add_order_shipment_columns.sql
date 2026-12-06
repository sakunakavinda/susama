-- Migration 005: Add structured shipment columns to orders
-- Target database: susama_dev_db

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS courier_name VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS tracking_number VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS shipped_at DATETIME NULL,
  ADD COLUMN IF NOT EXISTS delivered_at DATETIME NULL,
  ADD COLUMN IF NOT EXISTS delivery_notes VARCHAR(500) NULL;
