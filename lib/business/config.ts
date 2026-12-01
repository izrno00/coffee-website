import "server-only";

import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { LEAD_TYPES, leadTypeSchema } from "./schema";

const BUSINESS_ID = process.env.BUSINESS_ID ?? "brew-and-bean";
/** The active business folder name; also prefixes the chat limit keys (Tech.md 8.3). */
export const getBusinessId = () => BUSINESS_ID;
const CONFIG_FILE = path.join(process.cwd(), "business", BUSINESS_ID, "config.json");

/**
 * `business/<id>/config.json` (Tech.md 4.2): the business, Mila's copy, the
 * widget theme, shop and checkout settings, store policies, chat settings and
 * lead types. Numbers here are the only copy: pages, the cart, Stripe and
 * Mila's knowledge (through placeholders) all read them from this file.
 */
const text = z.string().trim().min(1);

const shippingRateSchema = z.object({
  label: text,
  price: z.number().nonnegative(),
  minBusinessDays: z.number().int().positive(),
  maxBusinessDays: z.number().int().positive(),
});

/** [min, max] business days, min <= max. */
const dayRangeSchema = z
  .tuple([z.number().int().positive(), z.number().int().positive()])
  .refine(([min, max]) => min <= max, "The first number must not be larger than the second.");

const deliveryEstimateSchema = z.object({ standard: dayRangeSchema, express: dayRangeSchema });

/** Shipping regions with their own delivery estimate. Every other allowed country counts as EU. */
export const DELIVERY_REGIONS = ["US", "CA", "GB", "EU"] as const;
export type DeliveryRegion = (typeof DELIVERY_REGIONS)[number];

