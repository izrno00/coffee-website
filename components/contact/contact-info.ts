import type { LeadType } from "@/lib/leads";

/**
 * Contact facts for /contact, read from `config.business` by the page (a
 * server component) and passed down as props (Tech.md 4.1).
 */
export type ContactInfo = {
  businessName: string;
  email: string;
  /** Reads after "We reply …", for example "within 1 business day". */
  responseTime: string;
};

export type ContactTopic = { value: string; label: string; leadType: LeadType };

/** "What's it about?" options, each mapped to a lead type (owner, 2026-11-29). */
export const CONTACT_TOPICS: ContactTopic[] = [
  { value: "general", label: "General question", leadType: "other" },
  { value: "wholesale", label: "Wholesale", leadType: "wholesale" },
  { value: "gift", label: "Gift or custom order", leadType: "custom-or-gift" },
  { value: "order", label: "Help with an order", leadType: "other" },
];
