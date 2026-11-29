"use client";

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import * as store from "@/lib/cart-store";
import type { CartProduct } from "@/lib/business/schema";
import { lineTotalCents, subtotalCents } from "@/lib/pricing";
import { CartDrawer } from "./CartDrawer";

export type CartItem = {
  product: CartProduct;
  quantity: number;
  totalCents: number;
};

type CartContextValue = {
  items: CartItem[];
  /** Number of bags in the cart (sum of quantities). */
  count: number;
  subtotalCents: number;
  freeShippingThreshold: number;
  maxQuantity: number;
  /**
   * Adds bags (capped at `maxQuantity` per line) and returns how many were
   * added. Opens the cart unless `openPanel` is false; then the change is only
   * announced, with a toast if the line was already full. Mila's chat passes
   * `toast: false`: her card or chip already says the line is full, and on
   * phones the toast would sit under the full-screen chat (owner, C4 Q1).
   */
  addToCart: (slug: string, quantity?: number, options?: AddOptions) => number;
  setQuantity: (slug: string, quantity: number) => void;
  removeFromCart: (slug: string) => void;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  /** Last cart change in words, announced and shown in the cart panel. */
  notice: string | null;
};

type AddOptions = { openPanel?: boolean; toast?: boolean };

const CartContext = createContext<CartContextValue | null>(null);

export function useCart() {
  const value = use(CartContext);
  if (!value) throw new Error("useCart must be used inside <CartProvider>.");
  return value;
}

type CartProviderProps = {
  /** The catalogue, from the server. Lines for unknown slugs are ignored. */
  products: CartProduct[];
  freeShippingThreshold: number;
  maxQuantity: number;
  children: ReactNode;
};

/**
 * Cart state for the whole site (Tech.md 6), mounted once in the root layout.
 * Lines live in localStorage (`lib/cart-store.ts`); this adds the product
 * data, totals, the open/closed panel and the cart panel itself.
 */
export function CartProvider({
  products,
  freeShippingThreshold,
  maxQuantity,
  children,
}: CartProviderProps) {
  const lines = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const [isOpen, setIsOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Feedback for adds that leave the panel closed. The id changes every time,
  // so adding the same coffee twice is announced twice.
  const [announcement, setAnnouncement] = useState({ id: 0, text: "" });
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const bySlug = useMemo(
    () => new Map(products.map((product) => [product.slug, product])),
    [products],
  );

  const items = useMemo(
    () =>
      lines.flatMap((line) => {
        const product = bySlug.get(line.slug);
        if (!product) return [];
        const quantity = Math.min(line.quantity, maxQuantity);
        return [{ product, quantity, totalCents: lineTotalCents(product.price, quantity) }];
      }),
    [lines, bySlug, maxQuantity],
  );

  const addToCart = useCallback(
    (slug: string, quantity = 1, { openPanel = true, toast: showToast = true }: AddOptions = {}) => {
      const product = bySlug.get(slug);
      if (!product) return 0;

      const current = store.getSnapshot().find((line) => line.slug === slug)?.quantity ?? 0;
      const next = Math.min(current + quantity, maxQuantity);
      store.setQuantity(slug, next);

      const added = next - current;
      const message =
        added === 0
          ? `You already have the maximum of ${maxQuantity} bags of ${product.name}.`
          : next < current + quantity
            ? `Added ${added} of ${product.name}. That's the maximum of ${maxQuantity} bags per coffee.`
            : `${product.name} added to your cart.`;

      if (openPanel) {
        setNotice(message);
        setToast(null);
        setIsOpen(true);
      } else if (added === 0 && showToast) {
        setToast((last) => ({
          id: (last?.id ?? 0) + 1,
          tone: "warning",
          title: "Cart limit reached",
          text: message,
        }));
      } else {
        setAnnouncement((last) => ({ id: last.id + 1, text: message }));
      }
      return added;
    },
    [bySlug, maxQuantity],
  );

  const setQuantity = useCallback(
    (slug: string, quantity: number) => {
      store.setQuantity(slug, Math.max(1, Math.min(quantity, maxQuantity)));
      setNotice(null);
    },
    [maxQuantity],
  );

  const removeFromCart = useCallback(
    (slug: string) => {
      store.setQuantity(slug, 0);
      const name = bySlug.get(slug)?.name;
      setNotice(name ? `${name} removed from your cart.` : null);
    },
    [bySlug],
  );

  const openCart = useCallback(() => {
    setNotice(null);
    setToast(null);
    setIsOpen(true);
  }, []);
  const closeCart = useCallback(() => setIsOpen(false), []);
  const closeToast = useCallback(() => setToast(null), []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      count: items.reduce((sum, item) => sum + item.quantity, 0),
      subtotalCents: subtotalCents(
        items.map((item) => ({ unitPrice: item.product.price, quantity: item.quantity })),
      ),
      freeShippingThreshold,
      maxQuantity,
      addToCart,
      setQuantity,
      removeFromCart,
      isOpen,
      openCart,
      closeCart,
      notice,
    }),
    [
      items,
      freeShippingThreshold,
      maxQuantity,
      addToCart,
      setQuantity,
      removeFromCart,
      isOpen,
      openCart,
      closeCart,
      notice,
    ],
  );

  return (
    <CartContext value={value}>
      {children}
      <CartDrawer />
      <p role="status" className="sr-only">
        <span key={announcement.id}>{announcement.text}</span>
      </p>
      <Toast toast={toast} onClose={closeToast} />
    </CartContext>
  );
}
