# SUSÁMÁ – Stage 02 (Revised): Database Reconciliation & Migration Plan

**Date:** 2026-12-06  
**Target Environment:** `susama_dev_db` (MariaDB 10.4.28)  
**Mode:** Analysis & Planning Only (No database or application files modified)

---

## 1. Current Database Structure (`susama_dev_db`)

`susama_dev_db` contains **12 tables** (`InnoDB`, `utf8mb4`):
`admin_users`, `categories`, `products`, `product_images`, `customers`, `orders`, `order_items`, `promotions`, `store_settings`, `social_posts`, `reviews`, `newsletter_subscribers`.

---

## 2. Schema Differences (`susama_dev_db` vs `backend/database/schema.sql` vs Code)

| Item | `susama_dev_db` | `backend/database/schema.sql` | Backend / Frontend Code | Reconciliation |
| :--- | :--- | :--- | :--- | :--- |
| `orders.bank_transfer_time` | Present (`varchar(100) NULL`) | Missing | Used in `orderController.ts`, `adminController.ts`, `Checkout.tsx`, `AdminOrders.tsx` | Keep in DB; add to `schema.sql`. |
| `products.display_on_home` | Removed (dropped) | Present in `schema.sql` | Removed from `productController.ts`, `Home.tsx`, `AdminProducts.tsx` | Remove from `schema.sql`. |
| `admin_users` | Present | Present | Also created dynamically in `backend/src/index.ts` (`ensureDefaultAdmin`) | Keep in DB; `ensureDefaultAdmin` is idempotent. |

---

## 3. Foreign Key & Historical Record Preservation Policy

To preserve financial, inventory, and administrative audit trails:
- **`inventory_movements`**: Uses `ON DELETE RESTRICT` for `product_id`, `order_id`, and `performed_by`. Historical inventory records must never disappear if a product is archived (`is_active = FALSE`) or an order is reviewed later.
- **`order_status_history`**: Uses `ON DELETE RESTRICT` for `order_id` and `changed_by`. Administrative status history is immutable.
- **`payment_proofs`**: Uses `ON DELETE RESTRICT` for `order_id` and `verified_by` so verification history is preserved across resubmissions.

---

## 4. Transactional Inventory Workflow

### A. Order Confirmation (`pending` → `confirmed`)
1. Begin DB transaction (`connection.beginTransaction()`).
2. Lock order row: `SELECT * FROM orders WHERE id = ? FOR UPDATE`.
3. Verify `order_status === 'pending'` (eligible for confirmation).
4. Verify `stock_deducted === 0`.
5. Query `order_items` and aggregate `SUM(quantity)` by `product_id` (handles duplicate product rows in an order).
6. Lock relevant product rows in deterministic order: `SELECT id, stock_quantity FROM products WHERE id IN (...) ORDER BY id FOR UPDATE`.
7. Verify `stock_quantity >= aggregated_qty` for every product. If any fails, `ROLLBACK` and return `409 Conflict`.
8. Deduct stock atomically: `UPDATE products SET stock_quantity = stock_quantity - ?, is_in_stock = CASE WHEN (stock_quantity - ?) > 0 THEN 1 ELSE 0 END WHERE id = ?`.
9. Insert into `inventory_movements` (`movement_type = 'order_confirm'`, negative `quantity_delta`, `previous_stock`, `new_stock`, `performed_by = adminId`).
10. Update `orders`: `SET order_status = 'confirmed', stock_deducted = 1, confirmed_at = NOW(), updated_at = NOW()`.
11. Insert into `order_status_history` and `COMMIT`.

### B. Cancellation & Inventory Restoration
- **Cancelled before confirmation (`stock_deducted = 0`)**: Update `order_status = 'cancelled'`, `cancelled_at = NOW()`. Do **not** touch stock.
- **Cancelled after confirmation, before dispatch (`stock_deducted = 1` AND `stock_restored = 0` AND `order_status IN ('confirmed', 'processing')`)**:
  - Lock order & products (`FOR UPDATE`), restore `stock_quantity + qty`, set `is_in_stock = 1`, insert `inventory_movements` (`movement_type = 'order_cancel_restock'`, positive `quantity_delta`), set `stock_restored = 1`, `order_status = 'cancelled'`, `cancelled_at = NOW()`, log `order_status_history`, and `COMMIT`.
- **Already `shipped` or `delivered`**: Do **not** automatically restore stock. Returned goods must be physically inspected before manual restocking.

---

## 5. Proposed Migration Sequence (MariaDB 10.4.28 Safe)

