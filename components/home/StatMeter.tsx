"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type StatMeterProps = {
  label: string;
  /** 0–100 */
  value: number;
  icon: ReactNode;
};

const DURATION_MS = 800;

/**
 * Icon circle with a ring (50% ink) tracing the percentage from 12 o'clock,
 * clockwise. The ring draws and the number counts up when the meter comes into
 * view, including when a featured coffee slides in (UI-rules B6).
 */
export function StatMeter({ label, value, icon }: StatMeterProps) {
  const ref = useRef<HTMLLIElement>(null);
  // Server render shows the final value; the client resets it off-screen.
  const [progress, setProgress] = useState(1);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    const animate = () => {
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / DURATION_MS);
        setProgress(1 - Math.pow(1 - t, 3));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          animate();
        } else {
          // Not visible yet: reset so the animation can play when it scrolls in.
          setProgress(0);
        }
      },
      { threshold: 0.6 },
    );
    observer.observe(element);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  const shown = Math.round(value * progress);

  return (
    <li ref={ref} className="flex items-center gap-4">
      <span className="relative grid size-14 shrink-0 place-items-center rounded-full bg-surface text-icon">
        {icon}
        <svg viewBox="0 0 56 56" aria-hidden="true" focusable="false" className="absolute inset-0 size-full -rotate-90">
          <circle
            cx="28"
            cy="28"
            r="27"
            pathLength={100}
            fill="none"
            strokeWidth={2}
            strokeDasharray={`${value * progress} 100`}
            className="stroke-border-strong"
          />
        </svg>
      </span>
      <span className="flex-1 text-body font-medium text-ink-muted">{label}</span>
      <span className="sr-only">{value}%</span>
      <span aria-hidden="true" className="flex w-14 items-start font-semibold tabular-nums">
        <span className="text-h3-compact sm:text-h3">{shown}</span>
        <span className="mt-1 text-body text-ink-subtle">%</span>
      </span>
    </li>
  );
}
