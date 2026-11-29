"use client";

import { useEffect, useState } from "react";
import { AlertIcon, CheckIcon } from "@/components/ui/icons";

const TEST_CARD = "4242 4242 4242 4242";

/**
 * Caramel notice above the Stripe form (owner, 2026-11-29): this is a demo
 * store in Stripe test mode, plus the test card with a copy button.
 */
export function TestModeNotice() {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  return (
    <div className="flex flex-col gap-3 rounded-card bg-warning px-5 py-4 text-inverse sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-3 text-small">
        <AlertIcon className="mt-0.5 size-5 shrink-0" />
        <span>
          <strong className="font-semibold">Test mode: no real payment is taken.</strong> Use card{" "}
          <span className="font-semibold whitespace-nowrap tabular-nums">{TEST_CARD}</span>, any
          future date and any CVC.
        </span>
      </p>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(TEST_CARD.replaceAll(" ", ""));
            setCopied(true);
          } catch {
            // Clipboard blocked: the number is still on screen to type.
          }
        }}
        className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 self-start rounded-full bg-inverse/10 px-5 text-small font-bold transition-colors duration-200 hover:bg-inverse/20 sm:self-auto"
      >
        {copied && <CheckIcon />}
        <span aria-live="polite">{copied ? "Copied" : "Copy card number"}</span>
      </button>
    </div>
  );
}
