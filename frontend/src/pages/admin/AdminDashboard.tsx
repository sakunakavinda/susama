import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAdminStore } from '../../store/useAdminStore';
import { API_BASE_URL } from '../../config/api';
import {
  HiOutlineCurrencyDollar,
  HiOutlineShoppingBag,
  HiOutlineUserGroup,
  HiOutlineReceiptPercent,
  HiOutlineExclamationTriangle,
  HiOutlineArrowRight,
  HiOutlinePlus,
  HiOutlineBuildingLibrary,
  HiOutlineArrowPath,
  HiOutlineCalendar,
  HiOutlineArrowTrendingUp,
  HiOutlineArrowTrendingDown,
  HiOutlineMinus,
  HiOutlineCube,
  HiOutlineChartBarSquare
} from 'react-icons/hi2';

type RangePreset = '7d' | '30d' | '90d' | 'custom';

interface RecentOrder {
  id: string;
  order_number: string;
  total_amount: number | string;
  order_status: string;
  payment_status: string;
  payment_method: string;
  bank_transfer_ref?: string | null;
  created_at: string;
  customer_name: string;
  customer_phone?: string | null;
}

interface AnalyticsData {
  period: {
    range: RangePreset;
    start: string;
    end: string;
    previous_start: string;
    previous_end: string;
    span_days: number;
    grouping: 'day' | 'week' | 'month';
    date_basis: string;
    timezone: string;
  };
  overview: {
    paid_revenue: number;
    total_orders_placed: number;
    paid_orders_count: number;
    average_order_value: number | null;
    upcoming_cod_revenue: number;
    upcoming_cod_orders_count: number;
    new_customers: number;
    previous_period: {
      paid_revenue: number;
      total_orders_placed: number;
      paid_orders_count: number;
    };
    growth: {
      revenue_growth_pct: number | null;
      orders_growth_pct: number | null;
    };
  };
  revenue_series: {
    period_key: string;
    label: string;
    paid_revenue: number;
    paid_orders_count: number;
    total_orders: number;
  }[];
  category_performance: {
    category_id: string | null;
    category_name: string;
    units_sold: number;
    paid_units_sold: number;
    non_cancelled_item_revenue: number;
    paid_item_revenue: number;
  }[];
  top_products: {
    product_id: string | null;
    product_name: string;
    sku: string | null;
    category_name: string;
    units_sold: number;
    paid_units_sold: number;
    non_cancelled_item_revenue: number;
    paid_item_revenue: number;
  }[];
  order_pipeline: {
    scope: string;
    status_counts: {
      pending: number;
      confirmed: number;
      processing: number;
      shipped: number;
      delivered: number;
      cancelled: number;
    };
    payment_method_counts: {
      cod: number;
      bank_transfer: number;
    };
    pending_bank_transfers: number;
  };
  inventory_insights: {
    scope: string;
    low_stock_threshold: number;
    total_active_units: number;
    low_stock_count: number;
    out_of_stock_count: number;
    low_stock_products: {
      id: string;
      name: string;
      sku: string | null;
      stock_quantity: number;
      is_in_stock: number | boolean;
    }[];
    out_of_stock_products: {
      id: string;
      name: string;
      sku: string | null;
      stock_quantity: number;
      is_in_stock: number | boolean;
    }[];
    recent_movements: any[];
  };
  customer_insights: {
    new_customers_in_period: number;
    total_registered_customers: number;
    repeat_customers_all_time: number;
    repeat_customer_definition: string;
    active_customers_in_period: number;
    top_districts_scope: string;
    top_districts: {
      district: string;
      customer_count: number;
    }[];
  };
}

const DONUT_COLORS = ['#B48346', '#F3C082', '#10B981', '#38BDF8', '#A78BFA', '#94A3B8'];

