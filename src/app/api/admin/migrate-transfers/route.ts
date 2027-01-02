import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Нэг удаагийн migration — ProductTransfer хүснэгт (шилжүүлгийн түүх) үүсгэнэ.
// Build дээр prisma migrate deploy ажилладаггүй тул гараар үүсгэнэ.
// CREATE ... IF NOT EXISTS — дахин ажиллуулахад аюулгүй.
const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "ProductTransfer" (
    "id" TEXT PRIMARY KEY,
    "groupKey" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "brand" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "dosage" TEXT,
    "fromUserId" TEXT,
    "fromName" TEXT,
    "toUserId" TEXT,
    "toName" TEXT,
    "quantity" INTEGER NOT NULL,
    "note" TEXT,
    "byUserId" TEXT NOT NULL,
    "byName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  );`,
  `CREATE INDEX IF NOT EXISTS "ProductTransfer_groupKey_idx" ON "ProductTransfer" ("groupKey");`,
  `CREATE INDEX IF NOT EXISTS "ProductTransfer_createdAt_idx" ON "ProductTransfer" ("createdAt");`,
];

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    for (const sql of STATEMENTS) {
      await prisma.$executeRawUnsafe(sql);
    }
    return NextResponse.json({ ok: true, message: "ProductTransfer хүснэгт бэлэн" });
  } catch (err) {
    console.error("[migrate-transfers]", err);
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 });
  }
}