const configSchema = z
  .object({
    business: z.object({
      name: text,
      tagline: text,
      description: text,
      location: text,
      contact: z.object({
        email: z.email(),
        /** Reads after "We reply …", for example "within 1 business day". */
        responseTime: text,
      }),
    }),
    currency: z.literal("USD"),
    /** Mila's name, avatar and every line of widget copy (PRD 4.1, 4.2). */
    bot: z.object({
      name: text,
      avatar: z.string().startsWith("/"),
      status: z.object({ ai: text, fallback: text }),
      greetings: z.object({
        default: text,
        shop: text,
        product: text.includes("{product}", { message: 'Must contain "{product}".' }),
      }),
      /** First message in the window. Client only, never sent to the model. */
      welcome: text,
      starters: z.array(text).min(3).max(4),
      footnote: text,
      messages: z.object({
        error: text,
        offline: text,
        /** "{retryAfter}" becomes "in about a minute", "tomorrow" and so on (C3). */
        rateLimited: text.includes("{retryAfter}", { message: 'Must contain "{retryAfter}".' }),
        sessionCap: text,
        /** The AI is out of budget for now (C3; C6 mostly replaces this with quick answers mode). */
        budget: text,
        verifyFailed: text,
        /** The per-IP daily limit (C5). "{retryAfter}" as in `rateLimited`. */
        dailyLimit: text.includes("{retryAfter}", { message: 'Must contain "{retryAfter}".' }),
        refusal: text,
      }),
      /**
       * Quick answers mode (C6): scripted replies when the AI can't be used.
       * "{placeholders}" are filled by `lib/chat/fallback`.
       */
      fallback: z.object({
        /** Said once per chat, on the first quick answer. */
        intro: text,
        /** Added when the visitor seems to write in another language. */
        englishOnly: text,
        unknown: text,
        /** The follow-up chip that opens the empty lead form. */
        teamChip: text,
        lead: text.includes("{responseTime}", { message: 'Must contain "{responseTime}".' }),
        leadAfterAnswer: text.includes("{responseTime}", { message: 'Must contain "{responseTime}".' }),
        /** Quick answers can't change the cart (owner, C6 Q2d); they point to the card's button. */
        addToCart: z.object({ withCards: text, noProduct: text }),
        recommend: z.object({ one: text, two: text, line: text }),
        /** Variants are picked from a hash of the message, never at random, so tests are stable. */
        smallTalk: z.object({
          greeting: z.array(text).min(1),
          thanks: z.array(text).min(1),
          goodbye: z.array(text).min(1),
          howAreYou: z.array(text).min(1),
        }),
        shipping: z.object({ ships: text, duties: text, cartFree: text, cartAway: text, notShipped: text }),
        cart: z.object({ empty: text, away: text, free: text }),
        product: z.object({
          milk: text,
          brew: text,
          taste: text,
          price: text,
          caffeine: text,
          origin: text,
          about: text,
        }),
      }),
      /**
       * Widget chrome (C3). "{name}" becomes the bot's name and "{time}" a
       * countdown such as "0:40".
       */
      ui: z.object({
        launcher: text,
        unread: text,
        minimize: text,
        close: text,
        dismiss: text,
        confirmClear: text,
        startOver: text,
        cancel: text,
        typing: text,
        jumpToLatest: text,
        inputLabel: text,
        placeholder: text,
        send: text,
        sending: text,
        offline: text,
        limitReached: text,
        rateWait: text.includes("{time}", { message: 'Must contain "{time}".' }),
        retry: text,
        contactPage: text,
        reloadPage: text,
        /** Product cards in the chat (C4). "{max}" is the bags-per-line limit. */
        product: z.object({
          add: text,
          added: text,
          atLimit: text.includes("{max}", { message: 'Must contain "{max}".' }),
          view: text,
          /** "{name}, {size} bag", for example "Tamale, 250 g bag". */
          imageAlt: text,
        }),
        /** The chip under a cart change from Mila (C4). */
        cart: z.object({
          added: text,
          capped: text,
          full: text,
          undone: text,
          undo: text,
          viewCart: text,
        }),
        /** The lead confirmation card (C4). "{responseTime}" comes from `business.contact`. */
        lead: z.object({
          title: text,
          formTitle: text,
          type: text,
          name: text,
          email: text,
          company: text,
          message: text,
          summary: text,
          optional: text,
          send: text,
          edit: text,
          save: text,
          sentTitle: text,
          sent: text,
          failed: text,
          retry: text,
          replaced: text,
          errors: z.object({ name: text, emailMissing: text, email: text, message: text }),
        }),
      }),
    }),
    /** Widget color, exposed as `--color-bot-accent` (UI-rules A2). */
    theme: z.object({
      botAccent: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Use a 6-digit hex color, for example #45643D."),
    }),
    shop: z.object({
      /** Orders at or over this amount (USD) ship free, in every region (owner, 2026-11-29). */
      freeShippingThreshold: z.number().positive(),
      /** Highest quantity one cart line can hold (owner, 2026-11-29). */
      maxQuantityPerLine: z.number().int().positive(),
    }),
    /** Stripe test-mode checkout (owner, 2026-11-29; PRD 3.3). */
    checkout: z.object({
      /** ISO 3166-1 alpha-2 codes Stripe may ship to: US, CA, GB and the EU 27. */
      allowedCountries: z.array(z.string().regex(/^[A-Z]{2}$/)).min(1),
      shipping: z.object({
        /** Free when the cart subtotal reaches `shop.freeShippingThreshold`. */
        standard: shippingRateSchema,
        express: shippingRateSchema,
      }),
      /** Business days after dispatch, per region. Must sit inside the Stripe ranges above. */
      deliveryEstimates: z.object({
        US: deliveryEstimateSchema,
        CA: deliveryEstimateSchema,
        GB: deliveryEstimateSchema,
        EU: deliveryEstimateSchema,
      }),
      /** Test promo code, created in Stripe by `scripts/stripe-setup.mjs`. */
      promoCode: z.object({
        code: z.string().regex(/^[A-Z0-9]+$/),
        percentOff: z.number().positive().max(100),
      }),
    }),
    /** Store policies shown on /shipping and known to Mila (owner, 2026-11-29). */
    policies: z.object({
      roastDays: z.array(text).min(1),
      /** Reads after "Orders placed by …". */
      orderCutoff: text,
      returnWindowDays: z.number().int().positive(),
      damagedReportDays: z.number().int().positive(),
      wholesaleMinimumKg: z.number().positive(),
    }),
    /** Mila's model, limits and cost settings (Tech.md 7 to 10). */
    chat: z.object({
      model: text,
      effort: z.enum(["low", "medium", "high", "xhigh", "max"]),
      maxTokens: z.number().int().positive(),
      maxToolIterations: z.number().int().positive(),
      maxMessageChars: z.number().int().positive(),
      maxUserMessagesPerSession: z.number().int().positive(),
      historyLimit: z.number().int().positive(),
      greetingDelayMs: z.number().int().nonnegative(),
      persistenceHours: z.number().positive(),
      requestTimeoutMs: z.number().int().positive(),
      limits: z.object({
        ipBurstPerMinute: z.number().int().positive(),
        ipPerDay: z.number().int().positive(),
        globalPerDay: z.number().int().positive(),
      }),
      budget: z.object({ dailyUsd: z.number().positive(), monthlyUsd: z.number().positive() }),
      /** USD per million tokens, used by the spend guard. */
      pricing: z.object({
        inputPerMTok: z.number().positive(),
        outputPerMTok: z.number().positive(),
        cacheWritePerMTok: z.number().positive(),
        cacheReadPerMTok: z.number().positive(),
      }),
    }),
    leads: z.object({
      types: z.array(z.object({ id: leadTypeSchema, label: text })),
    }),
  })
  .superRefine((config, ctx) => {
    // Every regional estimate must fit inside the range Stripe shows at checkout.
    for (const region of DELIVERY_REGIONS) {
      for (const speed of ["standard", "express"] as const) {
        const [min, max] = config.checkout.deliveryEstimates[region][speed];
        const rate = config.checkout.shipping[speed];
        if (min < rate.minBusinessDays || max > rate.maxBusinessDays) {
          ctx.addIssue({
            code: "custom",
            path: ["checkout", "deliveryEstimates", region, speed],
            message: `[${min}, ${max}] is outside checkout.shipping.${speed} (${rate.minBusinessDays} to ${rate.maxBusinessDays} business days).`,
          });
        }
      }
    }

    // Each lead type exactly once.
    const ids = config.leads.types.map((type) => type.id);
    for (const id of LEAD_TYPES) {
      const count = ids.filter((item) => item === id).length;
      if (count !== 1) {
        ctx.addIssue({
          code: "custom",
          path: ["leads", "types"],
          message: `Lead type "${id}" must appear exactly once (found ${count}).`,
        });
      }
    }

    if (config.chat.budget.dailyUsd > config.chat.budget.monthlyUsd) {
      ctx.addIssue({
        code: "custom",
        path: ["chat", "budget", "dailyUsd"],
        message: "The daily budget must not be larger than the monthly budget.",
      });
    }
  });

