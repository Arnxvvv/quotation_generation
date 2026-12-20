import { prisma } from "@/lib/db";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req, { params }) {
  try {
    const { id } = await params;
    const quotationId = Number(id);
    if (!Number.isInteger(quotationId) || quotationId <= 0) {
      return NextResponse.json({ error: "Invalid quotation ID." }, { status: 400 });
    }

    const quotation = await prisma.quotation.findUnique({
      where: { id: quotationId },
      include: { items: { orderBy: { id: "asc" } } },
    });

    if (!quotation) {
      return NextResponse.json({ error: "Quotation not found." }, { status: 404 });
    }

    return NextResponse.json(quotation);
  } catch (err) {
    console.error("Quotation fetch error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PUT(req, { params }) {
  try {
    const { id } = await params;
    const quotationId = Number(id);
    if (!Number.isInteger(quotationId) || quotationId <= 0) {
      return NextResponse.json({ error: "Invalid quotation ID." }, { status: 400 });
    }

    const { customer, items } = await req.json();

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "At least one item is required." },
        { status: 400 }
      );
    }

    const existing = await prisma.quotation.findUnique({
      where: { id: quotationId },
      select: { id: true, refNumber: true },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Quotation not found." },
        { status: 404 }
      );
    }

    const isWordQuotation = existing.refNumber.startsWith("WQ-");

    let grandTotal;
    if (isWordQuotation) {
      const subtotal = items.reduce((sum, it) => {
        const rateExcl = Number((Number(it.unitPrice) / 1.18).toFixed(2));
        return sum + rateExcl * Number(it.quantity);
      }, 0);
      grandTotal = Math.round(subtotal * 1.18);
    } else {
      grandTotal = items.reduce(
        (sum, it) => sum + Number(it.unitPrice) * Number(it.quantity),
        0
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.quotationItem.deleteMany({ where: { quotationId } });
      return tx.quotation.update({
        where: { id: quotationId },
        data: {
          customerName: customer?.name?.trim() || "",
          customerPhone: isWordQuotation ? "" : customer?.phone?.trim() || "",
          customerEmail: isWordQuotation ? null : customer?.email?.trim() || null,
          quotationDate: new Date(),
          grandTotal,
          items: {
            create: items.map((it) => ({
              productId: it.productId ? Number(it.productId) : null,
              productNameSnapshot: it.productName,
              categorySnapshot: it.categoryName || "",
              brandSnapshot: it.brand || null,
              unitPrice: Number(it.unitPrice),
              quantity: Number(it.quantity),
              lineTotal: Number(it.unitPrice) * Number(it.quantity),
            })),
          },
        },
      });
    });

    return NextResponse.json(updated, { status: 200 });
  } catch (err) {
    console.error("Quotation update error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req, { params }) {
  const { id } = await params;
  await prisma.quotation.delete({ where: { id: Number(id) } });
  return NextResponse.json({ ok: true });
}
