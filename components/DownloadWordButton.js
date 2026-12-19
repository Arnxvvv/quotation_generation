"use client";

import { useState } from "react";

export default function DownloadWordButton({ refNumber, customerName, items }) {
  const [downloading, setDownloading] = useState(false);

  async function handleDownload() {
    setDownloading(true);
    try {
      const payloadItems = items.map((it) => {
        const hasBrand =
          it.brandSnapshot &&
          !it.productNameSnapshot
            .toLowerCase()
            .includes(it.brandSnapshot.toLowerCase());
        return {
          productId: it.productId || null,
          name: hasBrand
            ? `${it.brandSnapshot} ${it.productNameSnapshot}`
            : it.productNameSnapshot,
          description: "",
          qty: Number(it.quantity),
          priceWithGst: Number(it.unitPrice),
        };
      });

      const res = await fetch("/api/generate-quotation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: payloadItems,
          companyName: customerName || "",
          saveToHistory: false,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to generate Word file.");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Quotation_${refNumber}.docx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert(e.message || "Failed to generate Word file.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <button
      onClick={handleDownload}
      disabled={downloading || items.length === 0}
      className="no-print btn-primary"
    >
      {downloading ? "Generating…" : "Download Word"}
    </button>
  );
}
