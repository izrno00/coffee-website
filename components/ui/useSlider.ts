"use client";

import { useRef, useState, type AnimationEvent, type TouchEvent } from "react";

type Direction = "forward" | "back";

/** Horizontal travel needed before a touch counts as a swipe. */
const SWIPE_MIN_PX = 48;

/**
 * Shared state for the homepage step carousels (recipe, testimonials; UI-rules B6).
 * Forward slides left to right, back right to left, and it stops at both ends.
 * Slides are stacked in one grid cell: only the active and the leaving slide are
 * visible, so the block is always as tall as the tallest slide.
 */
export function useSlider(count: number) {
  const [active, setActive] = useState(0);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [direction, setDirection] = useState<Direction>("forward");
  const [animated, setAnimated] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const last = count - 1;

  const goTo = (index: number) => {
    if (index === active || index < 0 || index > last) return;
    setDirection(index > active ? "forward" : "back");
    setLeaving(active);
    setActive(index);
    setAnimated(true);
  };

  /** Classes for a slide: hidden, entering or leaving. */
  const slideClass = (index: number) => {
    if (index === active) {
      if (!animated) return "";
      return direction === "forward" ? "animate-step-in-left" : "animate-step-in-right";
    }
    if (index === leaving) {
      return direction === "forward" ? "animate-step-out-right" : "animate-step-out-left";
    }
    return "invisible";
  };

  /** Hides the leaving slide once its own animation ends. */
  const onSlideAnimationEnd = (index: number) => (event: AnimationEvent) => {
    if (index === leaving && event.target === event.currentTarget) setLeaving(null);
  };

  // Swipes follow the motion: dragging right pulls the next slide in from the left.
  const swipeHandlers = {
    onTouchStart: (event: TouchEvent) => {
      const touch = event.touches[0];
      touchStart.current = { x: touch.clientX, y: touch.clientY };
    },
    onTouchEnd: (event: TouchEvent) => {
      const start = touchStart.current;
      touchStart.current = null;
      if (!start) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy)) return;
      goTo(dx > 0 ? active + 1 : active - 1);
    },
  };

  return { active, leaving, last, goTo, slideClass, onSlideAnimationEnd, swipeHandlers };
}
