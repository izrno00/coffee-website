import type { CountryOutline as Outline } from "@/lib/geo/country-outline";

/** Country silhouette in light grey with a dark outline (UI-rules B5). Decorative. */
export function CountryOutline({ outline, className }: { outline: Outline; className: string }) {
  return (
    <svg
      viewBox={`0 0 ${outline.size} ${outline.size}`}
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className}`}
    >
      <path d={outline.d} className="fill-icon/20 stroke-icon" strokeWidth={1.25} strokeLinejoin="round" />
    </svg>
  );
}
