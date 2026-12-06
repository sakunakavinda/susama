"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMyOrders = exports.getOrderByNumber = exports.createOrder = void 0;
const crypto_1 = __importDefault(require("crypto"));
const db_1 = require("../config/db");
// 1. Create a new Order
const createOrder = async (req, res) => {
    const connection = await db_1.pool.getConnection();
    try {
        const { customer_name, customer_email, customer_phone, address_line1, address_line2, city, district, postal_code, items, payment_method, bank_transfer_ref, bank_transfer_time, customer_notes } = req.body;
        // Validation
        if (!customer_name || !customer_phone || !address_line1 || !city) {
            return res.status(400).json({
                success: false,
                message: 'Please provide full name, contact phone number, and delivery address.'
            });
        }
        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Your cart is empty. Please add items before checking out.'
            });
        }
        const validPaymentMethods = ['cod', 'bank_transfer'];
        if (!payment_method || !validPaymentMethods.includes(payment_method)) {
            return res.status(400).json({
                success: false,
                message: 'Please select a valid payment method: Cash on Delivery or Bank Transfer.'
            });
        }
        if (payment_method === 'bank_transfer' && (!bank_transfer_ref?.trim() || !bank_transfer_time?.trim())) {
            return res.status(400).json({
                success: false,
                message: 'Please provide both Bank Deposit Reference and Transaction Time.'
            });
        }
        for (const item of items) {
            const qty = Number(item?.quantity);
            if (!item?.id || !Number.isInteger(qty) || qty <= 0) {
                return res.status(400).json({
                    success: false,
                    message: 'Every order item must have a valid product ID and a positive integer quantity.'
                });
            }
        }
        await connection.beginTransaction();
        // Determine customer ID (Logged in vs Guest)
        let customerId = req.customer?.id;
        if (!customerId) {
            // Check if customer with this email or phone exists
            const cleanEmail = customer_email ? customer_email.trim().toLowerCase() : null;
            const cleanPhone = customer_phone.trim();
            let existingCust = [];
            if (cleanEmail) {
                const [byEmail] = await connection.query(`SELECT id FROM customers WHERE LOWER(email) = ? LIMIT 1`, [cleanEmail]);
                existingCust = byEmail;
            }
            if (existingCust.length === 0 && cleanPhone) {
                const [byPhone] = await connection.query(`SELECT id FROM customers WHERE phone = ? LIMIT 1`, [cleanPhone]);
                existingCust = byPhone;
            }
            if (existingCust.length > 0) {
                customerId = existingCust[0].id;
                // Update customer details if they provided updated address/phone
                await connection.query(`UPDATE customers SET 
            phone = COALESCE(?, phone),
            address_line1 = COALESCE(?, address_line1),
            address_line2 = COALESCE(?, address_line2),
            city = COALESCE(?, city),
            district = COALESCE(?, district),
            postal_code = COALESCE(?, postal_code),
            updated_at = NOW()
           WHERE id = ?`, [cleanPhone, address_line1, address_line2 || null, city, district || null, postal_code || null, customerId]);
            }
            else {
                // Create new guest customer record
                customerId = crypto_1.default.randomUUID();
                const guestEmail = cleanEmail || `${cleanPhone.replace(/[^0-9]/g, '')}@guest.susama.lk`;
                await connection.query(`INSERT INTO customers (
            id, name, email, phone, address_line1, address_line2, city, district, postal_code, is_active, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, NOW(), NOW())`, [customerId, customer_name.trim(), guestEmail, cleanPhone, address_line1, address_line2 || null, city, district || null, postal_code || null]);
            }
        }
        else {
            // Update logged in customer's profile with latest delivery details if empty or provided
            await connection.query(`UPDATE customers SET 
          phone = COALESCE(?, phone),
          address_line1 = COALESCE(?, address_line1),
          address_line2 = COALESCE(?, address_line2),
          city = COALESCE(?, city),
          district = COALESCE(?, district),
          postal_code = COALESCE(?, postal_code),
          updated_at = NOW()
         WHERE id = ?`, [customer_phone, address_line1, address_line2 || null, city, district || null, postal_code || null, customerId]);
        }
        // Fetch authoritative product details & prices from database
        const productIds = Array.from(new Set(items.map((item) => String(item.id))));
        const placeholders = productIds.map(() => '?').join(', ');
        const [dbProducts] = await connection.query(`SELECT id, name, base_price, sale_price, is_active FROM products WHERE id IN (${placeholders}) AND is_active = TRUE ORDER BY id ASC FOR UPDATE`, productIds);
        const productMap = new Map();
        for (const p of dbProducts) {
            productMap.set(p.id, p);
        }
        let subtotal = 0;
        const orderItemsData = [];
        for (const item of items) {
            const dbProd = productMap.get(String(item.id));
            if (!dbProd) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Invalid or unavailable product ID: ${String(item.id)}`
                });
            }
            const unitPrice = dbProd.sale_price !== null && dbProd.sale_price !== undefined
                ? Number(dbProd.sale_price)
                : Number(dbProd.base_price);
            const quantity = Number(item.quantity);
            const lineTotal = unitPrice * quantity;
            subtotal += lineTotal;
            orderItemsData.push({
                product_id: dbProd.id,
                product_name: dbProd.name,
                unit_price: unitPrice,
                quantity,
                line_total: lineTotal
            });
        }
        // Check store settings for free delivery threshold & fee
        const [settingsRows] = await connection.query(`SELECT setting_key, setting_value FROM store_settings WHERE setting_key IN ('free_shipping_threshold', 'standard_shipping_fee')`);
        let freeThreshold = 7500;
        let standardFee = 450;
        if (settingsRows && settingsRows.length > 0) {
            settingsRows.forEach((r) => {
                if (r.setting_key === 'free_shipping_threshold')
                    freeThreshold = Number(r.setting_value) || 7500;
                if (r.setting_key === 'standard_shipping_fee')
                    standardFee = Number(r.setting_value) || 450;
            });
        }
        const shippingFee = subtotal >= freeThreshold ? 0 : standardFee;
        const discountAmount = 0; // Can be wired to coupons
        const totalAmount = subtotal + shippingFee - discountAmount;
        // Generate Luxury Order Reference Number e.g. SUS-2684920 with bounded retry on collision
        const orderId = crypto_1.default.randomUUID();
        let orderNumber = '';
        let orderInserted = false;
        const maxRetries = 5;
        for (let attempt = 0; attempt < maxRetries; attempt++) {
            const randomNum = crypto_1.default.randomInt(10000, 99999);
            orderNumber = `SUS-${new Date().getFullYear().toString().slice(-2)}${randomNum}`;
            try {
                await connection.query(`INSERT INTO orders (
            id, customer_id, order_number, subtotal, discount_amount, shipping_fee, total_amount,
            order_status, payment_status, payment_method, bank_transfer_ref, bank_transfer_time, customer_notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, NOW(), NOW())`, [
                    orderId,
                    customerId,
                    orderNumber,
                    subtotal,
                    discountAmount,
                    shippingFee,
                    totalAmount,
                    payment_method === 'cod' ? 'unpaid' : 'pending_verification',
                    payment_method,
                    bank_transfer_ref?.trim() || null,
                    bank_transfer_time?.trim() || null,
                    customer_notes?.trim() || null
                ]);
                orderInserted = true;
                break;
            }
            catch (insertErr) {
                const isOrderNumberDup = (insertErr?.code === 'ER_DUP_ENTRY' || insertErr?.errno === 1062) &&
                    String(insertErr?.sqlMessage || insertErr?.message || '').includes('order_number');
                if (isOrderNumberDup && attempt < maxRetries - 1) {
                    continue;
                }
                throw insertErr;
            }
        }
        if (!orderInserted) {
            throw new Error('Failed to generate a unique order number after maximum attempts.');
        }
        // Insert order items
        for (const item of orderItemsData) {
            const orderItemId = crypto_1.default.randomUUID();
            await connection.query(`INSERT INTO order_items (
          id, order_id, product_id, product_name, unit_price, quantity, line_total
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`, [orderItemId, orderId, item.product_id, item.product_name, item.unit_price, item.quantity, item.line_total]);
        }
        // Record initial 'pending' status in order_status_history
        const initialPaymentStatus = payment_method === 'cod' ? 'unpaid' : 'pending_verification';
        await connection.query(`INSERT INTO order_status_history (
        id, order_id, previous_order_status, new_order_status, previous_payment_status, new_payment_status, changed_by, note
      ) VALUES (?, ?, NULL, 'pending', NULL, ?, NULL, 'Order placed by customer')`, [crypto_1.default.randomUUID(), orderId, initialPaymentStatus]);
        await connection.commit();
        return res.status(201).json({
            success: true,
            message: 'Your order has been placed successfully!',
            data: {
                order_id: orderId,
                order_number: orderNumber,
                subtotal,
                shipping_fee: shippingFee,
                total_amount: totalAmount,
                payment_method,
                customer_name,
                customer_phone,
                address: `${address_line1}, ${city}`,
                items_count: orderItemsData.length,
                created_at: new Date().toISOString()
            }
        });
    }
    catch (error) {
        await connection.rollback();
        console.error('Error creating order:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to place order. Please try again.'
        });
    }
    finally {
        connection.release();
    }
};
exports.createOrder = createOrder;
// 2. Get Single Order by Order Number (for receipt screen)
const getOrderByNumber = async (req, res) => {
    try {
        const { orderNumber } = req.params;
        const [orders] = await db_1.pool.query(`SELECT o.id, o.order_number, o.order_status, o.payment_status, o.payment_method,
              o.bank_transfer_ref, o.subtotal, o.shipping_fee, o.total_amount, o.created_at,
              o.courier_name, o.tracking_number, o.shipped_at, o.delivered_at, o.delivery_notes,
              c.name as customer_name, c.email as customer_email, c.phone as customer_phone,
              c.address_line1, c.address_line2, c.city, c.district, c.postal_code
       FROM orders o
       JOIN customers c ON o.customer_id = c.id
       WHERE o.order_number = ? LIMIT 1`, [orderNumber]);
        if (!orders || orders.length === 0) {
            return res.status(404).json({ success: false, message: 'Order not found' });
        }
        const order = orders[0];
        // Fetch order items
        const [items] = await db_1.pool.query(`SELECT oi.*, p.primary_image, p.slug
       FROM order_items oi
       LEFT JOIN (
         SELECT p.id, p.slug, pi.image_url as primary_image
         FROM products p
         LEFT JOIN product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE
       ) p ON oi.product_id = p.id
       WHERE oi.order_id = ?`, [order.id]);
        return res.json({
            success: true,
            data: {
                ...order,
                items
            }
        });
    }
    catch (error) {
        console.error('Error fetching order by number:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch order details' });
    }
};
exports.getOrderByNumber = getOrderByNumber;
// 3. Get Orders for Logged In Customer (for Profile Dashboard)
const getMyOrders = async (req, res) => {
    try {
        const customerId = req.customer?.id;
        if (!customerId) {
            return res.status(401).json({ success: false, message: 'Unauthorized' });
        }
        const [orders] = await db_1.pool.query(`SELECT id, order_number, subtotal, shipping_fee, total_amount, order_status, payment_status, payment_method,
              courier_name, tracking_number, shipped_at, delivered_at, delivery_notes, created_at
       FROM orders 
       WHERE customer_id = ?
       ORDER BY created_at DESC`, [customerId]);
        // Fetch items for each order
        const enrichedOrders = await Promise.all(orders.map(async (order) => {
            const [items] = await db_1.pool.query(`SELECT id, product_name, unit_price, quantity, line_total FROM order_items WHERE order_id = ?`, [order.id]);
            return {
                ...order,
                items
            };
        }));
        return res.json({
            success: true,
            data: enrichedOrders
        });
    }
    catch (error) {
        console.error('Error fetching customer orders:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch your orders' });
    }
};
exports.getMyOrders = getMyOrders;
