"use client";

import Image from "next/image";
import { useState } from "react";
import { CloseIcon, MinimizeIcon } from "@/components/ui/icons";
import { SIMULATE_KEY } from "@/lib/chat/client";
import type { Mode } from "@/lib/chat/state";
import type { BotConfig } from "./types";

type ChatHeaderProps = {
  titleId: string;
  bot: BotConfig;
  mode: Mode;
  onMinimize: () => void;
  onClose: () => void;
};

const iconButton =
  "grid size-11 shrink-0 place-items-center rounded-full text-ink-warm-muted transition-colors duration-200 hover:bg-surface-muted hover:text-ink-warm";

/** Avatar, name, status line, Minimize and Close (UI-rules A10). */
export function ChatHeader({ titleId, bot, mode, onMinimize, onClose }: ChatHeaderProps) {
  return (
    <div className="flex items-center gap-3 border-b border-border-subtle py-2 pr-2 pl-4">
      <Image src={bot.avatar} alt="" width={40} height={40} unoptimized className="size-10 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1">
        <h2 id={titleId} className="text-body font-semibold">
          {bot.name}
        </h2>
        <p className="flex items-center gap-1.5 text-small whitespace-nowrap text-ink-warm-muted">
          <span
            aria-hidden="true"
            className={`size-2 shrink-0 rounded-full ${mode === "fallback" ? "bg-highlight" : "bg-bot-accent"}`}
          />
          {mode === "fallback" ? bot.status.fallback : bot.status.ai}
        </p>
      </div>
      <button type="button" aria-label={bot.ui.minimize} onClick={onMinimize} className={iconButton}>
        <MinimizeIcon />
      </button>
      <button type="button" aria-label={bot.ui.close} onClick={onClose} className={iconButton}>
        <CloseIcon />
      </button>
    </div>
  );
}

const SIMULATIONS = [
  "",
  "slow",
  "error",
  "rate",
  "session",
  "budget",
  "fallback",
  "verify",
  "hang",
  "cards",
  "cart",
  "lead",
  "lead-form",
  "unavailable",
  "transient",
  "drop",
  "malformed",
  "server-500",
  "upstash-down",
  "spend-guard",
] as const;

/**
 * Development only: picks an `x-chat-simulate` state for the next messages,
 * so every state can be shown without real failures or API cost (C3 Q6).
 */
export function SimulateMenu() {
  const [value, setValue] = useState(() => {
    try {
      return window.localStorage.getItem(SIMULATE_KEY) ?? "";
    } catch {
      return "";
    }
  });
  return (
    <label className="flex shrink-0 items-center gap-1 rounded-sm border border-dashed border-border px-1.5 text-eyebrow text-ink-warm-muted">
      dev
      <select
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          setValue(next);
          try {
            if (next) window.localStorage.setItem(SIMULATE_KEY, next);
            else window.localStorage.removeItem(SIMULATE_KEY);
          } catch {
            // Blocked storage: nothing to simulate.
          }
        }}
        className="h-8 bg-transparent text-eyebrow"
      >
        {SIMULATIONS.map((name) => (
          <option key={name} value={name}>
            {name || "real"}
          </option>
        ))}
      </select>
    </label>
  );
}
