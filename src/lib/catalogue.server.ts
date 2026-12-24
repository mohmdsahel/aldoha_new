import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { slugify, type CategorySummary, type Product } from "./shop-data";

/**
 * The real product catalogue, read from the supplier CSV at runtime.
 *
 * The CSV lives in `data/` (git-ignored) and is bind-mounted into the container,
 * so the catalogue can be refreshed without a redeploy. Nothing here invents
 * data: every field comes straight from the file, and products without a valid
 * price are skipped rather than guessed.
 */

const DEFAULT_CSV = "data/aldoha_products_with_descriptions.csv";
const PLACEHOLDER_IMAGE = "/images/products/placeholder.svg";
const UNCATEGORISED = "Other";

const csvPath = () =>
  resolve(process.cwd(), process.env["CATALOGUE_CSV_PATH"]?.trim() || DEFAULT_CSV);

/** Minimal RFC 4180 CSV parser: handles quoted fields, escaped "" and CRLF. */
const parseCsv = (text: string): string[][] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
};

const clean = (value: string | undefined) => (value ?? "").trim();

type Catalogue = {
  products: Product[];
  categories: CategorySummary[];
  mtimeMs: number;
};

let cache: Catalogue | null = null;

const buildCatalogue = (): Catalogue => {
  const file = csvPath();
  let mtimeMs = 0;
  try {
    mtimeMs = statSync(file).mtimeMs;
  } catch {
    console.error(
      `Product catalogue CSV not found at ${file}; the shop will show no products until it is provided.`,
    );
    return { products: [], categories: [], mtimeMs: 0 };
  }

  const text = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const rows = parseCsv(text);
  if (rows.length < 2) return { products: [], categories: [], mtimeMs };

  const header = (rows[0] ?? []).map((cell) => cell.trim().toLowerCase());
  const column = (name: string) => header.indexOf(name);
  const cSku = column("sku");
  const cTitle = column("title");
  const cDescription = column("description");
  const cMake = column("make");
  const cModel = column("model");
  const cYears = column("years");
  const cColour = column("colour");
  const cCategory = column("category");
  const cPrice = column("price_aed");
  const cStock = column("stock");
  if (cSku < 0 || cPrice < 0) {
    console.error(`Product catalogue CSV at ${file} is missing the sku/price columns.`);
    return { products: [], categories: [], mtimeMs };
  }

  const products: Product[] = [];
  const seen = new Set<string>();
  for (const row of rows.slice(1)) {
    const sku = clean(row[cSku]);
    if (!sku || seen.has(sku)) continue;
    const price = Number(clean(row[cPrice]));
    if (!Number.isFinite(price) || price <= 0) continue;
    const name = clean(row[cTitle]) || sku;
    const stock = Number(clean(row[cStock]));
    const make = clean(row[cMake]);
    const model = clean(row[cModel]);
    const year = clean(row[cYears]);
    const colour = clean(row[cColour]);
    seen.add(sku);
    products.push({
      id: sku,
      slug: slugify(name) || slugify(sku),
      sku,
      name,
      category: clean(row[cCategory]) || UNCATEGORISED,
      description: clean(row[cDescription]),
      price,
      currency: "AED",
      image: PLACEHOLDER_IMAGE,
      inStock: Number.isFinite(stock) ? stock > 0 : false,
      ...(make ? { make } : {}),
      ...(model ? { model } : {}),
      ...(year ? { year } : {}),
      ...(colour ? { colour } : {}),
    });
  }

  products.sort((a, b) => a.name.localeCompare(b.name, "en"));

  const counts = new Map<string, number>();
  for (const product of products) {
    counts.set(product.category, (counts.get(product.category) ?? 0) + 1);
  }
  const categories: CategorySummary[] = [...counts.entries()]
    .map(([title, count]) => ({ title, slug: slugify(title), count }))
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title, "en"));

  return { products, categories, mtimeMs };
};

/** Parsed catalogue, re-read whenever the CSV file changes on disk. */
export const loadCatalogueSource = (): Catalogue => {
  if (cache) {
    // Cheap freshness check so a dropped-in CSV is picked up without a restart.
    try {
      if (statSync(csvPath()).mtimeMs === cache.mtimeMs) return cache;
    } catch {
      return cache;
    }
  }
  cache = buildCatalogue();
  return cache;
};

export const catalogueProducts = (): Product[] => loadCatalogueSource().products;

export const catalogueCategories = (): CategorySummary[] => loadCatalogueSource().categories;

export const findProduct = (sku: string): Product | undefined =>
  catalogueProducts().find((product) => product.id === sku);

export const PLACEHOLDER_PRODUCT_IMAGE = PLACEHOLDER_IMAGE;
