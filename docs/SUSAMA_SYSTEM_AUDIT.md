# SUSÁMÁ Project – Complete Codebase & Database Audit

**Date:** 2026-12-06  
**Branch:** `deploy-v1`  
**Database Audited:** `susama_dev_db` (MariaDB / MySQL-compatible)  
**Scope:** Read-only architectural, functional, security, and schema audit. No existing files or database objects were modified.

---

## 1. Current Architecture & Directory Structure

The repository is a monorepo with a root `package.json` running `concurrently` for `frontend/` and `backend/`:

- **Frontend (`frontend/`)**: React 19, TypeScript, Vite, Tailwind CSS, Zustand (`useAuthStore`, `useAdminStore`, `useCartStore`, `useWishlistStore`), React Router, Axios / `fetch`.
- **Backend (`backend/`)**: Node.js, Express 5, TypeScript (`tsc && nodemon dist/index.js`), `mysql2/promise` connection pool (`backend/src/config/db.ts`), JWT (`jsonwebtoken`), `bcryptjs`, `multer`.
- **Database**: MariaDB (`susama_dev_db` configured in `backend/.env`), 12 tables.

### Key Directories
- `frontend/src/pages/` — Storefront pages (`Home.tsx`, `Products.tsx`, `About.tsx`, `Wishlist.tsx`, `Profile.tsx`, `Checkout.tsx`, `OrderSuccess.tsx`, `AdminSettings.tsx`)
- `frontend/src/pages/admin/` — Admin portal (`AdminLogin.tsx`, `AdminDashboard.tsx`, `AdminOrders.tsx`, `AdminProducts.tsx`, `AdminCategories.tsx`, `AdminReviews.tsx`, `AdminNewsletter.tsx`, `AdminSettings.tsx`)
- `frontend/src/components/` — Shared UI (`Navbar.tsx`, `Footer.tsx`, `AuthModal.tsx`, `CartDrawer.tsx`, `ProductDetailModal.tsx`, `admin/AdminLayout.tsx`)
- `frontend/src/store/` — Zustand state stores (`useAuthStore.ts`, `useAdminStore.ts`, `useCartStore.ts`, `useWishlistStore.ts`)
- `backend/src/routes/` — Express routers (`customerAuthRoutes.ts`, `orderRoutes.ts`, `categoryRoutes.ts`, `productRoutes.ts`, `reviewRoutes.ts`, `newsletterRoutes.ts`, `adminRoutes.ts`)
- `backend/src/controllers/` — Route handlers (`customerAuthController.ts`, `orderController.ts`, `categoryController.ts`, `productController.ts`, `reviewController.ts`, `newsletterController.ts`, `adminController.ts`)
- `backend/src/middleware/` — `authMiddleware.ts` (`verifyCustomerToken`, `verifyAdminToken`, `optionalCustomerToken`)
- `backend/src/services/` — `socialScraper.ts`
- `backend/database/schema.sql` — Reference SQL schema

---

## 2. Frontend Routes & Admin Pages

Defined in `frontend/src/App.tsx`:

### Customer Storefront (`CustomerLayout`)
| Route | Component | Purpose |
| :--- | :--- | :--- |
| `/` | `Home.tsx` | Landing page, hero, Most-Loved Formulations (`is_featured`), catalog grid, overall reviews |
| `/products` | `Products.tsx` | Product catalog with category/search filtering |
| `/wishlist` | `Wishlist.tsx` | Saved favourites |
| `/profile` | `Profile.tsx` | Customer profile, addresses, past orders, and Order Tracking Timeline modal |
| `/checkout` | `Checkout.tsx` | Shipping details, COD / Bank Transfer (`bank_transfer_ref`, `bank_transfer_time`), order confirmation |
| `/order-success/:orderNumber` | `OrderSuccess.tsx` | Order receipt |
| `/about` | `About.tsx` | Our Story page |

