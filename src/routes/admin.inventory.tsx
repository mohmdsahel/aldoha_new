import { createFileRoute } from "@tanstack/react-router";
import { Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  getAdminInventory,
  removeProductImage,
  setInventoryAdjustment,
  uploadProductImage,
} from "@/lib/admin";
import type { InventoryLogRow, InventoryRow } from "@/lib/admin.server";
import {
  AdminError,
  Panel,
  StatusPill,
  formatAed,
  inputClass,
  tableClass,
  tdClass,
  thClass,
} from "@/components/admin/AdminUi";

export const Route = createFileRoute("/admin/inventory")({
  component: AdminInventory,
});

function AdminInventory() {
  const [products, setProducts] = useState<InventoryRow[]>([]);
  const [logs, setLogs] = useState<InventoryLogRow[]>([]);
  const [live, setLive] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ productId: "", delta: 1, reason: "Stock received" });
  const [busy, setBusy] = useState(false);
  const [imageSku, setImageSku] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageVersion, setImageVersion] = useState(0);

  const load = useCallback(async () => {
    try {
      const result = await getAdminInventory();
      setProducts(result.products);
      setLogs(result.logs);
      setLive(result.live);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load inventory.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.productId) {
      toast.error("Choose a product first.");
      return;
    }
    setBusy(true);
    try {
      await setInventoryAdjustment({
        data: { productId: form.productId, delta: form.delta, reason: form.reason },
      });
      toast.success("Stock adjustment recorded");
      setForm({ ...form, delta: 1 });
      await load();
    } catch (err) {
      toast.error("Adjustment failed", {
        description: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setBusy(false);
    }
  };

  const readBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result ?? "");
        const comma = result.indexOf(",");
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = () => reject(new Error("Could not read the file."));
      reader.readAsDataURL(file);
    });

  const selected = products.find((product) => product.productId === imageSku);

  const handleImageUpload = async () => {
    if (!imageSku || !imageFile) return;
    setImageBusy(true);
    try {
      const base64 = await readBase64(imageFile);
      await uploadProductImage({ data: { sku: imageSku, mime: imageFile.type, base64 } });
      toast.success("Product photo uploaded");
      setImageFile(null);
      setImageVersion((value) => value + 1);
      await load();
    } catch (err) {
      toast.error("Upload failed", {
        description: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setImageBusy(false);
    }
  };

  const handleImageRemove = async () => {
    if (!imageSku) return;
    setImageBusy(true);
    try {
      await removeProductImage({ data: { sku: imageSku } });
      toast.success("Product photo removed");
      setImageVersion((value) => value + 1);
      await load();
    } catch (err) {
      toast.error("Could not remove the photo", {
        description: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setImageBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Warehouse</p>
        <h1 className="mt-1 text-3xl font-semibold text-navy">Inventory management</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {live
            ? "Live stock and prices are coming from Focus6."
            : "Focus6 is not connected — showing the supplier catalogue."}
        </p>
      </div>

      {error && <AdminError message={error} />}

      <Panel title="Record stock adjustment" subtitle="Manual corrections and goods receipts">
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[2fr_1fr_2fr_auto]">
          <select
            required
            aria-label="Product"
            className={inputClass}
            value={form.productId}
            onChange={(e) => setForm({ ...form, productId: e.target.value })}
          >
            <option value="">Select a product…</option>
            {products.map((product) => (
              <option key={product.productId} value={product.productId}>
                {product.sku} — {product.name}
              </option>
            ))}
          </select>
          <input
            required
            type="number"
            aria-label="Delta"
            className={inputClass}
            value={form.delta}
            onChange={(e) => setForm({ ...form, delta: Number(e.target.value) || 0 })}
          />
          <input
            required
            aria-label="Reason"
            className={inputClass}
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
          />
          <button type="submit" disabled={busy} className="btn-brand justify-center">
            Record
          </button>
        </form>
      </Panel>

      <Panel
        title="Product photo"
        subtitle="Upload a photo for a product; it replaces the placeholder across the shop."
      >
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <div className="space-y-3">
            <select
              aria-label="Product"
              className={inputClass}
              value={imageSku}
              onChange={(e) => {
                setImageSku(e.target.value);
                setImageFile(null);
              }}
            >
              <option value="">Select a product…</option>
              {products.map((product) => (
                <option key={product.productId} value={product.productId}>
                  {product.sku} — {product.name}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                aria-label="Product photo file"
                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                className="text-sm"
              />
              <button
                type="button"
                disabled={imageBusy || !imageSku || !imageFile}
                onClick={handleImageUpload}
                className="btn-brand"
              >
                <Upload size={14} /> Upload
              </button>
              <button
                type="button"
                disabled={imageBusy || !imageSku}
                onClick={handleImageRemove}
                className="btn-ghost"
              >
                <Trash2 size={14} /> Remove
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              JPEG, PNG, WebP, GIF or AVIF, up to 6 MB. Products without a photo keep the neutral
              placeholder.
            </p>
          </div>
          <div className="border border-border bg-secondary">
            {selected ? (
              <img
                src={`${selected.image}?v=${imageVersion}`}
                alt={selected.name}
                className="aspect-[4/3] w-full object-cover"
              />
            ) : (
              <p className="flex aspect-[4/3] items-center justify-center px-4 text-center text-xs uppercase tracking-[0.12em] text-muted-foreground">
                Select a product to preview
              </p>
            )}
          </div>
        </div>
      </Panel>

      <Panel title="Catalogue stock" subtitle={`${products.length} products`}>
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={thClass}>SKU</th>
                <th className={thClass}>Product</th>
                <th className={thClass}>Category</th>
                <th className={thClass}>Price</th>
                <th className={thClass}>Availability</th>
                <th className={thClass}>Logged adjustment</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.productId}>
                  <td className={tdClass}>{product.sku}</td>
                  <td className={tdClass}>{product.name}</td>
                  <td className={tdClass}>{product.category}</td>
                  <td className={tdClass}>{formatAed(product.price * 100)}</td>
                  <td className={tdClass}>
                    <StatusPill status={product.inStock ? "active" : "pending"} />
                    {!product.inStock && <span className="ml-1 text-xs">Out of stock</span>}
                  </td>
                  <td className={tdClass}>{product.loggedAdjustments}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Recent inventory movements" subtitle="Sales, returns and manual adjustments">
        <div className="overflow-x-auto">
          <table className={tableClass}>
            <thead>
              <tr>
                <th className={thClass}>Date</th>
                <th className={thClass}>SKU</th>
                <th className={thClass}>Delta</th>
                <th className={thClass}>Reason</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className={tdClass}>{new Date(log.createdAt).toLocaleString("en-AE")}</td>
                  <td className={tdClass}>{log.sku}</td>
                  <td className={tdClass}>{log.delta > 0 ? `+${log.delta}` : log.delta}</td>
                  <td className={tdClass}>{log.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {logs.length === 0 && (
            <p className="py-4 text-sm text-muted-foreground">No inventory movements yet.</p>
          )}
        </div>
      </Panel>
    </div>
  );
}