1. **`001_add_order_stock_tracking_columns.sql`**
```sql
ALTER TABLE orders
  ADD COLUMN stock_deducted TINYINT(1) NOT NULL DEFAULT 0 AFTER order_status,
  ADD COLUMN stock_restored TINYINT(1) NOT NULL DEFAULT 0 AFTER stock_deducted,
  ADD COLUMN confirmed_at DATETIME NULL AFTER updated_at,
  ADD COLUMN cancelled_at DATETIME NULL AFTER confirmed_at;
```
- **Validation:** `SHOW COLUMNS FROM orders WHERE Field IN ('stock_deducted', 'stock_restored', 'confirmed_at', 'cancelled_at');`
- **Rollback:** `ALTER TABLE orders DROP COLUMN cancelled_at, DROP COLUMN confirmed_at, DROP COLUMN stock_restored, DROP COLUMN stock_deducted;`

2. **`002_create_inventory_movements.sql`**
```sql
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
```
- **Duplicate Safeguard:** `uq_inv_order_product_type (order_id, product_id, movement_type)` prevents duplicate `order_confirm` or `order_cancel_restock` movements for the same order+product, while allowing multiple `admin_adjustment` rows (since `order_id` is `NULL`).
- **Validation:** `SHOW CREATE TABLE inventory_movements;`
- **Rollback:** `DROP TABLE IF EXISTS inventory_movements;`

3. **`003_create_order_status_history.sql`**
```sql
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
```
- **Validation:** `SHOW CREATE TABLE order_status_history;`
- **Rollback:** `DROP TABLE IF EXISTS order_status_history;`

4. **`004_create_payment_proofs.sql`**
```sql
CREATE TABLE IF NOT EXISTS payment_proofs (
  id VARCHAR(36) PRIMARY KEY,
  order_id VARCHAR(36) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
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
```
- **Security & Storage:** Files are stored outside MariaDB (e.g. `backend/uploads/payment-proofs/`), not publicly exposed via `express.static`, and served only through an admin-authenticated endpoint (`verifyAdminToken`). Multiple rows per `order_id` support resubmissions without losing prior verification history.
- **Validation:** `SHOW CREATE TABLE payment_proofs;`
- **Rollback:** `DROP TABLE IF EXISTS payment_proofs;`

5. **Deferred:** `shipments` table (deferred; existing `order_status` values remain compatible).

---

## 6. Historical Order Reconciliation Report (`susama_dev_db`)

Inspected all existing rows in `susama_dev_db.orders` prior to migration `001`:

| Order Number | `order_status` | `payment_status` | `payment_method` | `total_amount` | Stock Action Needed |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `SUS-2688717` | `cancelled` | `pending_verification` | `bank_transfer` | `7920.00` | None (cancelled before confirmation) |
| `SUS-2639794` | `pending` | `unpaid` | `cod` | `2940.00` | None (awaiting admin confirmation) |
| `SUS-2688513` | `cancelled` | `unpaid` | `cod` | `2940.00` | None (cancelled before confirmation) |

- **Result:** 0 confirmed, processing, shipped, or delivered historical orders exist in `susama_dev_db`. No ambiguous historical orders require manual stock adjustment.

---

## 7. Payment Proof Security & Payment Workflow Requirements

- **File Validation:** Validate both MIME/extension and magic-byte file signature (JPEG, PNG, WebP, PDF) with a configurable max size limit.
- **Storage & Access:** Generate random server-side filenames, store outside public `express.static` directories, protect against path traversal, and serve only via admin-authenticated (`verifyAdminToken`) endpoints with order/proof authorization checks.
- **Independent Payment Workflow:** Approving/rejecting a bank transfer or recording COD collection updates `payment_status` independently and must **never** automatically advance `order_status` to `shipped` or `delivered`.

---

## 8. Migration Package & Implementation Dependencies

- **Migration Files:** `backend/database/migrations/001_add_order_stock_tracking_columns.sql` through `004_create_payment_proofs.sql`
- **Rollback Scripts:** `backend/database/migrations/rollback/001_rollback.sql` through `004_rollback.sql`
- **Execution Guide, Backup & Checklist:** `backend/database/migrations/README.md`

1. Await explicit authorization to execute Migrations `001`–`004` on `susama_dev_db`.
2. Update `backend/src/controllers/adminController.ts` (`updateOrderStatus`) with transactional inventory deduction, restoration, and history logging.
3. Add `payment_proofs` upload & admin-only retrieval endpoints.
4. Sync `backend/database/schema.sql`.
