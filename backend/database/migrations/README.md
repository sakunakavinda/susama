# SUSÁMÁ Database Migration Package (`susama_dev_db`)

> **IMPORTANT:** Do NOT execute these migrations without explicit authorization. Never run against `susama_db` or production.

## 1. Pre-Migration Backup & Verification
```bash
set -e
BACKUP_FILE="susama_dev_db_pre_migration_$(date +%Y%m%d_%H%M%S).sql"
/Applications/XAMPP/xamppfiles/bin/mysqldump -u root susama_dev_db > "$BACKUP_FILE"
# Stop execution if backup failed or is empty
[ -s "$BACKUP_FILE" ] || { echo "❌ Backup failed or is empty. Aborting."; exit 1; }
ls -lh "$BACKUP_FILE" && tail -n 5 "$BACKUP_FILE"
```

## 2. Pre-Migration Validation & Foreign-Key Compatibility Checks
```sql
-- 1. Ensure target database is susama_dev_db
SELECT DATABASE();

-- 2. Verify existing orders and confirm no ambiguous confirmed/dispatched historical orders
SELECT order_status, payment_status, COUNT(*) AS cnt
FROM orders
GROUP BY order_status, payment_status;

-- 3. Foreign-key compatibility checks (must be InnoDB, varchar(36), utf8mb4_general_ci)
SELECT TABLE_NAME, ENGINE, TABLE_COLLATION
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'susama_dev_db'
  AND TABLE_NAME IN ('orders', 'products', 'admin_users');

SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, CHARACTER_SET_NAME, COLLATION_NAME
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'susama_dev_db'
  AND TABLE_NAME IN ('orders', 'products', 'admin_users')
  AND COLUMN_NAME = 'id';

-- 4. Check that migration 001 columns do not already exist
SELECT COLUMN_NAME
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'susama_dev_db'
  AND TABLE_NAME = 'orders'
  AND COLUMN_NAME IN ('stock_deducted', 'stock_restored', 'confirmed_at', 'cancelled_at');

-- 5. Check that migration 002-004 tables do not already exist
SELECT TABLE_NAME
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'susama_dev_db'
  AND TABLE_NAME IN ('inventory_movements', 'order_status_history', 'payment_proofs');
```

## 3. Business Rules Enforced by This Design

### Order History
- New orders must receive an initial `pending` history record in `order_status_history` (`previous_order_status = NULL`, `new_order_status = 'pending'`).
- Every important order or payment status transition must be recorded.

### Inventory
- Stock is deducted only when an administrator confirms an order.
- Stock deduction must happen inside a database transaction (`SELECT ... FOR UPDATE`).
- Duplicate order items must be aggregated by `product_id` before checking stock.
- Inventory movements must record `previous_stock` and `new_stock` values.
- Manual adjustments (`admin_adjustment`) must use `order_id = NULL`.
- Stock restoration must require the original `order_confirm` movement records and must be idempotent (`stock_deducted = 1 AND stock_restored = 0`).
- Cancelled orders must not be automatically restocked after dispatch (`shipped` or `delivered`).

### Payment Proofs
- Multiple proof submissions must be supported without losing prior history.
- Store uploaded files outside public static directories.
- Use server-generated, unpredictable filenames or storage keys (`file_path`).
- Never trust user-supplied file paths or filenames.
- Validate file extension, actual MIME/content signature, and file size on the server.
- Admin-only proof retrieval must require authentication and authorization.

### Payment and Fulfillment
- Payment status and order fulfillment status must remain separate.
- Do not automatically mark an order paid merely because it is confirmed.

## 4. Migration Execution Instructions (Order Matters)
```bash
/Applications/XAMPP/xamppfiles/bin/mysql -u root susama_dev_db < backend/database/migrations/001_add_order_stock_tracking_columns.sql
/Applications/XAMPP/xamppfiles/bin/mysql -u root susama_dev_db < backend/database/migrations/002_create_inventory_movements.sql
/Applications/XAMPP/xamppfiles/bin/mysql -u root susama_dev_db < backend/database/migrations/003_create_order_status_history.sql
/Applications/XAMPP/xamppfiles/bin/mysql -u root susama_dev_db < backend/database/migrations/004_create_payment_proofs.sql
```

## 5. Post-Migration Validation Queries
```sql
SHOW COLUMNS FROM orders WHERE Field IN ('stock_deducted', 'stock_restored', 'confirmed_at', 'cancelled_at');
SHOW CREATE TABLE inventory_movements;
SHOW CREATE TABLE order_status_history;
SHOW CREATE TABLE payment_proofs;
SELECT COUNT(*) AS total_orders FROM orders;
```

## 6. Rollback Instructions (Reverse Order)
> **WARNING:** Do NOT use rollback scripts after audit or payment data has been written. Executing `002_rollback.sql`, `003_rollback.sql`, or `004_rollback.sql` will **permanently destroy** all `inventory_movements`, `order_status_history`, and `payment_proofs` records.

```bash
/Applications/XAMPP/xamppfiles/bin/mysql -u root susama_dev_db < backend/database/migrations/rollback/004_rollback.sql
/Applications/XAMPP/xamppfiles/bin/mysql -u root susama_dev_db < backend/database/migrations/rollback/003_rollback.sql
/Applications/XAMPP/xamppfiles/bin/mysql -u root susama_dev_db < backend/database/migrations/rollback/002_rollback.sql
/Applications/XAMPP/xamppfiles/bin/mysql -u root susama_dev_db < backend/database/migrations/rollback/001_rollback.sql
```
