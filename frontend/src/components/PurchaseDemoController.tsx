import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  HiOutlinePlay,
  HiOutlinePause,
  HiOutlineXMark,
  HiCheckCircle,
  HiOutlineTruck,
  HiOutlineBanknotes,
  HiOutlineShoppingBag,
  HiOutlineSpeakerWave,
  HiOutlineSpeakerXMark,
} from 'react-icons/hi2';
import { usePurchaseDemoStore } from '../store/usePurchaseDemoStore';
import { useCartStore, type CartItem } from '../store/useCartStore';
import { API_BASE_URL } from '../config/api';
import { LaunchAudioEngine } from '../utils/launchAudio';

interface PurchaseDemoControllerProps {
  isLaunchActive?: boolean;
}

interface DemoSignal {
  cancelled: boolean;
}

const FALLBACK_DEMO_PRODUCT: CartItem = {
  id: 'demo-keratin-elixir',
  name: 'Ceylon Botanical Keratin Elixir',
  slug: 'ceylon-botanical-keratin-elixir',
  price: 4250,
  originalPrice: 4800,
  image: '/images/hero/home.jpg',
  quantity: 1,
  categoryName: 'Hair Treatments',
};

const maskKeepTwo = (value: string): string => {
  const trimmed = value.trim();
  if (trimmed.length <= 2) return trimmed;
  return trimmed.slice(0, 2) + '*'.repeat(trimmed.length - 2);
};

