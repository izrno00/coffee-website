import type { Metadata } from "next";
import { HashLink } from "@/components/ui/HashLink";
import {
  PolicyCard,
  PolicyIntro,
  PolicyList,
  PolicySection,
  policyLinkClass,
} from "@/components/policy/PolicyLayout";
import { getConfig } from "@/lib/business/config";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: `What happens to your data when you shop or chat with ${getConfig().bot.name}, in plain language.`,
};

/**
 * Privacy policy (Chat-roadmap C1), checked line by line against the real
 * behavior in C8 (storage time, logs, cookies, providers). C8 found Stripe's
 * two fraud-prevention cookies on /checkout.
 */
export default function PrivacyPage() {
  const { business, bot, chat } = getConfig();
  const email = business.contact.email;

  return (
    <main id="main" className="flex-1 bg-background text-ink-warm">
      <PolicyIntro id="privacy-title" eyebrow="Help" title="Privacy policy">
        <p>
          We keep as little about you as we can. This page explains, in plain language, what
          happens to your data when you use this site.
        </p>
        <p>
          {business.name} is a demo store, and this page isn&apos;t legal advice. Last updated
          December 1, 2026.
        </p>
      </PolicyIntro>

      <PolicyCard label="Privacy details">
        <PolicySection id="short" title="The short version">
          <PolicyList>
            <li>No accounts, no analytics and no advertising cookies.</li>
            <li>Your cart and your chat with {bot.name} are stored in your own browser.</li>
            <li>We never sell or share your data for marketing.</li>
          </PolicyList>
        </PolicySection>

        <PolicySection id="chat" title={`Chatting with ${bot.name}`}>
          <p>
            {bot.name} is an AI assistant. To write her replies, your messages, the page you&apos;re
            on and what&apos;s in your cart are sent to our AI provider, Anthropic. Please don&apos;t
            share sensitive personal details in the chat.
          </p>
          <p>
            The conversation is stored in your browser for {chat.persistenceHours} hours after your
            last message, so it survives a page reload. &quot;Start over&quot; or clearing your
            browser&apos;s site data removes it sooner.
          </p>
          <p>
            Our server logs keep only technical details about each chat request, such as its time,
            size, cost and any errors. They never include what you wrote.
          </p>
        </PolicySection>

        <PolicySection id="limits" title="Limits and bot protection">
          <p>
            To keep the chat fair and affordable, we limit how many messages can be sent. For that
            we use one chat session cookie and a scrambled (hashed) version of your IP address, so
            we never store the address itself. Both are kept for up to 2 days.
          </p>
          <p>Vercel BotID checks that chat requests come from a real browser and not a script.</p>
        </PolicySection>

        <PolicySection id="cart" title="Your cart and payments">
          <p>
            Your cart is saved in your browser&apos;s local storage, on your device only. We
            don&apos;t see it until you check out.
          </p>
          <p>
            Payments go through Stripe, in test mode: no real payment is taken. Card details go
            straight to Stripe and never reach us.
          </p>
        </PolicySection>

        <PolicySection id="messages" title="Contact form, chat leads and newsletter">
          <p>
            In this demo, messages from the Contact form, details you leave with {bot.name} for the
            team and newsletter sign-ups aren&apos;t emailed or stored anywhere. The site only shows
            that they were sent.
          </p>
        </PolicySection>

        <PolicySection id="cookies" title="Cookies">
          <p>
            The chat uses one session cookie, described above. When you open the checkout, Stripe
            sets two cookies of its own (__stripe_mid and __stripe_sid) to help prevent fraud. All
            of them are needed for the site to work, so there&apos;s no banner. No analytics,
            tracking or advertising cookies.
          </p>
        </PolicySection>

        <PolicySection id="hosting" title="Hosting">
          <p>
            The site is hosted by Vercel, which processes requests to show you the pages. Like any
            web host, it may keep short-lived technical logs.
          </p>
        </PolicySection>

        <PolicySection id="questions" title="Questions?">
          <p>
            Email{" "}
            <a href={`mailto:${email}`} className={`${policyLinkClass} break-all`}>
              {email}
            </a>{" "}
            or use our{" "}
            <HashLink href="/contact" className={policyLinkClass}>
              Contact page
            </HashLink>
            . We reply {business.contact.responseTime}.
          </p>
        </PolicySection>
      </PolicyCard>
    </main>
  );
}
