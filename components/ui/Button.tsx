import type Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { HashLink } from "./HashLink";

type Variant = "primary" | "secondary" | "inverse";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-sans text-body font-bold whitespace-nowrap transition-colors duration-200 ease-out";

const variants: Record<Variant, string> = {
  // Leaf pill with milk text (hero CTA). Hover: accent-strong (B6).
  primary: "bg-accent text-on-inverse hover:bg-accent-strong active:bg-accent-strong",
  // Grey pill with espresso text ("All coffees"). Hover: 8% darker (B6).
  secondary:
    "bg-surface-muted text-inverse hover:bg-surface-muted-hover active:bg-surface-muted-hover",
  // Translucent milk pill on espresso (header).
  inverse:
    "bg-inverse-raised text-on-inverse hover:bg-inverse-raised-hover active:bg-inverse-raised-hover",
};

const sizes: Record<Size, string> = {
  sm: "h-11 px-6",
  md: "h-14 px-10",
  lg: "h-16 px-10",
};

type CommonProps = {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
};

type ButtonLinkProps = CommonProps &
  Omit<ComponentProps<typeof Link>, "className" | "children">;

export function ButtonLink({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <HashLink className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...props}>
      {children}
    </HashLink>
  );
}

type ButtonProps = CommonProps & Omit<ComponentProps<"button">, "className" | "children">;

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
