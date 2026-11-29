"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronDownIcon } from "@/components/ui/icons";
import { fill } from "@/lib/chat/copy";
import { Markdown } from "@/lib/chat/markdown";
import { messageText, type AssistantMessage, type ChatMessage } from "@/lib/chat/state";
import { SystemNotice } from "./SystemNotice";
import { TypingIndicator } from "./TypingIndicator";
import type { BotConfig } from "./types";

type MessageListProps = {
  bot: BotConfig;
  messages: ChatMessage[];
  open: boolean;
  /** Starter chips are disabled while sending is (limit, offline). */
  canSend: boolean;
  onSend: (text: string) => void;
  onRetry: () => void;
  onInternalLink: (href: string) => void;
};

/** Within this many px of the end counts as "at the bottom". */
const BOTTOM_SLACK = 48;

function scrollToEnd(el: HTMLElement | null, smooth = false) {
  el?.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "instant" });
}

/** Text for the live region: the reply and any notice, once it's complete. */
function announcement(message: AssistantMessage, name: string) {
  const notices = message.parts.flatMap((part) => (part.type === "notice" ? [part.text] : []));
  const text = [messageText(message), ...notices].filter(Boolean).join(" ");
  return text ? `${name}: ${text}` : "";
}

function Avatar({ src, show }: { src: string; show: boolean }) {
  return show ? (
    <Image src={src} alt="" width={28} height={28} unoptimized className="mt-0.5 size-7 shrink-0 rounded-full" />
  ) : (
    <span aria-hidden="true" className="w-7 shrink-0" />
  );
}

const assistantBubble =
  "rounded-card rounded-tl-sm bg-background px-4 py-2.5 text-body wrap-anywhere text-ink-warm";

function AssistantRow({
  message,
  first,
  isLast,
  props,
}: {
  message: AssistantMessage;
  first: boolean;
  isLast: boolean;
  props: MessageListProps;
}) {
  const { bot } = props;
  const streaming = message.status === "streaming";
  const hasText = message.parts.some((part) => part.type === "text" && part.text.trim());

  return (
    <li className="flex gap-2">
      <Avatar src={bot.avatar} show={first} />
      <div className="flex min-w-0 max-w-5/6 flex-col items-start gap-2">
        {message.parts.map((part, index) => {
          if (part.type === "text") {
            if (!part.text.trim()) return null;
            return (
              <div key={index} className={assistantBubble}>
                <Markdown
                  text={part.text}
                  streaming={streaming && index === message.parts.length - 1}
                  onInternalLink={props.onInternalLink}
                />
              </div>
            );
          }
          if (part.type === "notice") {
            return (
              <SystemNotice
                key={index}
                kind={part.kind}
                text={part.text}
                ui={bot.ui}
                onRetry={isLast && part.kind === "error" && part.retryable ? props.onRetry : undefined}
                onInternalLink={props.onInternalLink}
              />
            );
          }
          // Product cards, the cart chip and the lead card are drawn in C4.
          return null;
        })}
        {streaming && !hasText && <TypingIndicator label={fill(bot.ui.typing, { name: bot.name })} />}
      </div>
    </li>
  );
}

/**
 * The scrolling conversation (UI-rules A10): the welcome message and starter
 * chips before the first visitor message, then the messages. Follows new
 * content unless the visitor scrolled up, when "Jump to latest" appears.
 */
export function MessageList(props: MessageListProps) {
  const { bot, messages, open } = props;
  const scrollerRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const [showJump, setShowJump] = useState(false);
  const announced = useRef<string | null | undefined>(undefined);

  // New content: follow it if the visitor is at the bottom.
  useLayoutEffect(() => {
    if (atBottom.current) scrollToEnd(scrollerRef.current);
  }, [messages]);

  // Opening the window (it was display: none): start at the latest message.
  useLayoutEffect(() => {
    if (!open) return;
    scrollToEnd(scrollerRef.current);
    atBottom.current = true;
  }, [open]);

  // Announce each completed reply once, not every token (Tech.md 11).
  useEffect(() => {
    const last = messages.findLast((m): m is AssistantMessage => m.role === "assistant");
    if (announced.current === undefined) {
      // First render (for example after a reload): don't read out the old conversation.
      announced.current = last?.id ?? null;
      return;
    }
    if (!last || last.status === "streaming" || last.id === announced.current) return;
    announced.current = last.id;
    if (liveRef.current) liveRef.current.textContent = announcement(last, bot.name);
  }, [messages, bot.name]);

  const hasVisitorMessage = messages.some((m) => m.role === "user");

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scrollerRef}
        onScroll={(event) => {
          const el = event.currentTarget;
          const bottom = el.scrollHeight - el.scrollTop - el.clientHeight <= BOTTOM_SLACK;
          atBottom.current = bottom;
          setShowJump(!bottom);
        }}
        className="relative h-full overflow-y-auto overscroll-contain px-4 py-4 scrollbar-thin"
      >
        <ol className="flex flex-col gap-3">
          {/* Client only, never sent to the model. */}
          <li className="flex gap-2">
            <Avatar src={bot.avatar} show />
            <div className={`${assistantBubble} max-w-5/6`}>{bot.welcome}</div>
          </li>
          {!hasVisitorMessage && (
            <li className="flex flex-wrap gap-2 pl-9">
              {bot.starters.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  disabled={!props.canSend}
                  onClick={() => props.onSend(starter)}
                  className="min-h-11 rounded-full border border-bot-accent px-4 py-2 text-left text-small font-medium text-bot-accent transition-colors duration-200 hover:bg-bot-accent hover:text-on-inverse disabled:pointer-events-none disabled:opacity-50"
                >
                  {starter}
                </button>
              ))}
            </li>
          )}
          {messages.map((message, index) => {
            if (message.role === "user") {
              return (
                <li key={message.id} className="flex justify-end">
                  <p className="max-w-5/6 rounded-card rounded-tr-sm bg-bot-accent px-4 py-2.5 text-body whitespace-pre-wrap wrap-anywhere text-on-inverse">
                    {message.text}
                  </p>
                </li>
              );
            }
            const previous = index === 0 ? null : messages[index - 1];
            return (
              <AssistantRow
                key={message.id}
                message={message}
                first={previous?.role !== "assistant"}
                isLast={index === messages.length - 1}
                props={props}
              />
            );
          })}
        </ol>
        <div ref={liveRef} aria-live="polite" className="sr-only" />
      </div>
      {showJump && (
        <button
          type="button"
          onClick={() => {
            scrollToEnd(scrollerRef.current, true);
            atBottom.current = true;
            setShowJump(false);
          }}
          className="absolute bottom-3 left-1/2 flex h-9 -translate-x-1/2 animate-fade-in items-center gap-1 rounded-full bg-inverse px-4 text-small font-medium text-on-inverse shadow-raised"
        >
          <ChevronDownIcon />
          {bot.ui.jumpToLatest}
        </button>
      )}
    </div>
  );
}
