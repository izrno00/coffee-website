import { Container } from "@/components/layout/Container";
import { Reveal } from "@/components/ui/Reveal";

/**
 * About section 2 (owner screenshot): heading on the left, story on the right.
 * Facts here (founded 2016 in Portland, roasted to order, ships within 48 hours,
 * twelve origin countries) are store facts recorded in PRD section 2.
 */
export function AboutStory() {
  return (
    <section aria-labelledby="about-story-title" className="py-16 sm:py-20 lg:py-section">
      <Container>
        <div className="grid gap-6 lg:grid-cols-12">
          <Reveal className="lg:col-span-5">
            <h2
              id="about-story-title"
              className="max-w-138 text-h2-compact font-semibold text-balance sm:text-h2"
            >
              Roasted to order, never left on a shelf.
            </h2>
          </Reveal>

          <Reveal delay={120} className="lg:col-span-6 lg:col-start-7">
            <div className="max-w-138 space-y-6 text-body text-ink-warm-muted">
              <p>
                Most supermarket coffee sits in warehouses and on shelves for months before it
                reaches you. By then, much of its flavor is gone. That&apos;s why we started Brew
                &amp; Bean in a Portland garage in 2016.
              </p>
              <p>
                Today we work with farms in twelve countries and roast in small batches, so every
                bag ships within 48 hours of roasting.
              </p>
              <p>Together, we can make every cup the best part of your day.</p>
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
