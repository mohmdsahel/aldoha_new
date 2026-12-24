import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Heart, ShoppingCart, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FavouriteButton } from "@/components/site/FavouriteButton";
import { PageHeader, SiteLayout } from "@/components/site/SiteLayout";
import { SpotlightCard } from "@/components/react-bits/SpotlightCard";
import { useCart } from "@/lib/cart";
import { getProductsBySkus } from "@/lib/commerce";
import { useFavourites } from "@/lib/favourites";
import { formatPrice, type Product } from "@/lib/shop-data";
import { pageBanners } from "@/lib/site-data";

export const Route = createFileRoute("/favourites")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Your Favourites | Saved 4x4 Accessories | Al Doha" },
      {
        name: "description",
        content:
          "Your saved 4x4 accessories, automotive lighting and interior products — ready to review and add to your cart.",
      },
      { property: "og:title", content: "Your Favourites | Al Doha General Trading" },
      { property: "og:description", content: "Review the accessories you saved for later." },
    ],
  }),
  component: Favourites,
});

function Favourites() {
  const { ids, clear, ready } = useFavourites();
  const { addItem } = useCart();
  const [saved, setSaved] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // Favourites live on the device; the product details are resolved on the
  // server so the browser never needs the full catalogue.
  const key = ids.join(",");
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    if (ids.length === 0) {
      setSaved([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    getProductsBySkus({ data: { skus: ids } })
      .then((products) => {
        if (!cancelled) setSaved(products);
      })
      .catch(() => {
        if (!cancelled) setSaved([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key]);

  const busy = !ready || loading;

  return (
    <SiteLayout>
      <PageHeader
        eyebrow="Favourites / 07"
        title={!busy && saved.length === 0 ? "Nothing saved yet." : "Your shortlist."}
        image={pageBanners.products}
        imageAlt="Automotive lighting and 4x4 accessories on a workshop bench"
      >
        Save any product for later with the heart button — your list stays on this device, ready to
        add to a cart whenever you are.
      </PageHeader>

      {busy ? (
        <section className="container-site py-20">
          <p className="text-sm uppercase tracking-[0.12em] text-muted-foreground">
            Loading your favourites…
          </p>
        </section>
      ) : saved.length === 0 ? (
        <section className="container-site flex flex-col items-start gap-6 py-20">
          <Heart size={40} className="text-muted-foreground" />
          <p className="max-w-lg text-muted-foreground">
            Browse the range and tap the heart on anything you want to keep an eye on. Your
            favourites are stored on this device, no account needed.
          </p>
          <Link to="/products" className="btn-brand">
            Browse products <ArrowRight size={14} />
          </Link>
        </section>
      ) : (
        <section className="container-site py-16">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
              {saved.length} saved product{saved.length === 1 ? "" : "s"}
            </p>
            <button
              type="button"
              onClick={() => {
                clear();
                toast.success("Favourites cleared");
              }}
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:text-primary"
            >
              <Trash2 size={14} /> Clear all
            </button>
          </div>

          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {saved.map((product) => (
              <SpotlightCard
                key={product.id}
                className="card-lift group flex flex-col border border-border bg-background"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-secondary">
                  <Link to="/products/$sku" params={{ sku: product.sku }} className="block h-full">
                    <img
                      src={product.image}
                      alt={product.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </Link>
                  <span className="absolute left-3 top-3 bg-navy/90 px-2 py-1 text-[0.6rem] font-semibold uppercase tracking-[0.12em] text-navy-foreground">
                    {product.category}
                  </span>
                  <FavouriteButton
                    id={product.id}
                    name={product.name}
                    className="absolute right-3 top-3"
                  />
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-2 text-[0.65rem] uppercase tracking-[0.12em] text-muted-foreground">
                    <span className="font-semibold text-foreground">{product.sku}</span>
                    {!product.inStock && <span className="ml-auto text-primary">Pre-order</span>}
                  </div>
                  <h2 className="mt-2 font-display text-xl font-semibold uppercase text-navy">
                    <Link to="/products/$sku" params={{ sku: product.sku }} className="hover:text-primary">
                      {product.name}
                    </Link>
                  </h2>
                  <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                    {product.description}
                  </p>
                  <p className="mt-auto pt-4 font-display text-2xl font-semibold text-primary">
                    {formatPrice(product.price)}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      addItem({ product, qty: 1 });
                      toast.success(`${product.name} added to cart`, {
                        description: formatPrice(product.price),
                      });
                    }}
                    className="btn-brand mt-4 w-full justify-center"
                  >
                    <ShoppingCart size={14} /> Add to cart
                  </button>
                  <Link
                    to="/products/$sku"
                    params={{ sku: product.sku }}
                    className="mt-3 text-center text-[0.65rem] uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:text-primary"
                  >
                    View details
                  </Link>
                </div>
              </SpotlightCard>
            ))}
          </div>
        </section>
      )}
    </SiteLayout>
  );
}
