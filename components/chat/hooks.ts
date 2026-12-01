"use client";

import { useSyncExternalStore } from "react";
import * as store from "@/lib/chat/store";

/** The chat state from `lib/chat/store.ts`. The server renders the empty widget. */
export function useChatState() {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
}

/**
 * "Phone" for the chat: under 640px wide, or a short touch screen (a phone in
 * landscape; owner, C8). Keep it in step with the chat utilities in globals.css.
 */
export const PHONE_QUERY = "(width < 40rem), (height < 30rem) and (pointer: coarse)";

function subscribePhone(callback: () => void) {
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

/** On phones (PHONE_QUERY) the chat is full screen and modal (UI-rules A10). */
export function useIsPhone() {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

const subscribeNothing = () => () => {};

/** True once the page has hydrated (the CheckoutView pattern). */
export function useHydrated() {
  return useSyncExternalStore(subscribeNothing, () => true, () => false);
}

/**
 * The current time, ticking every `intervalMs` while `active`. A snapshot
 * rounded to the interval keeps `useSyncExternalStore` stable between ticks,
 * and no `Date.now()` runs during render.
 */
export function useNow(active: boolean, intervalMs = 1000) {
  return useSyncExternalStore(
    (callback) => {
      if (!active) return () => {};
      const id = window.setInterval(callback, intervalMs);
      return () => window.clearInterval(id);
    },
    () => Math.floor(Date.now() / intervalMs) * intervalMs,
    () => 0,
  );
}
