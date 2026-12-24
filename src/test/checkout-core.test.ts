import { describe, expect, it } from "vitest";
import { buildCheckoutLines, CheckoutError, totalLines } from "@/lib/checkout-core";
import type { Product } from "@/lib/shop-data";

const product: Product = {
  id: "AD-12345",
  slug: "ad-12345",
  sku: "AD-12345",
  name: "Demo Lamp",
  category: "Lighting",
  description: "Test product",
  price: 250,
  currency: "AED",
  image: "/images/products/placeholder.svg",
  inStock: true,
};

describe("buildCheckoutLines", () => {
  it("computes price from the catalogue and ignores browser data", () => {
    const lines = buildCheckoutLines([product], [{ productId: product.id, quantity: 2 }]);

    expect(lines).toEqual([
      {
        productId: "AD-12345",
        sku: "AD-12345",
        name: "Demo Lamp",
        options: {},
        unitAmount: 25000,
        quantity: 2,
      },
    ]);
    expect(totalLines(lines)).toBe(50000);
  });

  it("rejects products that are not in the catalogue", () => {
    expect(() => buildCheckoutLines([product], [{ productId: "nope", quantity: 1 }])).toThrow(
      CheckoutError,
    );
  });

  it("rejects out-of-stock products", () => {
    const outOfStock: Product = { ...product, inStock: false };
    expect(() => buildCheckoutLines([outOfStock], [{ productId: product.id, quantity: 1 }])).toThrow(
      CheckoutError,
    );
  });

  it("merges duplicate lines and caps quantity at 99", () => {
    const lines = buildCheckoutLines([product], [
      { productId: product.id, quantity: 60 },
      { productId: product.id, quantity: 39 },
    ]);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.quantity).toBe(99);

    expect(() =>
      buildCheckoutLines([product], [
        { productId: product.id, quantity: 60 },
        { productId: product.id, quantity: 60 },
      ]),
    ).toThrow(CheckoutError);
  });

  it("rejects empty carts and invalid quantities", () => {
    expect(() => buildCheckoutLines([product], [])).toThrow(CheckoutError);
    expect(() =>
      buildCheckoutLines([product], [{ productId: product.id, quantity: 0 }]),
    ).toThrow(CheckoutError);
  });
});
