"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

type RevealProps = {
  children: ReactNode;
  /** Element to render. Use "li" inside lists. */
  as?: "div" | "li";
  /** Stagger delay in ms (ignored on mobile, where blocks stack). */
  delay?: number;
  className?: string;
};

/**
 * Fades its content up 24px the first time about 20% of it scrolls into view
 * (UI-rules B6). The styles live in globals.css under `[data-reveal]`.
 */
export function Reveal({ children, as: Tag = "div", delay = 0, className }: RevealProps) {
  const ref = useRef<HTMLDivElement & HTMLLIElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const style = delay ? ({ "--reveal-delay": `${delay}ms` } as CSSProperties) : undefined;

  return (
    <Tag ref={ref} data-reveal={shown ? "shown" : "hidden"} style={style} className={className}>
      {children}
    </Tag>
  );
}
