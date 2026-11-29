import type { CSSProperties } from "react";
import { Container } from "@/components/layout/Container";
import type { ContactInfo } from "./contact-info";
import { ContactDetails } from "./ContactDetails";
import { ContactForm } from "./ContactForm";

/**
 * Contact section 2 (owner screenshot): one milk card with the contact
 * details on the left and the form on the right. Stacked below 1024 px,
 * details first. Fades up on load 120 ms after the intro, like the About photo.
 */
export function ContactSection({ contact }: { contact: ContactInfo }) {
  return (
    <section aria-label="Contact details and form" className="pt-12 pb-16 sm:pb-20 lg:pt-20 lg:pb-section">
      <Container>
        <div
          className="animate-fade-up rounded-card bg-surface px-5 py-10 sm:p-12 lg:px-16 lg:py-20"
          style={{ "--reveal-delay": "120ms" } as CSSProperties}
        >
          <div className="grid gap-12 lg:grid-cols-12 lg:gap-6">
            <div className="lg:col-span-5">
              <ContactDetails contact={contact} />
            </div>
            <div className="border-t border-border pt-12 lg:col-span-6 lg:col-start-7 lg:border-t-0 lg:pt-0">
              <ContactForm contact={contact} />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
