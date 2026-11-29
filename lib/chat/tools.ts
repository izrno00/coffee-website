import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { DELIVERY_REGIONS, getConfig, type DeliveryRegion } from "@/lib/business/config";
import { formatDayRange, formatList, formatPrice } from "@/lib/business/format";
import { getProduct, getProducts } from "@/lib/business/products";
import { EMAIL_PATTERN } from "@/lib/leads";
import { formatCents, isFreeStandardShipping, centsToFreeShipping } from "@/lib/pricing";
import { cartSubtotalCents, describeCartLines, describeSubtotal, type ContextCartLine } from "./context";
import type { CartAddItem, ChatEvent, ProductCard } from "./protocol";

/**
 * Mila's four tools (Tech.md 7.7). Definitions are strict and byte-stable
 * (fixed order, slug enums from the catalogue), so they stay in the cached
 * prefix. Every input is validated again with zod. Their only effects happen
 * in the visitor's own browser: cards, their own cart (with Undo) and a lead
 * card they must send themselves.
 */

export const TOOL_NAMES = ["show_products", "add_to_cart", "get_shipping_quote", "prepare_lead"] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

const MAX_CARDS = 3;
const MAX_CART_ITEMS = 3;

// ---------------------------------------------------------------------------
// Definitions
// ---------------------------------------------------------------------------

let toolsCache: Anthropic.Beta.BetaTool[] | undefined;

/** The four definitions, always in the same order with the same bytes. */
export function getTools(): Anthropic.Beta.BetaTool[] {
  if (toolsCache) return toolsCache;

  const config = getConfig();
  const slugs = getProducts().map((product) => product.slug);
  const leadTypes = config.leads.types;
  const max = config.shop.maxQuantityPerLine;
  const nullableString = { anyOf: [{ type: "string" }, { type: "null" }] };

  toolsCache = [
    {
      name: "show_products",
      description:
        "Shows 1 to 3 of our coffees as product cards in the chat, with photo, price, an Add to cart button and a link to the product. Call it every time you recommend or suggest specific coffees, best match first. Then say in your reply why they fit; don't repeat what the cards show.",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          slugs: {
            type: "array",
            description: "1 to 3 product slugs from the catalogue, best match first.",
            items: { type: "string", enum: slugs },
          },
        },
        required: ["slugs"],
        additionalProperties: false,
      },
    },
    {
      name: "add_to_cart",
      description: `Adds coffees to the visitor's cart on this website. Call it only when the visitor clearly asks you to add a specific coffee; if the coffee or the amount is unclear, ask first. Never call it on your own initiative. Each coffee is limited to ${max} bags in the cart; larger amounts are capped and the result says so. The website shows what was added with an Undo button.`,
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          items: {
            type: "array",
            description: `1 to ${MAX_CART_ITEMS} coffees to add.`,
            items: {
              type: "object",
              properties: {
                slug: { type: "string", enum: slugs },
                quantity: { type: "integer", description: "Bags to add, usually 1 to 10. Use 1 if the visitor gave no number." },
              },
              required: ["slug", "quantity"],
              additionalProperties: false,
            },
          },
        },
        required: ["items"],
        additionalProperties: false,
      },
    },
    {
      name: "get_shipping_quote",
      description:
        "Gets the shipping price and delivery time for one country, using the visitor's current cart for free shipping. Call it whenever the visitor asks what shipping costs or how long delivery takes to a specific country or region.",
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          country: {
            type: "string",
            description: 'ISO 3166-1 alpha-2 country code, for example "US", "CA", "GB" or "DE". Use "EU" when the visitor only says Europe or the EU.',
          },
          method: {
            type: "string",
            enum: ["standard", "express", "both"],
            description: 'Which shipping option the visitor asked about; "both" when they didn\'t say.',
          },
        },
        required: ["country", "method"],
        additionalProperties: false,
      },
    },
    {
      name: "prepare_lead",
      description: `Shows the visitor a confirmation card with their message for the team, with Send and Edit buttons. Nothing is sent until the visitor presses Send. Use it for wholesale inquiries, custom or gift orders, callback requests and store questions you can't answer, once you have their name, email and message. Lead types: ${leadTypes.map((type) => `"${type.id}" (${type.label})`).join(", ")}.`,
      strict: true,
      input_schema: {
        type: "object",
        properties: {
          type: { type: "string", enum: leadTypes.map((type) => type.id) },
          name: { type: "string", description: "The visitor's name, as they gave it." },
          email: { type: "string", description: "The visitor's email address, as they gave it." },
          company: { ...nullableString, description: "Their company or café, or null if they didn't give one." },
          message: { type: "string", description: "What the visitor wants, in a sentence or two, in their own language." },
          summary: { type: "string", description: "A short summary of the conversation for the team, always in English." },
        },
        required: ["type", "name", "email", "company", "message", "summary"],
        additionalProperties: false,
      },
    },
  ];
  return toolsCache;
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

