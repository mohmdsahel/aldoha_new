/**
 * Product types and money helpers shared by the storefront and the server.
 *
 * The catalogue itself is loaded at runtime from the supplier CSV by
 * `src/lib/catalogue.server.ts`; this module deliberately contains no product
 * data so nothing is invented or duplicated in the client bundle.
 */

export type Product = {
  /** Stable, unique identifier — the supplier SKU. */
  id: string;
  /** URL-friendly string derived from the name (cosmetic; the SKU is the key). */
  slug: string;
  sku: string;
  name: string;
  category: string;
  description: string;
  /** Selling price in AED. */
  price: number;
  currency: "AED";
  image: string;
  inStock: boolean;
  make?: string;
  model?: string;
  year?: string;
  colour?: string;
};

/** A shop category with the number of products it currently holds. */
export type CategorySummary = {
  title: string;
  slug: string;
  count: number;
};

export const CURRENCY = "AED";

export const formatPrice = (amount: number) =>
  `${CURRENCY} ${amount.toLocaleString("en-AE", { maximumFractionDigits: 2 })}`;

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
