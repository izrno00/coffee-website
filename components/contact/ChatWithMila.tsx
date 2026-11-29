"use client";

import { openChat } from "@/lib/chat-events";

/** Text-link button that opens Mila's chat widget (once the widget exists, M7). */
export function ChatWithMila({ className = "" }: { className?: string }) {
  return (
    <button type="button" onClick={openChat} className={className}>
      Chat with Mila
    </button>
  );
}
