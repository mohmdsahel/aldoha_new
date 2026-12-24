import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Search, ShoppingCart, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, SiteLayout } from "@/components/site/SiteLayout";
import { FavouriteButton } from "@/components/site/FavouriteButton";
import { useCart } from "@/lib/cart";
import { getCataloguePage } from "@/lib/commerce";
import { formatPrice, type Product } from "@/lib/shop-data";
import { pageBanners } from "@/lib/site-data";

const PER_PAGE = 24;

type ProductsSearch = { cat?: string; q?: string; page?: number };

export const Route = createFileRoute("/products/")({
  validateSearch: (search: Record<string, unknown>): ProductsSearch => {
    const result: ProductsSearch = {};
    if (typeof search["cat"] === "string") result.cat = search["cat"];
    if (typeof search["q"] === "string") result.q = search["q"];
    const page = Number(search["page"]);
    if (Number.isInteger(page) && page > 1) result.page = page;
    return result;
  },
  // Filtering and pagination happen on the server; only the current page of
  // products is sent to the browser (see src/lib/catalog.server.ts).
  loaderDeps: ({ search }) => ({ category: search.cat, q: search.q, page: search.page }),
  loader: async ({ deps }) => await getCataloguePage({ data: { ...deps, perPage: PER_PAGE } }),
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "4x4 Accessories & Automotive Lighting | Shop Online | Al Doha" },
      {
        name: "description",
        content:
          "Shop automotive lighting, 4x4 exterior upgrades, body kits, interior accessories, electronics and comfort systems. Trade-ready supply from Dubai with secure online checkout.",
      },
      { property: "og:title", content: "Shop the Al Doha Product Range" },
      {
        property: "og:description",
        content:
          "Browse and buy lighting, 4x4 upgrades, interior accessories and electronics — delivered from Dubai.",
      },
    ],
  }),
  component: Products,
});

function ProductCard({ product }: { product: Product }) {
  const { addItem } = useCart();
  const [qty, setQty] = useState(1);

  const addToCart = () => {
    addItem({ product, qty });
    toast.success(`${product.name} added to cart`, {
      description: `${qty} × ${formatPrice(product.price)}`,
    });
    setQty(1);
  };

  return (
    <article className="card-lift flex flex-col border border-border bg-background">
      <div className="group relative aspect-[4/3] overflow-hidden bg-secondary">
        <Link
          to="/products/$sku"
          params={{ sku: product.sku }}
          aria-label={product.name}
          className="block h-full w-full"
        >
          <img
            src={product.image}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </Link>
        <span className="pointer-events-none absolute left-3 top-3 bg-navy px-2.5 py-1 text-[0.6rem] font-semibold uppercase tracking-[0.12em] text-navy-foreground">
          {product.category}
        </span>
        {!product.inStock && (
          <span className="pointer-events-none absolute right-3 top-3 bg-primary px-2.5 py-1 text-[0.6rem] font-semibold uppercase tracking-[0.12em] text-primary-foreground">
            Pre-order
          </span>
        )}
        <FavouriteButton
          id={product.id}
          name={product.name}
          className="absolute bottom-3 right-3"
        />
      </div>

      <div className="flex flex-1 flex-col p-5">
        <span className="text-[0.65rem] uppercase tracking-[0.12em] text-muted-foreground">
          {product.sku}
        </span>
        <h2 className="mt-1 font-display text-xl font-semibold uppercase text-navy">
          <Link to="/products/$sku" params={{ sku: product.sku }} className="hover:text-primary">
            {product.name}
          </Link>
        </h2>
        <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{product.description}</p>

        <div className="mt-auto pt-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[0.65rem] uppercase tracking-[0.12em] text-muted-foreground">
                Price
              </p>
              <p className="font-display text-3xl font-semibold text-navy">
                {formatPrice(product.price)}
              </p>
            </div>
            <div className="flex items-center border border-border">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQty((value) => Math.max(1, value - 1))}
                className="h-9 w-9 text-lg leading-none transition-colors hover:bg-secondary"
              >
                −
              </button>
              <span className="w-9 text-center text-sm font-semibold">{qty}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQty((value) => Math.min(99, value + 1))}
                className="h-9 w-9 text-lg leading-none transition-colors hover:bg-secondary"
              >
                +
              </button>
            </div>
          </div>
          <button type="button" onClick={addToCart} className="btn-brand mt-3 w-full justify-center">
            <ShoppingCart size={14} /> Add to cart
          </button>
        </div>
      </div>
    </article>
  );
}

