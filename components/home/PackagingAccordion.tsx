"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { PlusMinus } from "@/components/ui/PlusMinus";

export type PackagingItem = {
  id: string;
  title: string;
  text: string;
  icon: ReactNode;
};

/**
 * Packaging claims (UI-rules B6): one item is always open. The open item's
 * circle fills green with a milk icon, its title goes bold and the lines above
 * and below it turn black. Everything moves together over 200 ms.
 */
export function PackagingAccordion({ items }: { items: PackagingItem[] }) {
  const baseId = useId();
  const [open, setOpen] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  // Up/Down move between headers, Home/End jump to the first/last (APG accordion).
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = items.length - 1;
    const target =
      event.key === "ArrowDown" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowUp" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : -1;
    if (target < 0) return;
    event.preventDefault();
    buttons.current[target]?.focus();
  };

  return (
    <ul
      className={`border-b transition-colors duration-200 ${
        open === items.length - 1 ? "border-ink" : "border-border"
      }`}
    >
      {items.map((item, index) => {
        const isOpen = index === open;
        const lineAboveDark = isOpen || index === open + 1;
        const buttonId = `${baseId}-button-${item.id}`;
        const panelId = `${baseId}-panel-${item.id}`;

        return (
          <li
            key={item.id}
            className={`group relative flex items-center gap-6 border-t transition-all duration-200 ease-out ${
              lineAboveDark ? "border-ink" : "border-border"
            } ${isOpen ? "py-8 lg:py-11" : "py-6"}`}
          >
            <span
              className={`grid size-18 shrink-0 place-items-center rounded-full border transition-colors duration-200 ${
                isOpen
                  ? "border-accent bg-accent text-on-inverse"
                  : "border-border-subtle text-ink-subtle group-hover:border-border group-hover:text-ink-muted"
              }`}
            >
              {item.icon}
            </span>

            <div className="min-w-0 flex-1">
              <h3>
                {/* The ::after overlay makes the whole closed row clickable. */}
                <button
                  ref={(element) => {
                    buttons.current[index] = element;
                  }}
                  id={buttonId}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  aria-disabled={isOpen || undefined}
                  onClick={() => setOpen(index)}
                  onKeyDown={(event) => onKeyDown(event, index)}
                  className="flex w-full items-center justify-between gap-4 rounded-sm text-left text-body after:absolute after:inset-0 aria-disabled:cursor-default aria-disabled:after:hidden"
                >
                  <span
                    className={
                      isOpen
                        ? "font-bold text-ink"
                        : "text-ink-muted transition-colors duration-200 group-hover:text-ink"
                    }
                  >
                    {item.title}
                  </span>
                  <PlusMinus open={isOpen} className="mr-2.5 text-accent" />
                </button>
              </h3>

              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                inert={!isOpen}
                className={`grid transition-all duration-200 ease-out ${
                  isOpen ? "rows-expanded opacity-100" : "rows-collapsed opacity-0"
                }`}
              >
                <div className="overflow-hidden">
                  <p className="pt-2 text-small text-ink">{item.text}</p>
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
