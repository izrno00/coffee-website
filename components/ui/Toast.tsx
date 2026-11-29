"use client";

import { useEffect } from "react";
import { AlertIcon, CheckIcon, CloseIcon } from "./icons";

/** How long a toast stays before hiding itself. */
const AUTO_HIDE_MS = 5000;

export type ToastMessage = {
  /** Changes for every toast, so a repeat restarts the timer and the entrance. */
  id: number;
  title: string;
  text: string;
  /** "warning" swaps the green check for a caramel alert icon. */
  tone?: "success" | "warning";
};

type ToastProps = {
  toast: ToastMessage | null;
  onClose: () => void;
};

/**
 * Bottom-center toast (UI-rules A9, B6): milk card, green check (or caramel
 * warning icon), close button, auto-hides after 5 s. The polite live region is always
 * rendered so screen readers announce the toast when it appears.
 */
export function Toast({ toast, onClose }: ToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onClose, AUTO_HIDE_MS);
    return () => window.clearTimeout(timer);
  }, [toast, onClose]);

  return (
    <div role="status" aria-live="polite" className="contents">
      {toast && (
        <div
          key={toast.id}
          data-theme="light"
          className="fixed inset-x-4 bottom-24 z-50 sm:bottom-6 mx-auto flex max-w-100 animate-pop-in items-start gap-3 rounded-sm bg-surface py-3 pr-2 pl-4 text-ink shadow-raised"
        >
          <span
            className={`mt-2.5 grid size-6 shrink-0 place-items-center rounded-full ${
              toast.tone === "warning" ? "bg-warning text-inverse" : "bg-accent text-on-inverse"
            }`}
          >
            {toast.tone === "warning" ? <AlertIcon /> : <CheckIcon />}
          </span>
          <p className="min-w-0 flex-1 py-2">
            <span className="block text-body font-bold">{toast.title}</span>
            <span className="block text-small break-words text-ink-muted">{toast.text}</span>
          </p>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-full text-ink-muted transition-colors duration-200 hover:bg-border-subtle hover:text-ink"
          >
            <CloseIcon />
          </button>
        </div>
      )}
    </div>
  );
}
