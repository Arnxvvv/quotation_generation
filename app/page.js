"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { formatINR } from "@/lib/format";
import SearchableSelect from "@/components/SearchableSelect";
import { useInventory } from "@/context/InventoryContext";

function BuilderContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit");
  const { categories, products, loading, error: contextError } = useInventory();
  const [categoryId, setCategoryId] = useState("");
  const [productId, setProductId] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("");
  const [items, setItems] = useState([]);
  const [customer, setCustomer] = useState({
    name: "",
    phone: "",
    email: "",
    date: new Date().toISOString().slice(0, 10),
  });
  const [editingQuotation, setEditingQuotation] = useState(null);
  const [editingItemIndex, setEditingItemIndex] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (editingItemIndex === null) return;
    function onKeyDown(e) {
      if (e.key === "Escape") {
        setEditingItemIndex(null);
        setCategoryId("");
        setProductId("");
        setPrice("");
        setQty("");
        setError("");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingItemIndex]);

  useEffect(() => {
    if (!editId) {
      setEditingQuotation(null);
      setEditingItemIndex(null);
      setLoadingEdit(false);
      return;
    }

    let cancelled = false;
    setLoadingEdit(true);
    setError("");

    fetch(`/api/quotations/${editId}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Failed to load quotation.");
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        if (data.refNumber && data.refNumber.startsWith("WQ-")) {
          router.replace(`/word-quotation?edit=${data.id}`);
          return;
        }
        setEditingQuotation({ id: data.id, refNumber: data.refNumber });
        setCustomer({
          name: data.customerName || "",
          phone: data.customerPhone || "",
          email: data.customerEmail || "",
          date: new Date().toISOString().slice(0, 10),
        });
        setItems(
          (data.items || []).map((it) => ({
            productId: it.productId,
            productName: it.productNameSnapshot,
            brand: it.brandSnapshot || "",
            categoryName: it.categorySnapshot || "",
            unitPrice: Number(it.unitPrice),
            quantity: Number(it.quantity),
            lineTotal: Number(it.lineTotal),
          }))
        );
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingEdit(false);
      });

    return () => {
      cancelled = true;
    };
  }, [editId, router]);

  const categoryProducts = useMemo(
    () => products.filter((p) => String(p.categoryId) === String(categoryId)),
    [products, categoryId]
  );

  const grandTotal = useMemo(
    () => items.reduce((sum, it) => sum + it.lineTotal, 0),
    [items]
  );

  function resetItemForm() {
    setEditingItemIndex(null);
    setProductId("");
    setPrice("");
    setQty("");
  }

  function startEditItem(index, e) {
    if (!editingQuotation) return;
    if (e?.target?.closest("button")) return;
    if (editingItemIndex === index) {
      setEditingItemIndex(null);
      setCategoryId("");
      setProductId("");
      setPrice("");
      setQty("");
      setError("");
      return;
    }
    const item = items[index];
    const matchedProduct = item.productId
      ? products.find((p) => String(p.id) === String(item.productId))
      : null;
    const matchedCategory = matchedProduct
      ? categories.find((c) => c.id === matchedProduct.categoryId)
      : categories.find((c) => c.name === item.categoryName);

    setError("");
    setEditingItemIndex(index);
    setCategoryId(matchedCategory ? String(matchedCategory.id) : "");
    setProductId(matchedProduct ? String(matchedProduct.id) : "");
    setPrice(String(item.unitPrice));
    setQty(String(item.quantity));
  }

  function handleDragStart(index, e) {
    if (e?.target?.closest("button")) {
      e.preventDefault();
      return;
    }
    setDragIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  }

  function handleDragOver(index, e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  }

  function handleDrop(dropIndex, e) {
    e.preventDefault();
    if (dragIndex === null || dragIndex === dropIndex) {
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }

    const updated = [...items];
    const [moved] = updated.splice(dragIndex, 1);
    updated.splice(dropIndex, 0, moved);
    setItems(updated);

    if (editingItemIndex !== null) {
      if (editingItemIndex === dragIndex) {
        setEditingItemIndex(dropIndex);
      } else if (dragIndex < editingItemIndex && dropIndex >= editingItemIndex) {
        setEditingItemIndex(editingItemIndex - 1);
      } else if (dragIndex > editingItemIndex && dropIndex <= editingItemIndex) {
        setEditingItemIndex(editingItemIndex + 1);
      }
    }

    setDragIndex(null);
    setDragOverIndex(null);
  }

  function handleDragEnd() {
    setDragIndex(null);
    setDragOverIndex(null);
  }

  function addItem() {
    setError("");
    const product = products.find((p) => String(p.id) === String(productId));
    const unitPrice = parseFloat(price);
    const quantity = parseInt(qty || "1", 10);
    if (!product) return setError("Select a category and product.");
    if (!unitPrice || unitPrice <= 0) return setError("Enter a valid selling price.");
    if (isNaN(quantity) || quantity <= 0) return setError("Enter a valid quantity.");

    const category = categories.find((c) => c.id === product.categoryId);

    if (editingQuotation && editingItemIndex !== null) {
      const updated = [...items];
      updated[editingItemIndex] = {
        productId: product.id,
        productName: product.name,
        brand: product.brand || "",
        categoryName: category ? category.name : "",
        unitPrice,
        quantity,
        lineTotal: unitPrice * quantity,
      };
      setItems(updated);
      setCategoryId("");
      resetItemForm();
      return;
    }

    // Check for duplicate — same product and same price → bump quantity
    const existingIndex = items.findIndex(
      (it) => it.productId === product.id && it.unitPrice === unitPrice
    );

    if (existingIndex !== -1) {
      const updated = [...items];
      updated[existingIndex] = {
        ...updated[existingIndex],
        quantity: updated[existingIndex].quantity + quantity,
        lineTotal: (updated[existingIndex].quantity + quantity) * unitPrice,
      };
      setItems(updated);
    } else {
      setItems([
        ...items,
        {
          productId: product.id,
          productName: product.name,
          brand: product.brand || "",
          categoryName: category ? category.name : "",
          unitPrice,
          quantity,
          lineTotal: unitPrice * quantity,
        },
      ]);
    }

    resetItemForm();
  }

  function removeItem(index) {
    setItems(items.filter((_, i) => i !== index));
    if (editingItemIndex !== null) {
      if (index === editingItemIndex) {
        setCategoryId("");
        resetItemForm();
      } else if (index < editingItemIndex) {
        setEditingItemIndex(editingItemIndex - 1);
      }
    }
  }

  async function saveQuotation() {
    setError("");
    if (items.length === 0) return setError("Add at least one component.");
    setSaving(true);
    try {
      const isEditing = Boolean(editingQuotation);
      const res = await fetch(
        isEditing ? `/api/quotations/${editingQuotation.id}` : "/api/quotations",
        {
          method: isEditing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ customer, items }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save quotation.");
      router.push(`/quotations/${data.id}`);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold text-gray-900 dark:text-slate-100">
          {editingQuotation
            ? `Edit Quotation ${editingQuotation.refNumber}`
            : "New Quotation"}
        </h1>
        {editingQuotation && (
          <Link href="/quotations" className="action-link-blue text-sm">
            Cancel Edit
          </Link>
        )}
      </div>

      {editingQuotation && (
        <div className="card px-4 py-2.5 text-xs text-gray-600 dark:text-slate-300 border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30">
          Editing <span className="font-semibold text-gray-900 dark:text-slate-100">{editingQuotation.refNumber}</span>. Double-click any item to edit it, or drag rows to reorder. Saving overwrites this quotation and updates its date to today.
        </div>
      )}

      {loadingEdit && (
        <p className="text-sm text-gray-400 dark:text-slate-400">Loading quotation…</p>
      )}

      {/* Add component row */}
      <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <SearchableSelect
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
          value={categoryId}
          onChange={(val) => {
            setCategoryId(val);
            setProductId("");
          }}
          placeholder={loading ? "Loading…" : "Category"}
        />
        <SearchableSelect
          options={categoryProducts.map((p) => ({
            value: p.id,
            label: (p.brand ? p.brand + " " : "") + p.name,
          }))}
          value={productId}
          onChange={setProductId}
          placeholder={loading ? "Loading…" : categoryId ? "Product" : "Select category first"}
        />
        <input
          className="input"
          type="number"
          min="0"
          placeholder="Selling price (₹)"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
        <input
          className="input"
          type="number"
          min="1"
          placeholder="Qty"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
        />
        <button onClick={addItem} disabled={loading || loadingEdit} className="btn-primary">
          {editingQuotation && editingItemIndex !== null ? "Update Item" : "Add to Build"}
        </button>
      </div>

      {(error || contextError) && <p className="text-red-600 dark:text-red-400 text-sm">{error || contextError}</p>}

      {/* Items table */}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider font-semibold text-gray-500 dark:text-slate-300 border-b border-gray-200 dark:border-slate-700/80">
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Component</th>
              <th className="px-4 py-3 text-right">Unit Price</th>
              <th className="px-4 py-3 text-center">Qty</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr>
                <td colSpan="6" className="px-4 py-8 text-center text-gray-400 dark:text-slate-400 text-sm">
                  No components added yet.
                </td>
              </tr>
            )}

            {items.map((it, i) => {
              const isEditingRow = Boolean(editingQuotation) && editingItemIndex === i;
              const isDragging = dragIndex === i;
              const isDragOver = dragOverIndex === i && dragIndex !== null && dragIndex !== i;
              const dropBorderClass = isDragOver
                ? dragIndex < i
                  ? "border-b-2 border-b-indigo-500"
                  : "border-t-2 border-t-indigo-500"
                : "border-t border-gray-50 dark:border-slate-700/40";
              return (
                <tr
                  key={i}
                  draggable
                  onDragStart={(e) => handleDragStart(i, e)}
                  onDragOver={(e) => handleDragOver(i, e)}
                  onDrop={(e) => handleDrop(i, e)}
                  onDragEnd={handleDragEnd}
                  onDoubleClick={(e) => startEditItem(i, e)}
                  title={
                    editingQuotation
                      ? "Double-click to edit, drag to reorder"
                      : "Drag to reorder"
                  }
                  className={`${dropBorderClass} cursor-grab active:cursor-grabbing select-none transition-opacity ${
                    isDragging ? "opacity-40" : ""
                  } ${
                    isEditingRow
                      ? "bg-indigo-50/70 dark:bg-indigo-950/40"
                      : ""
                  }`}
                >
                  <td className="px-4 py-3 text-gray-500 dark:text-slate-400">{it.categoryName}</td>
                  <td className="px-4 py-3 font-medium text-gray-900 dark:text-slate-100">
                    {it.brand ? it.brand + " " : ""}
                    {it.productName}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-700 dark:text-slate-300">{formatINR(it.unitPrice)}</td>
                  <td className="px-4 py-3 text-center tabular-nums text-gray-700 dark:text-slate-300">{it.quantity}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium text-gray-900 dark:text-slate-100">{formatINR(it.lineTotal)}</td>
                  <td className="px-4 py-3 text-center">
                    <button onClick={() => removeItem(i)} className="action-link-red">
                      Remove
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          {items.length > 0 && (
            <span className="text-lg font-semibold tabular-nums text-gray-900 dark:text-slate-100">
              Grand Total: {formatINR(grandTotal)}
            </span>
          )}
        </div>
        <button
          onClick={saveQuotation}
          disabled={saving || loadingEdit || items.length === 0}
          className="btn-primary"
        >
          {saving
            ? editingQuotation
              ? "Updating…"
              : "Saving…"
            : editingQuotation
            ? "Update Quotation"
            : "Save Quotation"}
        </button>
      </div>

    </div>
  );
}

export default function BuilderPage() {
  return (
    <Suspense fallback={<p className="text-sm text-gray-400 dark:text-slate-400">Loading…</p>}>
      <BuilderContent />
    </Suspense>
  );
}
