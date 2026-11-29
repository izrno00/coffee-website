"use client";

import Image from "next/image";
import { ArrowButton } from "@/components/ui/ArrowButton";
import { useSlider } from "@/components/ui/useSlider";

export type Testimonial = {
  id: string;
  quote: string;
  name: string;
  photo: string;
};

/**
 * Review carousel (UI-rules B5 testimonial + carousel progress, B6). The quote
 * and the reviewer slide like the recipe steps, and the dark progress line
 * glides to the current review. Arrows sit beside the quote from 1024 px and
 * beside the progress lines below that.
 */
export function TestimonialCarousel({ items }: { items: Testimonial[] }) {
  const { active, leaving, last, goTo, slideClass, onSlideAnimationEnd, swipeHandlers } =
    useSlider(items.length);

  return (
    <div
      {...swipeHandlers}
      role="group"
      aria-roledescription="carousel"
      aria-label="Customer reviews"
      className="grid touch-pan-y grid-cols-carousel gap-x-4 gap-y-10 sm:gap-x-6 lg:gap-y-12"
    >
      {/* Quotes: all share one cell, so the block is as tall as the longest. */}
      <div
        aria-live="polite"
        className="col-span-3 row-start-1 grid overflow-hidden lg:col-span-1 lg:col-start-2"
      >
        {items.map((item, index) => (
          <figure
            key={item.id}
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${items.length}`}
            aria-hidden={index === leaving || undefined}
            onAnimationEnd={onSlideAnimationEnd(index)}
            className={`col-start-1 row-start-1 ${slideClass(index)}`}
          >
            {/* 888px, not the design's 744: the English quotes need ~865px to stay on 2 lines. */}
            <blockquote className="mx-auto max-w-222 text-center text-display-compact font-semibold text-balance text-inverse lg:text-display">
              <p>&ldquo;{item.quote}&rdquo;</p>
            </blockquote>
            {/* The visible name sits below the progress lines; this keeps quote and name together for screen readers. */}
            <figcaption className="sr-only">{item.name}</figcaption>
          </figure>
        ))}
      </div>

      <ArrowButton
        tone="light"
        direction="prev"
        label="Previous review"
        disabled={active === 0}
        onClick={() => goTo(active - 1)}
        className="col-start-1 row-start-2 self-center lg:row-start-1"
      />

      {/* Progress: one slot = line + gap, so the dark line moves a whole slot per review. */}
      <div
        aria-hidden="true"
        className="relative col-start-2 row-start-2 flex h-0.5 items-center self-center justify-self-center"
      >
        <span
          className="absolute inset-y-0 left-0 flex w-10 items-center transition-transform duration-500 ease-slide xs:w-15 sm:w-24"
          style={{ transform: `translateX(${active * 100}%)` }}
        >
          <span className="h-0.5 w-8 bg-ink xs:w-12 sm:w-18" />
        </span>
        {items.map((item) => (
          <span
            key={item.id}
            className="mr-2 h-px w-8 bg-ink-subtle last:mr-0 xs:mr-3 xs:w-12 sm:mr-6 sm:w-18"
          />
        ))}
      </div>

      <ArrowButton
        tone="light"
        direction="next"
        label="Next review"
        disabled={active === last}
        onClick={() => goTo(active + 1)}
        className="col-start-3 row-start-2 self-center lg:row-start-1"
      />

      {/* Reviewer (visual only; the name is announced with the quote). */}
      <div
        aria-hidden="true"
        className="col-span-3 row-start-3 grid overflow-hidden lg:col-span-1 lg:col-start-2"
      >
        {items.map((item, index) => (
          <div
            key={item.id}
            onAnimationEnd={onSlideAnimationEnd(index)}
            className={`col-start-1 row-start-1 flex flex-col items-center ${slideClass(index)}`}
          >
            <Image
              src={item.photo}
              alt=""
              width={72}
              height={72}
              sizes="72px"
              className="size-18 rounded-full"
            />
            <p className="mt-2 text-body font-bold">{item.name}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
