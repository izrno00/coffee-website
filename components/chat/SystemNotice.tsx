"use client";

import { Button, ButtonLink } from "@/components/ui/Button";
import { AlertIcon } from "@/components/ui/icons";
import type { NoticeKind } from "@/lib/chat/state";
import type { BotConfig } from "./types";

type SystemNoticeProps = {
  kind: NoticeKind | "offline";
  text: string;
  ui: BotConfig["ui"];
  /** Shown only on the latest failed reply. */
  onRetry?: () => void;
  onInternalLink?: (href: string) => void;
};

/**
 * One notice for every system state (UI-rules A10): error with Retry, rate
 * limited, session cap and budget with the Contact page, couldn't verify with
 * Reload, and offline.
 */
export function SystemNotice({ kind, text, ui, onRetry, onInternalLink }: SystemNoticeProps) {
  const contact = kind === "session" || kind === "daily" || kind === "budget" || kind === "verify";
  return (
    <div className="rounded-card rounded-tl-sm border border-border bg-surface px-4 py-3 text-small text-ink-warm">
      <p className="flex items-start gap-2">
        <AlertIcon className="mt-0.75 shrink-0 text-error" />
        <span className="min-w-0 wrap-anywhere">{text}</span>
      </p>
      {(onRetry || contact) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {kind === "error" && onRetry && (
            <Button size="sm" onClick={onRetry}>
              {ui.retry}
            </Button>
          )}
          {kind === "verify" && (
            <Button size="sm" onClick={() => window.location.reload()}>
              {ui.reloadPage}
            </Button>
          )}
          {contact && (
            <ButtonLink
              href="/contact"
              size="sm"
              variant={kind === "verify" ? "secondary" : "primary"}
              onClick={() => onInternalLink?.("/contact")}
            >
              {ui.contactPage}
            </ButtonLink>
          )}
        </div>
      )}
    </div>
  );
}