### Admin Portal (`/admin/*`)
| Route | Component | Purpose |
| :--- | :--- | :--- |
| `/admin/login` | `AdminLogin.tsx` | Admin authentication |
| `/admin` & `/admin/dashboard` | `AdminDashboard.tsx` | Executive KPIs & recent orders |
| `/admin/orders` | `AdminOrders.tsx` | Order list, filtering, inspection modal, status & payment updates |
| `/admin/products` | `AdminProducts.tsx` | Product CRUD, stock, badges, images |
| `/admin/categories` | `AdminCategories.tsx` | Category CRUD |
| `/admin/reviews` | `AdminReviews.tsx` | Review moderation |
| `/admin/settings` | `AdminSettings.tsx` | Store & bank settings |
| `/admin/newsletter` | `AdminNewsletter.tsx` | VIP newsletter subscribers |

---

## 3. Backend Routes, Controllers & Services

Mounted in `backend/src/index.ts`:
- `GET /api/health` — Health check
- `/api/auth` (`customerAuthRoutes.ts` → `customerAuthController.ts`) — Customer register, login, profile
- `/api/orders` (`orderRoutes.ts` → `orderController.ts`) — `POST /` (create order), `GET /my-orders`, `GET /:orderNumber`
- `/api/categories` (`categoryRoutes.ts` → `categoryController.ts`) — Category CRUD
- `/api/products` (`productRoutes.ts` → `productController.ts`) — Product listing, detail, CRUD
- `/api/reviews` (`reviewRoutes.ts` → `reviewController.ts`) — Product & overall reviews
- `/api/newsletter` (`newsletterRoutes.ts` → `newsletterController.ts`) — Newsletter subscriptions
- `/api/admin` (`adminRoutes.ts` → `adminController.ts`) — Dashboard KPIs, admin orders, status updates, product/category/customer/settings management
- `POST /api/upload` (inline in `backend/src/index.ts`) — Multer file uploads to `backend/uploads/`
- `socialScraper.ts` — Social post scraping service

---

## 4. Database Connection & Query Architecture

- **Connection Pool (`backend/src/config/db.ts`)**: Uses `mysql2/promise` `mysql.createPool` with `connectionLimit: 10`, `waitForConnections: true`, `queueLimit: 0`. Reads `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` from `.env`.
- **Query Style**: Direct SQL queries via `pool.query(...)` and `pool.execute(...)` inside controllers. `createOrder` (`orderController.ts`) uses `pool.getConnection()` with `beginTransaction()` / `commit()` / `rollback()`.
- **No ORM / No Query Builder**: All SQL is raw parameterized SQL.

---

## 5. Database Schema Overview (`susama_dev_db`)

### Tables (12)
1. `admin_users` (`id` PK, `email` UNI, `password`, `name`, `role`, `last_login`, `created_at`, `updated_at`)
2. `categories` (`id` PK, `name`, `slug` UNI, `description`, `image_url`, `is_active`, `sort_order`, `created_at`, `updated_at`)
3. `products` (`id` PK, `category_id` FK → `categories.id`, `name`, `slug` UNI, `sku` UNI, `short_description`, `full_description`, `ingredients`, `how_to_use`, `base_price`, `sale_price`, `stock_quantity`, `is_in_stock`, `is_featured`, `is_new_arrival`, `tag`, `rating`, `reviews`, `is_active`, `created_at`, `updated_at`)
4. `product_images` (`id` PK, `product_id` FK → `products.id`, `image_url`, `is_primary`, `sort_order`, `created_at`)
5. `customers` (`id` PK, `name`, `email` UNI `idx_customer_email`, `password_hash`, `phone`, `address_line1`, `address_line2`, `city`, `district`, `postal_code`, `is_active`, `created_at`, `updated_at`)
6. `orders` (`id` PK, `customer_id` FK → `customers.id`, `order_number` UNI, `subtotal`, `discount_amount`, `shipping_fee`, `total_amount`, `order_status`, `payment_status`, `payment_method`, `bank_transfer_ref`, `bank_transfer_time`, `customer_notes`, `admin_notes`, `created_at`, `updated_at`)
7. `order_items` (`id` PK, `order_id` FK → `orders.id`, `product_id` FK → `products.id`, `product_name`, `unit_price`, `quantity`, `line_total`)
8. `promotions` (`id` PK, `code` UNI, `discount_type`, `discount_value`, `min_order_amount`, `is_active`, `starts_at`, `ends_at`, `created_at`)
9. `store_settings` (`id` PK, `setting_key` UNI, `setting_value`)
10. `social_posts` (`id` PK, `platform`, `author`, `handle`, `verified`, `avatar_url`, `image_url`, `post_url`, `caption`, `likes_count`, `comments_count`, `product_name`, `product_price`, `product_id`, `sort_order`, `is_active`, `created_at`, `updated_at`)
11. `reviews` (`id` PK, `product_id` FK → `products.id`, `review_type`, `customer_name`, `rating`, `title`, `comment`, `is_verified_purchase`, `is_approved`, `helpful_count`, `created_at`, `updated_at`)
12. `newsletter_subscribers` (`id` PK, `email` UNI, `is_active`, `created_at`)