export type BusinessConfig = z.infer<typeof configSchema>;

let cache: BusinessConfig | undefined;

/** Reads and validates the config once per server instance. Invalid config fails the build. */
export function getConfig(): BusinessConfig {
  if (cache) return cache;

  const parsed = configSchema.safeParse(JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8")));
  if (!parsed.success) {
    throw new Error(`Invalid ${BUSINESS_ID}/config.json:\n${z.prettifyError(parsed.error)}`);
  }

  cache = parsed.data;
  return cache;
}

/** The business name and contact details, for pages and the Contact form. */
export type BusinessInfo = BusinessConfig["business"];

/**
 * The client-safe subset the chat widget needs (Tech.md 4.2). C3 passes it
 * from the root layout. Model, budget, pricing and server-side limits stay
 * on the server.
 */
export function getChatWidgetProps() {
  const { business, bot, theme, chat, leads } = getConfig();
  return {
    businessName: business.name,
    /** Reads after "The team will reply …" on the sent lead card (C4). */
    responseTime: business.contact.responseTime,
    bot,
    theme,
    limits: {
      maxMessageChars: chat.maxMessageChars,
      maxUserMessagesPerSession: chat.maxUserMessagesPerSession,
      greetingDelayMs: chat.greetingDelayMs,
      persistenceHours: chat.persistenceHours,
      requestTimeoutMs: chat.requestTimeoutMs,
    },
    leadTypes: leads.types,
  };
}

export type ChatWidgetProps = ReturnType<typeof getChatWidgetProps>;
