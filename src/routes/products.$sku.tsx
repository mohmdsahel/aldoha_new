import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronRight, Minus, Plus, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { SiteLayout } from "@/components/site/SiteLayout";
import { FavouriteButton } from "@/components/site/FavouriteButton";
import { useCart } from "@/lib/cart";
import { getCatalogueProduct } from "@/lib/commerce";
import { formatPrice, slugify, type Product } from "@/lib/shop-data";

export const Route = createFileRoute("/products/$sku")({
  loader: async ({ params }): Promise<Product> => {
    const product = await getCatalogueProduct({ data: { sku: params.sku } });
    if (!product) throw notFound();
    return product;
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Product | Al Doha General Trading" }] };
    const description = loaderData.description.slice(0, 155);
    return {
      meta: [
        { property: "og:type", content: "product" },
        { title: `${loaderData.name} | Al Doha General Trading` },
        { name: "description", content: description },
        { property: "og:title", content: loaderData.name },
        { property: "og:description", content: description },
      ],
    };
  },
  component: ProductDetail,
  notFoundComponent: () => (
    <SiteLayout>
      <section className="container-site py-24 text-center">
        <p className="eyebrow">Product not found</p>
        <h1 className="mt-3 text-5xl font-semibold text-navy">We couldn't find that product.</h1>
        <p className="mx-auto mt-4 max-w-lg text-muted-foreground">
          The item may have been removed or renamed. Browse the full range, or contact our team and
          we will locate it for you.
        </p>
        <Link to="/products" className="btn-brand mt-8">
          Browse products <ChevronRight size={14} />
        </Link>
      </section>
    </SiteLayout>
  ),
});

const ATTRIBUTE_LABELS: Array<[keyof Product, string]> = [
  ["make", "Make"],
  ["model", "Model"],
  ["year", "Year"],
  ["colour", "Colour"],
];

function ProductDetail() {
  const product = Route.useLoaderData();
  const { addItem } = useCart();
  const [qty, setQty] = useState(1);

  const attributes = ATTRIBUTE_LABELS.map(([key, label]) => [label, product[key]] as const).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].length > 0,
  );

  const addToCart = () => {
    addItem({ product, qty });
    toast.success(`${product.name} added to cart`, {
      description: `${qty} × ${formatPrice(product.price)}`,
    });
  };

  return (
    <SiteLayout>
      <section className="container-site py-10">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.12em] text-muted-foreground">
          <Link to="/products" className="hover:text-primary">
            Products
          </Link>
          <ChevronRight size={12} />
          <Link
            to="/products"
            search={{ cat: slugify(product.category) }}
            className="hover:text-primary"
          >
            {product.category}
          </Link>
          <ChevronRight size={12} />
          <span className="text-foreground">{product.name}</span>
        </nav>

        <div className="mt-8 grid gap-12 lg:grid-cols-2">
          <div className="relative border border-border bg-secondary">
            <img
              src={product.image}
              alt={product.name}
              className="aspect-[4/3] w-full object-cover"
            />
            <FavouriteButton
              id={product.id}
              name={product.name}
              className="absolute right-4 top-4"
            />
          </div>

          <div className="flex flex-col">
            <p className="eyebrow">{product.category}</p>
            <h1 className="mt-3 text-4xl font-bold text-navy md:text-5xl">{product.name}</h1>
            <p className="mt-2 text-xs uppercase tracking-[0.12em] text-muted-foreground">
              SKU {product.sku}
            </p>

            <div className="mt-6 flex items-end gap-3">
              <p className="font-display text-4xl font-semibold text-navy">
                {formatPrice(product.price)}
              </p>
              <span className="pb-1 text-xs uppercase tracking-[0.12em] text-muted-foreground">
                incl. VAT
              </span>
            </div>
            <p className="mt-2 text-sm">
              {product.inStock ? (
                <span className="text-primary">Available to order</span>
              ) : (
                <span className="text-muted-foreground">Currently on pre-order</span>
              )}
            </p>

            <p className="mt-6 max-w-xl text-muted-foreground">{product.description}</p>

            {attributes.length > 0 && (
              <dl className="mt-6 grid max-w-md grid-cols-2 gap-x-6 gap-y-3 border-y border-border py-5 text-sm">
                {attributes.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
                      {label}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-foreground">{value}</dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <div className="flex items-center border border-border">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQty((value) => Math.max(1, value - 1))}
                  className="flex h-11 w-11 items-center justify-center transition-colors hover:bg-secondary"
                >
                  <Minus size={15} />
                </button>
                <span className="w-11 text-center text-sm font-semibold">{qty}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQty((value) => Math.min(99, value + 1))}
                  className="flex h-11 w-11 items-center justify-center transition-colors hover:bg-secondary"
                >
                  <Plus size={15} />
                </button>
              </div>
              <button type="button" onClick={addToCart} className="btn-brand justify-center">
                <ShoppingCart size={15} /> Add to cart
              </button>
            </div>

            <p className="mt-6 text-xs uppercase tracking-[0.12em] text-muted-foreground">
              Fitment: please confirm the make, model and year before ordering — availability and
              compatibility depend on the exact vehicle specification.
            </p>
            <Link to="/contact" className="mt-4 text-sm font-semibold text-primary hover:underline">
              Ask about this part
            </Link>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
