import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import PaymentProofModal, { type CustomerPaymentProof } from '../components/PaymentProofModal';
import { API_BASE_URL } from '../config/api';
import { 
  HiCheckCircle, 
  HiOutlineShoppingBag, 
  HiOutlineBuildingLibrary,
  HiOutlineBanknotes,
  HiOutlineArrowRight,
  HiSparkles
} from 'react-icons/hi2';

export default function OrderSuccess() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const { token, isAuthenticated } = useAuthStore();
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [proofs, setProofs] = useState<CustomerPaymentProof[]>([]);
  const [proofsLoading, setProofsLoading] = useState(false);
  const [proofsLoaded, setProofsLoaded] = useState(false);
  const [proofsError, setProofsError] = useState<string | null>(null);
  const [showProofModal, setShowProofModal] = useState(false);

  const fetchProofs = useCallback(async (ordId: string) => {
    if (!token) return;
    setProofsLoading(true);
    setProofsError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/orders/${encodeURIComponent(ordId)}/payment-proofs`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.data)) {
        setProofs(data.data);
        setProofsLoaded(true);
      } else {
        setProofsLoaded(false);
        setProofsError(data.message || 'Failed to load payment proof status.');
      }
    } catch (err) {
      console.error('Error fetching payment proofs:', err);
      setProofsLoaded(false);
      setProofsError('Network error while loading payment proof status.');
    } finally {
      setProofsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (order?.id && order?.payment_method === 'bank_transfer' && isAuthenticated && token) {
      fetchProofs(order.id);
    }
  }, [order?.id, order?.payment_method, isAuthenticated, token, fetchProofs]);

  const fetchOrder = useCallback(() => {
    if (!orderNumber) {
      setLoading(false);
      return;
    }
    fetch(`${API_BASE_URL}/api/orders/${orderNumber}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.data) {
          setOrder(data.data);
        }
      })
      .catch((err) => console.error('Error fetching order receipt:', err))
      .finally(() => setLoading(false));
  }, [orderNumber]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] text-stone-900 flex items-center justify-center pt-20">
        <div className="text-center">
          <span className="inline-block w-8 h-8 border-2 border-brand-primary border-t-transparent rounded-full animate-spin mb-3" />
          <p className="text-xs text-stone-500 font-medium">Loading your order receipt...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900 pt-28 pb-24 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
        
        {/* Celebration Header Card (Light Luxury) */}
        <div className="bg-white border border-stone-200 rounded-2xl p-8 sm:p-10 text-center shadow-xs relative overflow-hidden">
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto mb-4 text-emerald-600 shadow-2xs">
            <HiCheckCircle className="w-10 h-10" />
          </div>

          <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-brand-secondary uppercase tracking-wider mb-2">
            <HiSparkles className="w-3.5 h-3.5" />{' '}
            {order.order_status === 'confirmed'
              ? 'Order Confirmed'
              : order.order_status === 'cancelled'
              ? 'Order Cancelled'
              : 'Order Received'}
          </div>

          <h1 className="text-2xl sm:text-3xl font-heading font-semibold text-stone-900 mb-2">
            Thank You For Your Order!
          </h1>
          <p className="text-stone-600 text-xs sm:text-sm max-w-md mx-auto leading-relaxed">
            {order.order_status === 'cancelled'
              ? 'This order has been cancelled. Please contact our support team if you need assistance.'
              : order.order_status === 'pending'
              ? 'Your order has been received and is awaiting administrator confirmation.'
              : 'Your island ritual formulations are being handcrafted and prepared for express doorstep courier delivery.'}
          </p>

          {/* Order Reference Number */}
          <div className="mt-5 inline-block px-4 py-2 rounded-lg bg-stone-50 border border-stone-200 text-xs sm:text-sm shadow-2xs">
            <span className="text-stone-500">Order Reference: </span>
            <strong className="text-brand-secondary font-mono font-bold tracking-wider ml-1">
              {orderNumber}
            </strong>
          </div>
        </div>

        {/* Order Details & Summary (Light) */}
        {order && (
          <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-800 border-b border-stone-200 pb-3">
              Delivery & Order Details
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <span className="text-stone-500 block text-[11px]">Recipient</span>
                <p className="text-stone-900 font-semibold">{order.customer_name}</p>
                <p className="text-stone-600">{order.customer_phone}</p>
                {order.customer_email && (
                  <p className="text-stone-500">{order.customer_email}</p>
                )}
              </div>

              <div className="space-y-1">
                <span className="text-stone-500 block text-[11px]">Delivery Address</span>
                <p className="text-stone-900 font-semibold">{order.address_line1}</p>
                {order.address_line2 && <p className="text-stone-600">{order.address_line2}</p>}
                <p className="text-stone-600">{order.city} {order.district ? `, ${order.district}` : ''}</p>
              </div>

              {(order.courier_name ||
                order.tracking_number ||
                order.shipped_at ||
                order.delivered_at ||
                order.delivery_notes) && (
                <div className="space-y-2 sm:col-span-2 pt-2 border-t border-stone-100">
                  <span className="text-stone-500 block text-[11px]">Shipment Details</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white border border-stone-200/80 rounded-xl p-3">
                    {order.courier_name && (
                      <div>
                        <span className="text-stone-500 block text-[10px] uppercase tracking-wider">Courier</span>
                        <span className="text-stone-900 font-semibold">{order.courier_name}</span>
                      </div>
                    )}
                    {order.tracking_number && (
                      <div>
                        <span className="text-stone-500 block text-[10px] uppercase tracking-wider">Tracking Number</span>
                        <span className="text-stone-900 font-mono font-semibold">{order.tracking_number}</span>
                      </div>
                    )}
                    {order.shipped_at && (
                      <div>
                        <span className="text-stone-500 block text-[10px] uppercase tracking-wider">Shipped At</span>
                        <span className="text-stone-800">{new Date(order.shipped_at).toLocaleString('en-LK')}</span>
                      </div>
                    )}
                    {order.delivered_at && (
                      <div>
                        <span className="text-stone-500 block text-[10px] uppercase tracking-wider">Delivered At</span>
                        <span className="text-stone-800">{new Date(order.delivered_at).toLocaleString('en-LK')}</span>
                      </div>
                    )}
                    {order.delivery_notes && (
                      <div className="sm:col-span-2">
                        <span className="text-stone-500 block text-[10px] uppercase tracking-wider">Delivery Notes</span>
                        <span className="text-stone-700">{order.delivery_notes}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-1 sm:col-span-2 pt-2 border-t border-stone-100">
                <span className="text-stone-500 block text-[11px]">Payment Method</span>
                <div className="flex items-center gap-2 text-stone-900 font-medium">
                  {order.payment_method === 'cod' ? (
                    <>
                      <HiOutlineBanknotes className="w-4 h-4 text-brand-secondary" />
                      <span>Cash on Delivery (Pay in cash to courier rider upon delivery)</span>
                    </>
                  ) : (
                    <>
                      <HiOutlineBuildingLibrary className="w-4 h-4 text-brand-secondary" />
                      <span>Direct Bank Transfer (Reference: {order.bank_transfer_ref || 'Pending'})</span>
                    </>
                  )}
                </div>

                {order.payment_method === 'bank_transfer' && !isAuthenticated && (
                  <p className="mt-2 text-xs text-stone-500">
                    Please sign in to your account to upload or view bank transfer payment proofs.
                  </p>
                )}

                {order.payment_method === 'bank_transfer' && isAuthenticated && token && (() => {
                  const hasPending = proofs.some((p) => p.verification_status === 'pending');
                  const isEligible =
                    !proofsLoading &&
                    proofsLoaded &&
                    !proofsError &&
                    order.order_status !== 'cancelled' &&
                    order.payment_status === 'pending_verification' &&
                    !hasPending;
                  const latestProof = proofs[0];

                  return (
                    <div className="mt-3 pt-3 border-t border-stone-200/70 space-y-2">
                      {proofsLoading ? (
                        <p className="text-xs text-stone-400">Loading payment proof status...</p>
                      ) : proofsError ? (
                        <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                          <span>{proofsError}</span>
                          <button
                            type="button"
                            onClick={() => fetchProofs(order.id)}
                            className="px-2.5 py-1 rounded-full bg-white border border-rose-300 text-rose-700 font-semibold hover:bg-rose-100 cursor-pointer shrink-0"
                          >
                            Retry
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-stone-700">
                              Payment Proof Status:{' '}
                              <span className="uppercase text-brand-secondary">
                                {latestProof ? latestProof.verification_status : 'Not submitted'}
                              </span>
                            </span>
                            {isEligible && (
                              <button
                                type="button"
                                onClick={() => setShowProofModal(true)}
                                className="px-3.5 py-1.5 rounded-full bg-stone-900 hover:bg-brand-primary text-white text-[11px] font-semibold tracking-wider uppercase transition-colors cursor-pointer"
                              >
                                {latestProof?.verification_status === 'rejected'
                                  ? 'Resubmit Payment Proof'
                                  : 'Upload Payment Proof'}
                              </button>
                            )}
                          </div>
                          {latestProof?.verification_status === 'rejected' && latestProof.rejection_reason && (
                            <p className="text-xs text-rose-700">
                              Rejection reason: {latestProof.rejection_reason}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Items Summary */}
            {order.items && order.items.length > 0 && (
              <div className="pt-4 border-t border-stone-200 space-y-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-stone-800 block">
                  Ordered Items
                </span>
                <div className="space-y-2 divide-y divide-stone-100 text-xs">
                  {order.items.map((item: any) => (
                    <div key={item.id} className="pt-2 flex justify-between items-center">
                      <div className="min-w-0 pr-2">
                        <p className="text-stone-900 font-medium truncate">{item.product_name}</p>
                        <p className="text-[11px] text-stone-500">Qty: {item.quantity}</p>
                      </div>
                      <span className="text-stone-900 font-semibold whitespace-nowrap">
                        LKR {Number(item.line_total).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-stone-200 flex justify-between items-baseline text-sm">
                  <span className="font-semibold text-stone-800">Total Paid / Due</span>
                  <span className="text-lg font-bold text-stone-900 font-mono">
                    LKR {Number(order.total_amount).toLocaleString()}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <Link
            to="/products"
            className="flex-1 py-3 px-5 rounded-lg bg-gradient-to-r from-brand-primary to-brand-secondary hover:brightness-105 text-white font-semibold text-xs sm:text-sm shadow-md text-center transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <HiOutlineShoppingBag className="w-4 h-4" />
            Continue Shopping
          </Link>

          <Link
            to="/profile"
            className="flex-1 py-3 px-5 rounded-lg bg-white border border-stone-300 hover:bg-stone-50 text-stone-800 font-semibold text-xs sm:text-sm text-center transition-all flex items-center justify-center gap-2 shadow-2xs cursor-pointer"
          >
            <span>View in My Account</span>
            <HiOutlineArrowRight className="w-4 h-4" />
          </Link>
        </div>

      </div>

      {showProofModal && isAuthenticated && order && token && (
        <PaymentProofModal
          orderId={order.id}
          orderNumber={order.order_number}
          token={token}
          onClose={() => setShowProofModal(false)}
          onSuccess={() => {
            fetchOrder();
            fetchProofs(order.id);
          }}
        />
      )}
    </div>
  );
}
