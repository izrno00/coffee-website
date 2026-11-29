// Company history icons for the About timeline. Drawn by us in the style of the
// homepage feature icons: 32 × 32, 1.25px round strokes, no fill. Color follows
// `currentColor`; use `text-icon`.

type IconProps = { className?: string };

const svgProps = {
  viewBox: "0 0 32 32",
  width: 32,
  height: 32,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.25,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  focusable: false,
} as const;

/** Globe: shipping to four markets. */
export function GlobeIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <circle cx="16" cy="16" r="11" />
      <ellipse cx="16" cy="16" rx="4.75" ry="11" />
      <path d="M5 16h22M6.6 10.5h18.8M6.6 21.5h18.8" />
    </svg>
  );
}

/** Coffee bag with a leaf: compostable packaging. */
export function CompostBagIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M9.5 9.5h13l2 17.5h-17z" />
      <path d="M9.5 9.5 10.5 5h11l1 4.5" />
      <path d="M16 24c-3.6-1-4.2-5.4 0-8.6 4.2 3.2 3.6 7.6 0 8.6z" />
      <path d="M16 24v-5" />
    </svg>
  );
}

/** Two arrows in a loop: repeat deliveries. */
export function RepeatIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M7.5 15A8.5 8.5 0 0 1 22.6 9.4l1.9 1.9" />
      <path d="M24.5 6.5v4.8h-4.8" />
      <path d="M24.5 17A8.5 8.5 0 0 1 9.4 22.6l-1.9-1.9" />
      <path d="M7.5 25.5v-4.8h4.8" />
    </svg>
  );
}

/** Coffee branch with two leaves and cherries: our first partner farm. */
export function CoffeePlantIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M15 27.5V9" />
      <path d="M15 18c-5 0-8.5-3-8.5-7.5 5 0 8.5 3 8.5 7.5z" />
      <path d="M15 13.5c4.5 0 7.5-3 7.5-7.5-4.5 0-7.5 3-7.5 7.5z" />
      <circle cx="19.5" cy="20" r="2.25" />
      <circle cx="21.5" cy="24.75" r="2.25" />
      <path d="M15 21.5l2.5-1" />
    </svg>
  );
}

/** Building with a chimney: our first roastery. */
export function RoasteryIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M5 27.5V14L16 6l11 8v13.5z" />
      <path d="M21.5 10V5h3v7.2" />
      <path d="M13 27.5v-7h6v7" />
      <path d="M3.5 27.5h25" />
    </svg>
  );
}

/** Garage with a roll-up door: where it started. */
export function GarageIcon({ className }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M4.5 27.5V12.5L16 5.5l11.5 7v15" />
      <path d="M9 27.5V16h14v11.5" />
      <path d="M9 19.75h14M9 23.5h14" />
      <path d="M3 27.5h26" />
    </svg>
  );
}
