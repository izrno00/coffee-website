"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { abortTurn, configureClient, sendTurn } from "@/lib/chat/client";
import { fill } from "@/lib/chat/copy";
import { activeLimit, isStreaming } from "@/lib/chat/state";
import * as store from "@/lib/chat/store";
import { formatCountdown } from "@/lib/chat/time";
import { useCartOps } from "./CartChip";
import { ChatHeader, SimulateMenu } from "./ChatHeader";
import { Composer } from "./Composer";
import { useChatState, useNow, useOnline } from "./hooks";
import { MessageList } from "./MessageList";
import { SystemNotice } from "./SystemNotice";
import type { ChatConfig } from "./types";

type ChatWindowProps = {
  id: string;
  config: ChatConfig;
  open: boolean;
  isPhone: boolean;
  onMinimize: () => void;
};

/** Focus the composer, or the first header button while a limit locks the composer. */
function focusInside(dialog: HTMLDialogElement | null, input: HTMLTextAreaElement | null) {
  if (input && !input.disabled) input.focus({ preventScroll: true });
  else dialog?.querySelector("button")?.focus({ preventScroll: true });
}

/** A product page link: on phones the product modal opens over the chat, which comes back after. */
const PRODUCT_PATH = /^\/shop\/[^/?#]+\/?$/;

/**
 * Mila's chat window (UI-rules A10): a native `<dialog data-chat>`, a
 * non-modal floating panel from `sm` up (`show()`, the page stays usable) and
 * a full-screen modal on phones (`showModal()`: focus trap and Esc). Loaded
 * lazily by `ChatWidget`.
 */
export default function ChatWindow({ id, config, open, isPhone, onMinimize }: ChatWindowProps) {
  const { bot, limits } = config;
  const cart = useCartOps();
  configureClient({
    maxMessageChars: limits.maxMessageChars,
    maxUserMessagesPerSession: limits.maxUserMessagesPerSession,
    requestTimeoutMs: limits.requestTimeoutMs,
    messages: bot.messages,
    cart,
  });

  const state = useChatState();
  const online = useOnline();
  const now = useNow(state.limit?.until !== undefined);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [confirming, setConfirming] = useState(false);
  const onMinimizeRef = useRef(onMinimize);
  const pathname = usePathname();
  /** The View link that opened a product modal, and the page it was clicked on. */
  const viewOrigin = useRef<{ link: HTMLAnchorElement; path: string } | null>(null);

  // Back on the page where View was clicked (the product modal closed): focus
  // that link again. useDialog's own focus return can't do it reliably: Safari
  // doesn't focus links on click, and the chat was hidden while the modal was open.
  useEffect(() => {
    const origin = viewOrigin.current;
    if (!origin) return;
    if (pathname !== origin.path) {
      // Went on to another page instead of back: forget the link.
      if (!PRODUCT_PATH.test(pathname)) viewOrigin.current = null;
      return;
    }
    viewOrigin.current = null;
    const frame = requestAnimationFrame(() => {
      if (document.querySelector("dialog:modal:not([data-chat])")) return;
      if (origin.link.isConnected) origin.link.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => {
    onMinimizeRef.current = onMinimize;
  });

  // Open, close, and switch between panel and full screen when the breakpoint changes.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!open) {
      if (dialog.open) dialog.close();
      return;
    }
    if (dialog.open && dialog.matches(":modal") !== isPhone) dialog.close();
    if (!dialog.open) {
      if (isPhone) dialog.showModal();
      else dialog.show();
    }
    focusInside(dialog, inputRef.current);
  }, [open, isPhone]);

  // Esc minimizes: the native cancel on phones, a key listener for the non-modal panel.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onCancel = (event: Event) => {
      event.preventDefault();
      onMinimizeRef.current();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !dialog.matches(":modal")) {
        event.preventDefault();
        onMinimizeRef.current();
      }
    };
    dialog.addEventListener("cancel", onCancel);
    dialog.addEventListener("keydown", onKeyDown);
    return () => {
      dialog.removeEventListener("cancel", onCancel);
      dialog.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  // Phones: size the window to the visual viewport, so the composer stays above the keyboard (iOS Safari).
  useEffect(() => {
    const dialog = dialogRef.current;
    const viewport = window.visualViewport;
    if (!dialog || !viewport || !open || !isPhone) return;
    const update = () => {
      dialog.style.setProperty("--chat-vv-height", `${viewport.height}px`);
      dialog.style.setProperty("--chat-vv-top", `${viewport.offsetTop}px`);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      dialog.style.removeProperty("--chat-vv-height");
      dialog.style.removeProperty("--chat-vv-top");
    };
  }, [open, isPhone]);

  const busy = isStreaming(state);
  const limit = activeLimit(state, now);
  const disabledReason =
    limit?.reason === "rate" && limit.until !== undefined
      ? fill(bot.ui.rateWait, { time: formatCountdown(limit.until - now) })
      : limit
        ? bot.ui.limitReached
        : !online
          ? bot.ui.offline
          : busy
            ? bot.ui.sending
            : null;

  const send = (text: string) => {
    if (disabledReason) return;
    void sendTurn(text);
  };

  const onInternalLink = (href: string) => {
    // Phones: a product opens its modal over the chat; any other page minimizes the chat (owner, C3).
    if (isPhone && !PRODUCT_PATH.test(href)) onMinimize();
  };

  const startOver = () => {
    abortTurn();
    store.dispatch({ type: "clear", now: Date.now() });
    setConfirming(false);
    focusInside(dialogRef.current, inputRef.current);
  };

  return (
    <dialog
      id={id}
      ref={dialogRef}
      data-chat
      data-chat-hide
      data-theme="light"
      aria-labelledby={titleId}
      className="chat-dialog z-40 animate-pop-in flex-col overflow-clip bg-surface text-ink-warm open:flex sm:rounded-card sm:shadow-raised"
    >
      <ChatHeader
        titleId={titleId}
        bot={bot}
        mode={state.mode}
        onMinimize={onMinimize}
        onClose={() => {
          setConfirming(true);
          // After React renders the confirm bar.
          requestAnimationFrame(() => cancelRef.current?.focus());
        }}
      />

      {confirming && (
        <div role="group" aria-label={bot.ui.confirmClear} className="border-b border-border-subtle bg-background px-4 py-3">
          <p className="text-small font-medium">{bot.ui.confirmClear}</p>
          <div className="mt-2 flex gap-2">
            <Button size="sm" onClick={startOver}>
              {bot.ui.startOver}
            </Button>
            <Button
              ref={cancelRef}
              size="sm"
              variant="secondary"
              onClick={() => {
                setConfirming(false);
                focusInside(dialogRef.current, inputRef.current);
              }}
            >
              {bot.ui.cancel}
            </Button>
          </div>
        </div>
      )}

      <MessageList
        bot={bot}
        leadConfig={config}
        onView={(link, href) => {
          viewOrigin.current = { link, path: window.location.pathname };
          onInternalLink(href);
        }}
        messages={state.messages}
        open={open}
        canSend={!disabledReason}
        onSend={send}
        onRetry={() => {
          if (!disabledReason) void sendTurn("", { retry: true });
        }}
        onInternalLink={onInternalLink}
      />

      {!online && (
        <div className="px-3 pb-2">
          <SystemNotice kind="offline" text={bot.messages.offline} ui={bot.ui} />
        </div>
      )}

      <Composer
        ref={inputRef}
        bot={bot}
        maxChars={limits.maxMessageChars}
        disabledReason={disabledReason}
        locked={limit !== null && limit.reason !== "rate"}
        busy={busy && !limit && online}
        onSend={send}
      />
      <div className="flex items-center justify-center gap-2 px-4 pb-3">
        <small className="text-center text-eyebrow text-ink-warm-muted">{bot.footnote}</small>
        {process.env.NODE_ENV === "development" && <SimulateMenu />}
      </div>
    </dialog>
  );
}
