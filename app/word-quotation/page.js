"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import SearchableSelect from "@/components/SearchableSelect";
import { useInventory } from "@/context/InventoryContext";

function WordQuotationContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit");
  const { categories, products, loading } = useInventory();
  const [categoryId, setCategoryId] = useState("");
  const [productId, setProductId] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [qty, setQty] = useState("");
  const [items, setItems] = useState([]);
  const [companyName, setCompanyName] = useState("");
  const [generating, setGenerating] = useState(false);
  const [savingHistory, setSavingHistory] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState(null);
  const [editingItemIndex, setEditingItemIndex] = useState(null);
  const [dragIndex, setDragIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [savedQuotation, setSavedQuotation] = useState(null);
  const [savedSignature, setSavedSignature] = useState("");
  const [duplicateModal, setDuplicateModal] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (editingItemIndex === null) return;
    function onKeyDown(e) {
      if (e.key === "Escape") {
        setEditingItemIndex(null);
        setCategoryId("");
        setProductId("");
        setDescription("");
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
        if (!data.refNumber || !data.refNumber.startsWith("WQ-")) {
          router.replace(`/?edit=${data.id}`);
          return;
        }
        const loadedItems = (data.items || []).map((it) => ({
          productId: it.productId,
          name: it.productNameSnapshot,
          brand: it.brandSnapshot || "",
          categoryName: it.categorySnapshot || "",
          description: "",
          qty: Number(it.quantity),
          priceWithGst: Number(it.unitPrice),
        }));
        const loadedCompany = data.customerName || "";
        const sig = JSON.stringify({
          companyName: loadedCompany.trim(),
          items: loadedItems.map((it) => ({
            productId: it.productId,
            name: it.name,
            categoryName: it.categoryName || "",
            brand: it.brand || "",
            qty: it.qty,
            priceWithGst: it.priceWithGst,
          })),
        });
        setEditingQuotation({ id: data.id, refNumber: data.refNumber });
        setCompanyName(loadedCompany);
        setItems(loadedItems);
        setSavedQuotation({ id: data.id, refNumber: data.refNumber });
        setSavedSignature(sig);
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

  const currentSignature = useMemo(
    () =>
      JSON.stringify({
        companyName: companyName.trim(),
        items: items.map((it) => ({
          productId: it.productId,
          name: it.name,
          categoryName: it.categoryName || "",
          brand: it.brand || "",
          qty: it.qty,
          priceWithGst: it.priceWithGst,
        })),
      }),
    [companyName, items]
  );
  const isAlreadySaved = Boolean(savedQuotation) && savedSignature === currentSignature;

  const categoryProducts = useMemo(
    () => products.filter((p) => String(p.categoryId) === String(categoryId)),
    [products, categoryId]
  );

  // GST calculations (matching the 2-decimal unit rates shown in the Word file)
  const subtotal = useMemo(
    () =>
      items.reduce((sum, it) => {
        const rateExcl = Number((it.priceWithGst / 1.18).toFixed(2));
        return sum + rateExcl * it.qty;
      }, 0),
    [items]
  );
  const cgst = subtotal * 0.09;
  const sgst = subtotal * 0.09;
  const exactTotal = subtotal * 1.18;
  const grandTotal = Math.round(exactTotal);
  const rawRoundOff = grandTotal - exactTotal;
  const roundOff = Math.abs(rawRoundOff) < 0.005 ? 0 : rawRoundOff;

  function formatINR(val) {
    return (
      "\u20b9" +
      Number(val || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  }

  function formatRoundOffINR(val) {
    if (Math.abs(val) < 0.005) return formatINR(0);
    return `${val > 0 ? "+" : "-"}${formatINR(Math.abs(val))}`;
  }

  function resetItemForm() {
    setEditingItemIndex(null);
    setProductId("");
    setDescription("");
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
      setDescription("");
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
    setDescription(item.description || "");
    setPrice(String(item.priceWithGst));
    setQty(String(item.qty));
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
    const priceVal = parseFloat(price);
    const qtyVal = parseInt(qty || "1", 10);
    if (!product) return setError("Select a category and product.");
    if (!priceVal || priceVal <= 0) return setError("Enter a valid price (with GST).");
    if (isNaN(qtyVal) || qtyVal <= 0) return setError("Enter a valid quantity.");

    const category = categories.find((c) => c.id === product.categoryId);

    if (editingQuotation && editingItemIndex !== null) {
      const updated = [...items];
      updated[editingItemIndex] = {
        productId: product.id,
        name: product.name,
        brand: product.brand || "",
        categoryName: category ? category.name : "",
        description: description.trim(),
        qty: qtyVal,
        priceWithGst: priceVal,
      };
      setItems(updated);
      setCategoryId("");
      resetItemForm();
      return;
    }

    // Check for duplicate
    const existingIndex = items.findIndex(
      (it) => it.productId === product.id && it.priceWithGst === priceVal
    );

    if (existingIndex !== -1) {
      const updated = [...items];
      updated[existingIndex].qty += qtyVal;
      setItems(updated);
    } else {
      setItems([
        ...items,
        {
          productId: product.id,
          name: product.name,
          brand: product.brand || "",
          categoryName: category ? category.name : "",
          description: description.trim(),
          qty: qtyVal,
          priceWithGst: priceVal,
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

  function buildHistoryPayload() {
    return {
      customer: { name: companyName.trim() },
      items: items.map((it) => ({
        productId: it.productId,
        productName: it.name,
        categoryName: it.categoryName || "",
        brand: it.brand || "",
        unitPrice: it.priceWithGst,
        quantity: it.qty,
      })),
      isWordExport: true,
    };
  }

  async function checkDuplicate() {
    const res = await fetch("/api/quotations/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: companyName.trim(),
        items,
        existingId: savedQuotation?.id || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Failed to check history.");
    return data;
  }

  async function saveNewToHistory() {
    const res = await fetch("/api/quotations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildHistoryPayload()),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Failed to save to history.");
    setSavedQuotation({ id: data.id, refNumber: data.refNumber });
    setSavedSignature(currentSignature);
    return data;
  }

  async function replaceInHistory(targetId) {
    const res = await fetch(`/api/quotations/${targetId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildHistoryPayload()),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Failed to replace quotation.");
    setSavedQuotation({ id: data.id, refNumber: data.refNumber });
    setSavedSignature(currentSignature);
    return data;
  }

  async function triggerDocxDownload(refNumber) {
    const res = await fetch("/api/generate-quotation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items,
        companyName: companyName.trim(),
        saveToHistory: false,
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || "Failed to generate.");
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = refNumber
      ? `Quotation_${refNumber}.docx`
      : `Quotation_${new Date().toLocaleDateString("en-IN").replace(/\//g, "-")}.docx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function saveToHistory() {
    setError("");
    if (items.length === 0) return setError("Add at least one item.");
    if (editingQuotation) {
      setSavingHistory(true);
      try {
        const updated = await replaceInHistory(editingQuotation.id);
        router.push(`/quotations/${updated.id}`);
      } catch (e) {
        setError(e.message);
        setSavingHistory(false);
      }
      return;
    }
    if (isAlreadySaved) return;
    setSavingHistory(true);
    try {
      const check = await checkDuplicate();
      if (check.exists) {
        setDuplicateModal({ mode: "save", quotation: check.quotation });
        return;
      }
      await saveNewToHistory();
    } catch (e) {
      setError(e.message);
    } finally {
      setSavingHistory(false);
    }
  }

  async function generateDocx() {
    setError("");
    if (items.length === 0) return setError("Add at least one item.");
    setGenerating(true);
    try {
      const check = await checkDuplicate();
      if (check.exists) {
        setDuplicateModal({ mode: "download", quotation: check.quotation });
        return;
      }
      const saved = await saveNewToHistory();
      await triggerDocxDownload(saved.refNumber);
    } catch (e) {
      setError(e.message);
    } finally {
      setGenerating(false);
    }
  }

  async function handleModalReplace() {
    if (!duplicateModal) return;
    const { mode, quotation } = duplicateModal;
    setDuplicateModal(null);
    setError("");
    if (mode === "download") setGenerating(true);
    else setSavingHistory(true);
    try {
      const updated = await replaceInHistory(quotation.id);
      if (mode === "download") {
        await triggerDocxDownload(updated.refNumber);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setGenerating(false);
      setSavingHistory(false);
    }
  }

  async function handleModalDownloadOnly() {
    if (!duplicateModal) return;
    const { quotation } = duplicateModal;
    setDuplicateModal(null);
    setError("");
    setGenerating(true);
    try {
      await triggerDocxDownload(quotation.refNumber);
    } catch (e) {
      setError(e.message);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-gray-900 dark:text-slate-100">
            {editingQuotation
              ? `Edit Word Quotation ${editingQuotation.refNumber}`
              : "Generate Word Quotation"}
          </h1>
          <p className="text-sm text-gray-500 dark:text-slate-300 mt-0.5">
            Build a quotation and download it as a Word document with your company letterhead.
            Prices entered are <strong>with GST (18%)</strong> — the document auto-calculates the breakup.
          </p>
        </div>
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

      {/* Company Name */}
      <div className="card p-4">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-200 mb-1.5">Company / Client Name (for the quotation &ldquo;To&rdquo; field)</label>
        <input
          className="input max-w-md"
          placeholder="e.g. Alliance Associates"
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
        />
      </div>

      {/* Add item row */}
      <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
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
          placeholder="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <input
          className="input"
          type="number"
          min="0"
          placeholder="Price with GST (₹)"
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
          {editingQuotation && editingItemIndex !== null ? "Update Item" : "Add Item"}
        </button>
      </div>

      {error && <p className="text-red-600 dark:text-red-400 text-sm">{error}</p>}

      {/* Items table */}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider font-semibold text-gray-500 dark:text-slate-300 border-b border-gray-200 dark:border-slate-700/80">
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3 text-center">Qty</th>
              <th className="px-4 py-3 text-right">Price (with GST)</th>
              <th className="px-4 py-3 text-right">Unit Price (excl)</th>
              <th className="px-4 py-3 text-right">Total (excl)</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr>
                <td colSpan="8" className="px-4 py-8 text-center text-gray-400 dark:text-slate-400 text-sm">
                  No items added yet.
                </td>
              </tr>
            )}

            {items.map((it, i) => {
              const excl = Number((it.priceWithGst / 1.18).toFixed(2));
              const lineTotal = excl * it.qty;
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
                  <td className="px-4 py-3 text-gray-400 dark:text-slate-500">{i + 1}</td>
                  <td className="px-4 py-3 font-medium text-gray-900 dark:text-slate-100">{it.name}</td>
                  <td className="px-4 py-3 text-gray-500 dark:text-slate-400">{it.description || "—"}</td>
                  <td className="px-4 py-3 text-center tabular-nums text-gray-700 dark:text-slate-300">{it.qty}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-400 dark:text-slate-500">{formatINR(it.priceWithGst)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-700 dark:text-slate-300">{formatINR(excl)}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium text-gray-900 dark:text-slate-100">{formatINR(lineTotal)}</td>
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

      {/* GST Summary & Download */}
      {items.length > 0 && (
        <div className="card p-4 flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-1 text-sm tabular-nums">
            <div className="flex justify-between gap-8">
              <span className="text-gray-500 dark:text-slate-400">Sub Total (excl. GST)</span>
              <span className="font-medium text-gray-900 dark:text-slate-100">{formatINR(subtotal)}</span>
            </div>
            <div className="flex justify-between gap-8">
              <span className="text-gray-500 dark:text-slate-400">CGST @ 9%</span>
              <span className="text-gray-700 dark:text-slate-300">{formatINR(cgst)}</span>
            </div>
            <div className="flex justify-between gap-8">
              <span className="text-gray-500 dark:text-slate-400">SGST @ 9%</span>
              <span className="text-gray-700 dark:text-slate-300">{formatINR(sgst)}</span>
            </div>
            <div className="flex justify-between gap-8">
              <span className="text-gray-500 dark:text-slate-400">Round Off</span>
              <span className="text-gray-700 dark:text-slate-300">{formatRoundOffINR(roundOff)}</span>
            </div>
            <div className="flex justify-between gap-8 pt-1 border-t border-gray-100 dark:border-slate-700">
              <span className="font-semibold text-gray-900 dark:text-slate-100">Grand Total (incl. 18% GST)</span>
              <span className="font-semibold text-base text-gray-900 dark:text-slate-100">{formatINR(grandTotal)}</span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={saveToHistory}
                disabled={savingHistory || loadingEdit || (!editingQuotation && isAlreadySaved)}
                className="btn-secondary disabled:opacity-50"
              >
                {savingHistory
                  ? editingQuotation
                    ? "Updating…"
                    : "Saving…"
                  : editingQuotation
                  ? "Update Quotation"
                  : isAlreadySaved
                  ? "Saved to History"
                  : "Save to History"}
              </button>
              <button
                onClick={generateDocx}
                disabled={generating || loadingEdit}
                className="btn-primary"
              >
                {generating ? "Generating…" : "Download Word Quotation"}
              </button>
            </div>
            {!editingQuotation && isAlreadySaved && savedQuotation && (
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Saved as <span className="font-medium text-gray-900 dark:text-slate-100">{savedQuotation.refNumber}</span>
                {" — "}
                <Link href={`/quotations/${savedQuotation.id}`} className="action-link-blue text-xs">
                  View
                </Link>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Duplicate quotation confirmation modal */}
      {duplicateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="card w-full max-w-md p-5 space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-gray-900 dark:text-slate-100">
                Quotation Already Exists
              </h2>
              <p className="text-sm text-gray-600 dark:text-slate-300">
                This quotation already exists in history as{" "}
                <span className="font-semibold text-gray-900 dark:text-slate-100">
                  {duplicateModal.quotation.refNumber}
                </span>
                . Do you want to replace it?
              </p>
            </div>

            <div className="rounded-lg border border-gray-100 dark:border-slate-700/80 bg-gray-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-xs space-y-1 text-gray-600 dark:text-slate-300">
              {duplicateModal.quotation.customerName && (
                <div className="flex justify-between gap-4">
                  <span>Client</span>
                  <span className="font-medium text-gray-900 dark:text-slate-100">
                    {duplicateModal.quotation.customerName}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span>Date</span>
                <span className="font-medium text-gray-900 dark:text-slate-100">
                  {new Date(duplicateModal.quotation.quotationDate).toLocaleDateString("en-IN")}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span>Grand Total</span>
                <span className="font-semibold tabular-nums text-gray-900 dark:text-slate-100">
                  {formatINR(duplicateModal.quotation.grandTotal)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                onClick={() => setDuplicateModal(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              {duplicateModal.mode === "download" && (
                <button
                  onClick={handleModalDownloadOnly}
                  className="btn-secondary"
                >
                  Download Only
                </button>
              )}
              <button
                onClick={handleModalReplace}
                className="btn-primary"
              >
                {duplicateModal.mode === "download" ? "Replace & Download" : "Replace"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WordQuotationPage() {
  return (
    <Suspense fallback={<p className="text-sm text-gray-400 dark:text-slate-400">Loading…</p>}>
      <WordQuotationContent />
    </Suspense>
  );
}

