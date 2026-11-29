import { Container } from "@/components/layout/Container";

/**
 * Contact section 1 (owner screenshot): intro in the left half, right half
 * left empty. On screen at load, so it fades up in CSS like the About intro.
 */
export function ContactIntro() {
  return (
    <section aria-labelledby="contact-title" className="pt-10 sm:pt-12 lg:pt-25">
      <Container>
        <div className="grid lg:grid-cols-12 lg:gap-6">
          <div className="animate-fade-up lg:col-span-6">
            <p className="text-eyebrow font-medium uppercase">Contact</p>
            <h1
              id="contact-title"
              className="mt-1 text-display-compact font-semibold text-balance sm:text-display"
            >
              Get in touch
            </h1>
            <div className="mt-6 flex max-w-138 flex-col gap-4 text-body font-medium text-ink-warm-muted">
              <p>
                Whether you&apos;re choosing your first bag, stocking a café or planning gifts for
                your team, we&apos;d love to hear from you.
              </p>
              <p>
                Send us a message, drop us an email or ask Mila, our coffee assistant. No pressure
                and no hard sell, just a friendly chat about great coffee.
              </p>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
