"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAdminAnalytics = void 0;
const db_1 = require("../config/db");
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CUSTOM_DAYS = 366;
const parseStrictDate = (value) => {
    if (!DATE_RE.test(value))
        return null;
    const [y, m, d] = value.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y ||
        dt.getUTCMonth() !== m - 1 ||
        dt.getUTCDate() !== d) {
        return null;
    }
    return dt;
};
const formatUTCDate = (dt) => {
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};
const addUTCDays = (dt, days) => {
    const next = new Date(dt.getTime());
    next.setUTCDate(next.getUTCDate() + days);
    return next;
};
const resolveDateWindow = (rawRange, rawStart, rawEnd) => {
    const rangeStr = rawRange === undefined ? '30d' : String(rawRange).trim();
    if (!['7d', '30d', '90d', 'custom'].includes(rangeStr)) {
        return { error: "Invalid range parameter. Allowed values: '7d', '30d', '90d', 'custom'." };
    }
    const range = rangeStr;
    const now = new Date();
    const localTodayUTC = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    let startDt;
    let endDt;
    if (range === 'custom') {
        if (typeof rawStart !== 'string' || typeof rawEnd !== 'string' || !rawStart.trim() || !rawEnd.trim()) {
            return { error: "Custom range requires both 'start' and 'end' query parameters in YYYY-MM-DD format." };
        }
        const parsedStart = parseStrictDate(rawStart.trim());
        const parsedEnd = parseStrictDate(rawEnd.trim());
        if (!parsedStart || !parsedEnd) {
            return { error: 'Invalid date value. Use valid calendar dates in YYYY-MM-DD format.' };
        }
        if (parsedStart.getTime() > parsedEnd.getTime()) {
            return { error: "'start' date must be on or before 'end' date." };
        }
        const spanDays = Math.round((parsedEnd.getTime() - parsedStart.getTime()) / 86400000) + 1;
        if (spanDays > MAX_CUSTOM_DAYS) {
            return { error: `Date range cannot exceed ${MAX_CUSTOM_DAYS} days.` };
        }
        startDt = parsedStart;
        endDt = parsedEnd;
    }
    else {
        const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
        endDt = localTodayUTC;
        startDt = addUTCDays(endDt, -(days - 1));
    }
    const spanDays = Math.round((endDt.getTime() - startDt.getTime()) / 86400000) + 1;
    const endExclusiveDt = addUTCDays(endDt, 1);
    const prevStartDt = addUTCDays(startDt, -spanDays);
    const prevEndDt = addUTCDays(startDt, -1);
    const grouping = spanDays <= 31 ? 'day' : spanDays <= 90 ? 'week' : 'month';
    return {
        window: {
            range,
            start: formatUTCDate(startDt),
            endExclusive: formatUTCDate(endExclusiveDt),
            endInclusive: formatUTCDate(endDt),
            previousStart: formatUTCDate(prevStartDt),
            previousEndInclusive: formatUTCDate(prevEndDt),
            spanDays,
            grouping
        }
    };
};
const getMondayUTC = (dt) => {
    const day = dt.getUTCDay(); // 0=Sun, 1=Mon...
    const diffToMon = day === 0 ? -6 : 1 - day;
    return addUTCDays(dt, diffToMon);
};
const buildEmptySeriesBuckets = (startStr, endStr, grouping) => {
    const startDt = parseStrictDate(startStr);
    const endDt = parseStrictDate(endStr);
    const buckets = [];
    if (grouping === 'day') {
        for (let d = new Date(startDt); d <= endDt; d = addUTCDays(d, 1)) {
            const key = formatUTCDate(d);
            buckets.push({
                period_key: key,
                label: d.toLocaleDateString('en-LK', { month: 'short', day: 'numeric', timeZone: 'UTC' })
            });
        }
    }
    else if (grouping === 'week') {
        let cursor = getMondayUTC(startDt);
        const seen = new Set();
        while (cursor <= endDt) {
            const key = formatUTCDate(cursor);
            if (!seen.has(key)) {
                seen.add(key);
                buckets.push({
                    period_key: key,
                    label: `Wk ${cursor.toLocaleDateString('en-LK', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`
                });
            }
            cursor = addUTCDays(cursor, 7);
        }
    }
    else {
        let y = startDt.getUTCFullYear();
        let m = startDt.getUTCMonth();
        const endY = endDt.getUTCFullYear();
        const endM = endDt.getUTCMonth();
        while (y < endY || (y === endY && m <= endM)) {
            const d = new Date(Date.UTC(y, m, 1));
            const key = `${y}-${String(m + 1).padStart(2, '0')}`;
            buckets.push({
                period_key: key,
                label: d.toLocaleDateString('en-LK', { year: 'numeric', month: 'short', timeZone: 'UTC' })
            });
            m++;
            if (m > 11) {
                m = 0;
                y++;
            }
        }
    }
    return buckets;
};
const calcGrowthPct = (current, previous) => {
    if (previous <= 0)
        return null;
    return Number((((current - previous) / previous) * 100).toFixed(1));
};
const getAdminAnalytics = async (req, res) => {
    try {
        const { window: win, error } = resolveDateWindow(req.query.range, req.query.start, req.query.end);
        if (error || !win) {
            return res.status(400).json({ success: false, message: error || 'Invalid analytics query parameters.' });
        }
        const currStartTs = `${win.start} 00:00:00`;
        const currEndTs = `${win.endExclusive} 00:00:00`;
        const prevStartTs = `${win.previousStart} 00:00:00`;
        const prevEndTs = currStartTs;
        // 1. Overview (Current & Previous Equivalent Period)
        const [overviewRows] = await db_1.pool.query(`SELECT
        COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? AND payment_status = 'paid' AND order_status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS curr_paid_revenue,
        COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END), 0) AS curr_total_orders,
        COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? AND payment_status = 'paid' AND order_status != 'cancelled' THEN 1 ELSE 0 END), 0) AS curr_paid_orders,
        COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? AND payment_method = 'cod' AND payment_status = 'unpaid' AND order_status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS curr_upcoming_cod_revenue,
        COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? AND payment_method = 'cod' AND payment_status = 'unpaid' AND order_status != 'cancelled' THEN 1 ELSE 0 END), 0) AS curr_upcoming_cod_orders,
        COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? AND payment_status = 'paid' AND order_status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS prev_paid_revenue,
        COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END), 0) AS prev_total_orders,
        COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? AND payment_status = 'paid' AND order_status != 'cancelled' THEN 1 ELSE 0 END), 0) AS prev_paid_orders
       FROM orders
       WHERE created_at >= ? AND created_at < ?`, [
            currStartTs, currEndTs,
            currStartTs, currEndTs,
            currStartTs, currEndTs,
            currStartTs, currEndTs,
            currStartTs, currEndTs,
            prevStartTs, prevEndTs,
            prevStartTs, prevEndTs,
            prevStartTs, prevEndTs,
            prevStartTs, currEndTs
        ]);
        const ov = overviewRows[0] || {};
        const currPaidRevenue = Number(ov.curr_paid_revenue || 0);
        const currTotalOrders = Number(ov.curr_total_orders || 0);
        const currPaidOrders = Number(ov.curr_paid_orders || 0);
        const currUpcomingCodRevenue = Number(ov.curr_upcoming_cod_revenue || 0);
        const currUpcomingCodOrders = Number(ov.curr_upcoming_cod_orders || 0);
        const prevPaidRevenue = Number(ov.prev_paid_revenue || 0);
        const prevTotalOrders = Number(ov.prev_total_orders || 0);
        const prevPaidOrders = Number(ov.prev_paid_orders || 0);
        const averageOrderValue = currPaidOrders > 0 ? Number((currPaidRevenue / currPaidOrders).toFixed(2)) : null;
        // 2. Revenue Time Series
        const bucketSqlExpr = win.grouping === 'day'
            ? `DATE_FORMAT(created_at, '%Y-%m-%d')`
            : win.grouping === 'week'
                ? `DATE_FORMAT(DATE_SUB(created_at, INTERVAL WEEKDAY(created_at) DAY), '%Y-%m-%d')`
                : `DATE_FORMAT(created_at, '%Y-%m')`;
        const [seriesRows] = await db_1.pool.query(`SELECT
        ${bucketSqlExpr} AS period_key,
        COALESCE(SUM(CASE WHEN payment_status = 'paid' AND order_status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS paid_revenue,
        COALESCE(SUM(CASE WHEN payment_status = 'paid' AND order_status != 'cancelled' THEN 1 ELSE 0 END), 0) AS paid_orders_count,
        COUNT(*) AS total_orders
       FROM orders
       WHERE created_at >= ? AND created_at < ?
       GROUP BY period_key
       ORDER BY period_key ASC`, [currStartTs, currEndTs]);
        const seriesMap = new Map();
        for (const row of seriesRows) {
            seriesMap.set(String(row.period_key), row);
        }
        const emptyBuckets = buildEmptySeriesBuckets(win.start, win.endInclusive, win.grouping);
        const revenueSeries = emptyBuckets.map((b) => {
            const hit = seriesMap.get(b.period_key);
            return {
                period_key: b.period_key,
                label: b.label,
                paid_revenue: Number(hit?.paid_revenue || 0),
                paid_orders_count: Number(hit?.paid_orders_count || 0),
                total_orders: Number(hit?.total_orders || 0)
            };
        });
        // 3. Category Performance (selected period, excludes cancelled orders; item line totals only)
        const [categoryRows] = await db_1.pool.query(`SELECT
        c.id AS category_id,
        COALESCE(c.name, 'Uncategorized') AS category_name,
        COALESCE(SUM(oi.quantity), 0) AS units_sold,
        COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN oi.quantity ELSE 0 END), 0) AS paid_units_sold,
        COALESCE(SUM(oi.line_total), 0) AS non_cancelled_item_revenue,
        COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN oi.line_total ELSE 0 END), 0) AS paid_item_revenue
       FROM order_items oi
       JOIN orders o ON oi.order_id = o.id
       LEFT JOIN products p ON oi.product_id = p.id
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE o.created_at >= ? AND o.created_at < ?
         AND o.order_status != 'cancelled'
       GROUP BY c.id, category_name
       ORDER BY paid_item_revenue DESC, non_cancelled_item_revenue DESC, units_sold DESC`, [currStartTs, currEndTs]);
        // 4. Top 10 Products (selected period, excludes cancelled orders)
        const [topProductRows] = await db_1.pool.query(`SELECT
        oi.product_id,
        COALESCE(MAX(oi.product_name), MAX(p.name), 'Unknown Product') AS product_name,
        MAX(p.sku) AS sku,
        COALESCE(MAX(c.name), 'Uncategorized') AS category_name,
        COALESCE(SUM(oi.quantity), 0) AS units_sold,
        COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN oi.quantity ELSE 0 END), 0) AS paid_units_sold,
        COALESCE(SUM(oi.line_total), 0) AS non_cancelled_item_revenue,
        COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN oi.line_total ELSE 0 END), 0) AS paid_item_revenue
       FROM order_items oi
       JOIN orders o ON oi.order_id = o.id
       LEFT JOIN products p ON oi.product_id = p.id
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE o.created_at >= ? AND o.created_at < ?
         AND o.order_status != 'cancelled'
       GROUP BY COALESCE(oi.product_id, oi.product_name)
       ORDER BY units_sold DESC, non_cancelled_item_revenue DESC
       LIMIT 10`, [currStartTs, currEndTs]);
        // 5. Order Pipeline (Current Operational Snapshot across all orders)
        const [pipelineRows] = await db_1.pool.query(`SELECT
        COALESCE(SUM(CASE WHEN order_status = 'pending' THEN 1 ELSE 0 END), 0) AS pending,
        COALESCE(SUM(CASE WHEN order_status = 'confirmed' THEN 1 ELSE 0 END), 0) AS confirmed,
        COALESCE(SUM(CASE WHEN order_status = 'processing' THEN 1 ELSE 0 END), 0) AS processing,
        COALESCE(SUM(CASE WHEN order_status = 'shipped' THEN 1 ELSE 0 END), 0) AS shipped,
        COALESCE(SUM(CASE WHEN order_status = 'delivered' THEN 1 ELSE 0 END), 0) AS delivered,
        COALESCE(SUM(CASE WHEN order_status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled,
        COALESCE(SUM(CASE WHEN payment_method = 'cod' THEN 1 ELSE 0 END), 0) AS cod_orders,
        COALESCE(SUM(CASE WHEN payment_method = 'bank_transfer' THEN 1 ELSE 0 END), 0) AS bank_transfer_orders,
        COALESCE(SUM(CASE WHEN payment_method = 'bank_transfer' AND payment_status = 'pending_verification' AND order_status != 'cancelled' THEN 1 ELSE 0 END), 0) AS pending_bank_transfers
       FROM orders`);
        const pipe = pipelineRows[0] || {};
        // 6. Inventory Insights (Current Snapshot)
        const [lowStockRows] = await db_1.pool.query(`SELECT id, name, sku, stock_quantity, is_in_stock
       FROM products
       WHERE is_active = TRUE AND stock_quantity > 0 AND stock_quantity <= 5
       ORDER BY stock_quantity ASC, name ASC
       LIMIT 20`);
        const [outOfStockRows] = await db_1.pool.query(`SELECT id, name, sku, stock_quantity, is_in_stock
       FROM products
       WHERE is_active = TRUE AND (stock_quantity <= 0 OR is_in_stock = 0)
       ORDER BY name ASC
       LIMIT 20`);
        const [invTotalsRows] = await db_1.pool.query(`SELECT
        COALESCE(SUM(CASE WHEN stock_quantity > 0 THEN stock_quantity ELSE 0 END), 0) AS total_active_units,
        COALESCE(SUM(CASE WHEN stock_quantity > 0 AND stock_quantity <= 5 THEN 1 ELSE 0 END), 0) AS low_stock_count,
        COALESCE(SUM(CASE WHEN stock_quantity <= 0 OR is_in_stock = 0 THEN 1 ELSE 0 END), 0) AS out_of_stock_count
       FROM products
       WHERE is_active = TRUE`);
        const [recentMovements] = await db_1.pool.query(`SELECT im.id, im.product_id, p.name AS product_name, p.sku, im.order_id, o.order_number,
              im.movement_type, im.quantity_delta, im.previous_stock, im.new_stock, im.note, im.created_at
       FROM inventory_movements im
       JOIN products p ON im.product_id = p.id
       LEFT JOIN orders o ON im.order_id = o.id
       ORDER BY im.created_at DESC
       LIMIT 10`);
        const invTot = invTotalsRows[0] || {};
        // 7. Customer Insights
        const [custStatsRows] = await db_1.pool.query(`SELECT
        (SELECT COUNT(*) FROM customers) AS total_registered_customers,
        (SELECT COUNT(*) FROM customers WHERE created_at >= ? AND created_at < ?) AS new_customers_in_period,
        (SELECT COUNT(*) FROM (
          SELECT customer_id
          FROM orders
          WHERE order_status != 'cancelled' AND customer_id IS NOT NULL
          GROUP BY customer_id
          HAVING COUNT(*) >= 2
        ) rc) AS repeat_customers_all_time,
        (SELECT COUNT(DISTINCT customer_id)
         FROM orders
         WHERE created_at >= ? AND created_at < ? AND order_status != 'cancelled' AND customer_id IS NOT NULL) AS active_customers_in_period`, [currStartTs, currEndTs, currStartTs, currEndTs]);
        const custStats = custStatsRows[0] || {};
        const [districtRows] = await db_1.pool.query(`SELECT
        COALESCE(NULLIF(TRIM(district), ''), 'Unspecified') AS district,
        COUNT(*) AS customer_count
       FROM customers
       GROUP BY COALESCE(NULLIF(TRIM(district), ''), 'Unspecified')
       ORDER BY customer_count DESC
       LIMIT 6`);
        return res.json({
            success: true,
            data: {
                period: {
                    range: win.range,
                    start: win.start,
                    end: win.endInclusive,
                    previous_start: win.previousStart,
                    previous_end: win.previousEndInclusive,
                    span_days: win.spanDays,
                    grouping: win.grouping,
                    date_basis: 'orders.created_at',
                    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'local'
                },
                overview: {
                    paid_revenue: currPaidRevenue,
                    total_orders_placed: currTotalOrders,
                    paid_orders_count: currPaidOrders,
                    average_order_value: averageOrderValue,
                    upcoming_cod_revenue: currUpcomingCodRevenue,
                    upcoming_cod_orders_count: currUpcomingCodOrders,
                    new_customers: Number(custStats.new_customers_in_period || 0),
                    previous_period: {
                        paid_revenue: prevPaidRevenue,
                        total_orders_placed: prevTotalOrders,
                        paid_orders_count: prevPaidOrders
                    },
                    growth: {
                        revenue_growth_pct: calcGrowthPct(currPaidRevenue, prevPaidRevenue),
                        orders_growth_pct: calcGrowthPct(currTotalOrders, prevTotalOrders)
                    }
                },
                revenue_series: revenueSeries,
                category_performance: categoryRows.map((c) => ({
                    category_id: c.category_id,
                    category_name: c.category_name,
                    units_sold: Number(c.units_sold || 0),
                    paid_units_sold: Number(c.paid_units_sold || 0),
                    non_cancelled_item_revenue: Number(c.non_cancelled_item_revenue || 0),
                    paid_item_revenue: Number(c.paid_item_revenue || 0)
                })),
                top_products: topProductRows.map((p) => ({
                    product_id: p.product_id,
                    product_name: p.product_name,
                    sku: p.sku || null,
                    category_name: p.category_name,
                    units_sold: Number(p.units_sold || 0),
                    paid_units_sold: Number(p.paid_units_sold || 0),
                    non_cancelled_item_revenue: Number(p.non_cancelled_item_revenue || 0),
                    paid_item_revenue: Number(p.paid_item_revenue || 0)
                })),
                order_pipeline: {
                    scope: 'all_time_operational_snapshot',
                    status_counts: {
                        pending: Number(pipe.pending || 0),
                        confirmed: Number(pipe.confirmed || 0),
                        processing: Number(pipe.processing || 0),
                        shipped: Number(pipe.shipped || 0),
                        delivered: Number(pipe.delivered || 0),
                        cancelled: Number(pipe.cancelled || 0)
                    },
                    payment_method_counts: {
                        cod: Number(pipe.cod_orders || 0),
                        bank_transfer: Number(pipe.bank_transfer_orders || 0)
                    },
                    pending_bank_transfers: Number(pipe.pending_bank_transfers || 0)
                },
                inventory_insights: {
                    scope: 'current_snapshot',
                    low_stock_threshold: 5,
                    total_active_units: Number(invTot.total_active_units || 0),
                    low_stock_count: Number(invTot.low_stock_count || 0),
                    out_of_stock_count: Number(invTot.out_of_stock_count || 0),
                    low_stock_products: lowStockRows.map((r) => ({
                        ...r,
                        stock_quantity: Number(r.stock_quantity || 0)
                    })),
                    out_of_stock_products: outOfStockRows.map((r) => ({
                        ...r,
                        stock_quantity: Number(r.stock_quantity || 0)
                    })),
                    recent_movements: recentMovements
                },
                customer_insights: {
                    new_customers_in_period: Number(custStats.new_customers_in_period || 0),
                    total_registered_customers: Number(custStats.total_registered_customers || 0),
                    repeat_customers_all_time: Number(custStats.repeat_customers_all_time || 0),
                    repeat_customer_definition: 'Distinct customers with >= 2 non-cancelled orders',
                    active_customers_in_period: Number(custStats.active_customers_in_period || 0),
                    top_districts_scope: 'all_time_customer_snapshot',
                    top_districts: districtRows.map((d) => ({
                        district: d.district,
                        customer_count: Number(d.customer_count || 0)
                    }))
                }
            }
        });
    }
    catch (error) {
        console.error('Error fetching admin analytics:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch analytics data' });
    }
};
exports.getAdminAnalytics = getAdminAnalytics;
