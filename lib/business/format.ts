import type { BrewMethod, Roast } from "./schema";

const ROAST_LABELS: Record<Roast, string> = {
  light: "Light roast",
  medium: "Medium roast",
  "medium-dark": "Medium-dark roast",
  dark: "Dark roast",
};

const BREW_METHOD_LABELS: Record<BrewMethod, string> = {
  "pour-over": "Pour-over",
  aeropress: "AeroPress",
  "french-press": "French press",
  "moka-pot": "Moka pot",
  espresso: "Espresso",
  "cold-brew": "Cold brew",
};

export const roastLabel = (roast: Roast) => ROAST_LABELS[roast];

export const brewMethodLabel = (method: BrewMethod) => BREW_METHOD_LABELS[method];

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** "$19.00" (UI-rules A11). */
export const formatPrice = (amount: number) => usd.format(amount);

/** [3, 5] -> "3 to 5", [2, 2] -> "2" (business-day ranges). */
export const formatDayRange = ([min, max]: readonly [number, number]) =>
  min === max ? String(min) : `${min} to ${max}`;

/** ["Monday", "Thursday"] -> "Monday and Thursday". */
export const formatList = (items: readonly string[]) =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
