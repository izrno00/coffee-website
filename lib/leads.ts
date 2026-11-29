// Browser-side lead delivery through Web3Forms (Tech.md 9.1), shared by the
// Contact form and, later, Mila's lead confirmation card.

import type { LeadType } from "@/lib/business/schema";

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lead types from the business config (Tech.md 4.2). */
export type { LeadType };

export type Lead = {
  businessName: string;
  type: LeadType;
  /** Human label for the subject line, for example "Wholesale". */
  topic: string;
  name: string;
  email: string;
  message: string;
  company?: string;
  /** Mila's AI-written summary of the conversation (chat leads only). */
  summary?: string;
  source: "chat" | "contact";
  /** Honeypot. A real visitor never fills it. */
  botcheck?: boolean;
};

export type SendResult = { ok: boolean };

const ENDPOINT = "https://api.web3forms.com/submit";
const ACCESS_KEY = process.env.NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY;

/** Fake "sending" time in demo mode, so the UI feels real (same as the newsletter). */
const DEMO_DELAY_MS = 600;

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/**
 * Sends a lead to the owner's inbox. Without `NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY`
 * it runs in demo mode: nothing is sent and it reports success after a short
 * delay (owner, 2026-11-29). Setting the key switches to real delivery.
 */
export async function sendLead(lead: Lead): Promise<SendResult> {
  // A filled honeypot means a bot: act as if it worked and send nothing.
  if (lead.botcheck) {
    await wait(DEMO_DELAY_MS);
    return { ok: true };
  }

  if (!ACCESS_KEY) {
    // Development only: show the owner what would have been emailed, AI summary included (C4).
    if (process.env.NODE_ENV === "development") console.info("[demo lead]", { ...lead, page: window.location.pathname });
    await wait(DEMO_DELAY_MS);
    return { ok: true };
  }

  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        access_key: ACCESS_KEY,
        subject: `[${lead.businessName}] ${lead.topic}: ${lead.name}`,
        from_name: `${lead.businessName} website`,
        name: lead.name,
        email: lead.email,
        replyto: lead.email,
        lead_type: lead.type,
        company: lead.company || undefined,
        message: lead.message,
        summary: lead.summary || undefined,
        source: lead.source,
        page: window.location.pathname,
        botcheck: false,
      }),
    });
    const data: unknown = await response.json().catch(() => null);
    const success =
      typeof data === "object" && data !== null && (data as { success?: unknown }).success === true;
    return { ok: response.ok && success };
  } catch {
    return { ok: false };
  }
}
