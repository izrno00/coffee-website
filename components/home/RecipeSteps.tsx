"use client";

import { useId, useRef, type KeyboardEvent } from "react";
import { ArrowButton } from "@/components/ui/ArrowButton";
import { useSlider } from "@/components/ui/useSlider";

const stepNumber = (index: number) => String(index + 1).padStart(2, "0");

/**
 * Recipe step picker (UI-rules B5 step indicator, B6). The white circle glides
 * to the chosen number while the step text slides across its column: forward
 * moves left to right, backward right to left. Stops at the first and last step.
 */
export function RecipeSteps({ steps }: { steps: string[] }) {
  const baseId = useId();
  const { active, leaving, last, goTo, slideClass, onSlideAnimationEnd, swipeHandlers } =
    useSlider(steps.length);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Left/Right move between numbers, Home/End jump to the ends (APG tabs).
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target =
      event.key === "ArrowRight" ? Math.min(active + 1, last)
      : event.key === "ArrowLeft" ? Math.max(active - 1, 0)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : -1;
    if (target < 0) return;
    event.preventDefault();
    goTo(target);
    tabRefs.current[target]?.focus();
  };

  return (
    <div {...swipeHandlers} className="touch-pan-y">
      <div role="tablist" aria-label="Recipe steps" onKeyDown={onKeyDown} className="relative flex">
        {/* One slot = circle + gap, so the fill moves a whole slot per step. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-13 transition-transform duration-500 ease-slide xs:w-17 sm:w-24"
          style={{ transform: `translateX(${active * 100}%)` }}
        >
          <span className="block size-11 rounded-full bg-surface xs:size-14 sm:size-18" />
        </span>

        {steps.map((_, index) => {
          const selected = index === active;
          return (
            <button
              key={index}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${index}`}
              aria-label={`Step ${index + 1}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${index}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => goTo(index)}
              className={`relative mr-2 grid size-11 shrink-0 place-items-center rounded-full border text-body transition-colors duration-500 last:mr-0 xs:mr-3 xs:size-14 sm:mr-6 sm:size-18 ${
                selected
                  ? "border-transparent font-bold text-inverse/70"
                  : "border-border-inverse text-on-inverse-muted hover:bg-inverse-raised"
              }`}
            >
              {stepNumber(index)}
            </button>
          );
        })}
      </div>

      {/* All steps share one grid cell, so the block is as tall as the longest step. */}
      <div aria-live="polite" className="mt-8 grid overflow-hidden sm:mt-10">
        {steps.map((step, index) => (
          <div
            key={index}
            role="tabpanel"
            id={`${baseId}-panel-${index}`}
            aria-labelledby={`${baseId}-tab-${index}`}
            aria-hidden={index === leaving || undefined}
            onAnimationEnd={onSlideAnimationEnd(index)}
            className={`col-start-1 row-start-1 ${slideClass(index)}`}
          >
            <p className="max-w-162 text-h2-compact font-semibold text-balance sm:text-h2">{step}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 flex gap-3">
        <ArrowButton
          tone="inverse"
          direction="prev"
          label="Previous step"
          disabled={active === 0}
          onClick={() => goTo(active - 1)}
        />
        <ArrowButton
          tone="inverse"
          direction="next"
          label="Next step"
          disabled={active === last}
          onClick={() => goTo(active + 1)}
        />
      </div>
    </div>
  );
}