function Products() {
  const { items, total, page, totalPages, categories, live } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [query, setQuery] = useState(search.q ?? "");

  // Keep the input in sync when the URL changes (back/forward, deep links).
  useEffect(() => setQuery(search.q ?? ""), [search.q]);

  // Debounce typing into the URL so the server filters as you type.
  useEffect(() => {
    const current = search.q ?? "";
    if (query === current) return;
    const timer = window.setTimeout(() => {
      void navigate({
        search: (prev) => {
          const next: ProductsSearch = { ...prev };
          const trimmed = query.trim();
          if (trimmed) next.q = trimmed;
          else delete next.q;
          delete next.page;
          return next;
        },
        replace: true,
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query, search.q, navigate]);

  const active = search.cat ?? "all";
  const allCount = categories.reduce((sum, category) => sum + category.count, 0);
  const goToPage = (next: number) =>
    void navigate({
      search: (prev) => {
        const nextSearch: ProductsSearch = { ...prev };
        if (next > 1) nextSearch.page = next;
        else delete nextSearch.page;
        return nextSearch;
      },
    });

  return (
    <SiteLayout>
      <PageHeader
        eyebrow="Products / 02"
        title="Shop every drive."
        image={pageBanners.products}
        imageAlt="Automotive lighting and 4x4 accessories on a workshop bench"
      >
        From automotive lighting to 4x4 exterior upgrades, interior trim and electronics — browse
        the range and check out securely online.
      </PageHeader>

      <section className="container-site py-16">
        <div className="relative max-w-md">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by part name, SKU or category…"
            aria-label="Search products"
            className="h-11 w-full border border-border bg-background pl-9 pr-10 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary"
          />
          {query !== "" && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-primary"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                void navigate({
                  search: (prev) => {
                    const next: ProductsSearch = { ...prev };
                    delete next.cat;
                    delete next.page;
                    return next;
                  },
                })
              }
              className={`border px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] transition-colors ${
                active === "all"
                  ? "border-navy bg-navy text-navy-foreground"
                  : "border-border text-muted-foreground hover:border-navy hover:text-foreground"
              }`}
            >
              All products <span className="opacity-60">{allCount.toLocaleString("en-AE")}</span>
            </button>
            {categories.map((category) => (
              <button
                key={category.slug}
                type="button"
                onClick={() =>
                  void navigate({
                    search: (prev) => {
                      const next: ProductsSearch = { ...prev, cat: category.slug };
                      delete next.page;
                      return next;
                    },
                  })
                }
                className={`border px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] transition-colors ${
                  active === category.slug || active === category.title
                    ? "border-navy bg-navy text-navy-foreground"
                    : "border-border text-muted-foreground hover:border-navy hover:text-foreground"
                }`}
              >
                {category.title}{" "}
                <span className="opacity-60">{category.count.toLocaleString("en-AE")}</span>
              </button>
            ))}
          </div>
          <p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
            {total.toLocaleString("en-AE")} product{total === 1 ? "" : "s"}
            {live && " · Live stock from Focus6"}
          </p>
        </div>

        {items.length === 0 ? (
          <p className="mt-16 text-center text-sm uppercase tracking-[0.12em] text-muted-foreground">
            No products match your search. Try a different part name, SKU or category.
          </p>
        ) : (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <nav
            className="mt-10 flex items-center justify-center gap-4"
            aria-label="Product pages"
          >
            <button
              type="button"
              onClick={() => goToPage(page - 1)}
              disabled={page <= 1}
              className="inline-flex h-10 items-center gap-1 border border-border px-3 text-xs font-semibold uppercase tracking-[0.1em] transition-colors hover:border-navy disabled:opacity-40"
            >
              <ChevronLeft size={14} /> Previous
            </button>
            <span className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => goToPage(page + 1)}
              disabled={page >= totalPages}
              className="inline-flex h-10 items-center gap-1 border border-border px-3 text-xs font-semibold uppercase tracking-[0.1em] transition-colors hover:border-navy disabled:opacity-40"
            >
              Next <ChevronRight size={14} />
            </button>
          </nav>
        )}

        <p className="mt-8 text-xs uppercase tracking-[0.12em] text-muted-foreground">
          Prices are shown in AED and include VAT. Fitment note: availability and compatibility
          depend on the exact vehicle model, model year, trim and product specification. Please
          confirm fitment before ordering.
        </p>
      </section>

      <section className="bg-navy py-20 text-navy-foreground">
        <div className="container-site flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="eyebrow">Need a specific fit?</p>
            <h2 className="mt-3 text-5xl font-semibold md:text-6xl">
              Tell us the make, model and accessory.
            </h2>
          </div>
          <Link to="/contact" className="btn-brand">
            Make an enquiry <ArrowUpRight size={14} />
          </Link>
        </div>
      </section>
    </SiteLayout>
  );
}
