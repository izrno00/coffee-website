"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@/components/ui/icons";

type SelectionCardProps = {
  image: string;
  imageAlt: string;
  /** Extra details revealed below the zoomed photo. */
  children: ReactNode;
};

/**
 * Product card for "Our selection". On hover (mouse), tap (touch) or keyboard
 * focus inside, the bag zooms in and moves down so its top half fills the card,
 * and the card becomes scrollable to reveal the details underneath.
 */
export function SelectionCard({ image, imageAlt, children }: SelectionCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false); // touch only; mouse uses :hover
  const [scrolled, setScrolled] = useState(false);

  // Touch: tapping anywhere else resets the card.
  useEffect(() => {
    if (!active) return;
    const onPointerDown = (event: PointerEvent) => {
      if (ref.current?.contains(event.target as Node)) return;
      setActive(false);
      ref.current?.scrollTo({ top: 0, behavior: "smooth" });
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [active]);

  return (
    <div
      ref={ref}
      data-active={active || undefined}
      onPointerUp={(event) => {
        if (event.pointerType !== "mouse" && !active) setActive(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") ref.current?.scrollTo({ top: 0, behavior: "smooth" });
      }}
      onClick={(event) => {
        // Opening the coffee with a mouse or finger resets the card. Without the
        // blur, the closing modal would focus the link again and keep the card
        // zoomed. Keyboard clicks (detail 0) keep focus, so it can return (A8).
        const link = (event.target as Element).closest("a");
        if (!link || event.detail === 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
        link.blur();
        setActive(false);
        ref.current?.scrollTo({ top: 0 });
      }}
      onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 8)}
      className="group scrollbar-thin relative h-120 overflow-y-hidden rounded-card bg-surface focus-within:overflow-y-auto hover:overflow-y-auto data-active:overflow-y-auto"
    >
      <div className="relative h-120 overflow-hidden">
        <Image
          src={image}
          alt={imageAlt}
          width={201}
          height={384}
          sizes="322px"
          className="absolute left-1/2 top-12 h-96 w-auto -translate-x-1/2 origin-top transition-transform duration-500 ease-out group-focus-within:translate-y-30 group-focus-within:scale-160 group-hover:translate-y-30 group-hover:scale-160 group-data-active:translate-y-30 group-data-active:scale-160"
        />
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-4 mx-auto flex w-fit items-center gap-1 rounded-full border border-border-subtle bg-surface px-4 py-1 text-small text-ink-muted opacity-0 transition-opacity duration-300 ${
            scrolled ? "" : "group-focus-within:opacity-100 group-hover:opacity-100 group-data-active:opacity-100"
          }`}
        >
          Scroll for details
          <ChevronDownIcon />
        </span>
      </div>
      <div className="px-6 pb-8 pt-2 sm:px-8">{children}</div>
    </div>
  );
}
