import { prisma } from "@/lib/db";
import { nextRefNumber } from "@/lib/refNumber";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const quotations = await prisma.quotation.findMany({
    orderBy: [{ quotationDate: "desc" }, { createdAt: "desc" }],
  });
  return NextResponse.json(quotations);
}

export async function POST(req) {
  const { customer, items, isWordExport = false } = await req.json();


  if (!Array.isArray(items) || items.length === 0) {
    return NextResponse.json(
      { error: "At least one component is required." },
      { status: 400 }
    );
  }

  const refNumber = await nextRefNumber(prisma, isWordExport ? "WQ" : "Q");

  let grandTotal;
  if (isWordExport) {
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

  const quotation = await prisma.quotation.create({
    data: {
      refNumber,
      customerName: customer?.name?.trim() || "",
      customerPhone: customer?.phone?.trim() || "",
      customerEmail: customer?.email?.trim() || null,
      quotationDate: new Date(customer?.date || Date.now()),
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

  return NextResponse.json(quotation, { status: 201 });
}
