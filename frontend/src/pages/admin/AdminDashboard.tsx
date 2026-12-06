import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAdminStore } from '../../store/useAdminStore';
import { API_BASE_URL } from '../../config/api';
import {
  HiOutlineCurrencyDollar,
  HiOutlineShoppingBag,
  HiOutlineClock,
  HiOutlineCube,
  HiOutlineExclamationTriangle,
  HiOutlineArrowRight,
  HiOutlinePlus,
  HiOutlineBuildingLibrary,
  HiOutlineUserGroup,
  HiOutlineEnvelope,
  HiOutlineArrowPath,
  HiOutlineCalendar
} from 'react-icons/hi2';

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

interface DashboardStats {
  total_revenue: number;
  total_orders: number;
  pending_orders: number;
  pending_bank_transfers: number;
  total_products: number;
  low_stock_count: number;
  total_customers: number;
  total_subscribers: number;
  recent_orders: RecentOrder[];
}

export default function AdminDashboard() {
  const { getAuthHeaders, adminUser } = useAdminStore();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fetchSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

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

  const fetchStats = useCallback(
    async (isRefresh = false) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = ++fetchSeqRef.current;

      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await fetch(`${API_BASE_URL}/api/admin/stats`, {
          headers: getAuthHeaders(),
          signal: controller.signal
        });
        const data = await res.json();

        if (seq !== fetchSeqRef.current) return;

        if (!res.ok || !data?.success || !data?.data) {
          throw new Error(data?.message || 'Unable to load dashboard statistics.');
        }

        const payload = data.data;
        setStats({
          total_revenue: safeNumber(payload.total_revenue),
          total_orders: safeNumber(payload.total_orders),
          pending_orders: safeNumber(payload.pending_orders),
          pending_bank_transfers: safeNumber(payload.pending_bank_transfers),
          total_products: safeNumber(payload.total_products),
          low_stock_count: safeNumber(payload.low_stock_count),
          total_customers: safeNumber(payload.total_customers),
          total_subscribers: safeNumber(payload.total_subscribers),
          recent_orders: Array.isArray(payload.recent_orders) ? payload.recent_orders : []
        });
      } catch (err: any) {
        if (err?.name === 'AbortError' || seq !== fetchSeqRef.current) return;
        setError(err?.message || 'Failed to fetch dashboard statistics.');
      } finally {
        if (seq === fetchSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [getAuthHeaders]
  );

  useEffect(() => {
    fetchStats(false);
    return () => {
      fetchSeqRef.current++;
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
    };
  }, [fetchStats]);

  const currentFormattedDate = new Date().toLocaleDateString('en-LK', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const getOrderStatusBadge = (status: string) => {
    const normalized = (status || '').toLowerCase();
    switch (normalized) {
      case 'delivered':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'shipped':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      case 'processing':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'confirmed':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'cancelled':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-stone-100 text-stone-700 border-stone-200';
    }
  };

  const getPaymentStatusBadge = (status: string) => {
    const normalized = (status || '').toLowerCase();
    switch (normalized) {
      case 'paid':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'pending_verification':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'failed':
      case 'refunded':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-stone-100 text-stone-600 border-stone-200';
    }
  };

  if (loading && !stats) {
    return (
      <div className="space-y-8 animate-pulse">
        <div className="pb-6 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="h-3 w-28 bg-stone-200 rounded" />
            <div className="h-8 w-64 bg-stone-200 rounded" />
            <div className="h-3.5 w-80 bg-stone-200 rounded" />
          </div>
          <div className="flex gap-2.5">
            <div className="h-10 w-28 bg-stone-200 rounded-xl" />
            <div className="h-10 w-28 bg-stone-200 rounded-xl" />
            <div className="h-10 w-24 bg-stone-200 rounded-xl" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="bg-white border border-stone-200 rounded-2xl p-6 h-36" />
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 h-28" />
          <div className="bg-white border border-stone-200 rounded-2xl p-6 h-28" />
        </div>
        <div className="bg-white border border-stone-200 rounded-2xl h-72" />
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="space-y-8 text-stone-900">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-stone-200/90">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 mb-1.5">
              <span className="font-mono uppercase tracking-widest text-[#B48346] font-semibold">Overview</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-stone-500">
                <HiOutlineCalendar className="w-3.5 h-3.5 text-[#B48346]" />
                {currentFormattedDate}
              </span>
            </div>
            <h1 className="font-heading text-2xl sm:text-3xl font-normal text-stone-900 tracking-tight">
              Welcome back, {adminUser?.name || 'Administrator'}
            </h1>
            <p className="text-sm text-stone-600 mt-1">
              Monitor store revenue, order pipeline activity, payment verifications and inventory health.
            </p>
          </div>
        </div>

        <div className="bg-white border border-rose-200 rounded-2xl p-8 sm:p-10 text-center shadow-xs max-w-xl mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto mb-4">
            <HiOutlineExclamationTriangle className="w-6 h-6" />
          </div>
          <h2 className="font-heading text-xl font-semibold text-stone-900">
            Unable to Load Dashboard Metrics
          </h2>
          <p className="text-sm text-stone-600 mt-2">
            {error || 'We could not retrieve live dashboard metrics from the server. Please try again.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fetchStats(false)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#B48346] hover:bg-[#9E7037] text-white text-xs font-medium rounded-xl tracking-wide transition-colors disabled:opacity-60 cursor-pointer"
            >
              <HiOutlineArrowPath className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Retrying...' : 'Retry'}</span>
            </button>
            <Link
              to="/admin/orders"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-stone-50 text-stone-700 text-xs font-medium rounded-xl border border-stone-200 transition-colors"
            >
              <HiOutlineShoppingBag className="w-4 h-4 text-stone-500" />
              <span>Go to Orders</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 text-stone-900">
      {/* A. Welcome Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-stone-200/90">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 mb-1.5">
            <span className="font-mono uppercase tracking-widest text-[#B48346] font-semibold">Overview</span>
            <span>•</span>
            <span className="inline-flex items-center gap-1.5 font-mono text-stone-500">
              <HiOutlineCalendar className="w-3.5 h-3.5 text-[#B48346]" />
              {currentFormattedDate}
            </span>
          </div>
          <h1 className="font-heading text-2xl sm:text-3xl font-normal text-stone-900 tracking-tight">
            Welcome back, {adminUser?.name || 'Administrator'}
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Monitor store revenue, order pipeline activity, payment verifications and inventory health.
          </p>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/admin/orders"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0E1015] hover:bg-[#141820] text-white text-xs font-medium rounded-xl tracking-wide transition-colors shadow-xs"
          >
            <HiOutlineShoppingBag className="w-4 h-4 text-[#F3C082]" />
            <span>View Orders</span>
          </Link>
          <Link
            to="/admin/products"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#B48346] hover:bg-[#9E7037] text-white text-xs font-medium rounded-xl tracking-wide transition-colors shadow-xs"
          >
            <HiOutlinePlus className="w-4 h-4" />
            <span>Add Product</span>
          </Link>
          <button
            type="button"
            onClick={() => fetchStats(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-stone-50 text-stone-700 text-xs font-medium rounded-xl border border-stone-200 transition-colors shadow-2xs disabled:opacity-60 cursor-pointer"
          >
            <HiOutlineArrowPath className={`w-4 h-4 text-stone-500 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Error State Banner */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <HiOutlineExclamationTriangle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-rose-900">Unable to load dashboard metrics</h2>
              <p className="text-xs text-rose-700 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => fetchStats(true)}
            disabled={refreshing}
            className="self-start sm:self-auto px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
          >
            {refreshing ? 'Retrying...' : 'Retry'}
          </button>
        </div>
      )}

      {/* B. Primary KPI Cards */}
      <section aria-label="Primary business KPIs" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* 1. Total Revenue */}
        <div className="bg-white border border-stone-200/90 rounded-2xl p-5 sm:p-6 shadow-xs hover:border-[#B48346]/50 transition-colors">
          <div className="flex items-center justify-between mb-3.5">
            <span className="text-xs font-mono uppercase tracking-wider text-stone-500">Total Revenue</span>
            <div className="p-2.5 rounded-xl bg-[#B48346]/10 text-[#B48346]">
              <HiOutlineCurrencyDollar className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl xl:text-3xl font-heading font-semibold text-stone-900 tracking-tight tabular-nums">
            {formatLKR(stats?.total_revenue)}
          </div>
          <p className="text-xs text-stone-500 mt-2">Paid, non-cancelled orders</p>
        </div>

        {/* 2. Total Orders */}
        <div className="bg-white border border-stone-200/90 rounded-2xl p-5 sm:p-6 shadow-xs hover:border-[#B48346]/50 transition-colors">
          <div className="flex items-center justify-between mb-3.5">
            <span className="text-xs font-mono uppercase tracking-wider text-stone-500">Total Orders</span>
            <div className="p-2.5 rounded-xl bg-stone-100 text-stone-700">
              <HiOutlineShoppingBag className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl xl:text-3xl font-heading font-semibold text-stone-900 tracking-tight tabular-nums">
            {safeNumber(stats?.total_orders).toLocaleString('en-LK')}
          </div>
          <p className="text-xs text-stone-500 mt-2">All recorded customer orders</p>
        </div>

        {/* 3. Pending Orders */}
        <div className="bg-white border border-stone-200/90 rounded-2xl p-5 sm:p-6 shadow-xs hover:border-[#B48346]/50 transition-colors">
          <div className="flex items-center justify-between mb-3.5">
            <span className="text-xs font-mono uppercase tracking-wider text-stone-500">Pending Orders</span>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-700">
              <HiOutlineClock className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl xl:text-3xl font-heading font-semibold text-stone-900 tracking-tight tabular-nums">
            {safeNumber(stats?.pending_orders).toLocaleString('en-LK')}
          </div>
          <p className="text-xs text-stone-500 mt-2">Awaiting confirmation or verification</p>
        </div>

        {/* 4. Active Products */}
        <div className="bg-white border border-stone-200/90 rounded-2xl p-5 sm:p-6 shadow-xs hover:border-[#B48346]/50 transition-colors">
          <div className="flex items-center justify-between mb-3.5">
            <span className="text-xs font-mono uppercase tracking-wider text-stone-500">Active Products</span>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700">
              <HiOutlineCube className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl xl:text-3xl font-heading font-semibold text-stone-900 tracking-tight tabular-nums">
            {safeNumber(stats?.total_products).toLocaleString('en-LK')}
          </div>
          <p className="text-xs text-stone-500 mt-2">Published items in catalog</p>
        </div>
      </section>

      {/* C. Operational Attention */}
      <section aria-label="Operational attention" className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Pending Bank Transfers */}
        <Link
          to="/admin/orders"
          className={`group bg-white rounded-2xl p-5 sm:p-6 border shadow-xs flex items-center justify-between gap-4 transition-all ${
            safeNumber(stats?.pending_bank_transfers) > 0
              ? 'border-amber-300/90 hover:border-[#B48346]'
              : 'border-stone-200/90 hover:border-[#B48346]/60'
          }`}
        >
          <div className="flex items-center gap-4 min-w-0">
            <div
              className={`p-3 rounded-xl flex-shrink-0 ${
                safeNumber(stats?.pending_bank_transfers) > 0
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : 'bg-stone-100 text-stone-600 border border-stone-200'
              }`}
            >
              <HiOutlineBuildingLibrary className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-stone-900">Pending Bank Transfers</h2>
                {safeNumber(stats?.pending_bank_transfers) > 0 && (
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                    Action Needed
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-600 mt-1">
                {safeNumber(stats?.pending_bank_transfers) > 0
                  ? `${safeNumber(stats?.pending_bank_transfers)} bank transfer order(s) awaiting slip verification`
                  : 'All bank transfer payments are verified'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-shrink-0">
            <span className="text-2xl font-heading font-semibold text-stone-900">
              {safeNumber(stats?.pending_bank_transfers)}
            </span>
            <HiOutlineArrowRight className="w-4 h-4 text-stone-400 group-hover:text-[#B48346] group-hover:translate-x-0.5 transition-all" />
          </div>
        </Link>

        {/* Low Stock Items */}
        <Link
          to="/admin/products"
          className={`group bg-white rounded-2xl p-5 sm:p-6 border shadow-xs flex items-center justify-between gap-4 transition-all ${
            safeNumber(stats?.low_stock_count) > 0
              ? 'border-rose-300/90 hover:border-[#B48346]'
              : 'border-stone-200/90 hover:border-[#B48346]/60'
          }`}
        >
          <div className="flex items-center gap-4 min-w-0">
            <div
              className={`p-3 rounded-xl flex-shrink-0 ${
                safeNumber(stats?.low_stock_count) > 0
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}
            >
              <HiOutlineExclamationTriangle className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-stone-900">Low Stock Items</h2>
                {safeNumber(stats?.low_stock_count) > 0 && (
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold">
                    Restock Alert
                  </span>
                )}
              </div>
              <p className="text-xs text-stone-600 mt-1">
                {safeNumber(stats?.low_stock_count) > 0
                  ? `${safeNumber(stats?.low_stock_count)} active product(s) with 5 or fewer units remaining`
                  : 'All active catalog stock levels are healthy'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-shrink-0">
            <span className="text-2xl font-heading font-semibold text-stone-900">
              {safeNumber(stats?.low_stock_count)}
            </span>
            <HiOutlineArrowRight className="w-4 h-4 text-stone-400 group-hover:text-[#B48346] group-hover:translate-x-0.5 transition-all" />
          </div>
        </Link>
      </section>

      {/* D. Recent Orders */}
      <section
        aria-label="Recent orders"
        className="bg-white border border-stone-200/90 rounded-2xl overflow-hidden shadow-xs"
      >
        <div className="p-5 sm:p-6 border-b border-stone-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-semibold text-stone-900">Recent Orders</h2>
            <p className="text-xs text-stone-500 mt-0.5">Six most recent orders across the store</p>
          </div>
          <Link
            to="/admin/orders"
            className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#B48346] hover:text-[#966730] font-semibold transition-colors"
          >
            <span>View All</span>
            <HiOutlineArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-stone-500 font-mono uppercase tracking-wider border-b border-stone-200">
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
            <tbody className="divide-y divide-stone-100">
              {stats?.recent_orders && stats.recent_orders.length > 0 ? (
                stats.recent_orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-[#FAF9F6] transition-colors">
                    <td className="py-4 px-5 sm:px-6 font-mono font-semibold text-stone-900 whitespace-nowrap">
                      {ord.order_number || '—'}
                    </td>
                    <td className="py-4 px-5 sm:px-6">
                      <p className="font-medium text-stone-900">{ord.customer_name || 'Guest Customer'}</p>
                      {ord.customer_phone && (
                        <p className="text-[11px] text-stone-500 font-mono">{ord.customer_phone}</p>
                      )}
                    </td>
                    <td className="py-4 px-5 sm:px-6 font-mono text-stone-600 whitespace-nowrap">
                      {formatOrderDate(ord.created_at)}
                    </td>
                    <td className="py-4 px-5 sm:px-6 font-mono font-semibold text-stone-900 whitespace-nowrap">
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
                        className="text-xs text-[#B48346] hover:text-[#966730] font-mono uppercase tracking-wider font-semibold hover:underline"
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 px-6 text-center">
                    <p className="text-sm font-medium text-stone-700">No recent orders found</p>
                    <p className="text-xs text-stone-500 mt-1">
                      Customer orders will appear here as soon as they are placed.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* E. Audience Summary */}
      <section aria-label="Audience summary" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white/80 border border-stone-200/80 rounded-xl p-4 sm:p-5 flex items-center gap-4">
          <div className="p-2.5 bg-stone-100 rounded-xl text-[#B48346]">
            <HiOutlineUserGroup className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-stone-500">Total Customers</p>
            <p className="text-xl font-heading font-semibold text-stone-900">
              {safeNumber(stats?.total_customers).toLocaleString('en-LK')}
            </p>
          </div>
        </div>

        <Link
          to="/admin/newsletter"
          className="group bg-white/80 border border-stone-200/80 hover:border-[#B48346]/50 rounded-xl p-4 sm:p-5 flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-center gap-4">
            <div className="p-2.5 bg-stone-100 rounded-xl text-[#B48346]">
              <HiOutlineEnvelope className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-stone-500">VIP Subscribers</p>
              <p className="text-xl font-heading font-semibold text-stone-900">
                {safeNumber(stats?.total_subscribers).toLocaleString('en-LK')}
              </p>
            </div>
          </div>
          <HiOutlineArrowRight className="w-4 h-4 text-stone-400 group-hover:text-[#B48346] transition-colors" />
        </Link>
      </section>
    </div>
  );
}
