"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { HashLink } from "@/components/ui/HashLink";
import { AlertIcon, CheckIcon, ChevronDownIcon, SpinnerIcon } from "@/components/ui/icons";
import { EMAIL_PATTERN, sendLead } from "@/lib/leads";
import { CONTACT_TOPICS, type ContactInfo } from "./contact-info";

type Values = {
  name: string;
  email: string;
  topic: string;
  company: string;
  message: string;
};

type FieldName = keyof Values;
type Errors = Partial<Record<FieldName, string>>;
type Status = "idle" | "sending" | "sent" | "failed";

const EMPTY: Values = {
  name: "",
  email: "",
  topic: CONTACT_TOPICS[0].value,
  company: "",
  message: "",
};

/** Summary order follows the form order. */
const FIELD_ORDER: FieldName[] = ["name", "email", "topic", "company", "message"];

function validate(values: Values): Errors {
  const errors: Errors = {};
  const email = values.email.trim();
  if (!values.name.trim()) errors.name = "Please enter your name.";
  if (!email) errors.email = "Please enter your email address.";
  else if (!EMAIL_PATTERN.test(email)) errors.email = "Please enter a valid email address.";
  if (!values.message.trim()) errors.message = "Please tell us how we can help.";
  return errors;
}

// Oat fill with a 50% ink outline: 3.9:1 against the milk card (WCAG 1.4.11).
const controlClass = (invalid: boolean) =>
  `autofill-oat w-full border bg-background text-body text-ink-warm transition-colors duration-200 read-only:cursor-progress ${
    invalid ? "border-error" : "border-border-strong hover:border-ink-warm"
  }`;

/**
 * Contact form (PRD 3.4, owner 2026-11-29): name, email, topic, optional
 * company and message, plus a honeypot. Checked on submit; each error clears as
 * its field changes. Sends through `sendLead` (demo mode until the Web3Forms key
 * is set). Success replaces the form; a failure keeps the input and offers a retry.
 */
