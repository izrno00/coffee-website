"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { useIsCheckout } from "@/components/layout/HideOnCheckout";
import { OPEN_CHAT_EVENT } from "@/lib/chat-events";
import { fill } from "@/lib/chat/copy";
import * as store from "@/lib/chat/store";
import { GreetingBubble } from "./GreetingBubble";
import { PHONE_QUERY, useChatState, useHydrated, useIsPhone } from "./hooks";
import { Launcher } from "./Launcher";
import type { ChatConfig, ProductName } from "./types";

// The window (and zod, the protocol and the Markdown renderer with it) loads
// on first open or when the greeting appears: first paint ships only the launcher.
const ChatWindow = dynamic(() => import("./ChatWindow"), { ssr: false });

/** The greeting fades out on its own after this long, on every screen size (owner, C3). */
const GREETING_VISIBLE_MS = 12_000;

type ChatWidgetProps = ChatConfig & { products: ProductName[] };

function greetingFor(pathname: string, greetings: ChatConfig["bot"]["greetings"], products: ProductName[]) {
  const slug = /^\/shop\/([^/]+)\/?$/.exec(pathname)?.[1];
  const product = slug && products.find((p) => p.slug === slug);
  if (product) return fill(greetings.product, { product: product.name });
  if (/^\/shop\/?$/.test(pathname)) return greetings.shop;
  return greetings.default;
}

/**
 * Mila's chat widget (UI-rules A10), mounted once in the root layout: the
 * launcher, the page-aware greeting and, loaded lazily, the chat window.
 * Hidden on /checkout; hidden by CSS while another modal is open.
 */
export function ChatWidget(props: ChatWidgetProps) {
  const { bot, theme, limits, products } = props;
  store.configure({
    persistenceHours: limits.persistenceHours,
    requestTimeoutMs: limits.requestTimeoutMs,
    errorText: bot.messages.error,
  });

  const state = useChatState();
  const hydrated = useHydrated();
  const isPhone = useIsPhone();
  const isCheckout = useIsCheckout();
  const pathname = usePathname();
  const launcherRef = useRef<HTMLButtonElement>(null);
  const windowId = useId();
  const [loadWindow, setLoadWindow] = useState(false);
  const [greeting, setGreeting] = useState(false);

  const { open, greeted, unread } = state.ui;

  const openChat = useCallback(() => {
    setLoadWindow(true);
    setGreeting(false);
    store.dispatch({ type: "ui", patch: { open: true, greeted: true, unread: false } });
  }, []);

  const minimize = useCallback(() => {
    // Keeps the window mounted, so its scroll position and draft survive.
    setLoadWindow(true);
    store.dispatch({ type: "ui", patch: { open: false } });
    // After the window's effect closes the dialog: while the phone chat is
    // modal, the launcher behind it is inert and can't take focus.
    requestAnimationFrame(() => launcherRef.current?.focus({ preventScroll: true }));
  }, []);

  // After a reload, a chat that was open reopens on desktop and comes back minimized on phones (owner, C3).
  useEffect(() => {
    if (window.matchMedia(PHONE_QUERY).matches && store.getSnapshot().ui.open) {
      store.dispatch({ type: "ui", patch: { open: false } });
    }
  }, []);

  // "Chat with Mila" on the Contact page.
  useEffect(() => {
    window.addEventListener(OPEN_CHAT_EVENT, openChat);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, openChat);
  }, [openChat]);

  // The greeting: after `greetingDelayMs`, once per chat session, never once the chat was opened.
  useEffect(() => {
    if (!hydrated || greeted || open || isCheckout) return;
    const timer = window.setTimeout(() => {
      setGreeting(true);
      setLoadWindow(true);
      // Showing it counts as greeted (owner, C3).
      store.dispatch({ type: "ui", patch: { greeted: true } });
    }, limits.greetingDelayMs);
    return () => window.clearTimeout(timer);
  }, [hydrated, greeted, open, isCheckout, limits.greetingDelayMs]);

  useEffect(() => {
    if (!greeting) return;
    const timer = window.setTimeout(() => setGreeting(false), GREETING_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [greeting]);

  if (isCheckout) return null;

  const expanded = open && !isPhone;
  const launcherLabel = expanded
    ? bot.ui.minimize
    : fill(bot.ui.launcher, { name: bot.name }) + (unread ? `, ${bot.ui.unread.toLowerCase()}` : "");

  return (
    <div className="contents" style={{ "--color-bot-accent": theme.botAccent } as CSSProperties}>
      {greeting && !open && (
        <GreetingBubble
          avatar={bot.avatar}
          text={greetingFor(pathname, bot.greetings, products)}
          dismissLabel={bot.ui.dismiss}
          onOpen={openChat}
          onDismiss={() => setGreeting(false)}
        />
      )}
      <Launcher
        ref={launcherRef}
        avatar={bot.avatar}
        label={launcherLabel}
        expanded={expanded}
        unread={unread && hydrated}
        controls={windowId}
        onClick={expanded ? minimize : openChat}
      />
      {(loadWindow || open) && (
        <ChatWindow id={windowId} config={props} open={open} isPhone={isPhone} onMinimize={minimize} />
      )}
    </div>
  );
}