### Database Inconsistencies (`susama_dev_db` vs `backend/database/schema.sql`)
- `products.display_on_home` was removed from `susama_dev_db` and `productController.ts`, but `backend/database/schema.sql` may still reference it if not updated.
- `orders.bank_transfer_time` (`VARCHAR(100) NULL`) exists in `susama_dev_db` (added via `ALTER TABLE`) and `orderController.ts`, but is not in `backend/database/schema.sql`.
- `admin_users` is created dynamically in `backend/src/index.ts` (`ensureDefaultAdmin`) as well as in `schema.sql`.

---

## 6. Order, Payment & Inventory Lifecycles

### Order Lifecycle
1. **Customer Checkout (`frontend/src/pages/Checkout.tsx` → `POST /api/orders`)**:
   - Customer confirms order via `window.confirm`.
   - `createOrder` (`backend/src/controllers/orderController.ts`) inserts into `orders` with `order_status = 'pending'`.
2. **Admin Acceptance & Fulfillment (`frontend/src/pages/admin/AdminOrders.tsx` → `PUT /api/admin/orders/:id`)**:
   - Admin updates `order_status` through: `pending` → `confirmed` → `processing` → `shipped` → `delivered` (or `cancelled`).
3. **Customer Tracking (`frontend/src/pages/Profile.tsx`)**:
   - Customer clicks **Track Order** to view the 5-step checkpoint timeline.

### Payment Lifecycle
- **COD (`payment_method = 'cod'`)**: Initialized with `payment_status = 'unpaid'`. Admin manually updates `payment_status` (e.g. `paid`) upon delivery/settlement.
- **Bank Transfer (`payment_method = 'bank_transfer'`)**: Initialized with `payment_status = 'pending_verification'`, storing `bank_transfer_ref` and `bank_transfer_time`. Admin manually verifies the slip in `AdminOrders.tsx` and updates `payment_status`.

### Inventory Lifecycle (Verified Finding — Gap!)
- **Current State**: Neither `createOrder` (`backend/src/controllers/orderController.ts`) nor `updateOrderStatus` (`backend/src/controllers/adminController.ts`) deducts `products.stock_quantity` or updates `products.is_in_stock`.
- **Business Rule Violation**: Rule #4 states *"Inventory must be deducted when an administrator confirms an order, not when the customer initially places it."* Currently, inventory is **never** automatically deducted.

---

## 7. Dashboard KPI Calculations (`backend/src/controllers/adminController.ts`)