export default function AdminDashboard() {
  const { getAuthHeaders, adminUser } = useAdminStore();

  const [range, setRange] = useState<RangePreset>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [appliedCustom, setAppliedCustom] = useState<{ start: string; end: string } | null>(null);
  const [dateInputError, setDateInputError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [recentOrdersLoaded, setRecentOrdersLoaded] = useState(false);

  const [initialLoading, setInitialLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recentError, setRecentError] = useState<string | null>(null);

  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);

  const analyticsAbortRef = useRef<AbortController | null>(null);
  const statsAbortRef = useRef<AbortController | null>(null);
  const analyticsSeqRef = useRef(0);
  const statsSeqRef = useRef(0);

  const safeNumber = (val: unknown): number => {
    const num = Number(val);
    return Number.isFinite(num) ? num : 0;
  };

  const formatLKR = (amount: unknown) => {
    return new Intl.NumberFormat('en-LK', {
      style: 'currency',
      currency: 'LKR',
      maximumFractionDigits: 0
    }).format(safeNumber(amount));
  };

  const formatCompactLKR = (amount: number) => {
    if (amount >= 1_000_000) return `LKR ${(amount / 1_000_000).toFixed(1)}M`;
    if (amount >= 1_000) return `LKR ${(amount / 1_000).toFixed(0)}k`;
    return `LKR ${amount}`;
  };

  const formatOrderDate = (dateStr?: string | null) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-LK', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const fetchAnalytics = useCallback(
    async (
      targetRange: RangePreset,
      customWindow: { start: string; end: string } | null,
      isRefresh = false
    ) => {
      if (targetRange === 'custom' && !customWindow) return;

      if (analyticsAbortRef.current) {
        analyticsAbortRef.current.abort();
      }
      const controller = new AbortController();
      analyticsAbortRef.current = controller;
      const seq = ++analyticsSeqRef.current;

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setAnalyticsLoading(true);
      }
      setError(null);

      const minDelayPromise = isRefresh
        ? new Promise<void>((resolve) => setTimeout(resolve, 1000))
        : Promise.resolve();

      try {
        const params = new URLSearchParams({ range: targetRange });
        if (targetRange === 'custom' && customWindow) {
          params.set('start', customWindow.start);
          params.set('end', customWindow.end);
        }

        const [res] = await Promise.all([
          fetch(`${API_BASE_URL}/api/admin/analytics?${params.toString()}`, {
            headers: getAuthHeaders(),
            signal: controller.signal
          }),
          minDelayPromise
        ]);
        const body = await res.json();

        if (seq !== analyticsSeqRef.current) return;

        if (!res.ok || !body?.success || !body?.data) {
          throw new Error(body?.message || 'Unable to load analytics data.');
        }

        setAnalytics(body.data);
        setHoveredPointIdx(null);
      } catch (err: any) {
        if (err?.name === 'AbortError' || seq !== analyticsSeqRef.current) return;
        await minDelayPromise;
        if (seq !== analyticsSeqRef.current) return;
        setError(err?.message || 'Failed to fetch analytics data.');
      } finally {
        if (seq === analyticsSeqRef.current) {
          setAnalyticsLoading(false);
          setRefreshing(false);
          setInitialLoading(false);
        }
      }
    },
    [getAuthHeaders]
  );

  const fetchRecentStats = useCallback(async () => {
    if (statsAbortRef.current) {
      statsAbortRef.current.abort();
    }
    const controller = new AbortController();
    statsAbortRef.current = controller;
    const seq = ++statsSeqRef.current;
    setRecentError(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/stats`, {
        headers: getAuthHeaders(),
        signal: controller.signal
      });
      const body = await res.json();
      if (seq !== statsSeqRef.current) return;

      if (!res.ok || !body?.success || !body?.data) {
        throw new Error(body?.message || 'Unable to load recent orders.');
      }

      setRecentOrders(Array.isArray(body.data.recent_orders) ? body.data.recent_orders : []);
      setRecentOrdersLoaded(true);
    } catch (err: any) {
      if (err?.name === 'AbortError' || seq !== statsSeqRef.current) return;
      setRecentError(err?.message || 'Failed to load recent orders.');
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    if (range !== 'custom') {
      fetchAnalytics(range, null, false);
    } else if (appliedCustom) {
      fetchAnalytics('custom', appliedCustom, false);
    }
  }, [range, appliedCustom, fetchAnalytics]);

  useEffect(() => {
    fetchRecentStats();
    return () => {
      analyticsSeqRef.current++;
      statsSeqRef.current++;
      analyticsAbortRef.current?.abort();
      statsAbortRef.current?.abort();
    };
  }, [fetchRecentStats]);

  const handlePresetClick = (preset: RangePreset) => {
    setDateInputError(null);
    setRange(preset);
    if (preset === 'custom' && analytics?.period && !customStart && !customEnd) {
      setCustomStart(analytics.period.start);
      setCustomEnd(analytics.period.end);
    }
  };

  const handleApplyCustomRange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customStart || !customEnd) {
      setDateInputError('Please select both start and end dates.');
      return;
    }
    if (customStart > customEnd) {
      setDateInputError('Start date must be on or before end date.');
      return;
    }
    setDateInputError(null);
    setRange('custom');
    setAppliedCustom({ start: customStart, end: customEnd });
  };

  const handleRefreshAll = () => {
    if (range === 'custom' && !appliedCustom) {
      setDateInputError('Apply a custom date range before refreshing.');
      return;
    }
    fetchAnalytics(range, appliedCustom, true);
    fetchRecentStats();
  };

  const handleRetryInitial = () => {
    fetchAnalytics(range, appliedCustom, false);
    fetchRecentStats();
  };

  const currentFormattedDate = new Date().toLocaleDateString('en-LK', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const renderGrowthBadge = (pct: number | null) => {
    if (pct === null || pct === undefined || !Number.isFinite(pct)) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-full bg-stone-800 text-stone-400 border border-stone-700">
          <HiOutlineMinus className="w-3 h-3" />
          N/A vs prev
        </span>
      );
    }
    if (pct > 0) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-medium">
          <HiOutlineArrowTrendingUp className="w-3.5 h-3.5" />
          +{pct.toFixed(1)}% vs prev
        </span>
      );
    }
    if (pct < 0) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20 font-medium">
          <HiOutlineArrowTrendingDown className="w-3.5 h-3.5" />
          {pct.toFixed(1)}% vs prev
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-full bg-stone-800 text-stone-300 border border-stone-700">
        0.0% vs prev
      </span>
    );
  };

  const getOrderStatusBadge = (status: string) => {
    const normalized = (status || '').toLowerCase();
    switch (normalized) {
      case 'delivered':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      case 'shipped':
        return 'bg-sky-500/10 text-sky-400 border-sky-500/20';
      case 'processing':
        return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
      case 'confirmed':
        return 'bg-amber-500/10 text-amber-300 border-amber-500/20';
      case 'cancelled':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
      default:
        return 'bg-stone-800 text-stone-300 border-stone-700';
    }
  };

  const getPaymentStatusBadge = (status: string) => {
    const normalized = (status || '').toLowerCase();
    switch (normalized) {
      case 'paid':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      case 'pending_verification':
        return 'bg-amber-500/10 text-amber-300 border-amber-500/20';
      case 'failed':
      case 'refunded':
        return 'bg-rose-500/10 text-rose-400 border-rose-500/20';
      default:
        return 'bg-stone-800 text-stone-400 border-stone-700';
    }
  };

  if (initialLoading && !analytics) {
    return (
      <div className="space-y-7 animate-pulse">
        <div className="pb-6 border-b border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-3 w-28 bg-stone-800 rounded" />
            <div className="h-8 w-64 bg-stone-800 rounded" />
            <div className="h-3.5 w-80 bg-stone-800 rounded" />
          </div>
          <div className="flex gap-2">
            <div className="h-9 w-24 bg-stone-800 rounded-xl" />
            <div className="h-9 w-24 bg-stone-800 rounded-xl" />
            <div className="h-9 w-24 bg-stone-800 rounded-xl" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="bg-[#141820] border border-stone-800 rounded-2xl p-6 h-36" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-[#141820] border border-stone-800 rounded-2xl h-80" />
          <div className="bg-[#141820] border border-stone-800 rounded-2xl h-80" />
        </div>
        <div className="bg-[#141820] border border-stone-800 rounded-2xl h-72" />
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="space-y-8 text-stone-100">
        <div className="pb-6 border-b border-stone-800">
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-400 mb-1.5">
            <span className="font-mono uppercase tracking-widest text-[#B48346] font-semibold">Overview</span>
            <span>•</span>
            <span className="inline-flex items-center gap-1.5 font-mono text-stone-400">
              <HiOutlineCalendar className="w-3.5 h-3.5 text-[#B48346]" />
              {currentFormattedDate}
            </span>
          </div>
          <h1 className="font-heading text-2xl sm:text-3xl font-light text-stone-100 tracking-tight">
            Welcome back, {adminUser?.name || 'Administrator'}
          </h1>
        </div>

        <div className="bg-[#141820] border border-rose-500/30 rounded-2xl p-8 sm:p-10 text-center shadow-xl max-w-xl mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto mb-4">
            <HiOutlineExclamationTriangle className="w-6 h-6" />
          </div>
          <h2 className="font-heading text-xl font-normal text-white">
            Unable to Load Analytics Dashboard
          </h2>
          <p className="text-sm text-stone-300 mt-2">
            {error || 'We could not retrieve store analytics from the server. Please try again.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleRetryInitial}
              disabled={analyticsLoading}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#B48346] hover:bg-[#9E7037] text-white text-xs font-medium rounded-xl tracking-wide transition-colors disabled:opacity-60 cursor-pointer"
            >
              <HiOutlineArrowPath className={`w-4 h-4 ${analyticsLoading ? 'animate-spin' : ''}`} />
              <span>{analyticsLoading ? 'Retrying...' : 'Retry'}</span>
            </button>
            <Link
              to="/admin/orders"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium rounded-xl border border-stone-700 transition-colors"
            >
              <HiOutlineShoppingBag className="w-4 h-4 text-[#F3C082]" />
              <span>Go to Orders</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Derived data for SVG Revenue Area/Line Chart
  const series = analytics.revenue_series || [];
  const hasAnyRevenue = series.some((pt) => pt.paid_revenue > 0);
  const maxRevenue = Math.max(...series.map((pt) => pt.paid_revenue), 1);
  const chartW = 720;
  const chartH = 240;
  const padL = 68;
  const padR = 16;
  const padT = 16;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const chartPoints = series.map((pt, i) => {
    const x = series.length <= 1 ? padL + plotW / 2 : padL + (i / (series.length - 1)) * plotW;
    const y = padT + plotH - (pt.paid_revenue / maxRevenue) * plotH;
    return { ...pt, x, y, index: i };
  });

  const linePath =
    chartPoints.length > 0
      ? chartPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
      : '';
  const areaPath =
    chartPoints.length > 0
      ? `${linePath} L ${chartPoints[chartPoints.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${chartPoints[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  // Derived data for Sales by Category Donut Chart
  const categories = analytics.category_performance || [];
  const totalPaidCategoryRevenue = categories.reduce((sum, c) => sum + safeNumber(c.paid_item_revenue), 0);
  const paidCategories = categories.filter((c) => safeNumber(c.paid_item_revenue) > 0);

  let cumulativeFraction = 0;
  const donutSegments = paidCategories.map((cat, idx) => {
    const share = totalPaidCategoryRevenue > 0 ? cat.paid_item_revenue / totalPaidCategoryRevenue : 0;
    const startOffset = cumulativeFraction;
    cumulativeFraction += share;
    return {
      ...cat,
      sharePct: Number((share * 100).toFixed(1)),
      startOffset,
      fraction: share,
      color: DONUT_COLORS[idx % DONUT_COLORS.length]
    };
  });

  const pipeline = analytics.order_pipeline;
  const totalPipelineOrders =
    pipeline.status_counts.pending +
    pipeline.status_counts.confirmed +
    pipeline.status_counts.processing +
    pipeline.status_counts.shipped +
    pipeline.status_counts.delivered +
    pipeline.status_counts.cancelled;

  return (
    <div className="relative">
      {refreshing && (
        <div
          aria-live="polite"
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#0E1015]/60 backdrop-blur-[2px] pointer-events-auto"
        >
          <div className="bg-[#141820] border border-stone-700 rounded-2xl px-6 py-4 shadow-2xl flex items-center gap-3.5">
            <div className="w-6 h-6 border-2 border-[#B48346]/25 border-t-[#B48346] rounded-full animate-spin" />
            <div>
              <p className="text-xs font-mono uppercase tracking-wider text-[#F3C082] font-semibold">
                Reloading Analytics
              </p>
              <p className="text-[11px] text-stone-300">Syncing live store metrics...</p>
            </div>
          </div>
        </div>
      )}

      <div
        className={`space-y-7 text-stone-100 transition-all duration-300 ${
          refreshing ? 'blur-[2px] opacity-65 pointer-events-none select-none' : ''
        }`}
      >
        {/* 1. Dashboard Header & Date Controls */}
        <header className="pb-6 border-b border-stone-800 space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-400 mb-1.5">
                <span className="font-mono uppercase tracking-widest text-[#B48346] font-semibold">Overview</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-stone-300">
                  <HiOutlineCalendar className="w-3.5 h-3.5 text-[#B48346]" />
                  {currentFormattedDate}
                </span>
              </div>
              <h1 className="font-heading text-2xl sm:text-3xl font-light text-stone-100 tracking-tight">
                Welcome back, {adminUser?.name || 'Administrator'}
              </h1>
              <p className="text-xs sm:text-sm text-stone-300 mt-1">
                Reporting period:{' '}
                <span className="font-mono font-medium text-[#F3C082]">
                  {analytics.period.start} to {analytics.period.end}
                </span>{' '}
                <span className="text-xs text-stone-400">
                  ({analytics.period.span_days} days, grouped by {analytics.period.grouping})
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to="/admin/orders"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium rounded-xl tracking-wide border border-stone-700 transition-colors"
              >
                <HiOutlineShoppingBag className="w-4 h-4 text-[#F3C082]" />
                <span>View Orders</span>
              </Link>
              <Link
                to="/admin/products"
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#B48346] hover:bg-[#C79456] text-white text-xs font-medium rounded-xl tracking-wide transition-colors shadow-sm"
              >
                <HiOutlinePlus className="w-4 h-4" />
                <span>Add Product</span>
              </Link>
              <button
                type="button"
                onClick={handleRefreshAll}
                disabled={refreshing || analyticsLoading}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#141820] hover:bg-stone-800 text-stone-200 text-xs font-medium rounded-xl border border-stone-700 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <HiOutlineArrowPath
                  className={`w-4 h-4 text-[#F3C082] ${refreshing || analyticsLoading ? 'animate-spin' : ''}`}
                />
                <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {/* Date Range Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: '7d', label: 'Last 7 days' },
                  { key: '30d', label: 'Last 30 days' },
                  { key: '90d', label: 'Last 90 days' },
                  { key: 'custom', label: 'Custom range' }
                ] as { key: RangePreset; label: string }[]
              ).map((btn) => (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => handlePresetClick(btn.key)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-mono transition-colors cursor-pointer border ${
                    range === btn.key
                      ? 'bg-[#B48346] text-white border-[#B48346] shadow-sm'
                      : 'bg-[#141820] text-stone-300 border-stone-800 hover:border-[#B48346]/60'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
              {analyticsLoading && (
                <span className="text-xs font-mono text-[#F3C082] ml-1">Updating analytics...</span>
              )}
            </div>

            {range === 'custom' && (
              <form onSubmit={handleApplyCustomRange} className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  aria-label="Start date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="bg-[#141820] border border-stone-700 rounded-xl px-3 py-1.5 text-xs font-mono text-stone-100 focus:outline-none focus:border-[#B48346]"
                />
                <span className="text-xs text-stone-400">to</span>
                <input
                  type="date"
                  aria-label="End date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="bg-[#141820] border border-stone-700 rounded-xl px-3 py-1.5 text-xs font-mono text-stone-100 focus:outline-none focus:border-[#B48346]"
                />
                <button
                  type="submit"
                  disabled={analyticsLoading}
                  className="px-4 py-1.5 bg-[#B48346] hover:bg-[#C79456] text-white text-xs font-mono uppercase tracking-wider rounded-xl transition-colors cursor-pointer disabled:opacity-60"
                >
                  Apply
                </button>
              </form>
            )}
          </div>

          {dateInputError && <p className="text-xs text-rose-400 font-medium">{dateInputError}</p>}
        </header>

        {/* Refresh / Date Switch Error Banner (Preserves Last Valid Analytics) */}
        {error && (
          <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <HiOutlineExclamationTriangle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-rose-200">Unable to refresh analytics</h2>
                <p className="text-xs text-rose-300 mt-0.5">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => fetchAnalytics(range, appliedCustom, true)}
              disabled={refreshing || analyticsLoading}
              className="self-start sm:self-auto px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
            >
              {refreshing || analyticsLoading ? 'Retrying...' : 'Retry'}
            </button>
          </div>
        )}

        {/* 2. Four Primary KPI Cards */}
        <section aria-label="Primary analytics KPIs" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Paid Revenue */}
          <div className="bg-[#141820] border border-stone-800/90 rounded-2xl p-5 sm:p-6 hover:border-[#B48346]/40 transition-colors">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-mono uppercase tracking-wider text-stone-300">Total Paid Revenue</span>
              <div className="p-2.5 rounded-xl bg-amber-500/10 text-[#F3C082] border border-amber-500/20">
                <HiOutlineCurrencyDollar className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl xl:text-3xl font-heading font-light text-white tracking-tight tabular-nums">
              {formatLKR(analytics.overview.paid_revenue)}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              {renderGrowthBadge(analytics.overview.growth.revenue_growth_pct)}
              <span className="text-[11px] text-stone-400">
                {analytics.overview.paid_orders_count} paid order(s)
              </span>
            </div>
          </div>

          {/* Total Orders Placed */}
          <div className="bg-[#141820] border border-stone-800/90 rounded-2xl p-5 sm:p-6 hover:border-[#B48346]/40 transition-colors">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-mono uppercase tracking-wider text-stone-300">Total Orders</span>
              <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
                <HiOutlineShoppingBag className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl xl:text-3xl font-heading font-light text-white tracking-tight tabular-nums">
              {safeNumber(analytics.overview.total_orders_placed).toLocaleString('en-LK')}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              {renderGrowthBadge(analytics.overview.growth.orders_growth_pct)}
              <span className="text-[11px] text-stone-400">Orders placed in period</span>
            </div>
          </div>

          {/* Average Order Value + Upcoming Revenue (COD) Stacked Column */}
          <div className="grid grid-rows-2 gap-3 h-full">
            <div className="bg-[#141820] border border-stone-800/90 rounded-2xl px-4 py-3.5 hover:border-[#B48346]/40 transition-colors flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-stone-300">
                  Average Order Value
                </span>
                <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <HiOutlineReceiptPercent className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-2 mt-1">
                <div className="text-xl xl:text-2xl font-heading font-light text-white tracking-tight tabular-nums">
                  {analytics.overview.average_order_value !== null
                    ? formatLKR(analytics.overview.average_order_value)
                    : 'N/A'}
                </div>
                <span className="text-[10px] text-stone-400">Per paid order</span>
              </div>
            </div>

            <div className="bg-[#141820] border border-stone-800/90 rounded-2xl px-4 py-3.5 hover:border-[#B48346]/40 transition-colors flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-stone-300">
                  Upcoming Revenue (COD)
                </span>
                <div className="p-1.5 rounded-lg bg-amber-500/10 text-[#F3C082] border border-amber-500/20">
                  <HiOutlineCurrencyDollar className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline justify-between gap-2 mt-1">
                <div className="text-xl xl:text-2xl font-heading font-light text-[#F3C082] tracking-tight tabular-nums">
                  {formatLKR(analytics.overview.upcoming_cod_revenue)}
                </div>
                <span className="text-[10px] text-stone-400">
                  {safeNumber(analytics.overview.upcoming_cod_orders_count)} unpaid COD
                </span>
              </div>
            </div>
          </div>

          {/* New Customers */}
          <div className="bg-[#141820] border border-stone-800/90 rounded-2xl p-5 sm:p-6 hover:border-[#B48346]/40 transition-colors">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-mono uppercase tracking-wider text-stone-300">New Customers</span>
              <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
                <HiOutlineUserGroup className="w-5 h-5" />
              </div>
            </div>
            <div className="text-2xl xl:text-3xl font-heading font-light text-white tracking-tight tabular-nums">
              {safeNumber(analytics.overview.new_customers).toLocaleString('en-LK')}
            </div>
            <p className="text-[11px] text-stone-400 mt-3">Registered in selected period</p>
          </div>
        </section>

        {/* 3. Revenue Analytics Chart + Sales by Category */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Revenue Analytics Area/Line Chart (2 cols) */}
          <div className="lg:col-span-2 bg-[#141820] border border-stone-800/90 rounded-2xl p-5 sm:p-6 flex flex-col">
            <div className="mb-3">
              <h2 className="font-heading text-lg font-medium text-white">Revenue Analytics</h2>
              <p className="text-xs text-stone-400 mt-0.5">
                Paid, non-cancelled order revenue grouped by {analytics.period.grouping} (based on order creation date)
              </p>
            </div>

            <div className="mb-4 h-9 px-3.5 rounded-xl bg-[#0E1015] border border-stone-800 text-xs font-mono flex items-center justify-between gap-2 overflow-hidden">
              {hoveredPointIdx !== null && chartPoints[hoveredPointIdx] ? (
                <>
                  <span className="text-stone-300 truncate">
                    {chartPoints[hoveredPointIdx].label}:{' '}
                    <span className="font-semibold text-[#F3C082] tabular-nums">
                      {formatLKR(chartPoints[hoveredPointIdx].paid_revenue)}
                    </span>
                  </span>
                  <span className="text-stone-400 whitespace-nowrap tabular-nums">
                    {chartPoints[hoveredPointIdx].paid_orders_count} paid / {chartPoints[hoveredPointIdx].total_orders} total
                  </span>
                </>
              ) : (
                <span className="text-stone-500 text-[11px] truncate">
                  Hover over chart points to inspect daily/period paid revenue
                </span>
              )}
            </div>

            {series.length > 0 && hasAnyRevenue ? (
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  role="img"
                  aria-label="Paid revenue trend chart"
                  className="w-full h-56 sm:h-64 min-w-[460px]"
                  onMouseLeave={() => setHoveredPointIdx(null)}
                >
                  <defs>
                    <linearGradient id="susamaRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#B48346" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#B48346" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = padT + plotH - ratio * plotH;
                    const val = Math.round(maxRevenue * ratio);
                    return (
                      <g key={ratio}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={chartW - padR}
                          y2={y}
                          stroke="#292524"
                          strokeDasharray={ratio === 0 ? undefined : '4 4'}
                        />
                        <text
                          x={padL - 8}
                          y={y + 4}
                          textAnchor="end"
                          className="fill-stone-400 text-[10px] font-mono"
                        >
                          {formatCompactLKR(val)}
                        </text>
                      </g>
                    );
                  })}

                  <path d={areaPath} fill="url(#susamaRevenueGrad)" />
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#F3C082"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />

                  {chartPoints.map((pt, i) => {
                    const stepLabel = Math.max(1, Math.ceil(chartPoints.length / 7));
                    const showXLabel = i === 0 || i === chartPoints.length - 1 || i % stepLabel === 0;
                    const isHovered = hoveredPointIdx === i;
                    return (
                      <g key={pt.period_key}>
                        {showXLabel && (
                          <text
                            x={pt.x}
                            y={chartH - 8}
                            textAnchor="middle"
                            className="fill-stone-400 text-[10px] font-mono"
                          >
                            {pt.label}
                          </text>
                        )}
                        {isHovered && (
                          <line
                            x1={pt.x}
                            y1={padT}
                            x2={pt.x}
                            y2={padT + plotH}
                            stroke="#B48346"
                            strokeDasharray="3 3"
                          />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isHovered ? 5 : pt.paid_revenue > 0 ? 3.5 : 2}
                          fill={isHovered ? '#FFFFFF' : '#B48346'}
                          stroke="#141820"
                          strokeWidth="1.5"
                        />
                        <rect
                          x={pt.x - (series.length <= 1 ? plotW / 2 : plotW / Math.max((chartPoints.length - 1) * 2, 2))}
                          y={padT}
                          width={series.length <= 1 ? plotW : plotW / Math.max(chartPoints.length - 1, 1)}
                          height={plotH}
                          fill="transparent"
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredPointIdx(i)}
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>
            ) : (
              <div className="py-16 text-center bg-[#0E1015] rounded-xl border border-dashed border-stone-800">
                <HiOutlineChartBarSquare className="w-8 h-8 text-stone-500 mx-auto mb-2" />
                <p className="text-sm font-medium text-stone-200">No paid revenue in this period</p>
                <p className="text-xs text-stone-400 mt-1">
                  Paid, non-cancelled orders for {analytics.period.start} to {analytics.period.end} will appear here.
                </p>
              </div>
            )}
          </div>

          {/* Sales by Category Donut Chart (1 col) */}
          <div className="bg-[#141820] border border-stone-800/90 rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <h2 className="font-heading text-lg font-medium text-white">Sales by Category</h2>
              <p className="text-xs text-stone-400 mt-0.5">Paid item revenue contribution</p>
            </div>

            {donutSegments.length > 0 ? (
              <div className="my-4 space-y-5">
                <div className="flex items-center justify-center">
                  <svg viewBox="0 0 160 160" role="img" aria-label="Sales by category donut chart" className="w-40 h-40">
                    {donutSegments.map((seg) => {
                      const radius = 56;
                      const circumference = 2 * Math.PI * radius;
                      const dashLen = seg.fraction * circumference;
                      const dashOffset = -seg.startOffset * circumference;
                      return (
                        <circle
                          key={seg.category_name}
                          cx="80"
                          cy="80"
                          r={radius}
                          fill="transparent"
                          stroke={seg.color}
                          strokeWidth="20"
                          strokeDasharray={`${dashLen} ${circumference - dashLen}`}
                          strokeDashoffset={dashOffset}
                          transform="rotate(-90 80 80)"
                        />
                      );
                    })}
                    <text x="80" y="75" textAnchor="middle" className="fill-stone-400 text-[9px] font-mono uppercase">
                      Paid Items
                    </text>
                    <text x="80" y="92" textAnchor="middle" className="fill-stone-100 text-xs font-mono font-semibold">
                      {formatCompactLKR(totalPaidCategoryRevenue)}
                    </text>
                  </svg>
                </div>

                <div className="space-y-2.5">
                  {donutSegments.map((seg) => (
                    <div key={seg.category_name} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        <span className="font-medium text-stone-200 truncate">{seg.category_name}</span>
                      </div>
                      <div className="text-right font-mono flex-shrink-0">
                        <span className="font-semibold text-[#F3C082]">{formatLKR(seg.paid_item_revenue)}</span>
                        <span className="text-stone-400 ml-1.5">
                          ({seg.sharePct}%, {seg.paid_units_sold}u)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="my-6 py-10 px-4 text-center bg-[#0E1015] rounded-xl border border-dashed border-stone-800">
                <p className="text-sm font-medium text-stone-200">No paid category sales</p>
                <p className="text-xs text-stone-400 mt-1">
                  No paid order items recorded in the selected date range.
                </p>
              </div>
            )}

            {categories.some((c) => c.non_cancelled_item_revenue > c.paid_item_revenue) && (
              <p className="text-[11px] text-stone-400 pt-2 border-t border-stone-800">
                Note: Excludes unpaid non-cancelled orders from paid category share.
              </p>
            )}
          </div>
        </section>

        {/* 4. Order Pipeline (All-Time Operational Snapshot) */}
        <section
          aria-label="Order pipeline snapshot"
          className="bg-[#141820] border border-stone-800/90 rounded-2xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-heading text-lg font-medium text-white">Order Pipeline</h2>
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-stone-800 text-stone-300 border border-stone-700">
                  All-Time Snapshot
                </span>
              </div>
              <p className="text-xs text-stone-400 mt-0.5">
                Current operational distribution across fulfilment statuses and payment methods ({totalPipelineOrders}{' '}
                total orders)
              </p>
            </div>
            <Link
              to="/admin/orders"
              className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#B48346] hover:text-[#F3C082] font-semibold"
            >
              <span>Open Pipeline</span>
              <HiOutlineArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Pending', count: pipeline.status_counts.pending, tone: 'border-stone-700 bg-[#0E1015] text-stone-200' },
              { label: 'Confirmed', count: pipeline.status_counts.confirmed, tone: 'border-amber-500/30 bg-amber-500/10 text-amber-300' },
              { label: 'Processing', count: pipeline.status_counts.processing, tone: 'border-purple-500/30 bg-purple-500/10 text-purple-300' },
              { label: 'Shipped', count: pipeline.status_counts.shipped, tone: 'border-sky-500/30 bg-sky-500/10 text-sky-300' },
              { label: 'Delivered', count: pipeline.status_counts.delivered, tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' },
              { label: 'Cancelled', count: pipeline.status_counts.cancelled, tone: 'border-rose-500/30 bg-rose-500/10 text-rose-300' }
            ].map((item) => (
              <Link
                key={item.label}
                to="/admin/orders"
                className={`rounded-xl p-3.5 border transition-colors hover:border-[#B48346] ${item.tone}`}
              >
                <span className="block text-[10px] font-mono uppercase tracking-wider opacity-80">{item.label}</span>
                <span className="mt-1 block text-2xl font-heading font-light tabular-nums">{item.count}</span>
              </Link>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            <div className="rounded-xl p-4 bg-[#0E1015] border border-stone-800 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-mono uppercase text-stone-400 block">Cash on Delivery</span>
                <span className="text-xl font-heading font-light text-white tabular-nums">
                  {pipeline.payment_method_counts.cod}
                </span>
              </div>
              <span className="text-xs font-mono text-stone-400">All-time orders</span>
            </div>

            <div className="rounded-xl p-4 bg-[#0E1015] border border-stone-800 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-mono uppercase text-stone-400 block">Bank Transfers</span>
                <span className="text-xl font-heading font-light text-white tabular-nums">
                  {pipeline.payment_method_counts.bank_transfer}
                </span>
              </div>
              <span className="text-xs font-mono text-stone-400">All-time orders</span>
            </div>

            <Link
              to="/admin/orders"
              className={`group rounded-xl p-4 border flex items-center justify-between transition-colors ${
                pipeline.pending_bank_transfers > 0
                  ? 'bg-amber-500/10 border-amber-500/30 hover:border-[#B48346]'
                  : 'bg-[#0E1015] border-stone-800 hover:border-[#B48346]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 rounded-xl bg-[#141820] border border-amber-500/30 text-amber-300 flex-shrink-0">
                  <HiOutlineBuildingLibrary className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-mono uppercase text-amber-300 font-semibold block">
                    Pending Slip Verification
                  </span>
                  <span className="text-xs text-stone-300">
                    {pipeline.pending_bank_transfers > 0 ? 'Review submitted bank proofs' : 'No pending slips'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="text-2xl font-heading font-light text-white tabular-nums">
                  {pipeline.pending_bank_transfers}
                </span>
                <HiOutlineArrowRight className="w-4 h-4 text-amber-300 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>
          </div>
        </section>

        {/* 5. Top-Selling Products + Inventory & Customer Insights */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Top-Selling Products (2 cols) */}
          <div className="lg:col-span-2 bg-[#141820] border border-stone-800/90 rounded-2xl overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-stone-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-lg font-medium text-white">Top-Selling Products</h2>
                <p className="text-xs text-stone-400 mt-0.5">
                  Ranked by non-cancelled units sold in selected period; paid item revenue shown separately
                </p>
              </div>
              <Link
                to="/admin/products"
                className="text-xs font-mono uppercase tracking-wider text-[#B48346] hover:text-[#F3C082] font-semibold"
              >
                Catalog →
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0E1015] text-stone-300 font-mono uppercase tracking-wider border-b border-stone-800">
                  <tr>
                    <th className="py-3 px-5">Product</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Total Units</th>
                    <th className="py-3 px-4 text-right">Paid Units</th>
                    <th className="py-3 px-5 text-right">Paid Item Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-800/60">
                  {analytics.top_products.length > 0 ? (
                    analytics.top_products.map((prod, idx) => (
                      <tr key={`${prod.product_id || prod.product_name}-${idx}`} className="hover:bg-stone-800/30">
                        <td className="py-3.5 px-5">
                          <p className="font-medium text-stone-100">{prod.product_name}</p>
                          {prod.sku && <p className="text-[11px] font-mono text-stone-400">SKU: {prod.sku}</p>}
                        </td>
                        <td className="py-3.5 px-4 text-stone-300 whitespace-nowrap">{prod.category_name}</td>
                        <td className="py-3.5 px-4 text-right font-mono text-stone-300 tabular-nums">
                          {prod.units_sold}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-emerald-400 tabular-nums">
                          {prod.paid_units_sold}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono font-semibold text-[#F3C082] tabular-nums whitespace-nowrap">
                          {formatLKR(prod.paid_item_revenue)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-10 px-6 text-center text-stone-400">
                        No non-cancelled product sales recorded in this period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Inventory & Customer Insights Column */}
          <div className="space-y-6">
            {/* Inventory Insights */}
            <div className="bg-[#141820] border border-stone-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-heading text-lg font-medium text-white">Inventory Alerts</h2>
                  <p className="text-xs text-stone-400">Current active catalog snapshot</p>
                </div>
                <Link
                  to="/admin/products"
                  className="text-xs font-mono uppercase tracking-wider text-[#B48346] hover:text-[#F3C082] font-semibold"
                >
                  Manage →
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-3 rounded-xl bg-[#0E1015] border border-stone-800">
                  <span className="block text-[10px] font-mono uppercase text-stone-400">Active Units</span>
                  <span className="text-lg font-heading font-light text-white tabular-nums">
                    {analytics.inventory_insights.total_active_units}
                  </span>
                </div>
                <div
                  className={`p-3 rounded-xl border ${
                    analytics.inventory_insights.low_stock_count > 0
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                      : 'bg-[#0E1015] border-stone-800 text-stone-200'
                  }`}
                >
                  <span className="block text-[10px] font-mono uppercase opacity-80">Low Stock</span>
                  <span className="text-lg font-heading font-light tabular-nums">
                    {analytics.inventory_insights.low_stock_count}
                  </span>
                </div>
                <div
                  className={`p-3 rounded-xl border ${
                    analytics.inventory_insights.out_of_stock_count > 0
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                      : 'bg-[#0E1015] border-stone-800 text-stone-200'
                  }`}
                >
                  <span className="block text-[10px] font-mono uppercase opacity-80">Out of Stock</span>
                  <span className="text-lg font-heading font-light tabular-nums">
                    {analytics.inventory_insights.out_of_stock_count}
                  </span>
                </div>
              </div>

              {analytics.inventory_insights.out_of_stock_products.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-mono uppercase text-rose-400 font-semibold">Out of Stock</p>
                  {analytics.inventory_insights.out_of_stock_products.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between text-xs p-2 rounded-lg bg-rose-500/10 border border-rose-500/20"
                    >
                      <span className="font-medium text-rose-200 truncate pr-2">{item.name}</span>
                      <span className="font-mono text-rose-300 flex-shrink-0">0 left</span>
                    </div>
                  ))}
                </div>
              )}

              {analytics.inventory_insights.low_stock_products.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-mono uppercase text-amber-300 font-semibold">
                    Low Stock (≤ {analytics.inventory_insights.low_stock_threshold})
                  </p>
                  {analytics.inventory_insights.low_stock_products.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between text-xs p-2 rounded-lg bg-amber-500/10 border border-amber-500/20"
                    >
                      <span className="font-medium text-amber-200 truncate pr-2">{item.name}</span>
                      <span className="font-mono text-amber-300 flex-shrink-0">{item.stock_quantity} left</span>
                    </div>
                  ))}
                </div>
              )}

              {analytics.inventory_insights.out_of_stock_products.length === 0 &&
                analytics.inventory_insights.low_stock_products.length === 0 && (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 flex items-center gap-2">
                    <HiOutlineCube className="w-4 h-4 flex-shrink-0" />
                    <span>All active catalog stock levels are healthy.</span>
                  </div>
                )}
            </div>

            {/* Customer Insights */}
            <div className="bg-[#141820] border border-stone-800/90 rounded-2xl p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-heading text-lg font-medium text-white">Customer Insights</h2>
                <p className="text-xs text-stone-400">Registered customer metrics &amp; top districts</p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#0E1015] border border-stone-800">
                  <span className="block text-[10px] font-mono uppercase text-stone-400">Total (All-Time)</span>
                  <span className="text-xl font-heading font-light text-white tabular-nums">
                    {analytics.customer_insights.total_registered_customers}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0E1015] border border-stone-800">
                  <span className="block text-[10px] font-mono uppercase text-stone-400">Repeat (All-Time)</span>
                  <span className="text-xl font-heading font-light text-white tabular-nums">
                    {analytics.customer_insights.repeat_customers_all_time}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0E1015] border border-stone-800">
                  <span className="block text-[10px] font-mono uppercase text-stone-400">New (Period)</span>
                  <span className="text-xl font-heading font-light text-white tabular-nums">
                    {analytics.customer_insights.new_customers_in_period}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#0E1015] border border-stone-800">
                  <span className="block text-[10px] font-mono uppercase text-stone-400">Active (Period)</span>
                  <span className="text-xl font-heading font-light text-white tabular-nums">
                    {analytics.customer_insights.active_customers_in_period}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-stone-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase text-stone-400">Top Districts</span>
                  <span className="text-[10px] font-mono text-stone-500">All-Time</span>
                </div>
                {analytics.customer_insights.top_districts.length > 0 ? (
                  <div className="space-y-1.5">
                    {analytics.customer_insights.top_districts.map((d) => (
                      <div key={d.district} className="flex items-center justify-between text-xs">
                        <span className="text-stone-300">{d.district}</span>
                        <span className="font-mono font-semibold text-[#F3C082]">{d.customer_count}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-stone-400">No district records available.</p>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 6. Recent Orders (Preserved from GET /api/admin/stats) */}
        <section
          aria-label="Recent orders"
          className="bg-[#141820] border border-stone-800/90 rounded-2xl overflow-hidden shadow-xl"
        >
          <div className="p-5 sm:p-6 border-b border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-lg font-medium text-white">Recent Orders</h2>
              <p className="text-xs text-stone-400 mt-0.5">Six most recent orders across the store</p>
            </div>
            <Link
              to="/admin/orders"
              className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#B48346] hover:text-[#F3C082] font-semibold transition-colors"
            >
              <span>View All</span>
              <HiOutlineArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {recentError && (
            <div className="p-4 bg-rose-500/10 border-b border-rose-500/20 text-xs text-rose-300 flex items-center justify-between gap-2">
              <span>{recentError}</span>
              <button type="button" onClick={fetchRecentStats} className="font-mono underline cursor-pointer">
                Retry
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E1015] text-stone-300 font-mono uppercase tracking-wider border-b border-stone-800">
                <tr>
                  <th className="py-3.5 px-5 sm:px-6">Order #</th>
                  <th className="py-3.5 px-5 sm:px-6">Customer</th>
                  <th className="py-3.5 px-5 sm:px-6">Date</th>
                  <th className="py-3.5 px-5 sm:px-6">Amount</th>
                  <th className="py-3.5 px-5 sm:px-6">Order Status</th>
                  <th className="py-3.5 px-5 sm:px-6">Payment Status</th>
                  <th className="py-3.5 px-5 sm:px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-800/60">
                {recentOrders.length > 0 ? (
                  recentOrders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-stone-800/30 transition-colors">
                      <td className="py-4 px-5 sm:px-6 font-mono font-medium text-stone-200 whitespace-nowrap">
                        {ord.order_number || '—'}
                      </td>
                      <td className="py-4 px-5 sm:px-6">
                        <p className="font-medium text-stone-100">{ord.customer_name || 'Guest Customer'}</p>
                        {ord.customer_phone && (
                          <p className="text-[11px] text-stone-400 font-mono">{ord.customer_phone}</p>
                        )}
                      </td>
                      <td className="py-4 px-5 sm:px-6 font-mono text-stone-300 whitespace-nowrap">
                        {formatOrderDate(ord.created_at)}
                      </td>
                      <td className="py-4 px-5 sm:px-6 font-mono font-medium text-[#F3C082] whitespace-nowrap">
                        {formatLKR(ord.total_amount)}
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center text-[11px] font-mono uppercase px-2.5 py-0.5 rounded-full border ${getOrderStatusBadge(
                            ord.order_status
                          )}`}
                        >
                          {ord.order_status || 'pending'}
                        </span>
                      </td>
                      <td className="py-4 px-5 sm:px-6 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center text-[11px] font-mono uppercase px-2.5 py-0.5 rounded-full border ${getPaymentStatusBadge(
                            ord.payment_status
                          )}`}
                        >
                          {ord.payment_status === 'pending_verification'
                            ? 'Pending Verification'
                            : ord.payment_status || 'unpaid'}
                        </span>
                      </td>
                      <td className="py-4 px-5 sm:px-6 text-right whitespace-nowrap">
                        <Link
                          to={`/admin/orders?search=${encodeURIComponent(ord.order_number || '')}`}
                          className="text-xs text-[#B48346] hover:text-[#F3C082] font-mono uppercase tracking-wider hover:underline"
                        >
                          Manage
                        </Link>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-12 px-6 text-center">
                      <p className="text-sm font-medium text-stone-300">
                        {recentOrdersLoaded ? 'No recent orders found' : 'Loading recent orders...'}
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
