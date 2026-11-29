type PlusMinusProps = {
  open: boolean;
  /** Color and spacing, e.g. `text-accent`. The bars use `currentColor`. */
  className?: string;
};

/**
 * 12px "+" whose vertical bar rotates flat into "−" when `open` (UI-rules B6).
 * Used by the packaging accordion and the About timeline's "View more".
 */
export function PlusMinus({ open, className = "" }: PlusMinusProps) {
  return (
    <span
      aria-hidden="true"
      className={`relative grid size-6 shrink-0 place-items-center ${className}`}
    >
      <Bar className="absolute" />
      <Bar
        className={`absolute transition-transform duration-200 ease-out ${open ? "rotate-180" : "rotate-90"}`}
      />
    </span>
  );
}

/** One 12px bar with a 1.5px round stroke. */
function Bar({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" focusable="false" className={className}>
      <path d="M0.75 6h10.5" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
    </svg>
  );
}
