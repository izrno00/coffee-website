/**
 * Browser cart store: `{ slug, quantity }` lines kept in localStorage, so the
 * cart survives reloads and closing the browser (owner, 2026-11-29). Read with
 * `useSyncExternalStore`; other tabs stay in sync through the `storage` event.
 * Product data (name, price) is never stored, only looked up from the catalogue.
 */

export type CartLine = { slug: string; quantity: number };

const STORAGE_KEY = "bb:cart";
const EMPTY: CartLine[] = [];

let lines: CartLine[] | undefined;
const listeners = new Set<() => void>();

function read(): CartLine[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return EMPTY;
    return data.filter(
      (line): line is CartLine =>
        typeof line?.slug === "string" &&
        Number.isInteger(line?.quantity) &&
        line.quantity > 0,
    );
  } catch {
    return EMPTY;
  }
}

function write(next: CartLine[]) {
  lines = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the cart still works for this page view.
  }
  listeners.forEach((listener) => listener());
}

function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  lines = read();
  listeners.forEach((listener) => listener());
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

export function getSnapshot(): CartLine[] {
  lines ??= read();
  return lines;
}

/** The server has no cart: it renders empty, and the browser fills it in after hydration. */
export const getServerSnapshot = () => EMPTY;

/** Sets a line's quantity (0 removes it). New lines go to the top of the cart. */
export function setQuantity(slug: string, quantity: number) {
  const current = getSnapshot();
  const exists = current.some((line) => line.slug === slug);

  if (quantity <= 0) {
    write(current.filter((line) => line.slug !== slug));
  } else if (exists) {
    write(current.map((line) => (line.slug === slug ? { slug, quantity } : line)));
  } else {
    write([{ slug, quantity }, ...current]);
  }
}

export function clearCart() {
  write(EMPTY);
}
