import type { Metadata } from "next";
import { ContactIntro } from "@/components/contact/ContactIntro";
import { ContactSection } from "@/components/contact/ContactSection";

export const metadata: Metadata = {
  title: "Contact us | Brew & Bean",
  description:
    "Questions, wholesale or gift orders? Send us a message, email us or chat with Mila. We reply within 1 business day.",
};

/** Contact page (PRD 3.1, 3.4). Light page, so the header switches to its oat version. */
export default function ContactPage() {
  return (
    <main id="main" className="flex-1 bg-background text-ink-warm">
      <ContactIntro />
      <ContactSection />
    </main>
  );
}
