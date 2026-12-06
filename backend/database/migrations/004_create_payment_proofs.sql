-- Migration 004: Create payment_proofs table for bank transfer slips
-- Target: MariaDB 10.4.28 (susama_dev_db)
-- Security: Stores only server-generated file_path reference (outside public static dirs).
--           Supports multiple submissions / resubmissions without losing prior history.

CREATE TABLE IF NOT EXISTS payment_proofs (
  id VARCHAR(36) PRIMARY KEY,
  order_id VARCHAR(36) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size INT UNSIGNED NOT NULL,
  uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  verification_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  verified_by VARCHAR(36) NULL,
  verified_at DATETIME NULL,
  rejection_reason VARCHAR(500) NULL,
  INDEX idx_pp_order (order_id),
  INDEX idx_pp_status (verification_status),
  CONSTRAINT fk_pp_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT,
  CONSTRAINT fk_pp_admin FOREIGN KEY (verified_by) REFERENCES admin_users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
