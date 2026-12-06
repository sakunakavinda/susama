-- Migration 002: Create inventory_movements audit ledger
-- Target: MariaDB 10.4.28 (susama_dev_db)
-- Safeguards:
--   - ON DELETE RESTRICT preserves all historical inventory records.
--   - uq_inv_order_product_type prevents duplicate order_confirm / order_cancel_restock
--     while allowing multiple admin_adjustment rows (order_id IS NULL).

CREATE TABLE IF NOT EXISTS inventory_movements (
  id VARCHAR(36) PRIMARY KEY,
  product_id VARCHAR(36) NOT NULL,
  order_id VARCHAR(36) NULL,
  movement_type ENUM('order_confirm', 'order_cancel_restock', 'admin_adjustment') NOT NULL,
  quantity_delta INT NOT NULL,
  previous_stock INT NOT NULL,
  new_stock INT NOT NULL,
  note VARCHAR(255) NULL,
  performed_by VARCHAR(36) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_inv_order_product_type (order_id, product_id, movement_type),
  INDEX idx_inv_product (product_id),
  INDEX idx_inv_order (order_id),
  CONSTRAINT fk_inv_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT,
  CONSTRAINT fk_inv_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT,
  CONSTRAINT fk_inv_admin FOREIGN KEY (performed_by) REFERENCES admin_users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
