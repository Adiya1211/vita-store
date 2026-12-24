import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

// Борлуулагчийн ашгийн томьёоны тохиргоо:
// (Зарагдсан − (Хямдарсан + addend) × ханш × тоо) ÷ divisor, from огнооноос хойш
export async function GET() {
  const s = await getSettings();
  return NextResponse.json({
    addend: s.profitAddend,
    divisor: s.profitDivisor,
    from: s.sellerProfitFrom,
  });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { addend, divisor, from } = await req.json();
  const a = Number(addend);
  const d = Number(divisor);
  if (Number.isNaN(a) || !d || d <= 0) {
    return NextResponse.json({ error: "Буруу утга" }, { status: 400 });
  }
  // from огноо YYYY-MM-DD хэлбэртэй байх
  const fromStr = typeof from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : null;
  if (!fromStr) {
    return NextResponse.json({ error: "Огноо буруу (YYYY-MM-DD)" }, { status: 400 });
  }

  await prisma.$transaction([
    prisma.setting.upsert({
      where: { key: "profit_addend" },
      update: { value: String(a) },
      create: { key: "profit_addend", value: String(a) },
    }),
    prisma.setting.upsert({
      where: { key: "profit_divisor" },
      update: { value: String(d) },
      create: { key: "profit_divisor", value: String(d) },
    }),
    prisma.setting.upsert({
      where: { key: "seller_profit_from" },
      update: { value: fromStr },
      create: { key: "seller_profit_from", value: fromStr },
    }),
  ]);

  return NextResponse.json({ ok: true, addend: a, divisor: d, from: fromStr });
}
