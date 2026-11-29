import { Container } from "@/components/layout/Container";
import { ButtonLink } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/Reveal";

/**
 * About section 5: closing call to action on the espresso band, pointing to the
 * Contact page (owner, 2026-11-28). No contact details here; they live on /contact.
 */
export function AboutContact() {
  return (
    <section
      aria-labelledby="about-contact-title"
      data-theme="inverse"
      className="bg-inverse py-16 text-on-inverse sm:py-20 lg:py-section"
    >
      <Container>
        <Reveal className="mx-auto max-w-186 text-center">
          <p className="text-eyebrow font-medium uppercase">Contact</p>
          <h2
            id="about-contact-title"
            className="mt-2 text-h2-compact font-semibold text-balance sm:text-h2"
          >
            Questions, wholesale or gift orders? Let&apos;s talk.
          </h2>
          <p className="mx-auto mt-3 max-w-138 text-body text-on-inverse-muted">
            Whether you run a café, need gifts for your team or just want help picking a coffee,
            send us a message and we&apos;ll get back to you.
          </p>
          <ButtonLink href="/contact" className="mt-10 w-full sm:w-66">
            Contact us
          </ButtonLink>
        </Reveal>
      </Container>
    </section>
  );
}
