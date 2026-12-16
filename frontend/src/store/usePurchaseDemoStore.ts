import { create } from 'zustand';
import type { CartItem } from './useCartStore';

export type PurchaseDemoStep =
  | 'idle'
  | 'home-scroll'
  | 'browse-products'
  | 'cart-drawer'
  | 'checkout-contact'
  | 'checkout-address'
  | 'checkout-payment'
  | 'checkout-confirm'
  | 'demo-receipt'
  | 'demo-done'
  | 'demo-credit';

export interface DemoFormValues {
  name: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  district: string;
  postalCode: string;
  notes: string;
  paymentMethod: 'cod' | 'bank_transfer';
}

export interface DemoOrderSummary {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  addressLine1: string;
  city: string;
  district: string;
  paymentMethod: 'cod' | 'bank_transfer';
  items: CartItem[];
  subtotal: number;
  shippingFee: number;
  grandTotal: number;
}

const INITIAL_FORM_VALUES: DemoFormValues = {
  name: '',
  email: '',
  phone: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  district: '',
  postalCode: '',
  notes: '',
  paymentMethod: 'cod',
};

interface PurchaseDemoState {
  isRunning: boolean;
  isPaused: boolean;
  step: PurchaseDemoStep;
  stepNumber: number;
  totalSteps: number;
  stepTitle: string;
  highlightedProductId: string | null;
  demoFormValues: DemoFormValues;
  demoConfirmOpen: boolean;
  demoOrderSummary: DemoOrderSummary | null;

  startDemo: () => void;
  stopDemo: () => void;
  togglePause: () => void;
  setProgress: (step: PurchaseDemoStep, stepNumber: number, stepTitle: string) => void;
  setHighlightedProductId: (id: string | null) => void;
  patchDemoForm: (partial: Partial<DemoFormValues>) => void;
  setDemoConfirmOpen: (open: boolean) => void;
  setDemoOrderSummary: (summary: DemoOrderSummary | null) => void;
}

export const usePurchaseDemoStore = create<PurchaseDemoState>((set) => ({
  isRunning: false,
  isPaused: false,
  step: 'idle',
  stepNumber: 0,
  totalSteps: 8,
  stepTitle: '',
  highlightedProductId: null,
  demoFormValues: { ...INITIAL_FORM_VALUES },
  demoConfirmOpen: false,
  demoOrderSummary: null,

  startDemo: () =>
    set({
      isRunning: true,
      isPaused: false,
      step: 'home-scroll',
      stepNumber: 1,
      stepTitle: 'Exploring Storefront',
      highlightedProductId: null,
      demoFormValues: { ...INITIAL_FORM_VALUES },
      demoConfirmOpen: false,
      demoOrderSummary: null,
    }),

  stopDemo: () =>
    set({
      isRunning: false,
      isPaused: false,
      step: 'idle',
      stepNumber: 0,
      stepTitle: '',
      highlightedProductId: null,
      demoFormValues: { ...INITIAL_FORM_VALUES },
      demoConfirmOpen: false,
      demoOrderSummary: null,
    }),

  togglePause: () => set((state) => ({ isPaused: !state.isPaused })),

  setProgress: (step, stepNumber, stepTitle) => set({ step, stepNumber, stepTitle }),

  setHighlightedProductId: (highlightedProductId) => set({ highlightedProductId }),

  patchDemoForm: (partial) =>
    set((state) => ({
      demoFormValues: { ...state.demoFormValues, ...partial },
    })),

  setDemoConfirmOpen: (demoConfirmOpen) => set({ demoConfirmOpen }),

  setDemoOrderSummary: (demoOrderSummary) => set({ demoOrderSummary }),
}));
