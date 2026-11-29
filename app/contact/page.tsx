import type { Metadata } from "next";
import { ContactIntro } from "@/components/contact/ContactIntro";
import { ContactSection } from "@/components/contact/ContactSection";
import { getConfig } from "@/lib/business/config";

export const metadata: Metadata = {
  title: "Contact us",
  description: `Questions, wholesale or gift orders? Send us a message, email us or chat with ${getConfig().bot.name}. We reply ${getConfig().business.contact.responseTime}.`,
};

/** Contact page (PRD 3.1, 3.4). Light page, so the header switches to its oat version. */
export default function ContactPage() {
  const { business } = getConfig();
  const contact = {
    businessName: business.name,
    email: business.contact.email,
    responseTime: business.contact.responseTime,
  };

  return (
    <main id="main" className="flex-1 bg-background text-ink-warm">
      <ContactIntro />
      <ContactSection contact={contact} />
    </main>
  );
}
