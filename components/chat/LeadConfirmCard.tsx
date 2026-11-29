"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { AlertIcon, CheckIcon, ChevronDownIcon, SpinnerIcon } from "@/components/ui/icons";
import { fill } from "@/lib/chat/copy";
import {
  applyLeadValues,
  LEAD_FIELDS,
  nextLeadStatus,
  validateLead,
  valuesFromLead,
  type LeadErrors,
  type LeadField,
  type LeadStatus,
  type LeadValues,
} from "@/lib/chat/lead";
import type { LeadDraft } from "@/lib/chat/protocol";
import { sendLead, type LeadType } from "@/lib/leads";
import type { BotConfig, ChatConfig } from "./types";

export type LeadPatch = { lead?: LeadDraft; status?: LeadStatus; edited?: true };

type LeadConfirmCardProps = {
  lead: LeadDraft;
  /** "confirm": Mila's summary with Send and Edit. "form": empty and editable (quick answers mode, C6). */
  mode: "confirm" | "form";
  status: LeadStatus;
  /** A newer lead card follows in the chat: this one can't be sent any more (owner, C4 Q7). */
  replaced: boolean;
  copy: BotConfig["ui"]["lead"];
  cancelLabel: string;
  leadTypes: ChatConfig["leadTypes"];
  businessName: string;
  responseTime: string;
  onUpdate: (patch: LeadPatch) => void;
};

const control = (invalid: boolean) =>
  `w-full border bg-background text-body text-ink-warm transition-colors duration-200 read-only:cursor-progress ${
    invalid ? "border-error" : "border-border-strong hover:border-ink-warm"
  }`;

/**
 * Mila's lead confirmation card (UI-rules A10, PRD 4.5). Nothing reaches the
 * team until the visitor presses Send. Edit makes the fields editable inline
 * with the Contact form's checks. Send goes through `sendLead` (demo mode
 * without a Web3Forms key: it only looks sent). States: idle, sending, sent
 * (the card collapses) and failed (inline error and Try again, input kept).
 */
