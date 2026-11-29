import type { Metadata } from "next";
import { AboutContact } from "@/components/about/AboutContact";
import { AboutIntro } from "@/components/about/AboutIntro";
import { AboutStats } from "@/components/about/AboutStats";
import { AboutStory } from "@/components/about/AboutStory";
import { CompanyHistory } from "@/components/about/CompanyHistory";

export const metadata: Metadata = {
  title: "About us | Brew & Bean",
  description:
    "Since 2016 we've roasted small batches of single-origin coffee to order in Portland, Oregon, and shipped every bag within 48 hours of roasting.",
};

/** About page (PRD 3.1). Light page, so the header switches to its oat version. */
export default function AboutPage() {
  return (
    <main id="main" className="flex-1 bg-background text-ink-warm">
      <AboutIntro />
      <AboutStory />
      <AboutStats />
      <CompanyHistory />
      <AboutContact />
    </main>
  );
}