export function ContactForm({ contact }: { contact: ContactInfo }) {
  const id = useId();
  const fieldId = (name: FieldName) => `${id}-${name}`;
  const errorId = (name: FieldName) => `${id}-${name}-error`;

  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>("idle");
  const [sentTo, setSentTo] = useState<{ name: string; email: string } | null>(null);

  const summaryRef = useRef<HTMLDivElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const focusAfterRender = useRef<"summary" | "success" | "name" | null>(null);

  useEffect(() => {
    const target = focusAfterRender.current;
    focusAfterRender.current = null;
    if (target === "summary") summaryRef.current?.focus();
    if (target === "success") successRef.current?.focus();
    if (target === "name") nameRef.current?.focus();
  });

  const sending = status === "sending";

  const update = (name: FieldName, value: string) => {
    setValues((current) => ({ ...current, [name]: value }));
    if (errors[name]) {
      setErrors((current) => {
        const next = { ...current };
        delete next[name];
        return next;
      });
    }
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;

    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusAfterRender.current = "summary";
      return;
    }

    const topic = CONTACT_TOPICS.find((item) => item.value === values.topic) ?? CONTACT_TOPICS[0];
    const name = values.name.trim();
    const email = values.email.trim();
    const botcheck = new FormData(event.currentTarget).get("botcheck") !== null;

    setStatus("sending");
    const result = await sendLead({
      businessName: contact.businessName,
      type: topic.leadType,
      topic: topic.label,
      name,
      email,
      company: values.company.trim(),
      message: values.message.trim(),
      source: "contact",
      botcheck,
    });

    if (result.ok) {
      setSentTo({ name, email });
      setValues(EMPTY);
      setStatus("sent");
      focusAfterRender.current = "success";
    } else {
      setStatus("failed");
    }
  };

  const startOver = () => {
    setSentTo(null);
    setStatus("idle");
    focusAfterRender.current = "name";
  };

  if (status === "sent" && sentTo) {
    const firstName = sentTo.name.split(/\s+/)[0];
    return (
      <div className="animate-pop-in">
        <span className="grid size-14 place-items-center rounded-full bg-accent text-on-inverse">
          <CheckIcon className="size-6" />
        </span>
        <h2
          ref={successRef}
          tabIndex={-1}
          className="mt-6 rounded-sm text-h4-compact font-semibold text-balance sm:text-h4"
        >
          Thanks, {firstName}! Your message is on its way.
        </h2>
        <p className="mt-3 text-body text-ink-warm-muted">
          We&apos;ll reply to <span className="font-medium text-ink-warm">{sentTo.email}</span>{" "}
          {contact.responseTime}. In the meantime, Mila is happy to help with anything coffee.
        </p>
        <Button variant="secondary" onClick={startOver} className="mt-8 w-full sm:w-66">
          Send another message
        </Button>
      </div>
    );
  }

  const summary = FIELD_ORDER.filter((name) => errors[name]);
  const describedBy = (name: FieldName) => (errors[name] ? errorId(name) : undefined);

  return (
    <form noValidate onSubmit={onSubmit} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="sr-only">
        Send us a message
      </h2>

      {summary.length > 0 && (
        <div
          ref={summaryRef}
          tabIndex={-1}
          aria-labelledby={`${id}-summary-title`}
          className="mb-8 rounded-sm border border-error p-4 text-error"
        >
          <p id={`${id}-summary-title`} className="flex items-center gap-2 text-body font-bold">
            <AlertIcon className="shrink-0" />
            {summary.length === 1
              ? "Please check 1 field below"
              : `Please check ${summary.length} fields below`}
          </p>
          <ul className="mt-2 flex flex-col gap-1 pl-6">
            {summary.map((name) => (
              <li key={name}>
                <a
                  href={`#${fieldId(name)}`}
                  onClick={(event) => {
                    event.preventDefault();
                    document.getElementById(fieldId(name))?.focus();
                  }}
                  className="rounded-sm text-small underline underline-offset-4"
                >
                  {errors[name]}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-6">
        <Field id={fieldId("name")} label="Name" error={errors.name} errorId={errorId("name")}>
          <input
            ref={nameRef}
            id={fieldId("name")}
            name="name"
            type="text"
            autoComplete="name"
            maxLength={100}
            aria-required="true"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={describedBy("name")}
            readOnly={sending}
            value={values.name}
            onChange={(event) => update("name", event.target.value)}
            className={`${controlClass(!!errors.name)} h-16 rounded-full px-6`}
          />
        </Field>

        <Field id={fieldId("email")} label="Email address" error={errors.email} errorId={errorId("email")}>
          <input
            id={fieldId("email")}
            name="email"
            type="email"
            autoComplete="email"
            maxLength={200}
            aria-required="true"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={describedBy("email")}
            readOnly={sending}
            value={values.email}
            onChange={(event) => update("email", event.target.value)}
            className={`${controlClass(!!errors.email)} h-16 rounded-full px-6`}
          />
        </Field>

        <Field id={fieldId("topic")} label="What's it about?">
          <div className="relative">
            <select
              id={fieldId("topic")}
              name="topic"
              disabled={sending}
              value={values.topic}
              onChange={(event) => update("topic", event.target.value)}
              className={`${controlClass(false)} h-16 cursor-pointer appearance-none rounded-full pr-14 pl-6 disabled:cursor-progress`}
            >
              {CONTACT_TOPICS.map((topic) => (
                <option key={topic.value} value={topic.value}>
                  {topic.label}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-6 -translate-y-1/2 text-ink-warm-muted" />
          </div>
        </Field>

        <Field id={fieldId("company")} label="Company or café" optional>
          <input
            id={fieldId("company")}
            name="company"
            type="text"
            autoComplete="organization"
            maxLength={150}
            readOnly={sending}
            value={values.company}
            onChange={(event) => update("company", event.target.value)}
            className={`${controlClass(false)} h-16 rounded-full px-6`}
          />
        </Field>

        <Field id={fieldId("message")} label="Message" error={errors.message} errorId={errorId("message")}>
          <textarea
            id={fieldId("message")}
            name="message"
            rows={6}
            maxLength={5000}
            aria-required="true"
            aria-invalid={errors.message ? true : undefined}
            aria-describedby={describedBy("message")}
            readOnly={sending}
            value={values.message}
            onChange={(event) => update("message", event.target.value)}
            className={`${controlClass(!!errors.message)} block min-h-40 resize-y rounded-card px-6 py-4`}
          />
        </Field>
      </div>

      {/* Honeypot (Web3Forms convention): hidden from people, filled by bots. */}
      <input
        type="checkbox"
        name="botcheck"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />

      <div role="status" aria-live="polite">
        {status === "failed" && (
          <p className="mt-8 flex items-start gap-2 text-small text-error">
            <AlertIcon className="mt-0.75 shrink-0" />
            <span>
              Sorry, your message didn&apos;t send. Please try again, or email us at{" "}
              <a href={`mailto:${contact.email}`} className="rounded-sm underline underline-offset-4">
                {contact.email}
              </a>
              .
            </span>
          </p>
        )}
      </div>

      <Button
        type="submit"
        aria-disabled={sending || undefined}
        className="mt-8 w-full aria-disabled:cursor-progress sm:w-66"
      >
        {sending && <SpinnerIcon className="animate-spin" />}
        {status === "failed" ? "Try again" : "Send message"}
      </Button>

      <p className="mt-4 text-small text-ink-warm-muted">
        We&apos;ll only use your details to reply to your message. See our{" "}
        <HashLink
          href="/privacy"
          className="rounded-sm text-ink-warm underline underline-offset-4 transition-colors duration-200 hover:text-ink-warm-muted"
        >
          privacy policy
        </HashLink>
        .
      </p>
    </form>
  );
}

type FieldProps = {
  id: string;
  label: string;
  optional?: boolean;
  error?: string;
  errorId?: string;
  children: ReactNode;
};

/** Visible label above the control, inline error under it (UI-rules A8). */
function Field({ id, label, optional, error, errorId, children }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-small font-medium text-ink-warm">
        {label}
        {optional && <span className="font-normal text-ink-warm-muted"> (optional)</span>}
      </label>
      {children}
      {error && (
        <p id={errorId} className="mt-2 flex items-center gap-2 pl-6 text-small text-error">
          <AlertIcon className="shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
