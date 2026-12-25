import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

// Нэг удаагийн migration — ProfitFormulaVersion хүснэгт үүсгэж,
// одоогийн томьёог baseline хувилбар болгон суулгана.
export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "ProfitFormulaVersion" (
        "id" TEXT NOT NULL,
        "addend" DOUBLE PRECISION NOT NULL,
        "divisor" DOUBLE PRECISION NOT NULL,
        "effectiveFrom" TIMESTAMP(3) NOT NULL,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "ProfitFormulaVersion_pkey" PRIMARY KEY ("id")
      );
    `);
    await prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "ProfitFormulaVersion_effectiveFrom_idx"
      ON "ProfitFormulaVersion" ("effectiveFrom");
    `);

    // Baseline хувилбар: хоосон бол одоогийн тохиргооноос суулгана.
    const existing = await prisma.profitFormulaVersion.count();
    let seeded = false;
    if (existing === 0) {
      const s = await getSettings();
      // effectiveFrom = ашиг эхлэх огноо (Монгол шөнө дунд) → бүх ашигтай борлуулалтыг хамарна
      const effectiveFrom = new Date(`${s.sellerProfitFrom}T00:00:00+08:00`);
      await prisma.profitFormulaVersion.create({
        data: { addend: s.profitAddend, divisor: s.profitDivisor, effectiveFrom },
      });
      seeded = true;
    }

    return NextResponse.json({
      ok: true,
      message: "ProfitFormulaVersion хүснэгт бэлэн",
      seeded,
      total: await prisma.profitFormulaVersion.count(),
    });
  } catch (err) {
    console.error("[migrate-profit-versions]", err);
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 });
  }
}
