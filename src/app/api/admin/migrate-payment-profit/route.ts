import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Нэг удаагийн migration — Payment хүснэгтэд profit багана нэмнэ.
// Build дээр prisma migrate deploy ажилладаггүй тул гараар нэмнэ.
export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "profit" DOUBLE PRECISION NOT NULL DEFAULT 0;`
    );
    return NextResponse.json({ ok: true, message: "Payment.profit багана нэмэгдлээ" });
  } catch (err) {
    console.error("[migrate-payment-profit]", err);
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 });
  }
}
