"use client";

import type { ReactNode } from "react";
import { MinusIcon, PlusIcon } from "./icons";

type QuantityStepperProps = {
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  /** What the quantity is for, e.g. "1906". Used in the accessible labels. */
  label: string;
  /** md: 44 px (cart lines), lg: 56 px next to a primary button (product page). */
  size?: "md" | "lg";
  className?: string;
};

/**
 * − / value / + pill (UI-rules A9). The ends use `aria-disabled` instead of
 * `disabled`, so the focused button keeps focus when it reaches a limit.
 */
export function QuantityStepper({
  value,
  min = 1,
  max,
  onChange,
  label,
  size = "md",
  className = "",
}: QuantityStepperProps) {
  const atMin = value <= min;
  const atMax = value >= max;

  return (
    <div
      role="group"
      aria-label={`Quantity, ${label}`}
      className={`inline-flex shrink-0 items-center rounded-full ${size === "lg" ? "h-14" : "h-11"} ${className}`}
    >
      <StepButton
        size={size}
        label={`Decrease quantity of ${label}`}
        disabled={atMin}
        onClick={() => onChange(value - 1)}
      >
        <MinusIcon />
      </StepButton>
      <span aria-live="polite" className="w-7 text-center text-body font-semibold tabular-nums">
        {value}
      </span>
      <StepButton
        size={size}
        label={`Increase quantity of ${label}`}
        disabled={atMax}
        onClick={() => onChange(value + 1)}
      >
        <PlusIcon />
      </StepButton>
    </div>
  );
}

function StepButton({
  size,
  label,
  disabled,
  onClick,
  children,
}: {
  size: "md" | "lg";
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onClick();
      }}
      className={`grid place-items-center ${size === "lg" ? "size-14" : "size-11"} rounded-full transition-colors duration-200 hover:bg-border-subtle aria-disabled:cursor-not-allowed aria-disabled:text-ink-subtle aria-disabled:hover:bg-transparent`}
    >
      {children}
    </button>
  );
}
