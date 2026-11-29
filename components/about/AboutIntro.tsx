import Image from "next/image";
import type { CSSProperties } from "react";
import { Container } from "@/components/layout/Container";

/**
 * About section 1 (owner screenshot): intro in the left half, then a wide
 * photo across the content column. It's on screen at load, so it fades up in
 * CSS like the homepage hero instead of waiting for scroll.
 */
export function AboutIntro() {
  return (
    <section aria-labelledby="about-title" className="pt-10 sm:pt-12 lg:pt-25">
      <Container>
        <div className="grid lg:grid-cols-12 lg:gap-6">
          <div className="animate-fade-up lg:col-span-6">
            <p className="text-eyebrow font-medium uppercase">About us</p>
            <h1
              id="about-title"
              className="mt-1 text-display-compact font-semibold text-balance sm:text-display"
            >
              Obsessed with great coffee.
            </h1>
            <p className="mt-3 max-w-114 text-body font-medium text-ink-warm-muted">
              By sourcing rare beans from small farms and roasting every batch to order,
              we&apos;re putting truly fresh coffee in more cups around the world.
            </p>
          </div>
        </div>

        <div
          className="relative mt-12 aspect-4/3 animate-fade-up overflow-hidden rounded-card bg-surface-muted sm:aspect-wide lg:mt-20"
          style={{ "--reveal-delay": "120ms" } as CSSProperties}
        >
          <Image
            src="/about/barista-steaming-milk.jpg"
            alt="A barista in a green apron steams milk at an espresso machine as a fresh shot pours into a white cup."
            fill
            loading="eager"
            fetchPriority="high"
            sizes="(min-width: 1224px) 1128px, 100vw"
            className="object-cover"
          />
        </div>
      </Container>
    </section>
  );
}
