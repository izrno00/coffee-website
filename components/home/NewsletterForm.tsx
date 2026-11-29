"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { AlertIcon, SpinnerIcon } from "@/components/ui/icons";
import { Toast, type ToastMessage } from "@/components/ui/Toast";
import { EMAIL_PATTERN } from "@/lib/leads";

/** Fake "sending" time, so the demo feels real (owner, B6). */
const SEND_DELAY_MS = 600;

/**
 * Newsletter sign-up (UI-rules B5 email field + button). UI demo only: nothing
 * is sent. A valid email shows a short sending state, then a toast, and the
 * field clears. An invalid one shows an inline message under the field.
 */
export function NewsletterForm() {
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const sendTimer = useRef<number | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => () => window.clearTimeout(sendTimer.current), []);

  const closeToast = useCallback(() => setToast(null), []);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;

    const value = email.trim();
    if (!EMAIL_PATTERN.test(value)) {
      setError("Please enter a valid email address.");
      inputRef.current?.focus();
      return;
    }

    setError(null);
    setSending(true);
    sendTimer.current = window.setTimeout(() => {
      setSending(false);
      setEmail("");
      setToast({
        id: Date.now(),
        title: "You're subscribed!",
        text: `Fresh news is on its way to ${value}.`,
      });
    }, SEND_DELAY_MS);
  };

  return (
    <>
      <form noValidate onSubmit={onSubmit} className="mx-auto w-full max-w-138">
        <div
          className={`flex h-16 items-center gap-2 rounded-full border bg-accent-strong p-1 pl-6 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus-inverse ${
            error ? "border-on-inverse" : "border-transparent"
          }`}
        >
          <label htmlFor={`${errorId}-email`} className="sr-only">
            Email address
          </label>
          <input
            ref={inputRef}
            id={`${errorId}-email`}
            type="email"
            name="email"
            autoComplete="email"
            placeholder="Email"
            value={email}
            readOnly={sending}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setEmail(event.target.value);
              if (error) setError(null);
            }}
            className="autofill-accent h-full min-w-0 flex-1 bg-transparent text-body text-on-inverse outline-none placeholder:text-on-inverse-muted"
          />
          <button
            type="submit"
            aria-disabled={sending || undefined}
            className="inline-flex h-14 w-32 shrink-0 items-center justify-center gap-2 rounded-full bg-surface text-body font-bold text-ink-muted transition-colors duration-200 hover:bg-background hover:text-ink aria-disabled:cursor-progress sm:w-41"
          >
            {sending && <SpinnerIcon className="animate-spin" />}
            Subscribe
          </button>
        </div>

        {error && (
          <p id={errorId} className="mt-3 flex items-center gap-2 pl-6 text-small text-on-inverse">
            <AlertIcon className="shrink-0" />
            {error}
          </p>
        )}
      </form>

      <Toast toast={toast} onClose={closeToast} />
    </>
  );
}
