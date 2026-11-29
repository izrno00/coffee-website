import type { CSSProperties, ReactNode } from "react";
import { Container } from "@/components/layout/Container";

/**
 * Building blocks for the policy pages (/shipping, /privacy). They follow the
 * Contact page (UI-rules A12, B6): an intro in the left half that fades up on
 * load, then one milk card with the sections, fading up 120 ms later.
 */

export const policyLinkClass =
  "rounded-sm text-ink-warm underline decoration-1 underline-offset-4 transition-colors duration-200 hover:text-ink-warm-muted";

export function PolicyIntro({
  id,
  eyebrow,
  title,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="pt-10 sm:pt-12 lg:pt-25">
      <Container>
        <div className="grid lg:grid-cols-12 lg:gap-6">
          <div className="animate-fade-up lg:col-span-6">
            <p className="text-eyebrow font-medium uppercase">{eyebrow}</p>
            <h1 id={id} className="mt-1 text-display-compact font-semibold text-balance sm:text-display">
              {title}
            </h1>
            <div className="mt-6 flex max-w-138 flex-col gap-4 text-body font-medium text-ink-warm-muted">
              {children}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

/** The milk card. Its sections are separated by 1 px `border` lines. */
export function PolicyCard({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="pt-12 pb-16 sm:pb-20 lg:pt-20 lg:pb-section">
      <Container>
        <div
          className="animate-fade-up divide-y divide-border rounded-card bg-surface px-5 sm:px-12 lg:px-16"
          style={{ "--reveal-delay": "120ms" } as CSSProperties}
        >
          {children}
        </div>
      </Container>
    </section>
  );
}

/** One section: h2 in the h4 role in columns 1 to 4, text in columns 6 to 12 from 1024 px. */
export function PolicySection({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid gap-4 py-10 lg:grid-cols-12 lg:gap-6 lg:py-14">
      <h2 id={id} className="text-h4-compact font-semibold text-balance sm:text-h4 lg:col-span-4">
        {title}
      </h2>
      <div className="flex flex-col gap-4 text-body text-ink-warm-muted lg:col-span-7 lg:col-start-6">
        {children}
      </div>
    </section>
  );
}

/** A plain bullet list in the policy text style. */
export function PolicyList({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-ink-warm-muted">{children}</ul>;
}
