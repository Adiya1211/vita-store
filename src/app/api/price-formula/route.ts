import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DEFAULT_MULTIPLIER, DEFAULT_ADDEND } from "../exchange-rate/route";
import { recalculateUnsoldSellingPrices } from "@/lib/settings";

// Зарах үнийн томьёоны тохиргоо: (хямдарсан үнэ × multiplier + addend) × ханш
// GET  → одоогийн multiplier, addend
// POST → admin томьёог шинэчилнэ
export async function GET() {
  let multiplier = DEFAULT_MULTIPLIER;
  let addend = DEFAULT_ADDEND;
  try {
    const [mult, add] = await Promise.all([
      prisma.setting.findUnique({ where: { key: "price_multiplier" } }),
      prisma.setting.findUnique({ where: { key: "price_addend" } }),
    ]);
    if (mult && Number(mult.value) > 0) multiplier = Number(mult.value);
    if (add && !Number.isNaN(Number(add.value))) addend = Number(add.value);
  } catch { /* Setting хүснэгт байхгүй */ }
  return NextResponse.json({ multiplier, addend });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { multiplier, addend } = await req.json();
  const m = Number(multiplier);
  const a = Number(addend);
  if (!m || m <= 0 || Number.isNaN(a)) {
    return NextResponse.json({ error: "Буруу утга" }, { status: 400 });
  }

  await prisma.$transaction([
    prisma.setting.upsert({
      where: { key: "price_multiplier" },
      update: { value: String(m) },
      create: { key: "price_multiplier", value: String(m) },
    }),
    prisma.setting.upsert({
      where: { key: "price_addend" },
      update: { value: String(a) },
      create: { key: "price_addend", value: String(a) },
    }),
  ]);

  // Зарах үнийн томьёо өөрчлөгдсөн тул зарагдаагүй бараанд автоматаар шинэчилнэ
  let recalculated = 0;
  try {
    recalculated = await recalculateUnsoldSellingPrices();
  } catch (err) {
    console.error("[price-formula] recalc error:", err);
  }

  return NextResponse.json({ ok: true, multiplier: m, addend: a, recalculated });
}
