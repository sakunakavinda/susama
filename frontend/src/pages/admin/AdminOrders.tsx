import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAdminStore } from '../../store/useAdminStore';
import { API_BASE_URL } from '../../config/api';
import {
  HiOutlineMagnifyingGlass,
  HiOutlineFunnel,
  HiOutlineXMark,
  HiOutlineCheckCircle,
  HiOutlineBanknotes,
  HiOutlinePhone,
  HiOutlineEnvelope,
  HiOutlinePencilSquare
} from 'react-icons/hi2';

export default function AdminOrders() {
  const { getAuthHeaders } = useAdminStore();
  const [searchParams] = useSearchParams();

  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [summary, setSummary] = useState({
    total_orders: 0,
    pending_orders: 0,
    processing_orders: 0,
    shipped_orders: 0,
    delivered_orders: 0
  });
  const ordersFetchSeqRef = useRef(0);

  // Filters
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('all');

  // Modal / Detail drawer
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
  const [modalTab, setModalTab] = useState<'overview' | 'items' | 'payment' | 'fulfilment' | 'history'>('overview');
  const [history, setHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyLoadedOrderId, setHistoryLoadedOrderId] = useState<string | null>(null);
  const historyAbortRef = useRef<AbortController | null>(null);
  const historySeqRef = useRef(0);

  // Payment Proofs Review State
  const [proofs, setProofs] = useState<any[]>([]);
  const [proofsLoading, setProofsLoading] = useState(false);
  const [proofsError, setProofsError] = useState<string | null>(null);
  const [proofActionLoading, setProofActionLoading] = useState(false);
  const [proofFeedback, setProofFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [rejectingProofId, setRejectingProofId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState<string>('');
  const [previewFilename, setPreviewFilename] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const closePreview = useCallback(() => {
    if (previewAbortRef.current) {
      previewAbortRef.current.abort();
      previewAbortRef.current = null;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    setPreviewMime('');
    setPreviewFilename('');
    setPreviewError(null);
    setPreviewLoading(false);
  }, []);

  useEffect(() => {
    return () => {
      closePreview();
    };
  }, [closePreview]);

  const fetchOrderProofs = useCallback(async (orderId: string) => {
    setProofsLoading(true);
    setProofsError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/orders/${encodeURIComponent(orderId)}/payment-proofs`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.data)) {
        setProofs(data.data);
      } else {
        setProofsError(data.message || 'Failed to load payment proofs.');
      }
    } catch {
      setProofsError('Network error while loading payment proofs.');
    } finally {
      setProofsLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    closePreview();
    setProofs([]);
    setProofsError(null);
    setProofFeedback(null);
    setRejectingProofId(null);
    setRejectionReason('');
    if (selectedOrder && selectedOrder.payment_method === 'bank_transfer') {
      fetchOrderProofs(selectedOrder.id);
    }
  }, [selectedOrder?.id, selectedOrder?.payment_method, fetchOrderProofs, closePreview]);

  const handleViewProof = async (proof: any) => {
    closePreview();
    const controller = new AbortController();
    previewAbortRef.current = controller;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/payment-proofs/${encodeURIComponent(proof.id)}/file`, {
        headers: getAuthHeaders(),
        signal: controller.signal
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (!controller.signal.aborted) {
          setPreviewError(errData.message || 'Failed to load proof file.');
        }
        return;
      }
      const blob = await res.blob();
      if (controller.signal.aborted) return;
      const objUrl = URL.createObjectURL(blob);
      previewUrlRef.current = objUrl;
      setPreviewUrl(objUrl);
      setPreviewMime(proof.mime_type || blob.type || '');
      setPreviewFilename(proof.original_filename || 'payment-proof');
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setPreviewError('Network error while retrieving proof file.');
    } finally {
      if (previewAbortRef.current === controller) {
        previewAbortRef.current = null;
        setPreviewLoading(false);
      }
    }
  };

  const handleApproveProof = async (proofId: string) => {
    if (proofActionLoading || !selectedOrder) return;
    setProofActionLoading(true);
    setProofFeedback(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/payment-proofs/${encodeURIComponent(proofId)}/approve`, {
        method: 'PUT',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setProofFeedback({ type: 'success', text: data.message || 'Payment proof approved.' });
        setSelectedOrder((prev: any) => (prev ? { ...prev, payment_status: 'paid' } : prev));
        await fetchOrderProofs(selectedOrder.id);
        fetchOrders();
      } else {
        setProofFeedback({ type: 'error', text: data.message || 'Failed to approve payment proof.' });
      }
    } catch {
      setProofFeedback({ type: 'error', text: 'Network error while approving payment proof.' });
    } finally {
      setProofActionLoading(false);
    }
  };

  const handleRejectProof = async (proofId: string) => {
    if (proofActionLoading || !selectedOrder) return;
    const trimmed = rejectionReason.trim();
    if (!trimmed || trimmed.length > 500) return;
    setProofActionLoading(true);
    setProofFeedback(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/payment-proofs/${encodeURIComponent(proofId)}/reject`, {
        method: 'PUT',
        headers: {
          ...getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ rejection_reason: trimmed })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setProofFeedback({ type: 'success', text: data.message || 'Payment proof rejected.' });
        setRejectingProofId(null);
        setRejectionReason('');
        await fetchOrderProofs(selectedOrder.id);
        fetchOrders();
      } else {
        setProofFeedback({ type: 'error', text: data.message || 'Failed to reject payment proof.' });
      }
    } catch {
      setProofFeedback({ type: 'error', text: 'Network error while rejecting payment proof.' });
    } finally {
      setProofActionLoading(false);
    }
  };
  const [updating, setUpdating] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Form state for status update
  const [editOrderStatus, setEditOrderStatus] = useState('');
  const [editPaymentStatus, setEditPaymentStatus] = useState('');
  const [editAdminNotes, setEditAdminNotes] = useState('');
  const [editCourierName, setEditCourierName] = useState('');
  const [editTrackingNumber, setEditTrackingNumber] = useState('');
  const [editDeliveryNotes, setEditDeliveryNotes] = useState('');
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const fetchOrders = async (
    targetPage = page,
    targetPageSize = pageSize,
    overrides?: { search?: string; status?: string; payment_status?: string; payment_method?: string }
  ) => {
    const seq = ++ordersFetchSeqRef.current;
    setLoading(true);
    try {
      const activeSearch = overrides?.search !== undefined ? overrides.search : search;
      const activeStatus = overrides?.status !== undefined ? overrides.status : statusFilter;
      const activePayment = overrides?.payment_status !== undefined ? overrides.payment_status : paymentFilter;
      const activeMethod = overrides?.payment_method !== undefined ? overrides.payment_method : paymentMethodFilter;

      const params = new URLSearchParams();
      if (activeSearch.trim()) params.append('search', activeSearch.trim());
      if (activeStatus !== 'all') params.append('status', activeStatus);
      if (activePayment !== 'all') params.append('payment_status', activePayment);
      if (activeMethod !== 'all') params.append('payment_method', activeMethod);
      params.append('limit', String(targetPageSize));
      params.append('offset', String((targetPage - 1) * targetPageSize));

      const res = await fetch(`${API_BASE_URL}/api/admin/orders?${params.toString()}`, {
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (seq !== ordersFetchSeqRef.current) return;

      if (data.success) {
        setOrders(data.data);
        setTotalCount(data.total || 0);
        if (data.summary) {
          setSummary(data.summary);
        }

        // If there was an active selected order, refresh it
        if (selectedOrder) {
          const updated = data.data.find((o: any) => o.id === selectedOrder.id);
          if (updated) {
            setSelectedOrder(updated);
            setEditOrderStatus(updated.order_status);
            setEditPaymentStatus(updated.payment_status);
            setEditAdminNotes(updated.admin_notes || '');
            setEditCourierName(updated.courier_name || '');
            setEditTrackingNumber(updated.tracking_number || '');
            setEditDeliveryNotes(updated.delivery_notes || '');
          }
        }
      }
    } catch (err) {
      if (seq !== ordersFetchSeqRef.current) return;
      console.error('Failed to load admin orders:', err);
    } finally {
      if (seq === ordersFetchSeqRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchOrders(page, pageSize);
  }, [statusFilter, paymentFilter, paymentMethodFilter, page, pageSize]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (page !== 1) {
      setPage(1);
    } else {
      fetchOrders(1, pageSize);
    }
  };

  const openOrderModal = (order: any) => {
    setSelectedOrder(order);
    setEditOrderStatus(order.order_status);
    setEditPaymentStatus(order.payment_status);
    setEditAdminNotes(order.admin_notes || '');
    setEditCourierName(order.courier_name || '');
    setEditTrackingNumber(order.tracking_number || '');
    setEditDeliveryNotes(order.delivery_notes || '');
    setShowCancelConfirm(false);
    setModalTab('overview');
    setHistory([]);
    setHistoryError(null);
    setHistoryLoadedOrderId(null);
    setUpdateMsg(null);
  };

  const fetchOrderHistory = async (orderId: string) => {
    if (historyAbortRef.current) {
      historyAbortRef.current.abort();
    }
    const controller = new AbortController();
    historyAbortRef.current = controller;
    const seq = ++historySeqRef.current;

    setHistoryLoading(true);
    setHistoryError(null);

    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/orders/${encodeURIComponent(orderId)}/history`, {
        headers: getAuthHeaders(),
        signal: controller.signal
      });
      const data = await res.json();
      if (seq !== historySeqRef.current) return;

      if (res.ok && data.success) {
        setHistory(Array.isArray(data.data) ? data.data : []);
        setHistoryLoadedOrderId(orderId);
      } else {
        setHistoryError(data.message || 'Failed to load order history');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || seq !== historySeqRef.current) return;
      setHistoryError(err?.message || 'Failed to load order history');
    } finally {
      if (seq === historySeqRef.current) {
        setHistoryLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!selectedOrder) {
      historySeqRef.current++;
      if (historyAbortRef.current) {
        historyAbortRef.current.abort();
        historyAbortRef.current = null;
      }
      setHistory([]);
      setHistoryError(null);
      setHistoryLoading(false);
      setHistoryLoadedOrderId(null);
      return;
    }
    if (modalTab === 'history' && historyLoadedOrderId !== selectedOrder.id) {
      fetchOrderHistory(selectedOrder.id);
    }
  }, [selectedOrder?.id, modalTab, historyLoadedOrderId]);

  useEffect(() => {
    return () => {
      historySeqRef.current++;
      if (historyAbortRef.current) {
        historyAbortRef.current.abort();
        historyAbortRef.current = null;
      }
    };
  }, []);

  const handleUpdateStatus = async (confirmedCancel = false) => {
    if (!selectedOrder) return;

    if (
      editOrderStatus === 'cancelled' &&
      selectedOrder.order_status !== 'cancelled' &&
      !confirmedCancel
    ) {
      setShowCancelConfirm(true);
      return;
    }

    setUpdating(true);
    setUpdateMsg(null);

    const isShipmentEditable =
      ['confirmed', 'processing', 'shipped'].includes(selectedOrder.order_status) &&
      editOrderStatus !== 'cancelled';
    const payload: Record<string, any> = {
      order_status: editOrderStatus,
      payment_status:
        editOrderStatus === 'cancelled' ? selectedOrder.payment_status : editPaymentStatus,
      admin_notes: editAdminNotes
    };

    if (isShipmentEditable) {
      payload.courier_name = editCourierName;
      payload.tracking_number = editTrackingNumber;
      payload.delivery_notes = editDeliveryNotes;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/api/admin/orders/${selectedOrder.id}/status`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (data.success) {
        setUpdateMsg({ type: 'success', text: 'Order status updated successfully in database!' });
        fetchOrders();
      } else {
        setUpdateMsg({ type: 'error', text: data.message || 'Failed to update order status' });
      }
    } catch (err: any) {
      setUpdateMsg({ type: 'error', text: err.message || 'Server error occurred' });
    } finally {
      setUpdating(false);
    }
  };

  const formatLKR = (amount: number) => {
    return new Intl.NumberFormat('en-LK', {
      style: 'currency',
      currency: 'LKR',
      maximumFractionDigits: 0
    }).format(amount);
  };

  const statusTabs = [
    { label: 'All Orders', value: 'all' },
    { label: 'Pending Verification', value: 'pending' },
    { label: 'Confirmed', value: 'confirmed' },
    { label: 'Processing', value: 'processing' },
    { label: 'Shipped', value: 'shipped' },
    { label: 'Delivered', value: 'delivered' },
    { label: 'Cancelled', value: 'cancelled' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-800">
        <div>
          <h1 className="font-heading text-2xl font-light text-stone-100 flex items-center gap-3">
            <span>Orders</span>
            <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-stone-800 text-[#F3C082] border border-stone-700">
              {totalCount} Total
            </span>
          </h1>
          <p className="text-xs text-stone-300 mt-1">
            Manage customer orders, payments, fulfilment and deliveries.
          </p>
        </div>

        {/* Quick Search */}
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative">
            <HiOutlineMagnifyingGlass className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-300 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by order #, phone, ref..."
              className="pl-9 pr-4 py-2 bg-[#141820] border border-stone-800 rounded-xl text-xs text-stone-200 placeholder:text-stone-300 focus:outline-none focus:border-[#B48346] w-64"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-[#B48346] hover:bg-[#C79456] text-white text-xs font-medium rounded-xl uppercase tracking-wider transition-colors cursor-pointer"
          >
            Search
          </button>
        </form>
      </div>

      {/* Global Order KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {[
          { label: 'Total Orders (All)', value: summary.total_orders, accent: 'text-[#F3C082]' },
          { label: 'Pending', value: summary.pending_orders, accent: 'text-amber-300' },
          { label: 'Processing', value: summary.processing_orders, accent: 'text-sky-300' },
          { label: 'Shipped', value: summary.shipped_orders, accent: 'text-indigo-300' },
          { label: 'Delivered', value: summary.delivered_orders, accent: 'text-emerald-300' }
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-[#141820] border border-stone-800/80 rounded-xl p-3.5"
          >
            <span className="block text-[10px] font-mono uppercase tracking-wider text-stone-400">
              {kpi.label}
            </span>
            <span className={`mt-1 block text-xl font-heading font-semibold ${kpi.accent}`}>
              {kpi.value}
            </span>
          </div>
        ))}
      </div>

      {/* Filter Tabs & Secondary Filters */}
      <div className="flex flex-col gap-4">
        {/* Status Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          {statusTabs.map((tab) => (
            <button
              key={tab.value}
              onClick={() => {
                setStatusFilter(tab.value);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-mono uppercase tracking-wider whitespace-nowrap transition-colors cursor-pointer ${
                statusFilter === tab.value
                  ? 'bg-[#B48346] text-white font-medium shadow-sm'
                  : 'bg-[#141820] text-stone-400 hover:text-white border border-stone-800/80 hover:border-stone-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Payment & Method Dropdowns */}
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <span className="text-stone-300 flex items-center gap-1.5">
            <HiOutlineFunnel className="w-4 h-4" /> Filter by:
          </span>

          <select
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value);
              setPage(1);
            }}
            className="bg-[#141820] border border-stone-800 rounded-lg px-3 py-1.5 text-stone-300 focus:outline-none focus:border-[#B48346]"
          >
            <option value="all">Payment Status (All)</option>
            <option value="unpaid">Unpaid</option>
            <option value="pending_verification">Pending Verification</option>
            <option value="paid">Paid</option>
            <option value="refunded">Refunded</option>
          </select>

          <select
            value={paymentMethodFilter}
            onChange={(e) => {
              setPaymentMethodFilter(e.target.value);
              setPage(1);
            }}
            className="bg-[#141820] border border-stone-800 rounded-lg px-3 py-1.5 text-stone-300 focus:outline-none focus:border-[#B48346]"
          >
            <option value="all">Payment Method (All)</option>
            <option value="cod">Cash on Delivery (COD)</option>
            <option value="bank_transfer">Corporate Bank Transfer</option>
          </select>

          {(statusFilter !== 'all' || paymentFilter !== 'all' || paymentMethodFilter !== 'all' || search) && (
            <button
              onClick={() => {
                const effectWillRun =
                  statusFilter !== 'all' ||
                  paymentFilter !== 'all' ||
                  paymentMethodFilter !== 'all' ||
                  page !== 1;
                setStatusFilter('all');
                setPaymentFilter('all');
                setPaymentMethodFilter('all');
                setSearch('');
                setPage(1);
                if (!effectWillRun) {
                  fetchOrders(1, pageSize, {
                    search: '',
                    status: 'all',
                    payment_status: 'all',
                    payment_method: 'all'
                  });
                }
              }}
              className="text-stone-300 hover:text-stone-200 underline text-xs"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-[#141820] border border-stone-800/90 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0E1015] text-stone-300 font-mono uppercase tracking-wider border-b border-stone-800">
              <tr>
                <th className="py-3.5 px-6">Order Ref</th>
                <th className="py-3.5 px-6">Customer & Phone</th>
                <th className="py-3.5 px-6">Delivery Destination</th>
                <th className="py-3.5 px-6">Payment Info</th>
                <th className="py-3.5 px-6">Total (LKR)</th>
                <th className="py-3.5 px-6">Status Pipeline</th>
                <th className="py-3.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-800/60 font-body">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-stone-300 font-mono">
                    <div className="w-8 h-8 border-2 border-[#B48346]/20 border-t-[#B48346] rounded-full animate-spin mx-auto mb-3"></div>
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length > 0 ? (
                orders.map((ord: any) => (
                  <tr key={ord.id} className="hover:bg-stone-800/30 transition-colors">
                    <td className="py-4 px-6 font-mono">
                      <span className="font-medium text-stone-100">{ord.order_number}</span>
                      <p className="text-[10px] text-stone-300 mt-0.5">
                        {new Date(ord.created_at).toLocaleDateString('en-LK', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </p>
                    </td>

                    <td className="py-4 px-6">
                      <p className="font-medium text-stone-200">{ord.customer_name}</p>
                      <p className="text-[11px] text-stone-300 font-mono">{ord.customer_phone}</p>
                    </td>

                    <td className="py-4 px-6">
                      <p className="text-stone-300 truncate max-w-[180px]">{ord.address_line1}</p>
                      <p className="text-[11px] text-[#F3C082] font-mono">{ord.city}</p>
                    </td>

                    <td className="py-4 px-6 font-mono">
                      <span className="uppercase text-[11px] px-2 py-0.5 rounded bg-stone-900 border border-stone-800 text-stone-300">
                        {ord.payment_method === 'bank_transfer' ? 'Bank Transfer' : 'COD'}
                      </span>
                      {ord.bank_transfer_ref && (
                        <p className="text-[10px] text-purple-300 mt-1 font-mono">
                          Slip Ref: {ord.bank_transfer_ref}
                        </p>
                      )}
                      <div className="mt-1">
                        <span className={`inline-block text-[10px] uppercase px-2 py-0.5 rounded-full ${
                          ord.payment_status === 'paid'
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : ord.payment_status === 'pending_verification'
                            ? 'bg-amber-500/10 text-amber-400'
                            : 'bg-stone-800 text-stone-300'
                        }`}>
                          {ord.payment_status === 'pending_verification' ? 'Pending Slip' : ord.payment_status}
                        </span>
                      </div>
                    </td>

                    <td className="py-4 px-6 font-mono font-medium text-[#F3C082]">
                      {formatLKR(Number(ord.total_amount))}
                    </td>

                    <td className="py-4 px-6">
                      <span className={`inline-flex items-center gap-1 text-[11px] font-mono uppercase px-2.5 py-1 rounded-full ${
                        ord.order_status === 'delivered'
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : ord.order_status === 'shipped'
                          ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                          : ord.order_status === 'processing'
                          ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
                          : ord.order_status === 'cancelled'
                          ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          : 'bg-amber-500/10 text-amber-300 border border-amber-500/20'
                      }`}>
                        {ord.order_status}
                      </span>
                    </td>

                    <td className="py-4 px-6 text-right">
                      <button
                        onClick={() => openOrderModal(ord)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#B48346]/10 hover:bg-[#B48346]/20 text-[#F3C082] border border-[#B48346]/30 rounded-lg text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer"
                      >
                        <HiOutlinePencilSquare className="w-3.5 h-3.5" />
                        <span>Inspect</span>
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-stone-300 font-mono">
                    No orders matching selected criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Bar */}
      {(() => {
        const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
        const startItem = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
        const endItem = Math.min(totalCount, page * pageSize);
        return (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#141820] border border-stone-800/80 rounded-xl px-4 py-3 text-xs font-mono text-stone-300">
            <div>
              Showing <span className="text-white font-semibold">{startItem}–{endItem}</span> of{' '}
              <span className="text-white font-semibold">{totalCount}</span> matching orders
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-stone-400">Rows:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="bg-[#0E1015] border border-stone-700 rounded-lg px-2 py-1 text-stone-200 focus:outline-none focus:border-[#B48346]"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>
              <span className="text-stone-400">
                Page <span className="text-white">{page}</span> of <span className="text-white">{totalPages}</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={loading || page <= 1}
                  className="px-3 py-1.5 rounded-lg bg-[#0E1015] border border-stone-700 text-stone-200 hover:border-[#B48346] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={loading || page >= totalPages}
                  className="px-3 py-1.5 rounded-lg bg-[#0E1015] border border-stone-700 text-stone-200 hover:border-[#B48346] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Order Detail & Status Update Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#141820] border border-stone-800 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col">
            {/* Modal Header */}
            <div className="p-6 border-b border-stone-800 flex items-center justify-between sticky top-0 bg-[#141820] z-10">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="font-heading text-xl font-light text-white">
                    Order {selectedOrder.order_number}
                  </h2>
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-stone-800 text-[#F3C082] uppercase">
                    {selectedOrder.payment_method}
                  </span>
                </div>
                <p className="text-xs text-stone-300 font-mono mt-0.5">
                  Placed on {new Date(selectedOrder.created_at).toLocaleString('en-LK')}
                </p>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="p-2 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800 transition-colors"
              >
                <HiOutlineXMark className="w-6 h-6" />
              </button>
            </div>

      {/* Modal Body */}
            <div className="p-6 space-y-6 flex-1">
              {/* Modal Section Tabs */}
              <div className="flex flex-wrap gap-1.5 border-b border-stone-800 pb-3">
                {[
                  { key: 'overview', label: 'Overview' },
                  { key: 'items', label: `Items (${selectedOrder.items?.length || 0})` },
                  { key: 'payment', label: 'Payment' },
                  { key: 'fulfilment', label: 'Fulfilment' },
                  { key: 'history', label: 'History' }
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setModalTab(tab.key as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer ${
                      modalTab === tab.key
                        ? 'bg-[#B48346] text-white'
                        : 'bg-[#0E1015] text-stone-300 hover:text-white border border-stone-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {modalTab === 'history' && (
                <div className="bg-[#0E1015] border border-stone-800/80 rounded-xl p-5 text-xs text-stone-300 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-mono uppercase tracking-wider text-[#B48346] font-semibold">
                      Order Status &amp; Payment History
                    </h3>
                    {historyLoadedOrderId === selectedOrder.id && !historyLoading && (
                      <button
                        type="button"
                        onClick={() => fetchOrderHistory(selectedOrder.id)}
                        className="text-[11px] font-mono text-stone-400 hover:text-white underline cursor-pointer"
                      >
                        Refresh
                      </button>
                    )}
                  </div>

                  {historyLoading && (
                    <div className="py-6 text-center text-stone-400 font-mono">
                      Loading order history...
                    </div>
                  )}

                  {!historyLoading && historyError && (
                    <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 flex items-center justify-between gap-3">
                      <span>{historyError}</span>
                      <button
                        type="button"
                        onClick={() => fetchOrderHistory(selectedOrder.id)}
                        className="px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-mono uppercase text-[11px] cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {!historyLoading && !historyError && history.length === 0 && (
                    <div className="py-6 text-center text-stone-400">
                      No history records found for this order.
                    </div>
                  )}

                  {!historyLoading && !historyError && history.length > 0 && (
                    <div className="space-y-3">
                      {history.map((entry: any) => {
                        const isInitial = !entry.previous_order_status && !entry.previous_payment_status;
                        const actorLabel = entry.admin_name
                          ? entry.admin_name
                          : isInitial
                          ? 'Customer'
                          : 'System';
                        return (
                          <div
                            key={entry.id}
                            className="p-3.5 rounded-xl bg-[#141820] border border-stone-800 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-[11px] text-[#F3C082]">
                                {isInitial ? 'Order Created' : 'Status / Payment Update'} • {actorLabel}
                              </span>
                              <span className="font-mono text-[11px] text-stone-400">
                                {new Date(entry.created_at).toLocaleString('en-LK')}
                              </span>
                            </div>

                            {entry.new_order_status && (
                              <div className="text-stone-200">
                                <span className="text-stone-400">Order: </span>
                                {entry.previous_order_status ? (
                                  <>
                                    <span className="font-mono">{entry.previous_order_status}</span>
                                    <span className="mx-1.5 text-stone-500">→</span>
                                  </>
                                ) : null}
                                <span className="font-mono font-semibold text-white">{entry.new_order_status}</span>
                              </div>
                            )}

                            {entry.new_payment_status && (
                              <div className="text-stone-200">
                                <span className="text-stone-400">Payment: </span>
                                {entry.previous_payment_status ? (
                                  <>
                                    <span className="font-mono">{entry.previous_payment_status}</span>
                                    <span className="mx-1.5 text-stone-500">→</span>
                                  </>
                                ) : null}
                                <span className="font-mono font-semibold text-white">{entry.new_payment_status}</span>
                              </div>
                            )}

                            {entry.note && (
                              <p className="text-stone-300 text-[11px] pt-0.5">
                                {entry.note}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Feedback Alert */}
              {updateMsg && (
                <div className={`p-4 rounded-xl text-xs flex items-center gap-2 ${
                  updateMsg.type === 'success' 
                    ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-300'
                    : 'bg-rose-500/10 border border-rose-500/20 text-rose-300'
                }`}>
                  <HiOutlineCheckCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{updateMsg.text}</span>
                </div>
              )}

              {/* Status Update Form Card */}
              {modalTab === 'fulfilment' && (
              <div className="bg-[#0E1015] border border-stone-800/80 rounded-xl p-5">
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#B48346] mb-4 font-semibold">
                  Update Order Pipeline &amp; Verification
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-xs font-mono text-stone-300 mb-1.5 uppercase">
                      Order Fulfillment Status
                    </label>
                    <select
                      value={editOrderStatus}
                      onChange={(e) => {
                        const nextStatus = e.target.value;
                        setEditOrderStatus(nextStatus);
                        if (nextStatus !== 'cancelled') {
                          setShowCancelConfirm(false);
                        }
                      }}
                      className="w-full bg-[#141820] border border-stone-700 rounded-xl p-2.5 text-xs text-stone-100 focus:outline-none focus:border-[#B48346]"
                    >
                      <option value="pending">Pending (Awaiting Confirmation)</option>
                      <option value="confirmed">Confirmed (Fulfillment Queued)</option>
                      <option value="processing">Processing (Packaging in Lab)</option>
                      <option value="shipped">Shipped (With Island Courier)</option>
                      <option value="delivered">Delivered (Completed)</option>
                      <option
                        value="cancelled"
                        disabled={['shipped', 'delivered'].includes(selectedOrder.order_status)}
                      >
                        Cancelled
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-mono text-stone-300 mb-1.5 uppercase">
                      Payment Verification Status
                    </label>
                    <select
                      value={editPaymentStatus}
                      onChange={(e) => setEditPaymentStatus(e.target.value)}
                      className="w-full bg-[#141820] border border-stone-700 rounded-xl p-2.5 text-xs text-stone-100 focus:outline-none focus:border-[#B48346]"
                    >
                      <option value="unpaid">Unpaid (COD)</option>
                      <option value="pending_verification">Pending Bank Slip Verification</option>
                      <option
                        value="paid"
                        disabled={selectedOrder.payment_method === 'bank_transfer' && selectedOrder.payment_status !== 'paid'}
                      >
                        Paid &amp; Cleared
                      </option>
                      <option value="refunded">Refunded</option>
                    </select>
                    {selectedOrder.payment_method === 'bank_transfer' && selectedOrder.payment_status !== 'paid' && (
                      <p className="mt-1.5 text-[11px] text-amber-300/90">
                        Bank-transfer payment is marked paid only after approving a submitted payment proof.
                      </p>
                    )}
                  </div>
                </div>

                <div className="mb-4">
                  <label className="block text-xs font-mono text-stone-300 mb-1.5 uppercase">
                    Admin Notes (Internal Slip Audit)
                  </label>
                  <input
                    type="text"
                    value={editAdminNotes}
                    onChange={(e) => setEditAdminNotes(e.target.value)}
                    placeholder="e.g. Verified Commercial Bank branch ref..."
                    className="w-full bg-[#141820] border border-stone-700 rounded-xl p-2.5 text-xs text-stone-100 focus:outline-none focus:border-[#B48346]"
                  />
                </div>

                {/* Shipment & Delivery Details */}
                <div className="border-t border-stone-800/80 pt-4 mt-4 mb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h4 className="text-xs font-mono uppercase tracking-wider text-[#B48346] font-semibold">
                      Shipment &amp; Tracking Details
                    </h4>
                    {!['confirmed', 'processing', 'shipped'].includes(selectedOrder.order_status) && (
                      <span className="text-[11px] text-amber-300/90">
                        Editable only when order is confirmed, processing, or shipped.
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-3">
                    <div>
                      <label className="block text-xs font-mono text-stone-300 mb-1.5 uppercase">
                        Courier Name
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={editCourierName}
                        onChange={(e) => setEditCourierName(e.target.value)}
                        disabled={!['confirmed', 'processing', 'shipped'].includes(selectedOrder.order_status)}
                        placeholder="e.g. DHL Express, PromptX"
                        className="w-full bg-[#141820] border border-stone-700 rounded-xl p-2.5 text-xs text-stone-100 focus:outline-none focus:border-[#B48346] disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-mono text-stone-300 mb-1.5 uppercase">
                        Tracking Number
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={editTrackingNumber}
                        onChange={(e) => setEditTrackingNumber(e.target.value)}
                        disabled={!['confirmed', 'processing', 'shipped'].includes(selectedOrder.order_status)}
                        placeholder="e.g. TRK-194892"
                        className="w-full bg-[#141820] border border-stone-700 rounded-xl p-2.5 text-xs text-stone-100 focus:outline-none focus:border-[#B48346] disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <div className="mb-3">
                    <label className="block text-xs font-mono text-stone-300 mb-1.5 uppercase">
                      Delivery Notes (Visible to Customer)
                    </label>
                    <input
                      type="text"
                      maxLength={500}
                      value={editDeliveryNotes}
                      onChange={(e) => setEditDeliveryNotes(e.target.value)}
                      disabled={!['confirmed', 'processing', 'shipped'].includes(selectedOrder.order_status)}
                      placeholder="e.g. Dispatched from Colombo hub, signature required"
                      className="w-full bg-[#141820] border border-stone-700 rounded-xl p-2.5 text-xs text-stone-100 focus:outline-none focus:border-[#B48346] disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                  </div>

                  {(selectedOrder.shipped_at || selectedOrder.delivered_at || selectedOrder.cancelled_at) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#141820]/60 border border-stone-800 rounded-xl p-3">
                      {selectedOrder.shipped_at && (
                        <div>
                          <span className="block text-[10px] font-mono uppercase text-stone-400">Shipped At</span>
                          <span className="text-stone-200">{new Date(selectedOrder.shipped_at).toLocaleString('en-LK')}</span>
                        </div>
                      )}
                      {selectedOrder.delivered_at && (
                        <div>
                          <span className="block text-[10px] font-mono uppercase text-stone-400">Delivered At</span>
                          <span className="text-stone-200">{new Date(selectedOrder.delivered_at).toLocaleString('en-LK')}</span>
                        </div>
                      )}
                      {selectedOrder.order_status === 'cancelled' && selectedOrder.cancelled_at && (
                        <div>
                          <span className="block text-[10px] font-mono uppercase text-stone-400">Cancelled At</span>
                          <span className="text-rose-300">{new Date(selectedOrder.cancelled_at).toLocaleString('en-LK')}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {showCancelConfirm && (
                  <div className="mb-4 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs space-y-3">
                    <p className="font-mono uppercase tracking-wider text-rose-300 font-semibold">
                      Confirm Order Cancellation
                    </p>
                    <ul className="list-disc pl-4 space-y-1 text-stone-200">
                      <li>Pending orders will be cancelled without stock restoration.</li>
                      <li>Confirmed and processing orders will be cancelled and their deducted stock restored.</li>
                      <li>Shipped and delivered orders cannot be cancelled.</li>
                      <li>Cancellation does not automatically refund a paid order.</li>
                    </ul>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowCancelConfirm(false);
                          if (
                            editOrderStatus === 'cancelled' &&
                            selectedOrder.order_status !== 'cancelled'
                          ) {
                            handleUpdateStatus(true);
                          }
                        }}
                        disabled={updating}
                        className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-mono uppercase tracking-wider rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Confirm Cancellation
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCancelConfirm(false)}
                        disabled={updating}
                        className="px-4 py-2 bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-mono uppercase tracking-wider rounded-lg transition-colors cursor-pointer"
                      >
                        Go Back
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleUpdateStatus(false)}
                  disabled={updating}
                  className="px-5 py-2.5 bg-gradient-to-r from-[#B48346] to-[#966730] hover:from-[#C79456] text-white text-xs font-mono uppercase tracking-wider rounded-xl transition-all shadow-md disabled:opacity-50 cursor-pointer flex items-center gap-2"
                >
                  {updating ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                      <span>Saving Status...</span>
                    </>
                  ) : (
                    <span>Save Order Updates</span>
                  )}
                </button>
              </div>
              )}

              {/* Customer Information & Delivery Address */}
              {modalTab === 'overview' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[#0E1015]/60 border border-stone-800 rounded-xl p-4 space-y-2">
                  <h4 className="text-xs font-mono uppercase text-stone-300">Customer Identity</h4>
                  <p className="text-sm font-medium text-white">{selectedOrder.customer_name}</p>
                  <p className="text-xs text-stone-300 font-mono flex items-center gap-1.5">
                    <HiOutlinePhone className="w-4 h-4 text-[#B48346]" /> {selectedOrder.customer_phone}
                  </p>
                  <p className="text-xs text-stone-300 font-mono flex items-center gap-1.5">
                    <HiOutlineEnvelope className="w-4 h-4 text-stone-300" /> {selectedOrder.customer_email}
                  </p>
                </div>

                <div className="bg-[#0E1015]/60 border border-stone-800 rounded-xl p-4 space-y-2">
                  <h4 className="text-xs font-mono uppercase text-stone-300">Delivery Destination</h4>
                  <p className="text-xs text-stone-200">{selectedOrder.address_line1}</p>
                  {selectedOrder.address_line2 && (
                    <p className="text-xs text-stone-300">{selectedOrder.address_line2}</p>
                  )}
                  <p className="text-xs text-[#F3C082] font-mono">
                    {selectedOrder.city}, {selectedOrder.district || 'Western'} {selectedOrder.postal_code || ''}
                  </p>
                </div>
              </div>
              )}

              {/* Payment Method, Status & Proofs */}
              {modalTab === 'payment' && (
                <div className="space-y-4">
                  <div className="p-4 bg-[#0E1015] border border-stone-800 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="block text-[10px] font-mono uppercase text-stone-400">Payment Method</span>
                      <span className="text-stone-100 font-semibold uppercase">{selectedOrder.payment_method}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-mono uppercase text-stone-400">Payment Status</span>
                      <span className="text-[#F3C082] font-mono uppercase">{selectedOrder.payment_status}</span>
                    </div>
                  </div>
              {selectedOrder.payment_method === 'bank_transfer' && (
                <div className="p-4 bg-purple-950/20 border border-purple-500/30 rounded-xl space-y-3">
                  <div className="space-y-1">
                    <p className="text-xs font-mono uppercase text-purple-300 font-semibold flex items-center gap-2">
                      <HiOutlineBanknotes className="w-4 h-4" /> Bank Transfer Reference
                    </p>
                    <p className="text-sm font-mono text-purple-200">
                      Slip Reference / Transaction ID: <span className="font-bold underline">{selectedOrder.bank_transfer_ref || 'None provided by customer'}</span>
                    </p>
                    <p className="text-sm font-mono text-purple-200">
                      Transaction Time: <span className="font-bold">{selectedOrder.bank_transfer_time || 'Not provided'}</span>
                    </p>
                    <p className="text-[11px] text-stone-300">
                      Corporate Account: Commercial Bank (Torrington) - SUSÁMÁ (PVT) LTD
                    </p>
                  </div>

                  {/* Submitted Payment Proofs */}
                  <div className="pt-3 border-t border-purple-500/20 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-mono uppercase text-purple-300 font-semibold">
                        Submitted Payment Proofs
                      </p>
                      {proofsLoading && (
                        <span className="text-[11px] text-stone-400">Loading proofs...</span>
                      )}
                    </div>

                    {proofFeedback && (
                      <div
                        className={`p-2.5 rounded-lg text-xs border ${
                          proofFeedback.type === 'success'
                            ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                            : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                        }`}
                      >
                        {proofFeedback.text}
                      </div>
                    )}

                    {proofsError ? (
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-rose-950/40 border border-rose-500/40 text-rose-300 text-xs">
                        <span>{proofsError}</span>
                        <button
                          type="button"
                          onClick={() => fetchOrderProofs(selectedOrder.id)}
                          className="px-2.5 py-1 rounded bg-rose-900/60 hover:bg-rose-800 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Retry
                        </button>
                      </div>
                    ) : !proofsLoading && proofs.length === 0 ? (
                      <p className="text-xs text-stone-400">No payment proofs submitted yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {proofs.map((proof) => (
                          <div
                            key={proof.id}
                            className="p-3 rounded-lg bg-stone-900/80 border border-stone-700/80 space-y-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium text-stone-100 truncate max-w-[220px]">
                                {proof.original_filename}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-bold ${
                                  proof.verification_status === 'approved'
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                    : proof.verification_status === 'rejected'
                                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                }`}
                              >
                                {proof.verification_status}
                              </span>
                            </div>

                            <div className="text-[11px] text-stone-400 flex flex-wrap gap-x-3 gap-y-1">
                              <span>Uploaded: {new Date(proof.uploaded_at).toLocaleString()}</span>
                              {proof.verified_by_name && (
                                <span>Reviewed by: {proof.verified_by_name}</span>
                              )}
                            </div>

                            {proof.rejection_reason && (
                              <p className="text-[11px] text-rose-300">
                                Rejection reason: {proof.rejection_reason}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handleViewProof(proof)}
                                disabled={previewLoading}
                                className="px-2.5 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {previewLoading ? 'Loading...' : 'View Proof'}
                              </button>

                              {proof.verification_status === 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleApproveProof(proof.id)}
                                    disabled={proofActionLoading}
                                    className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectingProofId(proof.id);
                                      setRejectionReason('');
                                    }}
                                    disabled={proofActionLoading}
                                    className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                            </div>

                            {rejectingProofId === proof.id && proof.verification_status === 'pending' && (
                              <div className="pt-2 border-t border-stone-700/80 space-y-2">
                                <textarea
                                  value={rejectionReason}
                                  onChange={(e) => setRejectionReason(e.target.value.slice(0, 500))}
                                  rows={2}
                                  placeholder="Enter rejection reason (required)..."
                                  className="w-full bg-stone-950 border border-stone-700 rounded-lg p-2 text-xs text-stone-100 focus:outline-none focus:border-rose-400"
                                />
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] text-stone-400">
                                    {500 - rejectionReason.length} characters remaining
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRejectingProofId(null);
                                        setRejectionReason('');
                                      }}
                                      className="px-2.5 py-1 rounded bg-stone-800 text-stone-300 text-[11px] cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleRejectProof(proof.id)}
                                      disabled={proofActionLoading || !rejectionReason.trim()}
                                      className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                      Confirm Reject
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {previewError && (
                      <p className="text-xs text-rose-300">{previewError}</p>
                    )}

                    {previewUrl && (
                      <div className="p-3 rounded-lg bg-stone-950 border border-stone-700 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-stone-200 font-medium truncate">{previewFilename}</span>
                          <button
                            type="button"
                            onClick={closePreview}
                            className="text-xs text-stone-400 hover:text-white cursor-pointer"
                          >
                            Close Preview
                          </button>
                        </div>
                        {previewMime === 'application/pdf' ? (
                          <a
                            href={previewUrl}
                            download={previewFilename}
                            className="inline-block px-3 py-1.5 rounded bg-brand-primary text-white text-xs font-semibold"
                          >
                            Download PDF ({previewFilename})
                          </a>
                        ) : (
                          <img
                            src={previewUrl}
                            alt={previewFilename}
                            className="max-h-80 w-auto rounded border border-stone-800 object-contain"
                          />
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
                </div>
              )}

              {/* Items Purchased */}
              {modalTab === 'items' && (
              <div>
                <h4 className="text-xs font-mono uppercase tracking-wider text-stone-300 mb-3">
                  Purchased Items ({selectedOrder.items?.length || 0})
                </h4>
                <div className="space-y-2.5">
                  {selectedOrder.items?.map((item: any) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-3 bg-[#0E1015] border border-stone-800 rounded-xl text-xs"
                    >
                      <div className="flex items-center gap-3">
                        {item.product_image ? (
                          <img
                            src={item.product_image}
                            alt={item.product_name}
                            className="w-10 h-10 object-cover rounded-lg bg-stone-900 border border-stone-800"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-stone-800 flex items-center justify-center text-stone-300 font-mono">
                            SUS
                          </div>
                        )}
                        <div>
                          <p className="font-medium text-stone-100">{item.product_name}</p>
                          <p className="text-[11px] text-stone-300 font-mono">
                            Qty: {item.quantity} × {formatLKR(Number(item.unit_price))}
                          </p>
                        </div>
                      </div>
                      <div className="font-mono font-medium text-stone-200">
                        {formatLKR(Number(item.line_total))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              )}

              {/* Financial Calculation */}
              {modalTab === 'overview' && (
              <div className="p-4 bg-[#0E1015] border border-stone-800 rounded-xl space-y-2 text-xs font-mono">
                <div className="flex justify-between text-stone-300">
                  <span>Subtotal</span>
                  <span>{formatLKR(Number(selectedOrder.subtotal))}</span>
                </div>
                <div className="flex justify-between text-stone-300">
                  <span>Delivery Fee</span>
                  <span>{Number(selectedOrder.shipping_fee) === 0 ? 'FREE (Complimentary)' : formatLKR(Number(selectedOrder.shipping_fee))}</span>
                </div>
                {Number(selectedOrder.discount_amount) > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Discount</span>
                    <span>-{formatLKR(Number(selectedOrder.discount_amount))}</span>
                  </div>
                )}
                <div className="border-t border-stone-800 pt-2 flex justify-between text-sm font-bold text-[#F3C082]">
                  <span>Total Payable</span>
                  <span>{formatLKR(Number(selectedOrder.total_amount))}</span>
                </div>
              </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-stone-800 bg-[#0E1015] flex justify-end">
              <button
                onClick={() => setSelectedOrder(null)}
                className="px-5 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 text-xs font-mono uppercase tracking-wider rounded-xl transition-colors cursor-pointer"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
