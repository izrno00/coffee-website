import { Container } from "@/components/layout/Container";
import { Reveal } from "@/components/ui/Reveal";
import { NewsletterForm } from "./NewsletterForm";

/**
 * Homepage section 7 (Figma node 24:805): newsletter sign-up on the green band.
 * The header's "Subscribe" pill scrolls here (`/#newsletter`).
 */
export function Newsletter() {
  return (
    <section
      id="newsletter"
      aria-labelledby="newsletter-title"
      data-theme="inverse"
      className="bg-accent-band py-16 text-on-inverse sm:py-20 lg:py-section"
    >
      <Container>
        <Reveal className="mx-auto max-w-186 text-center">
          <p className="text-eyebrow font-medium uppercase">Newsletter</p>
          <h2
            id="newsletter-title"
            className="mt-2 text-h2-compact font-semibold text-balance sm:text-h2"
          >
            Be first in line for the freshest news. Only for true coffee lovers.
          </h2>
          {/* 85% milk, not the design's 70%: 70% fails AA on this green (B6). */}
          <p className="mt-5 text-body text-on-inverse/85">
            Ready to explore new flavors, uncover the secrets of the perfect cup and keep up with
            the latest in the coffee world? Join our community of coffee lovers and sign up for
            our newsletter!
          </p>
        </Reveal>

        <Reveal delay={120} className="mt-10">
          <NewsletterForm />
        </Reveal>
      </Container>
    </section>
  );
}