/** The visitor's cart as this turn sees it. `add_to_cart` updates it, so later calls in the turn agree. */
export type TurnState = { cart: ContextCartLine[] };

export type ToolOutcome = {
  /** The `tool_result` text for the model. */
  content: string;
  isError: boolean;
  /** What the widget should show, if anything. */
  event?: ChatEvent;
};

const fail = (content: string): ToolOutcome => ({ content, isError: true });

/** Zod's issues as one short sentence for the model. */
const describeIssues = (error: z.ZodError) =>
  error.issues.map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`).join("; ");

const knownSlug = z.string().refine((slug) => getProduct(slug) !== undefined, {
  message: "unknown slug; use a slug from the catalogue",
});

// --- show_products ----------------------------------------------------------

const showProductsInput = z.object({
  slugs: z.array(knownSlug).min(1),
});

export const toProductCard = (slug: string): ProductCard => {
  const product = getProduct(slug)!;
  const { name, origin, roast, price, image, sizeGrams } = product;
  return { slug, name, origin, roast, price, image, sizeGrams };
};

function showProducts(input: unknown): ToolOutcome {
  const parsed = showProductsInput.safeParse(input);
  if (!parsed.success) return fail(`Invalid input. ${describeIssues(parsed.error)}`);

  const slugs = [...new Set(parsed.data.slugs)];
  if (slugs.length > MAX_CARDS) return fail(`Show at most ${MAX_CARDS} coffees at once.`);

  const items = slugs.map(toProductCard);
  return {
    content: `Cards shown for: ${items.map((item) => `${item.name} (${item.slug})`).join(", ")}.`,
    isError: false,
    event: { type: "products", items },
  };
}

// --- add_to_cart ------------------------------------------------------------

const addToCartInput = z.object({
  items: z
    .array(z.object({ slug: knownSlug, quantity: z.number().int().min(1, "quantity must be at least 1") }))
    .min(1)
    .max(MAX_CART_ITEMS, `add at most ${MAX_CART_ITEMS} coffees at once`),
});

function addToCart(input: unknown, state: TurnState): ToolOutcome {
  const parsed = addToCartInput.safeParse(input);
  if (!parsed.success) return fail(`Invalid input. ${describeIssues(parsed.error)}`);

  const max = getConfig().shop.maxQuantityPerLine;

  // The same coffee twice in one call counts once, with the quantities added up.
  const requested = new Map<string, number>();
  for (const { slug, quantity } of parsed.data.items) {
    requested.set(slug, (requested.get(slug) ?? 0) + quantity);
  }

  const added: CartAddItem[] = [];
  const notes: string[] = [];

  for (const [slug, quantity] of requested) {
    const product = getProduct(slug)!;
    const line = state.cart.find((item) => item.product.slug === slug);
    const inCart = line?.quantity ?? 0;
    const room = Math.max(0, max - inCart);
    const actual = Math.min(quantity, room);

    if (actual === 0) {
      notes.push(`${product.name}: nothing added, the cart already has ${inCart} bags, the limit per coffee is ${max}.`);
      continue;
    }

    const capped = actual < quantity;
    if (capped) {
      notes.push(`${product.name}: asked for ${quantity}, added ${actual}, because the limit is ${max} bags per coffee (the cart had ${inCart}).`);
    }

    if (line) line.quantity += actual;
    else state.cart.unshift({ product, quantity: actual }); // New lines go to the top, like the cart.
    added.push({ slug, name: product.name, quantity: actual, capped });
  }

  const summary = [
    added.length > 0
      ? `Added to the cart: ${added.map((item) => `${item.quantity} × ${item.name}`).join(", ")}.`
      : "Nothing was added to the cart.",
    ...notes,
    state.cart.length > 0
      ? `Cart now: ${describeCartLines(state.cart)}. ${describeSubtotal(cartSubtotalCents(state.cart))}`
      : "The cart is empty.",
  ].join(" ");

  return {
    content: summary,
    isError: false,
    event: added.length > 0 ? { type: "cart_add", items: added } : undefined,
  };
}

// --- get_shipping_quote -----------------------------------------------------

const shippingInput = z.object({
  country: z
    .string()
    .trim()
    .transform((code) => code.toUpperCase())
    .pipe(z.string().regex(/^[A-Z]{2}$/, 'use a two-letter ISO country code, for example "DE"')),
  method: z.enum(["standard", "express", "both"]),
});

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

/** "US", "CA" and "GB" have their own estimates; every other allowed country counts as EU. */
const regionOf = (country: string): DeliveryRegion =>
  (DELIVERY_REGIONS as readonly string[]).includes(country) ? (country as DeliveryRegion) : "EU";

function shippingQuote(input: unknown, state: TurnState): ToolOutcome {
  const parsed = shippingInput.safeParse(input);
  if (!parsed.success) return fail(`Invalid input. ${describeIssues(parsed.error)}`);

  const config = getConfig();
  // "UK" is a common way to write GB.
  const country = parsed.data.country === "UK" ? "GB" : parsed.data.country;
  const { method } = parsed.data;
  const shipsThere = country === "EU" || config.checkout.allowedCountries.includes(country);
  const countryName = country === "EU" ? "the EU" : (regionNames.of(country) ?? country);

  if (!shipsThere) {
    return {
      content: `We don't ship to ${countryName} (${country}). We ship only to the US, Canada, the UK and the 27 EU countries.`,
      isError: false,
    };
  }

  const region = regionOf(country);
  const estimate = config.checkout.deliveryEstimates[region];
  const { standard, express } = config.checkout.shipping;
  const threshold = config.shop.freeShippingThreshold;
  const subtotal = cartSubtotalCents(state.cart);
  const freeStandard = isFreeStandardShipping(subtotal, threshold);

  const standardLine = freeStandard
    ? `Standard: free for this cart (subtotal ${formatCents(subtotal)}, free from ${formatPrice(threshold)}), normally ${formatPrice(standard.price)}. ${formatDayRange(estimate.standard)} business days after dispatch.`
    : `Standard: ${formatPrice(standard.price)}, ${formatDayRange(estimate.standard)} business days after dispatch. Free on orders of ${formatPrice(threshold)} or more${
        subtotal > 0 ? `; this cart (${formatCents(subtotal)}) is ${formatCents(centsToFreeShipping(subtotal, threshold))} away` : ""
      }.`;
  const expressLine = `Express: ${formatPrice(express.price)}, ${formatDayRange(estimate.express)} business days after dispatch. Express is never free.`;

  const lines = [
    `Shipping to ${countryName}${region === "EU" && country !== "EU" ? " (EU rates and times)" : ""}:`,
    method !== "express" ? standardLine : null,
    method !== "standard" ? expressLine : null,
    `Every bag ships within 48 hours of roasting. We roast on ${formatList(config.policies.roastDays)}. Delivery times are estimates.`,
    region !== "US" ? "Import duties or taxes may be charged by the carrier on delivery." : null,
  ];

  return { content: lines.filter(Boolean).join("\n"), isError: false };
}

