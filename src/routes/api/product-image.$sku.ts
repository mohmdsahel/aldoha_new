import { createFileRoute } from "@tanstack/react-router";

/**
 * Serves admin-uploaded product photography from the persistent data volume.
 * Products without an upload fall back to the catalogue placeholder image.
 */
export const Route = createFileRoute("/api/product-image/$sku")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const images = await import("@/lib/product-images.server");
        const image = images.readProductImage(params.sku);
        if (!image) return new Response("Not found", { status: 404 });
        return new Response(new Uint8Array(image.bytes), {
          headers: {
            "content-type": image.mime,
            "cache-control": "public, max-age=300",
          },
        });
      },
    },
  },
});
