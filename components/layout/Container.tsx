import type { ReactNode } from "react";

type ContainerProps = {
  children: ReactNode;
  className?: string;
};

/**
 * 1128px content column (12 × 72px columns, 24px gutters) with responsive side
 * gutters: 20px mobile, 32px tablet, at least 48px desktop (UI-rules B3).
 */
export function Container({ children, className = "" }: ContainerProps) {
  return (
    <div className="w-full px-5 sm:px-8 lg:px-12">
      <div className={`mx-auto w-full max-w-content ${className}`}>{children}</div>
    </div>
  );
}
