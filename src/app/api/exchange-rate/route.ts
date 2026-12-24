import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recalculateUnsoldSellingPrices } from "@/lib/settings";

// Зарах үнийн томьёоны анхдагч утгууд: (хямдарсан үнэ × multiplier + addend) × ханш
export const DEFAULT_MULTIPLIER = 2;
export const DEFAULT_ADDEND = 15;

export async function GET() {
  // Томьёоны тохиргоог татах (тохируулаагүй бол анхдагч)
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

  try {
    const setting = await prisma.setting.findUnique({ where: { key: "exchange_rate" } });
    if (setting) {
      return NextResponse.json({
        rate: Number(setting.value),
        date: setting.updatedAt.toISOString().split("T")[0],
        source: "manual",
        multiplier,
        addend,
      });
    }
  } catch { /* Setting хүснэгт байхгүй */ }

  // Тохируулаагүй бол 0 буцаана
  return NextResponse.json({ rate: 0, date: null, source: "none", multiplier, addend });
}

async function ensureSettingTable() {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "Setting" (
      "key" TEXT NOT NULL,
      "value" TEXT NOT NULL,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT NOW(),
      CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
    );
  `);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { rate } = await req.json();
  const rateNum = Number(rate);
  if (!rateNum || rateNum <= 0) {
    return NextResponse.json({ error: "Буруу утга" }, { status: 400 });
  }

  try {
    await prisma.setting.upsert({
      where: { key: "exchange_rate" },
      update: { value: String(rateNum) },
      create: { key: "exchange_rate", value: String(rateNum) },
    });
  } catch {
    // Хүснэгт байхгүй бол автоматаар үүсгэж дахин оролдоно
    await ensureSettingTable();
    await prisma.setting.upsert({
      where: { key: "exchange_rate" },
      update: { value: String(rateNum) },
      create: { key: "exchange_rate", value: String(rateNum) },
    });
  }

  // Ханш өөрчлөгдсөн тул зарагдаагүй бүх барааны зарах үнийг автоматаар шинэчилнэ
  let recalculated = 0;
  try {
    recalculated = await recalculateUnsoldSellingPrices();
  } catch (err) {
    console.error("[exchange-rate] recalc error:", err);
  }

  return NextResponse.json({ ok: true, rate: rateNum, recalculated });
}

export async function DELETE() {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.setting.deleteMany({ where: { key: "exchange_rate" } });
  return NextResponse.json({ ok: true });
}
