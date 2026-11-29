import { z } from "zod";

export const roastSchema = z.enum(["light", "medium", "medium-dark", "dark"]);

export const brewMethodSchema = z.enum([
  "pour-over",
  "aeropress",
  "french-press",
  "moka-pot",
  "espresso",
  "cold-brew",
]);

/** Frontmatter of `business/<id>/products/<slug>.md` (Tech.md 4.3). */
export const productFrontmatterSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  origin: z.string().min(1),
  region: z.string().min(1),
  /** ISO 3166-1 numeric code, used to draw the country outline. */
  countryCode: z.string().regex(/^\d{3}$/),
  /** [longitude, latitude] of the growing region, used for the globe dot. */
  coordinates: z.tuple([
    z.number().min(-180).max(180),
    z.number().min(-90).max(90),
  ]),
  roast: roastSchema,
  notes: z.array(z.string().min(1)).min(1).max(4),
  sizeGrams: z.number().int().positive(),
  price: z.number().positive(),
  image: z.string().startsWith("/"),
  brewMethods: z.array(brewMethodSchema).min(1),
  milkFriendly: z.boolean(),
  featured: z.boolean(),
  order: z.number().int(),
  /** Presented as one of our "new flavors" on the homepage. */
  isNew: z.boolean().default(false),
  /** 0–100 ratings shown with ring meters (homepage, later the product page). */
  intensity: z.number().int().min(0).max(100),
  aroma: z.number().int().min(0).max(100),
  caffeine: z.number().int().min(0).max(100),
  /** Short paragraph (about 140 to 220 characters) introducing the coffee. */
  description: z.string().min(80).max(260),
  /** One line (about 60 to 80 characters) for compact cards and the globe popup. */
  summary: z.string().min(1).max(90),
});

export type Roast = z.infer<typeof roastSchema>;
export type BrewMethod = z.infer<typeof brewMethodSchema>;

/** The four lines of a product file body (Tech.md 4.3). Every line is required. */
export type ProductDetails = {
  story: string;
  suits: string;
  notFor: string;
  withMilk: string;
};

export type Product = z.infer<typeof productFrontmatterSchema> & {
  details: ProductDetails;
};

/**
 * Lead types (PRD 4.5). `config.json` must list each one exactly once with
 * its label, and `lib/leads.ts` takes its `LeadType` from here.
 */
export const LEAD_TYPES = [
  "wholesale",
  "custom-or-gift",
  "callback",
  "unanswered-question",
  "other",
] as const;

export const leadTypeSchema = z.enum(LEAD_TYPES);

export type LeadType = z.infer<typeof leadTypeSchema>;

/** The product fields the browser needs for the cart (passed down from the layout). */
export type CartProduct = Pick<
  Product,
  "slug" | "name" | "origin" | "roast" | "price" | "image" | "sizeGrams"
>;
