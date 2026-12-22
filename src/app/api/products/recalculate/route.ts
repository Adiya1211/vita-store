import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Гараар тохируулсан ханш + томьёоны тохиргоо татах
  let audToMnt = 0;
  let multiplier = 2;
  let addend = 15;
  try {
    const [rate, mult, add] = await Promise.all([
      prisma.setting.findUnique({ where: { key: "exchange_rate" } }),
      prisma.setting.findUnique({ where: { key: "price_multiplier" } }),
      prisma.setting.findUnique({ where: { key: "price_addend" } }),
    ]);
    if (rate) audToMnt = Number(rate.value);
    if (mult && Number(mult.value) > 0) multiplier = Number(mult.value);
    if (add && !Number.isNaN(Number(add.value))) addend = Number(add.value);
  } catch { /* Setting хүснэгт байхгүй */ }

  if (!audToMnt || audToMnt <= 0) {
    return NextResponse.json({ error: "Ханш тохируулаагүй байна. Эхлээд ханш оруулна уу." }, { status: 400 });
  }

  // Зарах үнэ = round((хямдарсан үнэ ?? өртөг/2) × multiplier + addend) × ханш
  // Нэг SQL query-ээр бүх барааг шинэчилнэ (олон statement-ийн transaction timeout-оос сэргийлж).
  try {
    const updated = await prisma.$executeRaw`
      UPDATE "Product"
      SET "sellingPrice" = ROUND(
        (COALESCE("discountedPrice", "costPrice" / 2.0) * ${multiplier} + ${addend}) * ${audToMnt}
      )
    `;
    return NextResponse.json({ updated, rate: audToMnt, multiplier, addend });
  } catch (err) {
    console.error("[recalculate] error:", err);
    return NextResponse.json(
      { error: "Дахин тооцоолоход алдаа гарлаа", detail: String(err) },
      { status: 500 }
    );
  }
}
