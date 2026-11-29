import { describe, expect, it } from "vitest";
import { applyLeadValues, leadNote, nextLeadStatus, validateLead, valuesFromLead, type LeadStatus } from "./lead";
import type { LeadDraft } from "./protocol";

const copy = { name: "name?", emailMissing: "email?", email: "bad email", message: "message?" };
const types = [
  { id: "wholesale", label: "Wholesale" },
  { id: "other", label: "Other" },
];
const lead: LeadDraft = {
  type: "wholesale",
  typeLabel: "Wholesale",
  name: "Sam",
  email: "sam@cafe.example",
  company: null,
  message: "Beans for our café",
  summary: "Wants wholesale.",
};

describe("validateLead", () => {
  it("passes a complete lead", () => {
    expect(validateLead(valuesFromLead(lead), copy)).toEqual({});
  });

  it("requires a name, a valid email and a message; company is optional", () => {
    expect(validateLead({ type: "other", name: " ", email: "", company: "", message: "\n" }, copy)).toEqual({
      name: "name?",
      email: "email?",
      message: "message?",
    });
    expect(validateLead({ ...valuesFromLead(lead), email: "sam@cafe" }, copy)).toEqual({ email: "bad email" });
  });
});

describe("applyLeadValues", () => {
  it("trims the edits, keeps the summary and follows the type's label", () => {
    const edited = applyLeadValues(
      lead,
      { type: "other", name: " Sam R ", email: " sam@x.example ", company: "  ", message: " Hi " },
      types,
    );
    expect(edited).toEqual({
      ...lead,
      type: "other",
      typeLabel: "Other",
      name: "Sam R",
      email: "sam@x.example",
      company: null,
      message: "Hi",
    });
  });
});

describe("nextLeadStatus", () => {
  it("goes idle → sending → sent, or failed and back to sending on Retry", () => {
    expect(nextLeadStatus("idle", "send")).toBe("sending");
    expect(nextLeadStatus("sending", "success")).toBe("sent");
    expect(nextLeadStatus("sending", "failure")).toBe("failed");
    expect(nextLeadStatus("failed", "send")).toBe("sending");
  });

  it("ignores steps that don't fit, so it can't send twice or reopen", () => {
    const cases: [LeadStatus, "send" | "success" | "failure", LeadStatus][] = [
      ["sending", "send", "sending"],
      ["sent", "send", "sent"],
      ["sent", "failure", "sent"],
      ["idle", "success", "idle"],
      ["failed", "success", "failed"],
    ];
    for (const [from, step, to] of cases) expect(nextLeadStatus(from, step)).toBe(to);
  });
});

describe("leadNote", () => {
  it("maps the card state to the website note", () => {
    expect(leadNote(undefined, undefined)).toBe("shown");
    expect(leadNote("sending", false)).toBe("shown");
    expect(leadNote("idle", true)).toBe("edited");
    expect(leadNote("failed", true)).toBe("failed");
    expect(leadNote("sent", true)).toBe("sent");
  });
});
