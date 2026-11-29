"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

type Tone = "inverse" | "light";

// Usable: filled circle. At either end: the design's outline with a dimmed chevron.
const tones: Record<Tone, { enabled: string; disabled: string }> = {
  // On espresso (recipe).
  inverse: {
    enabled: "border-transparent bg-inverse-raised text-on-inverse hover:bg-inverse-raised-hover",
    disabled: "border-border-inverse text-on-inverse-muted",
  },
  // On oat (testimonials).
  light: {
    enabled: "border-transparent bg-accent text-on-inverse hover:bg-accent-strong",
    disabled: "border-border-strong text-ink-muted",
  },
};

type ArrowButtonProps = {
  direction: "prev" | "next";
  label: string;
  disabled: boolean;
  onClick: () => void;
  tone: Tone;
  className?: string;
};

/**
 * 56/72 px round prev/next button (UI-rules B5 icon button). `aria-disabled`
 * (not `disabled`) keeps keyboard focus in place when the last slide is reached.
 */
export function ArrowButton({ direction, label, disabled, onClick, tone, className = "" }: ArrowButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onClick();
      }}
      className={`grid size-14 shrink-0 place-items-center rounded-full border transition-colors duration-200 sm:size-18 ${
        disabled ? `cursor-default ${tones[tone].disabled}` : tones[tone].enabled
      } ${className}`}
    >
      {direction === "prev" ? <ChevronLeftIcon /> : <ChevronRightIcon />}
    </button>
  );
}
