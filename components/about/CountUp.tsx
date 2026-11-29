"use client";

import { useEffect, useRef, useState } from "react";

type CountUpProps = {
  value: number;
  /** Shown right after the number, e.g. "k+" or " h". */
  suffix?: string;
  /** What screen readers hear, e.g. "500,000+". The animated digits are hidden from them. */
  label: string;
};

const DURATION_MS = 800;

/**
 * Number that counts up over 0.8 s (ease-out) when it scrolls into view, like
 * the homepage stat meters (UI-rules B6). The server render shows the final
 * value; reduced motion skips the count.
 */
export function CountUp({ value, suffix = "", label }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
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
          // Not visible yet: reset so the count can play when it scrolls in.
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

  return (
    <span ref={ref}>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true">
        {Math.round(value * progress)}
        {suffix}
      </span>
    </span>
  );
}
