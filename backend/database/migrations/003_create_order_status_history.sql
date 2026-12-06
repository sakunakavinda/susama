-- Migration 003: Create order_status_history audit table
-- Target: MariaDB 10.4.28 (susama_dev_db)
-- Safeguards: ON DELETE RESTRICT preserves all historical status transitions.

CREATE TABLE IF NOT EXISTS order_status_history (
  id VARCHAR(36) PRIMARY KEY,
  order_id VARCHAR(36) NOT NULL,
  previous_order_status VARCHAR(50) NULL,
  new_order_status VARCHAR(50) NOT NULL,
  previous_payment_status VARCHAR(50) NULL,
  new_payment_status VARCHAR(50) NULL,
  changed_by VARCHAR(36) NULL,
  note TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_osh_order (order_id),
  CONSTRAINT fk_osh_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT,
  CONSTRAINT fk_osh_admin FOREIGN KEY (changed_by) REFERENCES admin_users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