`getDashboardStats` computes:
- `total_revenue`: `SUM(total_amount)` from `orders` where `order_status != 'cancelled'`
- `total_orders`: `COUNT(*)` from `orders`
- `pending_orders`: `COUNT(*)` where `order_status IN ('pending', 'confirmed') OR payment_status = 'pending_verification'`
- `pending_bank_transfers`: `COUNT(*)` where `payment_method = 'bank_transfer' AND payment_status = 'pending_verification'`
- `total_products`: `COUNT(*)` from `products` where `is_active = TRUE`
- `low_stock_count`: `COUNT(*)` from `products` where `stock_quantity <= 5 AND is_active = TRUE`
- `total_customers`: `COUNT(*)` from `customers`
- `total_subscribers`: `COUNT(*)` from `newsletter_subscribers` where `is_active = TRUE`

---

## 8. Authentication & Admin Authorization (`backend/src/middleware/authMiddleware.ts`)

- **Customer Auth**: `verifyCustomerToken` verifies Bearer JWT and sets `req.customer`. `optionalCustomerToken` attaches `req.customer` if valid, otherwise continues as guest.
- **Admin Auth**: `verifyAdminToken` verifies Bearer JWT and checks `decoded.role === 'admin'`, returning `403` if a customer token is used.

---

## 9. Existing Implementation & Security Issues (Verified Findings vs Recommendations)

1. **[CRITICAL - Business Logic] Missing Inventory Deduction on Order Confirmation** (`backend/src/controllers/adminController.ts` → `updateOrderStatus`):
   - *Verified*: `updateOrderStatus` only updates `order_status`, `payment_status`, and `admin_notes`. It does not deduct `products.stock_quantity` when transitioning to `confirmed`, nor restore stock if cancelled after confirmation.
   - *Recommendation*: Wrap `updateOrderStatus` in a DB transaction; when transitioning from `pending` → `confirmed`, deduct `order_items.quantity` from `products.stock_quantity` (and set `is_in_stock = FALSE` if `stock_quantity <= 0`).
2. **[HIGH - Security/Integrity] Client-Supplied Prices in `createOrder`** (`backend/src/controllers/orderController.ts` lines 120-132):
   - *Verified*: `createOrder` trusts `item.price` from `req.body.items` instead of looking up `base_price` / `sale_price` from the `products` table.
   - *Recommendation*: Fetch authoritative product prices from `products` inside `createOrder`.
3. **[MEDIUM - Validation] Bank Transfer Fields Not Validated Server-Side** (`backend/src/controllers/orderController.ts`):
   - *Verified*: `createOrder` does not enforce `bank_transfer_ref` and `bank_transfer_time` on the backend when `payment_method === 'bank_transfer'`.
   - *Recommendation*: Add server-side validation for both fields when `payment_method === 'bank_transfer'`.
4. **[LOW - Schema Sync] `backend/database/schema.sql` Out of Sync**:
   - *Verified*: `orders.bank_transfer_time` is in `susama_dev_db` but not in `schema.sql`.

---

## 10. Files Requiring Modification (For Next Phase)

- `backend/src/controllers/adminController.ts` — Add transactional inventory deduction on `pending` → `confirmed` (and restoration on cancellation if previously confirmed).
- `backend/src/controllers/orderController.ts` — Lookup authoritative product prices from DB; validate `bank_transfer_ref` & `bank_transfer_time` server-side.
- `backend/database/schema.sql` — Sync `orders.bank_transfer_time` and remove `products.display_on_home`.

---

## 11. Prioritized Implementation Plan (Awaiting Approval)

1. **P0 — Transactional Inventory Deduction on Admin Confirmation** (`adminController.ts`): Deduct `stock_quantity` when admin confirms an order (`pending` → `confirmed`), with stock availability check and `is_in_stock` sync.
2. **P1 — Server-Side Price & Bank Transfer Validation** (`orderController.ts`): Compute line totals from DB product prices and enforce `bank_transfer_ref` + `bank_transfer_time` for bank transfers.
3. **P2 — Sync `backend/database/schema.sql`**: Update reference schema to match `susama_dev_db`.
