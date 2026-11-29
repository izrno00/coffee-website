// The lead card's rules (C4, UI-rules A10): field checks, the send states and
// the website note the server gets. Pure functions, unit tested in Node. No
// zod here: this ships in the chat window's chunk.

import { EMAIL_PATTERN } from "@/lib/leads";
import type { LeadDraft } from "./protocol";

export type LeadStatus = "idle" | "sending" | "sent" | "failed";

/** What the visitor can change in Edit (owner, C4 Q6: the type too). */
export type LeadValues = Pick<LeadDraft, "type" | "name" | "email" | "message"> & { company: string };
export type LeadField = keyof LeadValues;
export type LeadErrors = Partial<Record<"name" | "email" | "message", string>>;

export type LeadErrorCopy = { name: string; emailMissing: string; email: string; message: string };

/** Field order, for focusing the first error. */
export const LEAD_FIELDS = ["type", "name", "email", "company", "message"] as const satisfies readonly LeadField[];

/** Same rules as the Contact form: name, a valid email and a message are required. */
export function validateLead(values: LeadValues, copy: LeadErrorCopy): LeadErrors {
  const errors: LeadErrors = {};
  const email = values.email.trim();
  if (!values.name.trim()) errors.name = copy.name;
  if (!email) errors.email = copy.emailMissing;
  else if (!EMAIL_PATTERN.test(email)) errors.email = copy.email;
  if (!values.message.trim()) errors.message = copy.message;
  return errors;
}

export const valuesFromLead = (lead: LeadDraft): LeadValues => ({
  type: lead.type,
  name: lead.name,
  email: lead.email,
  company: lead.company ?? "",
  message: lead.message,
});

/** Saved edits back into the draft, trimmed. The type label follows the type. */
export function applyLeadValues(
  lead: LeadDraft,
  values: LeadValues,
  types: readonly { id: string; label: string }[],
): LeadDraft {
  const company = values.company.trim();
  return {
    ...lead,
    type: values.type,
    typeLabel: types.find((type) => type.id === values.type)?.label ?? lead.typeLabel,
    name: values.name.trim(),
    email: values.email.trim(),
    company: company || null,
    message: values.message.trim(),
  };
}

export type LeadStep = "send" | "success" | "failure";

/**
 * The send states (A10): idle → sending → sent, or failed → (Retry) sending.
 * Steps that don't fit the current state change nothing, so a double click
 * can't send twice and a sent card never reopens.
 */
export function nextLeadStatus(current: LeadStatus, step: LeadStep): LeadStatus {
  switch (step) {
    case "send":
      return current === "idle" || current === "failed" ? "sending" : current;
    case "success":
      return current === "sending" ? "sent" : current;
    case "failure":
      return current === "sending" ? "failed" : current;
  }
}

/** The `[Website note: …]` value for a lead card. Sending counts as shown: nothing has reached the team yet. */
export function leadNote(status: LeadStatus | undefined, edited: boolean | undefined) {
  if (status === "sent") return "sent" as const;
  if (status === "failed") return "failed" as const;
  return edited ? ("edited" as const) : ("shown" as const);
}
