import "server-only";

import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { z } from "zod";
import { productFrontmatterSchema, type Product } from "./schema";

const BUSINESS_ID = process.env.BUSINESS_ID ?? "brew-and-bean";
const PRODUCTS_DIR = path.join(process.cwd(), "business", BUSINESS_ID, "products");

let cache: Product[] | undefined;

/**
 * Reads and validates every product file once per server instance.
 * Synchronous file reads are prerendered at build time (Next.js caching guide,
 * "Predictable values"). An invalid file fails the build with a readable error.
 */
export function getProducts(): Product[] {
  if (cache) return cache;

  const files = fs
    .readdirSync(PRODUCTS_DIR)
    .filter((file) => file.endsWith(".md"));

  const products = files.map((file) => {
    const raw = fs.readFileSync(path.join(PRODUCTS_DIR, file), "utf-8");
    const { data, content } = matter(raw);
    const parsed = productFrontmatterSchema.safeParse(data);

    if (!parsed.success) {
      throw new Error(
        `Invalid product file ${BUSINESS_ID}/products/${file}:\n${z.prettifyError(parsed.error)}`,
      );
    }
    if (`${parsed.data.slug}.md` !== file) {
      throw new Error(
        `Product slug "${parsed.data.slug}" must match its file name (${file}).`,
      );
    }

    return { ...parsed.data, body: content.trim() };
  });

  cache = products.sort((a, b) => a.order - b.order);
  return cache;
}

export function getProduct(slug: string): Product | undefined {
  return getProducts().find((product) => product.slug === slug);
}
