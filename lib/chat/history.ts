import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import { getProduct } from "@/lib/business/products";
import type { AssistantNotes, ChatRequestMessage } from "./protocol";

/**
 * Turns the widget's text-only history into API messages (Tech.md 7.6).
 *
 * - Earlier turns are text only: no thinking or tool blocks are ever replayed.
 *   Within one turn the engine appends the model's content unchanged.
 * - What the widget showed or the visitor did is told to Mila as
 *   `[Website note: …]` lines rendered here from structured `notes`.
 * - The page and cart go in a mid-conversation system message after the
 *   visitor's latest message, so the cached prefix (tools + system) never changes.
 */

export const CONTEXT_PREFIX = "Website context:";

const nameOf = (slug: string) => {
  const product = getProduct(slug);
  return product ? `${product.name} (${product.slug})` : null;
};

/** The `[Website note: …]` lines for one assistant message. Unknown slugs are left out. */
export function renderNotes(notes: AssistantNotes | undefined): string[] {
  if (!notes) return [];
  const lines: string[] = [];

  const shown = (notes.products ?? []).map(nameOf).filter((name): name is string => name !== null);
  if (shown.length > 0) lines.push(`showed product cards for ${shown.join(", ")}`);

  const added = (notes.cartAdded ?? [])
    .map((line) => {
      const name = nameOf(line.slug);
      return name ? `${line.quantity} × ${name}` : null;
    })
    .filter((item): item is string => item !== null);
  if (added.length > 0) lines.push(`added to the visitor's cart: ${added.join(", ")}`);
  if (notes.cartUndone) lines.push("the visitor pressed Undo, so that cart addition was removed again");

  switch (notes.lead) {
    case "shown":
      lines.push("showed the lead confirmation card; the visitor hasn't sent it yet");
      break;
    case "edited":
      lines.push("the visitor chose Edit on the lead card; nothing was sent");
      break;
    case "sent":
      lines.push("the visitor pressed Send and the message was sent to the team");
      break;
    case "failed":
      lines.push("sending the lead failed; nothing reached the team");
      break;
  }

  return lines.map((line) => `[Website note: ${line}]`);
}

/** Keeps the last `historyLimit` items and drops leading assistant items (the welcome is never sent). */
export function trimHistory(messages: ChatRequestMessage[], historyLimit: number): ChatRequestMessage[] {
  const recent = messages.slice(-historyLimit);
  const firstUser = recent.findIndex((message) => message.role === "user");
  return firstUser === -1 ? [] : recent.slice(firstUser);
}

/**
 * Request messages -> `BetaMessageParam[]`: trimmed, notes rendered, neighbors
 * with the same role merged, and the context system message last.
 */
export function buildMessages(
  messages: ChatRequestMessage[],
  contextText: string,
  historyLimit: number,
): Anthropic.Beta.BetaMessageParam[] {
  const result: { role: "user" | "assistant"; text: string }[] = [];

  for (const message of trimHistory(messages, historyLimit)) {
    const text =
      message.role === "user"
        ? message.text.trim()
        : [message.text.trim(), ...renderNotes(message.notes)].filter(Boolean).join("\n\n");
    if (!text) continue; // The API rejects empty text.

    const previous = result.at(-1);
    if (previous?.role === message.role) previous.text = `${previous.text}\n\n${text}`;
    else result.push({ role: message.role, text });
  }

  return [
    ...result.map(({ role, text }): Anthropic.Beta.BetaMessageParam => ({ role, content: text })),
    // The prompt tells Mila to rely on the message that starts with "Website context:".
    { role: "system", content: `${CONTEXT_PREFIX} ${contextText}` },
  ];
}
