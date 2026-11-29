"use client";

import { useId, useState, type FormEvent, type KeyboardEvent, type Ref } from "react";
import { SendIcon, SpinnerIcon } from "@/components/ui/icons";
import { fill } from "@/lib/chat/copy";
import type { BotConfig } from "./types";

type ComposerProps = {
  ref: Ref<HTMLTextAreaElement>;
  bot: BotConfig;
  maxChars: number;
  /** Why Send is off ("Sending…", "You're offline", a limit). Always shown when set. */
  disabledReason: string | null;
  /** Limits also lock the text field; sending and offline only lock Send. */
  locked: boolean;
  busy: boolean;
  onSend: (text: string) => void;
};

/** The counter shows from this share of the limit ("480 / 500"). */
const COUNTER_FROM = 0.8;

function grow(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  // scrollHeight leaves out the border; without it there's always a 2px scrollbar.
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
}

/**
 * Auto-growing textarea (about 4 lines), Enter sends and Shift+Enter adds a
 * line, a counter near the limit and a visible reason whenever Send is off
 * (UI-rules A10).
 */
export function Composer({ ref, bot, maxChars, disabledReason, locked, busy, onSend }: ComposerProps) {
  const [value, setValue] = useState("");
  const reasonId = useId();
  const counterId = useId();
  const canSend = !disabledReason && value.trim().length > 0;
  const showCounter = value.length >= Math.floor(maxChars * COUNTER_FROM);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!canSend) return;
    onSend(value);
    setValue("");
    const el = event?.currentTarget.querySelector("textarea") ?? document.activeElement;
    if (el instanceof HTMLTextAreaElement) el.style.height = "";
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  };

  const describedBy = [disabledReason ? reasonId : null, showCounter ? counterId : null].filter(Boolean).join(" ");

  return (
    <form onSubmit={submit} className="border-t border-border-subtle px-3 pt-3">
      <div className="flex items-end gap-2">
        <textarea
          ref={ref}
          rows={1}
          value={value}
          maxLength={maxChars}
          disabled={locked}
          aria-label={fill(bot.ui.inputLabel, { name: bot.name })}
          aria-describedby={describedBy || undefined}
          placeholder={bot.ui.placeholder}
          onChange={(event) => {
            setValue(event.target.value);
            grow(event.target);
          }}
          onKeyDown={onKeyDown}
          className="chat-input-max min-h-11 flex-1 resize-none rounded-sm border border-border bg-surface px-3 py-2.5 text-body text-ink-warm placeholder:text-ink-warm-muted focus-visible:border-ink-warm disabled:bg-background disabled:text-ink-warm-muted"
        />
        <button
          type="submit"
          aria-label={bot.ui.send}
          disabled={!canSend}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-bot-accent text-on-inverse transition-opacity duration-200 disabled:opacity-40"
        >
          <SendIcon />
        </button>
      </div>
      <div className="flex min-h-6 items-center justify-between gap-3 py-1 text-small text-ink-warm-muted">
        <span id={reasonId} className="flex items-center gap-1.5">
          {disabledReason && (
            <>
              {busy && <SpinnerIcon className="animate-spin" />}
              {disabledReason}
            </>
          )}
        </span>
        {showCounter && (
          <span id={counterId} className={value.length >= maxChars ? "font-medium text-error" : undefined}>
            {value.length} / {maxChars}
          </span>
        )}
      </div>
    </form>
  );
}
