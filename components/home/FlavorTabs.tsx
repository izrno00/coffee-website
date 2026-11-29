"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type FlavorTab = { id: string; label: string; panel: ReactNode };

type FlavorTabsProps = {
  label: string;
  tabs: FlavorTab[];
};

/**
 * Segmented control (UI-rules B5) that switches the featured coffee. The current
 * panel slides out to the right while the next slides in from the left.
 */
export function FlavorTabs({ label, tabs }: FlavorTabsProps) {
  const [active, setActive] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [animated, setAnimated] = useState(false);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const baseId = useId();

  const select = (index: number) => {
    if (index === active) return;
    setLeaving(active);
    setActive(index);
    setAnimated(true);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? tabs.length - 1
          : (active + step + tabs.length) % tabs.length;
    select(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="mx-auto h-16 w-full max-w-138 rounded-full bg-surface-muted p-1"
      >
        <div className="relative grid h-full grid-cols-2">
          <span
            aria-hidden="true"
            className={`absolute inset-y-0 left-0 w-1/2 rounded-full bg-surface transition-transform duration-300 ease-out ${
              active === 1 ? "translate-x-full" : ""
            }`}
          />
          {tabs.map((tab, index) => {
            const selected = index === active;
            return (
              <button
                key={tab.id}
                ref={(element) => {
                  tabRefs.current[index] = element;
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(index)}
                className={`relative rounded-full text-body transition-colors duration-200 ${
                  selected ? "font-bold text-ink" : "font-medium text-ink-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative mt-16 lg:mt-22">
        {tabs.map((tab, index) => {
          if (index === active) {
            return (
              <div
                key={tab.id}
                role="tabpanel"
                id={`${baseId}-panel-${tab.id}`}
                aria-labelledby={`${baseId}-tab-${tab.id}`}
                className={animated ? "animate-slide-in-left" : undefined}
              >
                {tab.panel}
              </div>
            );
          }
          if (index === leaving) {
            return (
              <div
                key={tab.id}
                aria-hidden="true"
                inert
                className="absolute inset-x-0 top-0 animate-slide-out-right"
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget) setLeaving(null);
                }}
              >
                {tab.panel}
              </div>
            );
          }
          return null;
        })}
      </div>
    </div>
  );
}