// --- prepare_lead -----------------------------------------------------------

function prepareLead(input: unknown): ToolOutcome {
  const leadTypes = getConfig().leads.types;
  const schema = z.object({
    type: z.enum(leadTypes.map((type) => type.id) as [string, ...string[]]),
    name: z.string().trim().min(1, "the visitor's name is missing").max(120),
    email: z.string().trim().max(200).regex(EMAIL_PATTERN, "this is not a valid email address"),
    company: z.string().trim().max(160).nullable(),
    message: z.string().trim().min(1, "the message is missing").max(2000),
    summary: z.string().trim().max(2000),
  });

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return fail(`The card was not shown. ${describeIssues(parsed.error)}. Ask the visitor for what's missing or wrong.`);
  }

  const { type, name, email, company, message, summary } = parsed.data;
  const typeLabel = leadTypes.find((item) => item.id === type)!.label;

  return {
    content: "Confirmation card shown. The visitor will press Send or Edit. Don't say it was sent.",
    isError: false,
    event: {
      type: "lead_draft",
      mode: "confirm",
      lead: { type, typeLabel, name, email, company: company || null, message, summary },
    },
  };
}

// ---------------------------------------------------------------------------

/** Runs one tool call. Unknown tools and invalid input give an error result, never a throw. */
export function runTool(name: string, input: unknown, state: TurnState): ToolOutcome {
  switch (name as ToolName) {
    case "show_products":
      return showProducts(input);
    case "add_to_cart":
      return addToCart(input, state);
    case "get_shipping_quote":
      return shippingQuote(input, state);
    case "prepare_lead":
      return prepareLead(input);
    default:
      return fail(`Unknown tool "${name}". Use one of: ${TOOL_NAMES.join(", ")}.`);
  }
}
