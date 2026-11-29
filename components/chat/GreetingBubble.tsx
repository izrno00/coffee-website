"use client";

import Image from "next/image";
import { CloseIcon } from "@/components/ui/icons";

type GreetingBubbleProps = {
  avatar: string;
  text: string;
  dismissLabel: string;
  onOpen: () => void;
  onDismiss: () => void;
};

/**
 * The proactive greeting above the launcher (UI-rules A10): avatar, one line
 * that opens the chat, and a dismiss button. Not a live region and never
 * takes focus, so it doesn't interrupt anyone.
 */
export function GreetingBubble({ avatar, text, dismissLabel, onOpen, onDismiss }: GreetingBubbleProps) {
  return (
    <div
      data-chat-hide
      data-theme="light"
      className="chat-greeting-pos fixed z-40 flex chat-greeting-w w-max animate-pop-in items-start gap-2 rounded-card bg-surface py-2 pr-1 pl-3 text-ink-warm shadow-raised sm:gap-3 sm:py-3 sm:pl-4"
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-start gap-2 rounded-sm text-left sm:gap-3"
      >
        <Image src={avatar} alt="" width={32} height={32} unoptimized className="size-6 shrink-0 rounded-full sm:size-8" />
        <span className="py-0.5 text-small sm:py-1.5">{text}</span>
      </button>
      <button
        type="button"
        aria-label={dismissLabel}
        onClick={onDismiss}
        className="grid size-11 shrink-0 place-items-center rounded-full text-ink-warm-muted transition-colors duration-200 hover:bg-border-subtle hover:text-ink-warm"
      >
        <CloseIcon />
      </button>
    </div>
  );
}