export function LeadConfirmCard(props: LeadConfirmCardProps) {
  const { lead, mode, status, replaced, copy, leadTypes, onUpdate } = props;
  const id = useId();
  const fieldId = (name: LeadField) => `${id}-${name}`;
  const errorId = (name: LeadField) => `${id}-${name}-error`;

  const [editing, setEditing] = useState(mode === "form");
  const [values, setValues] = useState<LeadValues>(() => valuesFromLead(lead));
  const [errors, setErrors] = useState<LeadErrors>({});

  const botcheckRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);
  const rootRef = useRef<HTMLElement>(null);
  const sendingRef = useRef(false);
  const focusNext = useRef<LeadField | "edit" | "sent" | null>(null);

  useEffect(() => {
    const target = focusNext.current;
    focusNext.current = null;
    if (target === "edit") editRef.current?.focus();
    else if (target === "sent") sentRef.current?.focus();
    else if (target) document.getElementById(fieldId(target))?.focus();
  });

  const sending = status === "sending";

  const update = (name: LeadField, value: string) => {
    setValues((current) => ({ ...current, [name]: value }));
    if (name in errors) {
      setErrors((current) => {
        const next = { ...current };
        delete next[name as keyof LeadErrors];
        return next;
      });
    }
  };

  /** Checks the fields; on errors, shows them and focuses the first one. */
  const check = () => {
    const found = validateLead(values, copy.errors);
    setErrors(found);
    const first = LEAD_FIELDS.find((name) => name in found);
    if (first) focusNext.current = first;
    return !first;
  };

  const send = async (draft: LeadDraft) => {
    if (sendingRef.current || nextLeadStatus(status, "send") !== "sending") return;
    sendingRef.current = true;
    onUpdate({ status: "sending" });
    const result = await sendLead({
      businessName: props.businessName,
      type: draft.type as LeadType,
      topic: draft.typeLabel,
      name: draft.name,
      email: draft.email,
      company: draft.company ?? undefined,
      message: draft.message,
      summary: draft.summary || undefined,
      source: "chat",
      botcheck: botcheckRef.current?.checked ?? false,
    });
    sendingRef.current = false;
    // Only move focus if it is still in the card (the visitor may be typing in the composer).
    const hadFocus = rootRef.current?.contains(document.activeElement) ?? false;
    onUpdate({ status: nextLeadStatus("sending", result.ok ? "success" : "failure") });
    if (result.ok) {
      setEditing(false);
      if (hadFocus) focusNext.current = "sent";
    }
  };

  // --- Sent: the card collapses -------------------------------------------
  if (status === "sent") {
    return (
      <section ref={rootRef} className="w-full animate-pop-in rounded-card border border-bot-accent/40 bg-surface px-4 py-3 text-small text-ink-warm">
        <h3 ref={sentRef} tabIndex={-1} className="flex items-center gap-2 rounded-sm font-bold">
          {copy.sentTitle}
          <CheckIcon className="size-4 text-bot-accent" />
        </h3>
        <p className="mt-1">{fill(copy.sent, { responseTime: props.responseTime })}</p>
      </section>
    );
  }

  const titleId = `${id}-title`;
  const title = mode === "form" ? copy.formTitle : copy.title;
  const typeLabel = leadTypes.find((type) => type.id === lead.type)?.label ?? lead.typeLabel;

  // --- A newer card replaced this one ----------------------------------------
  if (replaced) {
    return (
      <section
        aria-labelledby={titleId}
        className="w-full rounded-card border border-dashed border-border px-4 py-3 text-small text-ink-warm-muted"
      >
        <h3 id={titleId} className="font-bold">
          {title}
        </h3>
        <p className="mt-1">{copy.replaced}</p>
      </section>
    );
  }

  const failedNotice = (
    <div role="status" aria-live="polite">
      {status === "failed" && (
        <p className="mt-3 flex items-start gap-2 text-small text-error">
          <AlertIcon className="mt-0.75 shrink-0" />
          {copy.failed}
        </p>
      )}
    </div>
  );

  const honeypot = (
    // Hidden from people, filled by bots (as in the Contact form).
    <input ref={botcheckRef} type="checkbox" name="botcheck" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
  );

  const summaryRow = lead.summary ? (
    <Row label={copy.summary}>
      <span className="text-ink-warm-muted">{lead.summary}</span>
    </Row>
  ) : null;

  // --- Editing: inline fields ---------------------------------------------
  if (editing) {
    const describedBy = (name: keyof LeadErrors) => (errors[name] ? errorId(name) : undefined);
    const fieldError = (name: keyof LeadErrors) =>
      errors[name] ? (
        <p id={errorId(name)} className="mt-1 flex items-center gap-1.5 pl-4 text-small text-error">
          <AlertIcon className="shrink-0" />
          {errors[name]}
        </p>
      ) : null;

    return (
      <section ref={rootRef} aria-labelledby={titleId} className="w-full rounded-card border border-bot-accent/40 bg-surface px-4 py-3 text-small text-ink-warm">
        <h3 id={titleId} className="font-bold">
          {title}
        </h3>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (sending || !check()) return;
            const draft = applyLeadValues(lead, values, leadTypes);
            if (mode === "form") {
              onUpdate({ lead: draft });
              void send(draft);
            } else {
              onUpdate({ lead: draft, edited: true });
              setEditing(false);
              focusNext.current = "edit";
            }
          }}
          className="mt-3 flex flex-col gap-3"
        >
          <Field id={fieldId("type")} label={copy.type}>
            <div className="relative">
              <select
                id={fieldId("type")}
                disabled={sending}
                value={values.type}
                onChange={(event) => update("type", event.target.value)}
                className={`${control(false)} h-11 cursor-pointer appearance-none rounded-full pr-10 pl-4 disabled:cursor-progress`}
              >
                {leadTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.label}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-ink-warm-muted" />
            </div>
          </Field>
          <Field id={fieldId("name")} label={copy.name}>
            <input
              id={fieldId("name")}
              type="text"
              autoComplete="name"
              maxLength={120}
              aria-required="true"
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={describedBy("name")}
              readOnly={sending}
              value={values.name}
              onChange={(event) => update("name", event.target.value)}
              className={`${control(!!errors.name)} h-11 rounded-full px-4`}
            />
            {fieldError("name")}
          </Field>
          <Field id={fieldId("email")} label={copy.email}>
            <input
              id={fieldId("email")}
              type="email"
              autoComplete="email"
              maxLength={200}
              aria-required="true"
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={describedBy("email")}
              readOnly={sending}
              value={values.email}
              onChange={(event) => update("email", event.target.value)}
              className={`${control(!!errors.email)} h-11 rounded-full px-4`}
            />
            {fieldError("email")}
          </Field>
          <Field id={fieldId("company")} label={copy.company} optional={copy.optional}>
            <input
              id={fieldId("company")}
              type="text"
              autoComplete="organization"
              maxLength={160}
              readOnly={sending}
              value={values.company}
              onChange={(event) => update("company", event.target.value)}
              className={`${control(false)} h-11 rounded-full px-4`}
            />
          </Field>
          <Field id={fieldId("message")} label={copy.message}>
            <textarea
              id={fieldId("message")}
              rows={4}
              maxLength={2000}
              aria-required="true"
              aria-invalid={errors.message ? true : undefined}
              aria-describedby={describedBy("message")}
              readOnly={sending}
              value={values.message}
              onChange={(event) => update("message", event.target.value)}
              className={`${control(!!errors.message)} block min-h-24 resize-y rounded-card px-4 py-2`}
            />
            {fieldError("message")}
          </Field>
          {summaryRow && <dl>{summaryRow}</dl>}
          {honeypot}
          {mode === "form" && failedNotice}
          <div className="flex flex-wrap gap-2">
            {mode === "form" ? (
              <SendButton sending={sending} label={status === "failed" ? copy.retry : copy.send} />
            ) : (
              <>
                <Button size="sm" type="submit">
                  {copy.save}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setValues(valuesFromLead(lead));
                    setErrors({});
                    setEditing(false);
                    focusNext.current = "edit";
                  }}
                >
                  {props.cancelLabel}
                </Button>
              </>
            )}
          </div>
        </form>
      </section>
    );
  }

  // --- Summary rows with Send and Edit ------------------------------------
  return (
    <section ref={rootRef} aria-labelledby={titleId} className="w-full rounded-card border border-bot-accent/40 bg-surface px-4 py-3 text-small text-ink-warm">
      <h3 id={titleId} className="font-bold">
        {title}
      </h3>
      <dl className="mt-2 flex flex-col gap-2">
        <Row label={copy.type}>{typeLabel}</Row>
        <Row label={copy.name}>{lead.name}</Row>
        <Row label={copy.email}>{lead.email}</Row>
        {lead.company && <Row label={copy.company}>{lead.company}</Row>}
        <Row label={copy.message}>
          <span className="whitespace-pre-wrap">{lead.message}</span>
        </Row>
        {summaryRow}
      </dl>
      {honeypot}
      {failedNotice}
      <div className="mt-3 flex flex-wrap gap-2">
        <SendButton
          sending={sending}
          label={status === "failed" ? copy.retry : copy.send}
          onClick={() => void send(lead)}
        />
        <Button
          ref={editRef}
          size="sm"
          variant="secondary"
          aria-disabled={sending || undefined}
          onClick={() => {
            if (sending) return;
            setValues(valuesFromLead(lead));
            setEditing(true);
            focusNext.current = "type";
          }}
          className="aria-disabled:cursor-progress"
        >
          {copy.edit}
        </Button>
      </div>
    </section>
  );
}

/** Send (or Try again after a failure): a spinner while sending, label kept. Without `onClick` it submits the form. */
function SendButton({ sending, label, onClick }: { sending: boolean; label: string; onClick?: () => void }) {
  return (
    <Button
      size="sm"
      type={onClick ? "button" : "submit"}
      aria-disabled={sending || undefined}
      onClick={onClick}
      className="aria-disabled:cursor-progress"
    >
      {sending && <SpinnerIcon className="animate-spin" />}
      {label}
    </Button>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-eyebrow font-medium text-ink-warm-muted">{label}</dt>
      <dd className="wrap-anywhere">{children}</dd>
    </div>
  );
}

function Field({ id, label, optional, children }: { id: string; label: string; optional?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-small font-medium">
        {label}
        {optional && <span className="font-normal text-ink-warm-muted"> ({optional})</span>}
      </label>
      {children}
    </div>
  );
}
