import { prisma } from "@/lib/db";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function normalizeItemsKey(items) {
  return items
    .map((it) => {
      const name = String(it.name ?? it.productNameSnapshot ?? "")
        .trim()
        .toLowerCase();
      const qty = Number(it.qty ?? it.quantity ?? 0);
      const price = Number(it.priceWithGst ?? it.unitPrice ?? 0).toFixed(2);
      return `${name}|${qty}|${price}`;
    })
    .sort()
    .join(";;");
}

function toSummary(q) {
  return {
    id: q.id,
    refNumber: q.refNumber,
    customerName: q.customerName,
    quotationDate: q.quotationDate,
    grandTotal: q.grandTotal,
  };
}

export async function POST(req) {
  try {
    const { customerName = "", items = [], existingId = null } = await req.json();

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ exists: false });
    }

    // 1. If the user already saved this draft in the current session, check if it still exists
    if (existingId) {
      const existing = await prisma.quotation.findUnique({
        where: { id: Number(existingId) },
        select: {
          id: true,
          refNumber: true,
          customerName: true,
          quotationDate: true,
          grandTotal: true,
        },
      });
      if (existing && existing.refNumber.startsWith("WQ-")) {
        return NextResponse.json({ exists: true, quotation: toSummary(existing) });
      }
    }

    // 2. Exact match against saved WQ- quotations (same client name + same items)
    const targetName = String(customerName).trim().toLowerCase();
    const targetKey = normalizeItemsKey(items);

    const candidates = await prisma.quotation.findMany({
      where: { refNumber: { startsWith: "WQ-" } },
      include: { items: true },
      orderBy: { createdAt: "desc" },
    });

    for (const q of candidates) {
      const qName = String(q.customerName || "").trim().toLowerCase();
      if (qName !== targetName) continue;
      if (normalizeItemsKey(q.items) === targetKey) {
        return NextResponse.json({ exists: true, quotation: toSummary(q) });
      }
    }

    return NextResponse.json({ exists: false });
  } catch (err) {
    console.error("Duplicate quotation check error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