export default function PurchaseDemoController({
  isLaunchActive = false,
}: PurchaseDemoControllerProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    isRunning,
    isPaused,
    step,
    stepNumber,
    totalSteps,
    stepTitle,
    demoOrderSummary,
    startDemo,
    stopDemo,
    togglePause,
    setProgress,
    setHighlightedProductId,
    patchDemoForm,
    setDemoConfirmOpen,
    setDemoOrderSummary,
  } = usePurchaseDemoStore();

  const [trackingStageIdx, setTrackingStageIdx] = useState(0);
  const [cursorVisible, setCursorVisible] = useState(false);
  const [cursorPos, setCursorPos] = useState({ x: 320, y: 320 });
  const [cursorClicking, setCursorClicking] = useState(false);
  const [clickRippleKey, setClickRippleKey] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  const originalCartRef = useRef<CartItem[] | null>(null);
  const autoTriggeredUrlRef = useRef(false);
  const navigateRef = useRef(navigate);
  const audioRef = useRef<LaunchAudioEngine | null>(null);
  const isMutedRef = useRef(false);

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    const audio = new LaunchAudioEngine();
    audioRef.current = audio;
    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  const handleStartDemo = () => {
    audioRef.current?.init();
    audioRef.current?.setMuted(isMuted);
    startDemo();
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (!nextMuted) {
      audioRef.current?.init();
    }
    audioRef.current?.setMuted(nextMuted);
  };

  // Cleanly restore visitor's original cart state after demo ends or exits
  const restoreOriginalCart = () => {
    useCartStore.setState({ isOpen: false });
    if (originalCartRef.current !== null) {
      useCartStore.setState({ items: originalCartRef.current });
      originalCartRef.current = null;
    }
  };

  const handleStopDemo = (returnHome = false) => {
    restoreOriginalCart();
    stopDemo();
    setCursorVisible(false);
    setCursorClicking(false);
    setTrackingStageIdx(0);
    if (returnHome) {
      navigate('/');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Support Return/Enter key to start the auto purchase demo when idle on the storefront
  useEffect(() => {
    if (isLaunchActive || isRunning) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) {
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl) {
        const tag = activeEl.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          tag === 'BUTTON' ||
          tag === 'A' ||
          activeEl.isContentEditable
        ) {
          return;
        }
      }

      if (document.querySelector('[role="dialog"]')) {
        return;
      }

      e.preventDefault();
      audioRef.current?.init();
      audioRef.current?.setMuted(isMutedRef.current);
      startDemo();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLaunchActive, isRunning, startDemo]);

  // Support ?demo=purchase query param trigger once launch overlay clears
  useEffect(() => {
    if (isLaunchActive || isRunning || autoTriggeredUrlRef.current) return;
    const params = new URLSearchParams(location.search);
    if (params.get('demo') === 'purchase') {
      autoTriggeredUrlRef.current = true;
      startDemo();
    }
  }, [isLaunchActive, isRunning, location.search, startDemo]);

  // Main choreographed walkthrough runner
  useEffect(() => {
    if (!isRunning) return;

    const signal: DemoSignal = { cancelled: false };
    originalCartRef.current = [...useCartStore.getState().items];

    const waitIfPaused = async () => {
      while (!signal.cancelled && usePurchaseDemoStore.getState().isPaused) {
        await new Promise((r) => window.setTimeout(r, 80));
      }
    };

    const delay = async (ms: number) => {
      let elapsed = 0;
      const slice = 50;
      while (elapsed < ms && !signal.cancelled) {
        await waitIfPaused();
        if (signal.cancelled) return;
        const stepMs = Math.min(slice, ms - elapsed);
        await new Promise((r) => window.setTimeout(r, stepMs));
        elapsed += stepMs;
      }
    };

    const moveCursorToCoords = async (x: number, y: number, settleMs = 900) => {
      await waitIfPaused();
      if (signal.cancelled) return;
      const clampedX = Math.max(20, Math.min(window.innerWidth - 28, x));
      const clampedY = Math.max(20, Math.min(window.innerHeight - 28, y));
      setCursorVisible(true);
      setCursorPos({ x: clampedX, y: clampedY });
      await delay(settleMs);
    };

    const moveCursorToSelector = async (
      selector: string,
      offset = { x: 0, y: 0 },
      settleMs = 900
    ) => {
      const el = document.querySelector(selector);
      if (!el) return false;
      const rect = el.getBoundingClientRect();
      await moveCursorToCoords(
        rect.left + rect.width / 2 + offset.x,
        rect.top + rect.height / 2 + offset.y,
        settleMs
      );
      return true;
    };

    const triggerClickPulse = async () => {
      if (signal.cancelled) return;
      setCursorClicking(true);
      setClickRippleKey((k) => k + 1);
      audioRef.current?.playMouseClick();
      await delay(280);
      if (signal.cancelled) return;
      setCursorClicking(false);
      await delay(220);
    };

    const clickSelector = async (selector: string, settleMs = 950) => {
      const found = await moveCursorToSelector(selector, { x: 0, y: 0 }, settleMs);
      if (found && !signal.cancelled) {
        await triggerClickPulse();
      }
      return found;
    };

    const smoothScrollToY = async (targetY: number, durationMs: number) => {
      await waitIfPaused();
      if (signal.cancelled) return;

      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const clampedTarget = Math.max(0, Math.min(targetY, maxScroll));
      const startY = window.scrollY;
      const distance = clampedTarget - startY;
      if (Math.abs(distance) < 4) return;

      const easeInOutCubic = (t: number) =>
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      let activeTime = 0;
      let lastNow = performance.now();

      await new Promise<void>((resolve) => {
        const frame = (now: number) => {
          if (signal.cancelled) {
            resolve();
            return;
          }
          const delta = now - lastNow;
          lastNow = now;

          if (!usePurchaseDemoStore.getState().isPaused) {
            activeTime += delta;
            const raw = Math.min(1, activeTime / durationMs);
            window.scrollTo({
              top: startY + distance * easeInOutCubic(raw),
              behavior: 'instant' as ScrollBehavior,
            });
            if (raw >= 1) {
              resolve();
              return;
            }
          }
          window.requestAnimationFrame(frame);
        };
        window.requestAnimationFrame(frame);
      });
    };

    const smoothScrollToSelector = async (
      selector: string,
      offsetPx = -96,
      durationMs = 1400
    ) => {
      const el = document.querySelector(selector);
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY + offsetPx;
      await smoothScrollToY(top, durationMs);
    };

    const typeField = async (
      field: keyof ReturnType<typeof usePurchaseDemoStore.getState>['demoFormValues'],
      value: string,
      charDelayMs = 70
    ) => {
      for (let i = 1; i <= value.length; i++) {
        if (signal.cancelled) return;
        await waitIfPaused();
        if (signal.cancelled) return;
        patchDemoForm({ [field]: value.slice(0, i) });
        if (value[i - 1] !== ' ') {
          audioRef.current?.playKeystroke(i);
        }
        await new Promise((r) => window.setTimeout(r, charDelayMs));
      }
    };

    const resolveDemoProduct = async (): Promise<CartItem> => {
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 2500);
        const res = await fetch(`${API_BASE_URL}/api/products`, {
          signal: controller.signal,
        });
        window.clearTimeout(timer);
        const json = await res.json();
        if (json?.success && Array.isArray(json.data) && json.data.length > 0) {
          const inStock =
            json.data.find(
              (p: any) =>
                p.is_in_stock !== false &&
                (p.stock_quantity === undefined || Number(p.stock_quantity) > 0)
            ) || json.data[0];

          const effectivePrice = inStock.sale_price
            ? Number(inStock.sale_price)
            : Number(inStock.base_price) || 4250;

          return {
            id: String(inStock.id),
            name: inStock.name || FALLBACK_DEMO_PRODUCT.name,
            slug: inStock.slug,
            price: effectivePrice,
            originalPrice: inStock.sale_price ? Number(inStock.base_price) : null,
            image:
              inStock.primary_image ||
              inStock.image_url ||
              FALLBACK_DEMO_PRODUCT.image,
            quantity: 1,
            categoryName: inStock.category_name || 'Botanical Care',
          };
        }
      } catch {
        // Offline / API unavailable fallback
      }
      return { ...FALLBACK_DEMO_PRODUCT };
    };

    const run = async () => {
      const productPromise = resolveDemoProduct();

      // STEP 1: Storefront Hero & Scroll Tour
      setProgress('home-scroll', 1, 'Explore our botanical formulas & collections');
      navigateRef.current('/');
      await delay(250);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      await moveCursorToCoords(window.innerWidth * 0.62, window.innerHeight * 0.68, 700);
      await delay(1400);
      if (signal.cancelled) return;

      await smoothScrollToSelector('#demo-home-ritual', -60, 3200);
      await moveCursorToCoords(window.innerWidth * 0.52, window.innerHeight * 0.58, 900);
      await delay(1400);
      if (signal.cancelled) return;

      await smoothScrollToSelector('#demo-home-categories', -60, 3200);
      await moveCursorToCoords(window.innerWidth * 0.36, window.innerHeight * 0.62, 900);
      await delay(1400);
      if (signal.cancelled) return;

      await smoothScrollToSelector('#demo-home-collection', -60, 3000);
      await moveCursorToCoords(window.innerWidth * 0.65, window.innerHeight * 0.66, 900);
      await delay(1600);
      if (signal.cancelled) return;

      // STEP 2: Browse Catalog & Select Item
      setProgress('browse-products', 2, 'Select your item from the catalog');
      navigateRef.current('/products');
      await delay(300);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      const chosenProduct = await productPromise;
      if (signal.cancelled) return;

      await delay(1200);
      const exactCardSelector = `[data-demo-product-id="${chosenProduct.id}"]`;
      const addBagSelector = `[data-demo-add-to-bag="${chosenProduct.id}"]`;
      if (document.querySelector(exactCardSelector)) {
        await smoothScrollToSelector(exactCardSelector, -130, 2600);
        await moveCursorToSelector(exactCardSelector, { x: 0, y: -20 }, 950);
      } else {
        await smoothScrollToSelector('[data-demo-product-card="true"]', -130, 2600);
        await moveCursorToSelector('[data-demo-product-card="true"]', { x: 0, y: -20 }, 950);
      }
      setHighlightedProductId(chosenProduct.id);
      await delay(1200);
      if (signal.cancelled) return;

      await clickSelector(addBagSelector, 950);
      await delay(800);
      if (signal.cancelled) return;

      // STEP 3: Add to Shopping Bag & Open Drawer
      setProgress('cart-drawer', 3, 'Review your shopping bag & adjust quantity');
      useCartStore.setState({
        items: [{ ...chosenProduct, quantity: 1 }],
        isOpen: true,
      });
      await delay(1400);
      if (signal.cancelled) return;

      await clickSelector('[aria-label="Increase quantity"]', 1100);
      useCartStore.setState({
        items: [{ ...chosenProduct, quantity: 2 }],
      });
      await delay(1900);
      if (signal.cancelled) return;

      await clickSelector('[data-demo-checkout-btn="true"]', 1000);
      await delay(600);
      if (signal.cancelled) return;

      useCartStore.setState({ isOpen: false });
      setHighlightedProductId(null);

      // STEP 4: Checkout Contact Info + Smooth Scroll (masked after 2 characters)
      const maskedName = maskKeepTwo('Dilini Senanayake');
      const maskedPhone = maskKeepTwo('077 458 9210');
      const maskedEmail = maskKeepTwo('dilini@susama.lk');
      const maskedStreet = maskKeepTwo('45/2 Green Path, Colombo 03');
      const maskedCity = maskKeepTwo('Colombo');
      const maskedDistrict = maskKeepTwo('Western');
      const maskedPostal = maskKeepTwo('00300');
      const maskedNotes = maskKeepTwo('Call upon arrival');

      setProgress('checkout-contact', 4, 'Enter your contact details');
      navigateRef.current('/checkout');
      await delay(350);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      await delay(1200);
      if (signal.cancelled) return;

      await smoothScrollToSelector('#demo-checkout-contact', -100, 2400);
      await clickSelector('#demo-checkout-contact input[type="text"]', 850);
      await typeField('name', maskedName, 75);
      await clickSelector('#demo-checkout-contact input[type="tel"]', 750);
      await typeField('phone', maskedPhone, 75);
      await clickSelector('#demo-checkout-contact input[type="email"]', 750);
      await typeField('email', maskedEmail, 70);
      await delay(1200);
      if (signal.cancelled) return;

      // STEP 5: Delivery Address + Smooth Scroll (masked after 2 characters)
      setProgress('checkout-address', 5, 'Fill in your delivery address');
      await smoothScrollToSelector('#demo-checkout-address', -100, 2400);
      await clickSelector('#demo-checkout-address input[placeholder*="Green Path"]', 850);
      await typeField('addressLine1', maskedStreet, 65);
      await clickSelector('#demo-checkout-address input[placeholder*="Colombo"]', 750);
      await typeField('city', maskedCity, 80);
      await clickSelector('#demo-checkout-address input[placeholder*="Western"]', 700);
      await typeField('district', maskedDistrict, 80);
      await clickSelector('#demo-checkout-address input[placeholder*="00300"]', 700);
      await typeField('postalCode', maskedPostal, 85);
      await clickSelector('#demo-checkout-address input[placeholder*="Call before"]', 700);
      await typeField('notes', maskedNotes, 65);
      await delay(1200);
      if (signal.cancelled) return;

      // STEP 6: Payment Method & Summary Scroll
      setProgress('checkout-payment', 6, 'Choose your payment method & review total');
      await smoothScrollToSelector('#demo-checkout-payment', -100, 2400);
      await clickSelector('#demo-checkout-payment label', 950);
      patchDemoForm({ paymentMethod: 'cod' });
      await delay(1400);
      if (signal.cancelled) return;

      await smoothScrollToSelector('#demo-checkout-submit', -220, 2200);
      await clickSelector('#demo-checkout-submit', 1000);
      await delay(600);
      if (signal.cancelled) return;

      // STEP 7: Order Confirmation Dialog (Simulated — Zero DB Write)
      setProgress('checkout-confirm', 7, 'Review & confirm your order');
      setDemoConfirmOpen(true);
      await delay(2000);
      if (signal.cancelled) return;

      await clickSelector('[data-demo-modal-confirm="true"]', 1100);
      await delay(500);
      if (signal.cancelled) return;

      setDemoConfirmOpen(false);
      await delay(400);

      // STEP 8: Simulated Receipt & Order Tracking Walkthrough
      const currentItems = useCartStore.getState().items;
      const subtotal = currentItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
      const shippingSettings = useCartStore.getState().shippingSettings;
      const shippingFee =
        subtotal >= shippingSettings.freeShippingThreshold
          ? 0
          : shippingSettings.standardShippingFee;
      const formSnapshot = usePurchaseDemoStore.getState().demoFormValues;

      setDemoOrderSummary({
        orderNumber: 'SSM-DEMO-2026',
        customerName: formSnapshot.name || maskedName,
        customerPhone: formSnapshot.phone || maskedPhone,
        customerEmail: formSnapshot.email || maskedEmail,
        addressLine1: formSnapshot.addressLine1 || maskedStreet,
        city: formSnapshot.city || maskedCity,
        district: formSnapshot.district || maskedDistrict,
        paymentMethod: formSnapshot.paymentMethod,
        items: currentItems,
        subtotal,
        shippingFee,
        grandTotal: subtotal + shippingFee,
      });

      setProgress('demo-receipt', 8, 'Order placed — track your delivery status');
      setCursorVisible(false);
      setTrackingStageIdx(0);
      await delay(2000);
      if (signal.cancelled) return;
      setTrackingStageIdx(1);
      await delay(2200);
      if (signal.cancelled) return;
      setTrackingStageIdx(2);
      await delay(3600);
      if (signal.cancelled) return;

      // STEP 9: Completion Message before Final Credit
      setProgress('demo-done', 8, '');
      audioRef.current?.playSuccessChime();
      await delay(3800);
      if (signal.cancelled) return;

      // STEP 10 (FINAL): Closing Credit Screen — stay on page without auto-redirecting
      restoreOriginalCart();
      setProgress('demo-credit', 8, '');
      setCursorVisible(false);
      setCursorClicking(false);
      setTrackingStageIdx(0);
    };

    void run();

    return () => {
      signal.cancelled = true;
      setCursorVisible(false);
      setCursorClicking(false);
      restoreOriginalCart();
    };
  }, [
    isRunning,
    patchDemoForm,
    setDemoConfirmOpen,
    setDemoOrderSummary,
    setHighlightedProductId,
    setProgress,
    stopDemo,
  ]);

  const trackingSteps = [
    { key: 'pending', label: 'Order Placed', desc: 'Order received & confirmed in demo preview' },
    { key: 'confirmed', label: 'Order Accepted', desc: 'Queued for luxury botanical packaging' },
    { key: 'processing', label: 'Processing', desc: 'Preparing shipment for islandwide courier' },
    { key: 'shipped', label: 'Shipped', desc: 'Dispatched with courier tracking number' },
    { key: 'delivered', label: 'Delivered', desc: 'Delivered to customer doorstep' },
  ];

  const isModalStage = step === 'checkout-confirm' || step === 'demo-receipt';
  const hideHudAndControls = step === 'demo-done' || step === 'demo-credit';

  return (
    <>
      {/* Discreet Demo Trigger Pill (Storefront Only, When Not Running & Launch Done) */}
      {!isRunning && !isLaunchActive && (
        <button
          type="button"
          onClick={handleStartDemo}
          className="fixed bottom-5 left-5 z-40 flex items-center gap-2 px-4 py-2.5 rounded-full bg-gray-950/90 hover:bg-gray-900 text-[#FAF6F0] border border-[#D4A36A]/45 shadow-xl backdrop-blur-md text-[11px] font-body uppercase tracking-[0.2em] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#D4A36A] cursor-pointer"
          title="Watch automated purchase journey demo (or press Return)"
        >
          <HiOutlinePlay className="w-3.5 h-3.5 text-[#D4A36A]" />
          <span>Auto Purchase Demo</span>
          <span className="text-[10px] text-[#E5BE8A]/80 border border-[#D4A36A]/35 rounded px-1.5 py-0.5 leading-none">
            ↵
          </span>
        </button>
      )}

      {/* Animated Virtual Mouse Cursor Pointer */}
      {isRunning && cursorVisible && (
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(${cursorPos.x}px, ${cursorPos.y}px, 0)`,
          }}
          className="fixed top-0 left-0 z-[95] pointer-events-none transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
        >
          <div className="relative -translate-x-1 -translate-y-1">
            {/* Expanding gold click ripple */}
            {clickRippleKey > 0 && cursorClicking && (
              <span
                key={clickRippleKey}
                className="absolute -top-3 -left-3 w-9 h-9 rounded-full border-2 border-[#D4A36A] bg-[#D4A36A]/20 animate-ping"
              />
            )}

            {/* Pointer SVG */}
            <svg
              className={`w-7 h-7 drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)] transition-transform duration-200 ${
                cursorClicking ? 'scale-90' : 'scale-100'
              }`}
              viewBox="0 0 28 28"
              fill="none"
            >
              <path
                d="M5.5 3.5L22.5 14.2L14.2 16.4L10.8 24.2L5.5 3.5Z"
                fill="#FAF6F0"
                stroke="#090A0D"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle cx="14.5" cy="15.5" r="2.2" fill="#D4A36A" />
            </svg>
          </div>
        </div>
      )}

      {/* Simulated Receipt & Order Tracking Modal at Step 8 */}
      {isRunning && step === 'demo-receipt' && demoOrderSummary && (
        <div
          className="fixed inset-0 z-[80] bg-gray-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Purchase Demo Order Receipt"
        >
          <div className="bg-[#FAF8F5] text-stone-900 rounded-3xl max-w-xl w-full p-6 sm:p-8 border border-stone-200 shadow-2xl space-y-5 my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-stone-200 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                  <HiCheckCircle className="w-7 h-7" />
                </div>
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold uppercase tracking-wider mb-1">
                    Demo Preview · No Database Write
                  </span>
                  <h3 className="text-lg sm:text-xl font-heading font-bold text-stone-900">
                    Order Confirmed · {demoOrderSummary.orderNumber}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleStopDemo(true)}
                className="w-8 h-8 rounded-full bg-white border border-stone-200 flex items-center justify-center text-stone-500 hover:text-stone-900 cursor-pointer shrink-0"
                aria-label="Close demo preview"
              >
                <HiOutlineXMark className="w-4 h-4" />
              </button>
            </div>

            {/* Recipient & Payment Snapshot */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-white rounded-2xl p-4 border border-stone-200">
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-stone-400">
                  Recipient
                </span>
                <p className="font-semibold text-stone-900">{demoOrderSummary.customerName}</p>
                <p className="text-stone-600">{demoOrderSummary.customerPhone}</p>
                <p className="text-stone-500 truncate">{demoOrderSummary.customerEmail}</p>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-wider text-stone-400">
                  Delivery &amp; Payment
                </span>
                <p className="font-semibold text-stone-900">{demoOrderSummary.addressLine1}</p>
                <p className="text-stone-600">
                  {demoOrderSummary.city}, {demoOrderSummary.district}
                </p>
                <p className="text-brand-secondary font-medium flex items-center gap-1 mt-0.5">
                  <HiOutlineBanknotes className="w-3.5 h-3.5" />
                  <span>Cash on Delivery</span>
                </p>
              </div>
            </div>

            {/* Items & Total */}
            <div className="bg-white rounded-2xl p-4 border border-stone-200 space-y-2 text-xs">
              {demoOrderSummary.items.map((item) => (
                <div key={item.id} className="flex justify-between items-center">
                  <span className="text-stone-800 font-medium flex items-center gap-1.5">
                    <HiOutlineShoppingBag className="w-3.5 h-3.5 text-brand-secondary" />
                    {item.name} × {item.quantity}
                  </span>
                  <span className="font-mono font-semibold text-stone-900">
                    LKR {(item.price * item.quantity).toLocaleString()}
                  </span>
                </div>
              ))}
              <div className="pt-2 border-t border-stone-100 flex justify-between items-baseline">
                <span className="font-semibold text-stone-700">Order Total</span>
                <span className="text-base font-bold font-mono text-stone-900">
                  LKR {demoOrderSummary.grandTotal.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Simulated Live Order Tracking Timeline */}
            <div className="bg-white rounded-2xl p-4 border border-stone-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                  <HiOutlineTruck className="w-4 h-4 text-brand-secondary" />
                  Live Order Tracking Preview
                </span>
              </div>
              <div className="space-y-2.5">
                {trackingSteps.map((s, idx) => {
                  const done = trackingStageIdx >= idx;
                  const current = trackingStageIdx === idx;
                  return (
                    <div key={s.key} className="flex items-center gap-3 text-xs">
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-colors ${
                          current
                            ? 'bg-brand-primary text-white ring-4 ring-brand-primary/20'
                            : done
                            ? 'bg-emerald-600 text-white'
                            : 'bg-stone-100 text-stone-400 border border-stone-200'
                        }`}
                      >
                        {done ? '✓' : idx + 1}
                      </span>
                      <div className="flex-1 flex items-center justify-between gap-2">
                        <span
                          className={`font-semibold ${
                            done ? 'text-stone-900' : 'text-stone-400'
                          }`}
                        >
                          {s.label}
                        </span>
                        <span className="text-[11px] text-stone-500 hidden sm:inline">
                          {s.desc}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => handleStopDemo(true)}
                className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors"
              >
                Finish Demo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Package Arrival Completion Screen (Before Final Credit) */}
      {isRunning && step === 'demo-done' && (
        <div
          className="fixed inset-0 z-[94] bg-[#090A0D]/92 backdrop-blur-md flex items-center justify-center p-6 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Order Completion Message"
        >
          <div className="max-w-lg w-full text-center flex flex-col items-center space-y-6">
            <img
              src="/images/branding/logo-emblem.png"
              alt="SUSÁMÁ Emblem"
              className="h-14 sm:h-16 w-auto object-contain opacity-95 drop-shadow-[0_8px_24px_rgba(212,163,106,0.25)]"
            />

            <div className="w-16 h-16 rounded-full border border-[#D4A36A]/65 bg-[#D4A36A]/10 flex items-center justify-center shadow-[0_0_32px_rgba(212,163,106,0.22)]">
              <HiCheckCircle className="w-9 h-9 text-[#E5BE8A]" />
            </div>

            <div className="space-y-3">
              <h2 className="font-heading text-2xl sm:text-4xl font-normal tracking-wide text-[#FAF6F0]">
                You&apos;re done.
              </h2>
              <p className="font-body text-sm sm:text-lg font-light tracking-wide text-[#E5BE8A]">
                Your SUSÁMÁ package will arrive soon.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Final Closing Credit Screen */}
      {isRunning && step === 'demo-credit' && (
        <div
          className="fixed inset-0 z-[95] bg-[#090A0D]/96 backdrop-blur-md flex items-center justify-center p-6 animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Design and Development Credit"
        >
          <div className="max-w-xl w-full text-center flex flex-col items-center space-y-7 relative">
            <div className="w-24 h-px bg-gradient-to-r from-transparent via-[#D4A36A]/75 to-transparent" />

            <div className="relative flex items-center justify-center">
              <div className="absolute -inset-8 rounded-full bg-[#D4A36A]/[0.09] blur-2xl pointer-events-none" />
              <img
                src="/images/branding/dublive-logo.png"
                alt="dubLive technologies"
                className="relative h-28 sm:h-36 md:h-44 w-auto max-w-[85vw] object-contain drop-shadow-[0_14px_40px_rgba(212,163,106,0.25)]"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
            </div>

            <p className="font-body text-base sm:text-lg md:text-xl font-light tracking-[0.16em] text-[#FAF6F0]/90">
              designed and developed by{' '}
              <span className="font-medium text-[#E5BE8A]">dubLive technologies</span>
            </p>

            <div className="w-24 h-px bg-gradient-to-r from-transparent via-[#D4A36A]/75 to-transparent" />

            <button
              type="button"
              onClick={() => handleStopDemo(true)}
              className="mt-2 px-7 py-2.5 rounded-full border border-[#D4A36A]/45 bg-white/[0.04] hover:bg-[#D4A36A] hover:text-[#090A0D] text-[#FAF6F0] text-[11px] font-body uppercase tracking-[0.26em] transition-all duration-300 cursor-pointer"
            >
              Back to Storefront
            </button>
          </div>
        </div>
      )}

      {/* Center-Screen Guided Instructions Card */}
      {isRunning && !hideHudAndControls && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-[85] pointer-events-none w-[calc(100%-2rem)] max-w-md transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isModalStage ? 'top-6 translate-y-0' : 'top-1/2 -translate-y-1/2'
          }`}
        >
          <div className="bg-gray-950/35 text-[#FAF6F0] border border-[#D4A36A]/45 rounded-2xl px-6 py-4 shadow-[0_14px_40px_rgba(0,0,0,0.28)] backdrop-blur-[2px] text-center space-y-2.5">
            <div className="flex items-center justify-center gap-2 drop-shadow-[0_1px_6px_rgba(0,0,0,0.8)]">
              <span className="w-2 h-2 rounded-full bg-[#D4A36A] animate-pulse shrink-0" />
              <span className="text-[10px] sm:text-[11px] font-body uppercase tracking-[0.28em] text-[#E5BE8A]">
                Step {stepNumber} of {totalSteps}
              </span>
            </div>

            <p className="font-heading text-lg sm:text-xl font-medium text-white tracking-wide leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              {stepTitle}
            </p>

            <div className="w-full h-1 rounded-full bg-white/15 overflow-hidden">
              <div
                style={{ width: `${(stepNumber / totalSteps) * 100}%` }}
                className="h-full rounded-full bg-gradient-to-r from-[#B8824B] via-[#D4A36A] to-[#F2DFC2] transition-all duration-700"
              />
            </div>
          </div>
        </div>
      )}

      {/* Discreet Bottom-Left Playback Controls */}
      {isRunning && !hideHudAndControls && (
        <div className="fixed bottom-5 left-5 z-[90] flex items-center gap-2 bg-gray-950/90 text-[#FAF6F0] border border-[#D4A36A]/40 rounded-full px-3 py-1.5 shadow-xl backdrop-blur-md">
          <button
            type="button"
            onClick={togglePause}
            className="px-2.5 py-1 rounded-full hover:bg-white/10 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {isPaused ? (
              <>
                <HiOutlinePlay className="w-3.5 h-3.5 text-[#E5BE8A]" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <HiOutlinePause className="w-3.5 h-3.5 text-[#E5BE8A]" />
                <span>Pause</span>
              </>
            )}
          </button>
          <span className="w-px h-3.5 bg-white/15" />
          <button
            type="button"
            onClick={handleToggleMute}
            className="p-1.5 rounded-full hover:bg-white/10 text-stone-300 hover:text-[#FAF6F0] cursor-pointer transition-colors"
            aria-label={isMuted ? 'Unmute demo sounds' : 'Mute demo sounds'}
            title={isMuted ? 'Sound Off' : 'Sound On'}
          >
            {isMuted ? (
              <HiOutlineSpeakerXMark className="w-3.5 h-3.5" />
            ) : (
              <HiOutlineSpeakerWave className="w-3.5 h-3.5 text-[#D4A36A]" />
            )}
          </button>
          <span className="w-px h-3.5 bg-white/15" />
          <button
            type="button"
            onClick={() => handleStopDemo(false)}
            className="p-1.5 rounded-full hover:bg-rose-500/30 text-stone-300 hover:text-white cursor-pointer transition-colors"
            aria-label="Stop purchase demo"
            title="Stop Demo"
          >
            <HiOutlineXMark className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
