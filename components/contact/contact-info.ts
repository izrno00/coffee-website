import type { LeadType } from "@/lib/leads";

/**
 * Contact facts for /contact. They move into `business/<id>/config.json`
 * (`business.contact`, Tech.md 4.2) when the config is written in M2.
 */
export const CONTACT = {
  businessName: "Brew & Bean",
  email: "hello@brewandbean.example",
  responseTime: "within 1 business day",
};

export type ContactTopic = { value: string; label: string; leadType: LeadType };

/** "What's it about?" options, each mapped to a lead type (owner, 2026-11-29). */
export const CONTACT_TOPICS: ContactTopic[] = [
  { value: "general", label: "General question", leadType: "other" },
  { value: "wholesale", label: "Wholesale", leadType: "wholesale" },
  { value: "gift", label: "Gift or custom order", leadType: "custom-or-gift" },
  { value: "order", label: "Help with an order", leadType: "other" },
];
