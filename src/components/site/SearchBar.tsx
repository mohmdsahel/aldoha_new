import { useNavigate } from "@tanstack/react-router";
import { CornerDownLeft, Search } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { getCatalogueSummary, searchCatalogueProducts } from "@/lib/commerce";
import type { CategorySummary, Product } from "@/lib/shop-data";

/** Static top-level destinations offered by the palette. */
type PageLink = {
  label: string;
  description: string;
  to: "/" | "/about" | "/products" | "/trade" | "/branches" | "/contact" | "/favourites" | "/cart";
};

const pages: PageLink[] = [
  { label: "Home", description: "Start here", to: "/" },
  { label: "Products", description: "Browse the full catalogue", to: "/products" },
  { label: "Trade & wholesale", description: "Trade pricing and bulk supply", to: "/trade" },
  { label: "Favourites", description: "Your saved products", to: "/favourites" },
  { label: "About", description: "Trading from Dubai since 1994", to: "/about" },
  { label: "Branches", description: "UAE locations and trade counters", to: "/branches" },
  { label: "Contact", description: "Call, email or WhatsApp us", to: "/contact" },
  { label: "Cart", description: "Review your order", to: "/cart" },
];

/**
 * Site-wide search. The visible bar (a compact pill on desktop, an icon on
 * small screens) opens a command palette that searches the catalogue by name,
 * SKU and category, plus quick links to the main pages.
 *
 * Matching happens on the server so the browser never downloads the full
 * 4,000-product catalogue.
 */
export function SearchBar({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [results, setResults] = useState<Product[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Load the category list once, the first time the palette opens.
  useEffect(() => {
    if (!open || categories.length > 0) return;
    getCatalogueSummary()
      .then((summary) => setCategories(summary.categories))
      .catch(() => setCategories([]));
  }, [open, categories.length]);

  // Debounced server-side product search.
  const needle = query.trim();
  useEffect(() => {
    if (!open) return;
    if (needle === "") {
      setResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchCatalogueProducts({ data: { q: needle, limit: 8 } })
        .then((products) => {
          if (!cancelled) setResults(products);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, needle]);

  const run = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery("");
  };

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden h-9 items-center gap-2 border border-border bg-secondary/70 px-3 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary hover:text-foreground lg:inline-flex"
      >
        <Search size={15} />
        Search
        <kbd className="ml-1 border border-border bg-background px-1.5 py-0.5 text-[0.6rem] tracking-normal">
          ⌘K
        </kbd>
      </button>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search products"
        className="inline-flex h-9 w-9 items-center justify-center text-foreground transition-colors hover:text-primary lg:hidden"
      >
        <Search size={20} />
      </button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="overflow-hidden p-0">
          <DialogTitle className="sr-only">Search the catalogue</DialogTitle>
          <Command
            shouldFilter={false}
            className="flex h-full w-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-group]]:px-2 [&_[cmdk-input-wrapper]_svg]:h-5 [&_[cmdk-input-wrapper]_svg]:w-5 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-3 [&_[cmdk-item]_svg]:h-5 [&_[cmdk-item]_svg]:w-5"
          >
            <CommandInput
              value={query}
              onValueChange={setQuery}
              placeholder="Search products, categories or pages…"
            />
            <CommandList>
              <CommandEmpty>No matches. Try a part name, SKU or category.</CommandEmpty>

              {needle !== "" && results.length > 0 && (
                <CommandGroup heading="Products">
                  {results.map((product) => (
                    <CommandItem
                      key={product.id}
                      value={product.id}
                      onSelect={run(() =>
                        navigate({ to: "/products/$sku", params: { sku: product.sku } }),
                      )}
                    >
                      <img
                        src={product.image}
                        alt=""
                        loading="lazy"
                        className="h-7 w-7 flex-none object-cover"
                      />
                      <span className="flex-1 truncate">{product.name}</span>
                      <span className="text-xs text-muted-foreground">{product.sku}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {categories.length > 0 && (
                <>
                  <CommandSeparator />
                  <CommandGroup heading="Categories">
                    {categories.map((category) => (
                      <CommandItem
                        key={category.slug}
                        value={category.slug}
                        onSelect={run(() =>
                          navigate({ to: "/products", search: { cat: category.slug } }),
                        )}
                      >
                        <span className="flex-1 truncate">{category.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {category.count} products
                        </span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}

              <CommandSeparator />

              <CommandGroup heading="Pages">
                {pages.map((page) => (
                  <CommandItem
                    key={page.to}
                    value={page.to}
                    onSelect={run(() => navigate({ to: page.to }))}
                  >
                    <span className="flex-1 truncate">{page.label}</span>
                    <span className="text-xs text-muted-foreground">{page.description}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
            <div className="flex items-center gap-2 border-t border-border px-3 py-2 text-[0.65rem] uppercase tracking-[0.12em] text-muted-foreground">
              <CornerDownLeft size={12} /> Open
              <span className="ml-auto">Esc to close</span>
            </div>
          </Command>
        </DialogContent>
      </Dialog>
    </div>
  );
}
