export async function nextRefNumber(prisma, prefix = "Q") {
  const year = new Date().getFullYear();
  const fullPrefix = `${prefix}-${year}-`;

  const existing = await prisma.quotation.findMany({
    where: { refNumber: { startsWith: fullPrefix } },
    select: { refNumber: true },
  });

  let maxNum = 0;
  for (const row of existing) {
    const num = parseInt(row.refNumber.slice(fullPrefix.length), 10);
    if (!Number.isNaN(num) && num > maxNum) {
      maxNum = num;
    }
  }

  return `${fullPrefix}${String(maxNum + 1).padStart(4, "0")}`;
}
