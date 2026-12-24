import { catalogueCategories, catalogueProducts } from "./catalogue.server";
import { slugify, type CategorySummary, type Product } from "./shop-data";

/**
 * The product catalogue the shop renders: the supplier CSV with any
 * admin-uploaded photography and live Focus6 stock & prices overlaid.
 *
 * Falls back to the CSV-only catalogue when Focus6 is not configured or
 * temporarily unreachable, so the shop always renders.
 */

export type CatalogueResult = { products: Product[]; live: boolean };

const applyStoredImages = async (products: Product[]): Promise<Product[]> => {
  const { loadImageIndex, productImageUrl } = await import("./product-images.server");
  const index = loadImageIndex();
  if (index.size === 0) return products;
  return products.map((product) =>
    index.has(product.id) ? { ...product, image: productImageUrl(product.id) } : product,
  );
};

export const loadCatalogue = async (): Promise<CatalogueResult> => {
  const withImages = await applyStoredImages(catalogueProducts());

  try {
    const { fetchFocus6Stock } = await import("./focus6.server");
    const stock = await fetchFocus6Stock();
    if (!stock || stock.length === 0) return { products: withImages, live: false };

    const bySku = new Map(stock.map((record) => [record.sku.toUpperCase(), record]));
    const products = withImages.map((product) => {
      const record = bySku.get(product.sku.toUpperCase());
      if (!record) return product;
      const livePrice =
        record.price !== null && Number.isFinite(record.price) && record.price > 0
          ? record.price
          : product.price;
      return {
        ...product,
        price: livePrice,
        inStock: record.stock === null ? product.inStock : record.stock > 0,
      };
    });

    return { products, live: true };
  } catch (error) {
    console.error("Focus6 stock fetch failed; using the supplier catalogue", error);
    return { products: withImages, live: false };
  }
};

export const loadCategories = (): CategorySummary[] => catalogueCategories();

export const DEFAULT_PAGE_SIZE = 24;
export const MAX_PAGE_SIZE = 60;

export type CatalogueQuery = {
  category?: string | undefined;
  q?: string | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
};

export type CataloguePage = {
  items: Product[];
  total: number;
  page: number;
  totalPages: number;
  perPage: number;
  categories: CategorySummary[];
  live: boolean;
};

const matchesQuery = (product: Product, needle: string) =>
  needle === "" ||
  `${product.name} ${product.sku} ${product.category} ${product.make ?? ""} ${product.model ?? ""}`
    .toLowerCase()
    .includes(needle);

/** Server-side filtered, paginated catalogue page. */
export const queryCatalogue = async (query: CatalogueQuery): Promise<CataloguePage> => {
  const { products, live } = await loadCatalogue();
  const needle = (query.q ?? "").trim().toLowerCase();
  const category = query.category?.trim();

  const filtered = products.filter((product) => {
    const inCategory =
      !category ||
      category === "all" ||
      product.category === category ||
      slugify(product.category) === category;
    return inCategory && matchesQuery(product, needle);
  });

  const perPage = Math.min(Math.max(Math.trunc(query.perPage ?? DEFAULT_PAGE_SIZE) || 0, 1), MAX_PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const page = Math.min(Math.max(Math.trunc(query.page ?? 1) || 1, 1), totalPages);
  const start = (page - 1) * perPage;

  return {
    items: filtered.slice(start, start + perPage),
    total: filtered.length,
    page,
    totalPages,
    perPage,
    categories: loadCategories(),
    live,
  };
};

/** Instant search for the header palette — capped so the payload stays small. */
export const searchCatalogue = async (query: string, limit = 8): Promise<Product[]> => {
  const needle = query.trim().toLowerCase();
  if (needle === "") return [];
  const { products } = await loadCatalogue();
  const matches: Product[] = [];
  for (const product of products) {
    if (!matchesQuery(product, needle)) continue;
    matches.push(product);
    if (matches.length >= limit) break;
  }
  return matches;
};

export const findCatalogueProduct = async (sku: string): Promise<Product | undefined> => {
  const { products } = await loadCatalogue();
  return products.find((product) => product.id === sku);
};

export const findCatalogueProducts = async (skus: string[]): Promise<Product[]> => {
  if (skus.length === 0) return [];
  const { products } = await loadCatalogue();
  const byId = new Map(products.map((product) => [product.id, product]));
  return skus
    .map((sku) => byId.get(sku))
    .filter((product): product is Product => product !== undefined);
};

/** One product per top category, used for the homepage spotlight row. */
export const featuredCatalogue = async (limit = 4): Promise<Product[]> => {
  const { products } = await loadCatalogue();
  const seen = new Set<string>();
  const featured: Product[] = [];
  for (const product of products) {
    if (seen.has(product.category)) continue;
    seen.add(product.category);
    featured.push(product);
    if (featured.length >= limit) break;
  }
  return featured;
};
