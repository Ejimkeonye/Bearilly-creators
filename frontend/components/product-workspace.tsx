
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Product = {
  id: string;
  creator_id: string;
  title: string;
  description: string;
  status: "draft" | "published";
  slug: string;
};

const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");

function errorMessage(code: string) {
  const messages: Record<string, string> = {
    INVALID_INPUT: "Please check the product information and try again.",
    AUTH_REQUIRED: "Your session has expired. Please sign in again.",
    PRODUCT_NOT_FOUND: "This product could not be found.",
    INVALID_TRANSITION: "This product is already in that status.",
    PRODUCT_CHANGED:
      "This product changed elsewhere. Your list has been refreshed.",
    NOT_PUBLISHABLE:
      "Add a non-empty description before publishing this product.",
    PRODUCT_STORE_UNAVAILABLE:
      "The product service is temporarily unavailable.",
    BODY_TOO_LARGE: "The submitted information is too large.",
    INTERNAL_ERROR: "Something went wrong. Please try again.",
  };

  return messages[code] || "An unexpected error occurred.";
}

export default function ProductWorkspace() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

  // Keep one Supabase browser client across renders.
  const supabase = useMemo(() => createClient(), []);

  // Authenticated API request helper.
  const request = useCallback(
    async (path: string, options: RequestInit = {}) => {
      if (!API_URL) {
        throw new Error("API_URL_MISSING");
      }

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        throw new Error("AUTH_REQUIRED");
      }

      const response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          ...(options.body
            ? { "Content-Type": "application/json" }
            : {}),
        },
        cache: "no-store",
      });

      // DELETE returns 204 with no response body.
      if (response.status === 204) {
        return null;
      }

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result?.error?.code || "INTERNAL_ERROR");
      }

      return result;
    },
    [supabase]
  );

  // Load products. State updates happen after the API request resolves.
  const loadProducts = useCallback(async () => {
    try {
      const result = await request("/api/products");

      setProducts(Array.isArray(result) ? result : []);
      setError("");
    } catch (err) {
      const code =
        err instanceof Error ? err.message : "INTERNAL_ERROR";

      setError(
        code === "API_URL_MISSING"
          ? "The product API URL is not configured."
          : errorMessage(code)
      );
    } finally {
      setLoading(false);
    }
  }, [request]);

  // Initial product loading.
  useEffect(() => {
  const task = Promise.resolve().then(() => loadProducts());

  return () => {
    void task;
  };
}, [loadProducts]);

  // Manual refresh.
  function refreshProducts() {
    setLoading(true);
    setError("");
    setMessage("");
    void loadProducts();
  }

  // Create product.
  async function createProduct(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await request("/api/products", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
        }),
      });

      setTitle("");
      setDescription("");
      setMessage("Product created successfully.");

      await loadProducts();
    } catch (err) {
      const code =
        err instanceof Error ? err.message : "INTERNAL_ERROR";

      setError(
        code === "API_URL_MISSING"
          ? "The product API URL is not configured."
          : errorMessage(code)
      );
    } finally {
      setSaving(false);
    }
  }

  // Enter editing mode.
  function startEditing(product: Product) {
    setEditingId(product.id);
    setEditTitle(product.title);
    setEditDescription(product.description);
    setError("");
    setMessage("");
  }

  // Save product changes.
  async function saveEdit(id: string) {
    if (!editTitle.trim()) {
      setError("Product title is required.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await request(`/api/products/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: editTitle.trim(),
          description: editDescription.trim(),
        }),
      });

      setEditingId(null);
      setMessage("Product updated successfully.");

      await loadProducts();
    } catch (err) {
      const code =
        err instanceof Error ? err.message : "INTERNAL_ERROR";

      setError(errorMessage(code));

      if (code === "PRODUCT_CHANGED") {
        await loadProducts();
      }
    } finally {
      setSaving(false);
    }
  }

  // Publish or unpublish product.
  async function changeStatus(product: Product) {
    setSaving(true);
    setError("");
    setMessage("");

    const action =
      product.status === "published" ? "unpublish" : "publish";

    try {
      await request(
        `/api/products/${encodeURIComponent(product.id)}/${action}`,
        { method: "PATCH" }
      );

      setMessage(
        action === "publish"
          ? "Product published successfully."
          : "Product moved back to drafts."
      );

      await loadProducts();
    } catch (err) {
      const code =
        err instanceof Error ? err.message : "INTERNAL_ERROR";

      setError(errorMessage(code));

      if (code === "PRODUCT_CHANGED") {
        await loadProducts();
      }
    } finally {
      setSaving(false);
    }
  }

  // Delete product.
  async function deleteProduct(product: Product) {
    const confirmed = window.confirm(
      `Delete "${product.title}" permanently?`
    );

    if (!confirmed) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await request(
        `/api/products/${encodeURIComponent(product.id)}`,
        { method: "DELETE" }
      );

      setMessage("Product deleted successfully.");
      setEditingId(null);

      await loadProducts();
    } catch (err) {
      const code =
        err instanceof Error ? err.message : "INTERNAL_ERROR";

      setError(errorMessage(code));

      if (code === "PRODUCT_CHANGED") {
        await loadProducts();
      }
    } finally {
      setSaving(false);
    }
  }

  const publishedCount = products.filter(
    (product) => product.status === "published"
  ).length;

  const draftCount = products.length - publishedCount;

  return (
    <section className="mt-12 space-y-8">

      {/* Product statistics */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#E7E5DD] bg-white p-6">
          <p className="text-sm font-semibold text-[#718096]">
            Total products
          </p>
          <p className="mt-2 text-3xl font-black text-[#101B32]">
            {products.length}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E7E5DD] bg-white p-6">
          <p className="text-sm font-semibold text-[#718096]">
            Published
          </p>
          <p className="mt-2 text-3xl font-black text-[#78951F]">
            {publishedCount}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E7E5DD] bg-white p-6">
          <p className="text-sm font-semibold text-[#718096]">
            Drafts
          </p>
          <p className="mt-2 text-3xl font-black text-[#101B32]">
            {draftCount}
          </p>
        </div>
      </div>

      {/* Create product */}
      <div className="rounded-2xl border border-[#E7E5DD] bg-white p-6 sm:p-8">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#78951F]">
            Product management
          </p>

          <h2 className="mt-2 text-2xl font-black text-[#101B32]">
            Create a product
          </h2>

          <p className="mt-2 text-sm text-[#718096]">
            Start with a title and description. Your new product will
            automatically be saved as a draft.
          </p>
        </div>

        <form onSubmit={createProduct} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="product-title"
              className="mb-2 block text-sm font-semibold text-[#101B32]"
            >
              Product title
            </label>

            <input
              id="product-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={150}
              required
              placeholder="Enter your product title"
              className="w-full rounded-xl border border-[#D9DED2] px-4 py-3 outline-none focus:border-[#86A92B]"
            />

            <p className="mt-1 text-right text-xs text-[#718096]">
              {title.length}/150
            </p>
          </div>

          <div>
            <label
              htmlFor="product-description"
              className="mb-2 block text-sm font-semibold text-[#101B32]"
            >
              Description
            </label>

            <textarea
              id="product-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={2000}
              rows={4}
              placeholder="Describe your product"
              className="w-full rounded-xl border border-[#D9DED2] px-4 py-3 outline-none focus:border-[#86A92B]"
            />

            <p className="mt-1 text-right text-xs text-[#718096]">
              {description.length}/2000
            </p>
          </div>

          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="rounded-xl bg-[#101B32] px-6 py-3 font-bold text-white transition hover:bg-[#263858] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving..." : "Create product"}
          </button>
        </form>
      </div>

      {/* Messages */}
      {(error || message) && (
        <div
          role={error ? "alert" : "status"}
          className={`rounded-xl border p-4 text-sm ${
            error
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-green-200 bg-green-50 text-green-800"
          }`}
        >
          {error || message}
        </div>
      )}

      {/* Product list */}
      <div className="rounded-2xl border border-[#E7E5DD] bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#78951F]">
              Your workspace
            </p>

            <h2 className="mt-2 text-2xl font-black text-[#101B32]">
              Your products
            </h2>
          </div>

          <button
            type="button"
            onClick={refreshProducts}
            disabled={loading || saving}
            className="rounded-xl border border-[#D9DED2] px-4 py-2 text-sm font-bold text-[#101B32] hover:bg-[#F7F5EF] disabled:opacity-50"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="py-12 text-center text-[#718096]">
            Loading your products...
          </p>
        ) : products.length === 0 ? (
          <div className="py-12 text-center">
            <h3 className="text-lg font-bold text-[#101B32]">
              No products yet
            </h3>

            <p className="mt-2 text-sm text-[#718096]">
              Create your first product using the form above.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {products.map((product) => (
              <article
                key={product.id}
                className="rounded-xl border border-[#E7E5DD] p-5"
              >
                {editingId === product.id ? (
                  <div className="space-y-4">
                    <div>
                      <label
                        htmlFor={`edit-title-${product.id}`}
                        className="mb-2 block text-sm font-semibold text-[#101B32]"
                      >
                        Product title
                      </label>

                      <input
                        id={`edit-title-${product.id}`}
                        value={editTitle}
                        onChange={(event) =>
                          setEditTitle(event.target.value)
                        }
                        maxLength={150}
                        className="w-full rounded-lg border border-[#D9DED2] px-3 py-2"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-description-${product.id}`}
                        className="mb-2 block text-sm font-semibold text-[#101B32]"
                      >
                        Description
                      </label>

                      <textarea
                        id={`edit-description-${product.id}`}
                        value={editDescription}
                        onChange={(event) =>
                          setEditDescription(event.target.value)
                        }
                        maxLength={2000}
                        rows={3}
                        className="w-full rounded-lg border border-[#D9DED2] px-3 py-2"
                      />
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={saving || !editTitle.trim()}
                        onClick={() => void saveEdit(product.id)}
                        className="rounded-lg bg-[#101B32] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                      >
                        Save changes
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setEditingId(null)}
                        className="rounded-lg border border-[#D9DED2] px-4 py-2 text-sm font-bold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-bold text-[#101B32]">
                            {product.title}
                          </h3>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold ${
                              product.status === "published"
                                ? "bg-green-100 text-green-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {product.status}
                          </span>
                        </div>

                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#718096]">
                          {product.description ||
                            "No description added."}
                        </p>

                        <p className="mt-3 break-all text-xs text-[#8A94A6]">
                          Slug: {product.slug}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => startEditing(product)}
                        className="rounded-lg border border-[#D9DED2] px-4 py-2 text-sm font-bold text-[#101B32] hover:bg-[#F7F5EF] disabled:opacity-50"
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void changeStatus(product)}
                        className="rounded-lg bg-[#86A92B] px-4 py-2 text-sm font-bold text-white hover:bg-[#718F20] disabled:opacity-50"
                      >
                        {product.status === "published"
                          ? "Unpublish"
                          : "Publish"}
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void deleteProduct(product)}
                        className="rounded-lg border border-red-200 px-4 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
