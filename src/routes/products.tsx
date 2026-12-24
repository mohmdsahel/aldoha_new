import { createFileRoute, Outlet } from "@tanstack/react-router";

/**
 * Pathless layout for the shop. `/products` renders the listing (index) and
 * `/products/$sku` renders a single product; both provide their own page shell.
 */
export const Route = createFileRoute("/products")({
  component: () => <Outlet />,
});
