"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAdminSubscribers = exports.changeAdminPassword = exports.getAdminProfile = exports.deleteReview = exports.updateReviewApproval = exports.getAdminReviews = exports.getAdminProducts = exports.updateOrderStatus = exports.getAdminOrderHistory = exports.getAdminOrderById = exports.getAdminOrders = exports.getDashboardStats = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const crypto_1 = __importDefault(require("crypto"));
const db_1 = require("../config/db");
// 1. Executive Dashboard KPIs & Analytics
const getDashboardStats = async (req, res) => {
    try {
        // Total Collected Revenue (only paid, non-cancelled orders; excludes unpaid, pending_verification, failed, refunded)
        const [revRows] = await db_1.pool.query(`SELECT COALESCE(SUM(total_amount), 0) AS total_revenue 
       FROM orders 
       WHERE order_status != 'cancelled' AND payment_status = 'paid'`);
        // Total Orders count
        const [orderCountRows] = await db_1.pool.query(`SELECT COUNT(*) AS total_orders FROM orders`);
        // Pending Orders count (needing review/dispatch or bank slip verification)
        const [pendingRows] = await db_1.pool.query(`SELECT COUNT(*) AS pending_orders 
       FROM orders 
       WHERE order_status IN ('pending', 'confirmed') OR payment_status = 'pending_verification'`);
        // Pending Bank Transfers awaiting slip verification
        const [pendingBankRows] = await db_1.pool.query(`SELECT COUNT(*) AS pending_bank_transfers 
       FROM orders 
       WHERE payment_method = 'bank_transfer' AND payment_status = 'pending_verification'`);
        // Total Active Products
        const [prodRows] = await db_1.pool.query(`SELECT COUNT(*) AS total_products FROM products WHERE is_active = TRUE`);
        // Low stock items (stock <= 5)
        const [lowStockRows] = await db_1.pool.query(`SELECT COUNT(*) AS low_stock_count FROM products WHERE stock_quantity <= 5 AND is_active = TRUE`);
        // Total Registered Customers
        const [custRows] = await db_1.pool.query(`SELECT COUNT(*) AS total_customers FROM customers`);
        // Total Newsletter Subscribers
        const [subRows] = await db_1.pool.query(`SELECT COUNT(*) AS total_subscribers FROM newsletter_subscribers WHERE is_active = TRUE`);
        // Recent 6 Orders
        const [recentOrders] = await db_1.pool.query(`SELECT o.id, o.order_number, o.total_amount, o.order_status, o.payment_status, 
              o.payment_method, o.bank_transfer_ref, o.bank_transfer_time, o.created_at,
              c.name AS customer_name, c.email AS customer_email, c.phone AS customer_phone
       FROM orders o
       JOIN customers c ON o.customer_id = c.id
       ORDER BY o.created_at DESC
       LIMIT 6`);
        return res.json({
            success: true,
            data: {
                total_revenue: Number(revRows[0]?.total_revenue || 0),
                total_orders: Number(orderCountRows[0]?.total_orders || 0),
                pending_orders: Number(pendingRows[0]?.pending_orders || 0),
                pending_bank_transfers: Number(pendingBankRows[0]?.pending_bank_transfers || 0),
                total_products: Number(prodRows[0]?.total_products || 0),
                low_stock_count: Number(lowStockRows[0]?.low_stock_count || 0),
                total_customers: Number(custRows[0]?.total_customers || 0),
                total_subscribers: Number(subRows[0]?.total_subscribers || 0),
                recent_orders: recentOrders
            }
        });
    }
    catch (error) {
        console.error('Error fetching admin dashboard stats:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch dashboard statistics' });
    }
};
exports.getDashboardStats = getDashboardStats;
// 2. Orders Management - List with Filtering, Search & Pagination
const getAdminOrders = async (req, res) => {
    try {
        const { status, payment_status, payment_method, search, limit = '50', offset = '0' } = req.query;
        const parsedLimit = Number(limit);
        const parsedOffset = Number(offset);
        if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100 || !Number.isInteger(parsedOffset) || parsedOffset < 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid pagination parameters. limit must be 1-100 and offset must be >= 0.'
            });
        }
        let whereClause = 'WHERE 1=1';
        const params = [];
        if (status && status !== 'all') {
            whereClause += ` AND o.order_status = ?`;
            params.push(status);
        }
        if (payment_status && payment_status !== 'all') {
            whereClause += ` AND o.payment_status = ?`;
            params.push(payment_status);
        }
        if (payment_method && payment_method !== 'all') {
            whereClause += ` AND o.payment_method = ?`;
            params.push(payment_method);
        }
        if (search && typeof search === 'string' && search.trim() !== '') {
            whereClause += ` AND (o.order_number LIKE ? OR c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ? OR o.bank_transfer_ref LIKE ?)`;
            const term = `%${search.trim()}%`;
            params.push(term, term, term, term, term);
        }
        // Count total matching
        const countQuery = `
      SELECT COUNT(*) AS total 
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      ${whereClause}
    `;
        const [countRows] = await db_1.pool.query(countQuery, params);
        const total = countRows[0]?.total || 0;
        // Fetch orders
        const query = `
      SELECT o.*, 
             c.name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
             c.address_line1, c.address_line2, c.city, c.district, c.postal_code
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      ${whereClause}
      ORDER BY o.created_at DESC
      LIMIT ? OFFSET ?
    `;
        const queryParams = [...params, parsedLimit, parsedOffset];
        const [orders] = await db_1.pool.query(query, queryParams);
        // Fetch items for each order
        const enrichedOrders = await Promise.all(orders.map(async (order) => {
            const [items] = await db_1.pool.query(`SELECT oi.*, 
                  COALESCE(
                    (SELECT image_url FROM product_images WHERE product_id = oi.product_id AND is_primary = TRUE LIMIT 1),
                    (SELECT image_url FROM product_images WHERE product_id = oi.product_id LIMIT 1),
                    ''
                  ) AS product_image
           FROM order_items oi
           WHERE oi.order_id = ?`, [order.id]);
            return {
                ...order,
                items
            };
        }));
        const [summaryRows] = await db_1.pool.query(`
      SELECT
        COUNT(*) AS total_orders,
        COALESCE(SUM(CASE WHEN order_status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_orders,
        COALESCE(SUM(CASE WHEN order_status = 'processing' THEN 1 ELSE 0 END), 0) AS processing_orders,
        COALESCE(SUM(CASE WHEN order_status = 'shipped' THEN 1 ELSE 0 END), 0) AS shipped_orders,
        COALESCE(SUM(CASE WHEN order_status = 'delivered' THEN 1 ELSE 0 END), 0) AS delivered_orders
      FROM orders
    `);
        const summaryRow = summaryRows[0] || {};
        return res.json({
            success: true,
            total,
            limit: parsedLimit,
            offset: parsedOffset,
            summary: {
                total_orders: Number(summaryRow.total_orders || 0),
                pending_orders: Number(summaryRow.pending_orders || 0),
                processing_orders: Number(summaryRow.processing_orders || 0),
                shipped_orders: Number(summaryRow.shipped_orders || 0),
                delivered_orders: Number(summaryRow.delivered_orders || 0)
            },
            data: enrichedOrders
        });
    }
    catch (error) {
        console.error('Error fetching admin orders:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch orders' });
    }
};
exports.getAdminOrders = getAdminOrders;
// 3. Single Order Details
const getAdminOrderById = async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await db_1.pool.query(`SELECT o.*, 
              c.name AS customer_name, c.email AS customer_email, c.phone AS customer_phone,
              c.address_line1, c.address_line2, c.city, c.district, c.postal_code
       FROM orders o
       JOIN customers c ON o.customer_id = c.id
       WHERE o.id = ? OR o.order_number = ?
       LIMIT 1`, [id, id]);
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }
        const order = rows[0];
        const [items] = await db_1.pool.query(`SELECT oi.*, 
              COALESCE(
                (SELECT image_url FROM product_images WHERE product_id = oi.product_id AND is_primary = TRUE LIMIT 1),
                (SELECT image_url FROM product_images WHERE product_id = oi.product_id LIMIT 1),
                ''
              ) AS product_image
       FROM order_items oi
       WHERE oi.order_id = ?`, [order.id]);
        order.items = items;
        return res.json({
            success: true,
            data: order
        });
    }
    catch (error) {
        console.error('Error fetching single admin order:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch order details' });
    }
};
exports.getAdminOrderById = getAdminOrderById;
// 3b. Get Single Order Status & Payment History
const getAdminOrderHistory = async (req, res) => {
    try {
        const rawId = req.params.id;
        const id = typeof rawId === 'string' ? rawId.trim() : '';
        if (!id) {
            return res.status(400).json({ success: false, message: 'Invalid order ID' });
        }
        const [orders] = await db_1.pool.query(`SELECT id FROM orders WHERE id = ? OR order_number = ? LIMIT 1`, [id, id]);
        if (!orders || orders.length === 0) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }
        const orderId = orders[0].id;
        const [historyRows] = await db_1.pool.query(`SELECT osh.id,
              osh.order_id,
              osh.previous_order_status,
              osh.new_order_status,
              osh.previous_payment_status,
              osh.new_payment_status,
              osh.changed_by,
              a.name AS admin_name,
              osh.note,
              osh.created_at
       FROM order_status_history osh
       LEFT JOIN admin_users a ON osh.changed_by = a.id
       WHERE osh.order_id = ?
       ORDER BY osh.created_at ASC, osh.id ASC`, [orderId]);
        return res.json({
            success: true,
            data: historyRows
        });
    }
    catch (error) {
        console.error('Error fetching order history:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch order history' });
    }
};
exports.getAdminOrderHistory = getAdminOrderHistory;
// 4. Update Order Status & Payment Status
const updateOrderStatus = async (req, res) => {
    const connection = await db_1.pool.getConnection();
    try {
        const { id } = req.params;
        const { order_status, payment_status, admin_notes, courier_name, tracking_number, delivery_notes } = req.body;
        const adminId = req.admin?.id || null;
        const normalizeOptionalString = (value, fieldName, maxLength) => {
            if (value === undefined) {
                return { provided: false, value: null };
            }
            if (value === null) {
                return { provided: true, value: null };
            }
            if (typeof value !== 'string') {
                return { provided: true, value: null, error: `${fieldName} must be a string.` };
            }
            const trimmed = value.trim();
            if (trimmed.length === 0) {
                return { provided: true, value: null };
            }
            if (trimmed.length > maxLength) {
                return {
                    provided: true,
                    value: null,
                    error: `${fieldName} must be at most ${maxLength} characters.`
                };
            }
            return { provided: true, value: trimmed };
        };
        const courierParsed = normalizeOptionalString(courier_name, 'courier_name', 100);
        if (courierParsed.error) {
            return res.status(400).json({ success: false, message: courierParsed.error });
        }
        const trackingParsed = normalizeOptionalString(tracking_number, 'tracking_number', 100);
        if (trackingParsed.error) {
            return res.status(400).json({ success: false, message: trackingParsed.error });
        }
        const deliveryNotesParsed = normalizeOptionalString(delivery_notes, 'delivery_notes', 500);
        if (deliveryNotesParsed.error) {
            return res.status(400).json({ success: false, message: deliveryNotesParsed.error });
        }
        const hasShipmentFieldUpdate = courierParsed.provided || trackingParsed.provided || deliveryNotesParsed.provided;
        await connection.beginTransaction();
        const [existing] = await connection.query(`SELECT id, order_status, payment_status, payment_method, stock_deducted, stock_restored,
              courier_name, tracking_number, shipped_at, delivered_at, delivery_notes
       FROM orders
       WHERE id = ? OR order_number = ?
       LIMIT 1
       FOR UPDATE`, [id, id]);
        if (existing.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: 'Order not found' });
        }
        const order = existing[0];
        const orderId = order.id;
        const prevOrderStatus = order.order_status;
        const prevPaymentStatus = order.payment_status;
        const SHIPMENT_EDITABLE_STATUSES = ['confirmed', 'processing', 'shipped'];
        if (hasShipmentFieldUpdate) {
            if (!SHIPMENT_EDITABLE_STATUSES.includes(prevOrderStatus) || order_status === 'cancelled') {
                await connection.rollback();
                return res.status(409).json({
                    success: false,
                    message: `Cannot update shipment details when order status is '${prevOrderStatus}'${order_status === 'cancelled' ? " or transitioning to 'cancelled'" : ''}.`
                });
            }
        }
        // Transactional order confirmation & inventory deduction
        if (order_status === 'confirmed') {
            if (prevOrderStatus !== 'pending') {
                await connection.rollback();
                return res.status(409).json({
                    success: false,
                    message: `Cannot confirm order in '${prevOrderStatus}' status.`
                });
            }
            if (Number(order.stock_deducted) !== 0) {
                await connection.rollback();
                return res.status(409).json({
                    success: false,
                    message: 'Stock has already been deducted for this order.'
                });
            }
            // Aggregate order items by product_id
            const [aggregatedItems] = await connection.query(`SELECT product_id, SUM(quantity) AS total_qty
         FROM order_items
         WHERE order_id = ?
         GROUP BY product_id
         ORDER BY product_id ASC`, [orderId]);
            if (!aggregatedItems || aggregatedItems.length === 0) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: 'Cannot confirm an order with no items.'
                });
            }
            const productIds = aggregatedItems.map((item) => item.product_id);
            const placeholders = productIds.map(() => '?').join(', ');
            // Lock products in deterministic order to reduce deadlock risk
            const [lockedProducts] = await connection.query(`SELECT id, name, stock_quantity
         FROM products
         WHERE id IN (${placeholders})
         ORDER BY id ASC
         FOR UPDATE`, productIds);
            const productMap = new Map();
            for (const prod of lockedProducts) {
                productMap.set(prod.id, prod);
            }
            // Verify sufficient stock and positive integer quantities before deducting anything
            for (const item of aggregatedItems) {
                const prod = productMap.get(item.product_id);
                const requiredQty = Number(item.total_qty);
                if (!Number.isInteger(requiredQty) || requiredQty <= 0) {
                    await connection.rollback();
                    return res.status(400).json({
                        success: false,
                        message: 'Order contains invalid item quantity.'
                    });
                }
                if (!prod) {
                    await connection.rollback();
                    return res.status(400).json({
                        success: false,
                        message: `Product ${item.product_id} not found.`
                    });
                }
                if (Number(prod.stock_quantity) < requiredQty) {
                    await connection.rollback();
                    return res.status(409).json({
                        success: false,
                        message: `Insufficient stock for "${prod.name}". Available: ${prod.stock_quantity}, Required: ${requiredQty}.`
                    });
                }
            }
            // Deduct stock atomically and record inventory_movements
            for (const item of aggregatedItems) {
                const prod = productMap.get(item.product_id);
                const qty = Number(item.total_qty);
                const prevStock = Number(prod.stock_quantity);
                const newStock = prevStock - qty;
                await connection.query(`UPDATE products
           SET stock_quantity = ?,
               is_in_stock = ?,
               updated_at = NOW()
           WHERE id = ?`, [newStock, newStock > 0 ? 1 : 0, prod.id]);
                const movementId = crypto_1.default.randomUUID();
                await connection.query(`INSERT INTO inventory_movements (
            id, product_id, order_id, movement_type, quantity_delta, previous_stock, new_stock, note, performed_by
          ) VALUES (?, ?, ?, 'order_confirm', ?, ?, ?, ?, ?)`, [
                    movementId,
                    prod.id,
                    orderId,
                    -qty,
                    prevStock,
                    newStock,
                    `Order confirmed (${id})`,
                    adminId
                ]);
            }
            // Update order: strictly preserve existing payment_status during confirmation
            await connection.query(`UPDATE orders SET
          order_status = 'confirmed',
          stock_deducted = 1,
          confirmed_at = CURRENT_TIMESTAMP,
          admin_notes = COALESCE(?, admin_notes),
          updated_at = NOW()
         WHERE id = ?`, [admin_notes || null, orderId]);
            const historyId = crypto_1.default.randomUUID();
            await connection.query(`INSERT INTO order_status_history (
          id, order_id, previous_order_status, new_order_status, previous_payment_status, new_payment_status, changed_by, note
        ) VALUES (?, ?, ?, 'confirmed', ?, ?, ?, ?)`, [
                historyId,
                orderId,
                prevOrderStatus,
                prevPaymentStatus,
                prevPaymentStatus,
                adminId,
                admin_notes || 'Order confirmed by administrator'
            ]);
            await connection.commit();
            return res.json({
                success: true,
                message: 'Order confirmed and inventory deducted successfully!',
                data: {
                    order_id: orderId,
                    order_status: 'confirmed',
                    payment_status: prevPaymentStatus,
                    admin_notes
                }
            });
        }
        // Transactional order cancellation & stock restoration
        if (order_status === 'cancelled') {
            const CANCELLABLE_STATUSES = ['pending', 'confirmed', 'processing'];
            if (!CANCELLABLE_STATUSES.includes(prevOrderStatus)) {
                await connection.rollback();
                return res.status(409).json({
                    success: false,
                    message: `Cannot cancel order in '${prevOrderStatus}' status.`
                });
            }
            if (payment_status && payment_status !== prevPaymentStatus) {
                await connection.rollback();
                return res.status(409).json({
                    success: false,
                    message: 'Cannot change payment status while cancelling an order.'
                });
            }
            if (prevOrderStatus === 'pending') {
                if (Number(order.stock_deducted) !== 0 || Number(order.stock_restored) !== 0) {
                    await connection.rollback();
                    return res.status(409).json({
                        success: false,
                        message: 'Pending order has inconsistent inventory flags and cannot be cancelled.'
                    });
                }
            }
            let nextStockRestored = Number(order.stock_restored);
            if (prevOrderStatus === 'confirmed' || prevOrderStatus === 'processing') {
                if (Number(order.stock_deducted) !== 1 || Number(order.stock_restored) !== 0) {
                    await connection.rollback();
                    return res.status(409).json({
                        success: false,
                        message: 'Order stock state is not eligible for cancellation restoration.'
                    });
                }
                const [aggregatedItems] = await connection.query(`SELECT product_id, SUM(quantity) AS total_qty
           FROM order_items
           WHERE order_id = ?
           GROUP BY product_id
           ORDER BY product_id ASC`, [orderId]);
                if (!aggregatedItems || aggregatedItems.length === 0) {
                    await connection.rollback();
                    return res.status(400).json({
                        success: false,
                        message: 'Cannot cancel and restore stock for an order with no items.'
                    });
                }
                const productIds = aggregatedItems.map((item) => item.product_id);
                const placeholders = productIds.map(() => '?').join(', ');
                const [lockedProducts] = await connection.query(`SELECT id, name, stock_quantity
           FROM products
           WHERE id IN (${placeholders})
           ORDER BY id ASC
           FOR UPDATE`, productIds);
                const productMap = new Map();
                for (const prod of lockedProducts) {
                    productMap.set(prod.id, prod);
                }
                for (const item of aggregatedItems) {
                    const prod = productMap.get(item.product_id);
                    const qty = Number(item.total_qty);
                    if (!Number.isInteger(qty) || qty <= 0) {
                        await connection.rollback();
                        return res.status(400).json({
                            success: false,
                            message: 'Order contains invalid item quantity.'
                        });
                    }
                    if (!prod) {
                        await connection.rollback();
                        return res.status(400).json({
                            success: false,
                            message: `Product ${item.product_id} not found for stock restoration.`
                        });
                    }
                }
                for (const item of aggregatedItems) {
                    const prod = productMap.get(item.product_id);
                    const qty = Number(item.total_qty);
                    const prevStock = Number(prod.stock_quantity);
                    const newStock = prevStock + qty;
                    await connection.query(`UPDATE products
             SET stock_quantity = ?,
                 is_in_stock = ?,
                 updated_at = NOW()
             WHERE id = ?`, [newStock, newStock > 0 ? 1 : 0, prod.id]);
                    const movementId = crypto_1.default.randomUUID();
                    await connection.query(`INSERT INTO inventory_movements (
              id, product_id, order_id, movement_type, quantity_delta, previous_stock, new_stock, note, performed_by
            ) VALUES (?, ?, ?, 'order_cancel_restock', ?, ?, ?, ?, ?)`, [
                        movementId,
                        prod.id,
                        orderId,
                        qty,
                        prevStock,
                        newStock,
                        `Order cancelled (${id})`,
                        adminId
                    ]);
                }
                nextStockRestored = 1;
            }
            await connection.query(`UPDATE orders SET
          order_status = 'cancelled',
          cancelled_at = CURRENT_TIMESTAMP,
          stock_restored = ?,
          admin_notes = COALESCE(?, admin_notes),
          updated_at = NOW()
         WHERE id = ?`, [nextStockRestored, admin_notes || null, orderId]);
            const historyId = crypto_1.default.randomUUID();
            await connection.query(`INSERT INTO order_status_history (
          id, order_id, previous_order_status, new_order_status, previous_payment_status, new_payment_status, changed_by, note
        ) VALUES (?, ?, ?, 'cancelled', ?, ?, ?, ?)`, [
                historyId,
                orderId,
                prevOrderStatus,
                prevPaymentStatus,
                prevPaymentStatus,
                adminId,
                admin_notes || 'Order cancelled by administrator'
            ]);
            const [cancelledRows] = await connection.query(`SELECT order_status, payment_status, admin_notes, cancelled_at, stock_deducted, stock_restored,
                courier_name, tracking_number, shipped_at, delivered_at, delivery_notes
         FROM orders
         WHERE id = ?
         LIMIT 1`, [orderId]);
            const cancelledOrder = cancelledRows[0];
            await connection.commit();
            return res.json({
                success: true,
                message: 'Order cancelled successfully!',
                data: {
                    order_id: orderId,
                    order_status: cancelledOrder.order_status,
                    payment_status: cancelledOrder.payment_status,
                    admin_notes: cancelledOrder.admin_notes,
                    cancelled_at: cancelledOrder.cancelled_at,
                    stock_deducted: cancelledOrder.stock_deducted,
                    stock_restored: cancelledOrder.stock_restored,
                    courier_name: cancelledOrder.courier_name,
                    tracking_number: cancelledOrder.tracking_number,
                    shipped_at: cancelledOrder.shipped_at,
                    delivered_at: cancelledOrder.delivered_at,
                    delivery_notes: cancelledOrder.delivery_notes
                }
            });
        }
        // Validate order status transitions for non-confirmation updates
        const ALLOWED_TRANSITIONS = {
            pending: [],
            confirmed: ['processing'],
            processing: ['shipped'],
            shipped: ['delivered'],
            delivered: [],
            cancelled: []
        };
        if (order_status && order_status !== prevOrderStatus) {
            const allowed = ALLOWED_TRANSITIONS[prevOrderStatus] || [];
            if (!allowed.includes(order_status)) {
                await connection.rollback();
                return res.status(409).json({
                    success: false,
                    message: `Invalid order status transition from '${prevOrderStatus}' to '${order_status}'.`
                });
            }
        }
        const ALLOWED_PAYMENT_TRANSITIONS = {
            unpaid: ['paid', 'failed'],
            pending_verification: ['paid', 'failed'],
            paid: ['refunded'],
            failed: ['pending_verification', 'unpaid'],
            refunded: []
        };
        if (payment_status && payment_status !== prevPaymentStatus) {
            const allowedPay = ALLOWED_PAYMENT_TRANSITIONS[prevPaymentStatus] || [];
            if (!allowedPay.includes(payment_status)) {
                await connection.rollback();
                return res.status(409).json({
                    success: false,
                    message: `Invalid payment status transition from '${prevPaymentStatus}' to '${payment_status}'.`
                });
            }
            if (order.payment_method === 'bank_transfer' && payment_status === 'paid') {
                const [approvedProofs] = await connection.query(`SELECT id FROM payment_proofs WHERE order_id = ? AND verification_status = 'approved' LIMIT 1`, [orderId]);
                if (!approvedProofs || approvedProofs.length === 0) {
                    await connection.rollback();
                    return res.status(409).json({
                        success: false,
                        message: 'Cannot mark bank transfer order as paid without an approved payment proof.'
                    });
                }
            }
        }
        const nextCourierName = courierParsed.provided ? courierParsed.value : order.courier_name;
        const nextTrackingNumber = trackingParsed.provided ? trackingParsed.value : order.tracking_number;
        const nextDeliveryNotes = deliveryNotesParsed.provided ? deliveryNotesParsed.value : order.delivery_notes;
        const shouldSetShippedAt = order_status === 'shipped' && prevOrderStatus !== 'shipped' && !order.shipped_at ? 1 : 0;
        const shouldSetDeliveredAt = order_status === 'delivered' && prevOrderStatus !== 'delivered' && !order.delivered_at ? 1 : 0;
        await connection.query(`UPDATE orders SET 
        order_status = COALESCE(?, order_status),
        payment_status = COALESCE(?, payment_status),
        admin_notes = COALESCE(?, admin_notes),
        courier_name = ?,
        tracking_number = ?,
        delivery_notes = ?,
        shipped_at = CASE WHEN ? = 1 AND shipped_at IS NULL THEN NOW() ELSE shipped_at END,
        delivered_at = CASE WHEN ? = 1 AND delivered_at IS NULL THEN NOW() ELSE delivered_at END,
        updated_at = NOW()
       WHERE id = ?`, [
            order_status || null,
            payment_status || null,
            admin_notes || null,
            nextCourierName,
            nextTrackingNumber,
            nextDeliveryNotes,
            shouldSetShippedAt,
            shouldSetDeliveredAt,
            orderId
        ]);
        if (order_status || payment_status) {
            const historyId = crypto_1.default.randomUUID();
            await connection.query(`INSERT INTO order_status_history (
          id, order_id, previous_order_status, new_order_status, previous_payment_status, new_payment_status, changed_by, note
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
                historyId,
                orderId,
                prevOrderStatus,
                order_status || prevOrderStatus,
                prevPaymentStatus,
                payment_status || prevPaymentStatus,
                adminId,
                admin_notes || null
            ]);
        }
        const [updatedRows] = await connection.query(`SELECT order_status, payment_status, admin_notes, courier_name, tracking_number, shipped_at, delivered_at, delivery_notes
       FROM orders
       WHERE id = ?
       LIMIT 1`, [orderId]);
        const updatedOrder = updatedRows[0];
        await connection.commit();
        return res.json({
            success: true,
            message: 'Order updated successfully!',
            data: {
                order_id: orderId,
                order_status: updatedOrder.order_status,
                payment_status: updatedOrder.payment_status,
                admin_notes: updatedOrder.admin_notes,
                courier_name: updatedOrder.courier_name,
                tracking_number: updatedOrder.tracking_number,
                shipped_at: updatedOrder.shipped_at,
                delivered_at: updatedOrder.delivered_at,
                delivery_notes: updatedOrder.delivery_notes
            }
        });
    }
    catch (error) {
        await connection.rollback();
        console.error('Error updating order status:', error);
        return res.status(500).json({ success: false, message: 'Failed to update order' });
    }
    finally {
        connection.release();
    }
};
exports.updateOrderStatus = updateOrderStatus;
// 5. Admin Products List (Includes inactive, stock counts, full details)
const getAdminProducts = async (req, res) => {
    try {
        const { search, category, active_status } = req.query;
        let query = `
      SELECT 
        p.*,
        c.name AS category_name,
        c.slug AS category_slug,
        COALESCE(
          (SELECT image_url FROM product_images WHERE product_id = p.id AND is_primary = TRUE LIMIT 1),
          (SELECT image_url FROM product_images WHERE product_id = p.id LIMIT 1),
          ''
        ) AS primary_image
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE 1=1
    `;
        const params = [];
        if (search && typeof search === 'string' && search.trim() !== '') {
            query += ` AND (p.name LIKE ? OR p.sku LIKE ? OR p.slug LIKE ?)`;
            const term = `%${search.trim()}%`;
            params.push(term, term, term);
        }
        if (category && category !== 'all') {
            query += ` AND (p.category_id = ? OR c.slug = ?)`;
            params.push(category, category);
        }
        if (active_status === 'active') {
            query += ` AND p.is_active = TRUE`;
        }
        else if (active_status === 'inactive') {
            query += ` AND p.is_active = FALSE`;
        }
        query += ` ORDER BY p.created_at DESC`;
        const [products] = await db_1.pool.query(query, params);
        // Fetch images array for each
        const enriched = await Promise.all(products.map(async (prod) => {
            const [images] = await db_1.pool.query(`SELECT id, image_url, sort_order, is_primary FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC`, [prod.id]);
            return {
                ...prod,
                images
            };
        }));
        return res.json({
            success: true,
            count: enriched.length,
            data: enriched
        });
    }
    catch (error) {
        console.error('Error fetching admin products:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch products', error: error.message });
    }
};
exports.getAdminProducts = getAdminProducts;
// 6. Admin Reviews Moderation
const getAdminReviews = async (req, res) => {
    try {
        const [reviews] = await db_1.pool.query(`SELECT r.*, p.name AS product_name, p.slug AS product_slug
       FROM reviews r
       LEFT JOIN products p ON r.product_id = p.id
       ORDER BY r.created_at DESC`);
        return res.json({
            success: true,
            data: reviews
        });
    }
    catch (error) {
        console.error('Error fetching admin reviews:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch reviews', error: error.message });
    }
};
exports.getAdminReviews = getAdminReviews;
// 7. Toggle or Update Review Approval
const updateReviewApproval = async (req, res) => {
    try {
        const { id } = req.params;
        const { is_approved } = req.body;
        await db_1.pool.query(`UPDATE reviews SET is_approved = ?, updated_at = NOW() WHERE id = ?`, [is_approved ? 1 : 0, id]);
        return res.json({
            success: true,
            message: `Review approval status updated to ${is_approved ? 'Approved' : 'Pending'}.`
        });
    }
    catch (error) {
        console.error('Error updating review approval:', error);
        return res.status(500).json({ success: false, message: 'Failed to update review', error: error.message });
    }
};
exports.updateReviewApproval = updateReviewApproval;
// 8. Delete Review
const deleteReview = async (req, res) => {
    try {
        const { id } = req.params;
        await db_1.pool.query(`DELETE FROM reviews WHERE id = ?`, [id]);
        return res.json({
            success: true,
            message: 'Review deleted successfully.'
        });
    }
    catch (error) {
        console.error('Error deleting review:', error);
        return res.status(500).json({ success: false, message: 'Failed to delete review', error: error.message });
    }
};
exports.deleteReview = deleteReview;
// 9. Get Logged-in Admin Profile Details
const getAdminProfile = async (req, res) => {
    try {
        const adminId = req.admin?.id;
        if (!adminId) {
            return res.status(401).json({ success: false, message: 'Administrator authentication required.' });
        }
        const [rows] = await db_1.pool.query('SELECT id, email, name, role, last_login, created_at FROM admin_users WHERE id = ? LIMIT 1', [adminId]);
        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Administrator account not found.' });
        }
        return res.json({
            success: true,
            data: { admin: rows[0] }
        });
    }
    catch (error) {
        console.error('Error fetching admin profile:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch administrator profile.' });
    }
};
exports.getAdminProfile = getAdminProfile;
// 10. Change Logged-in Admin Password
const changeAdminPassword = async (req, res) => {
    try {
        const adminId = req.admin?.id;
        if (!adminId) {
            return res.status(401).json({ success: false, message: 'Administrator authentication required.' });
        }
        const { current_password, new_password, confirm_password } = req.body;
        if (!current_password || !new_password || !confirm_password) {
            return res.status(400).json({
                success: false,
                message: 'Current password, new password, and confirm password are all required.'
            });
        }
        if (new_password !== confirm_password) {
            return res.status(400).json({
                success: false,
                message: 'New password and confirm password do not match.'
            });
        }
        if (new_password.length < 6) {
            return res.status(400).json({
                success: false,
                message: 'New password must be at least 6 characters.'
            });
        }
        const [rows] = await db_1.pool.query('SELECT id, password FROM admin_users WHERE id = ? LIMIT 1', [adminId]);
        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Administrator account not found.' });
        }
        const isMatch = await bcryptjs_1.default.compare(current_password, rows[0].password);
        if (!isMatch) {
            return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
        }
        const hashedPassword = await bcryptjs_1.default.hash(new_password, 10);
        await db_1.pool.query('UPDATE admin_users SET password = ?, updated_at = NOW() WHERE id = ?', [
            hashedPassword,
            adminId
        ]);
        return res.json({
            success: true,
            message: 'Password changed successfully.'
        });
    }
    catch (error) {
        console.error('Error changing admin password:', error);
        return res.status(500).json({ success: false, message: 'Failed to change password.' });
    }
};
exports.changeAdminPassword = changeAdminPassword;
// 9. Admin Newsletter Subscribers
const getAdminSubscribers = async (req, res) => {
    try {
        const [rows] = await db_1.pool.query(`SELECT * FROM newsletter_subscribers ORDER BY subscribed_at DESC`);
        return res.json({
            success: true,
            count: rows.length,
            data: rows
        });
    }
    catch (error) {
        console.error('Error fetching subscribers:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch subscribers', error: error.message });
    }
};
exports.getAdminSubscribers = getAdminSubscribers;
