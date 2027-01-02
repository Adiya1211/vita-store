import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Нэг удаагийн migration — гүйцэтгэлд зориулж индексүүд нэмнэ.
// Build дээр prisma migrate deploy ажилладаггүй тул гараар нэмнэ.
// CREATE INDEX IF NOT EXISTS — дахин ажиллуулахад аюулгүй.
const INDEXES = [
  `CREATE INDEX IF NOT EXISTS "Sale_soldById_idx" ON "Sale" ("soldById");`,
  `CREATE INDEX IF NOT EXISTS "Sale_soldAt_idx" ON "Sale" ("soldAt");`,
  `CREATE INDEX IF NOT EXISTS "Sale_productId_idx" ON "Sale" ("productId");`,
  `CREATE INDEX IF NOT EXISTS "ActivityLog_createdAt_idx" ON "ActivityLog" ("createdAt");`,
  `CREATE INDEX IF NOT EXISTS "Notification_userId_isRead_idx" ON "Notification" ("userId", "isRead");`,
  `CREATE INDEX IF NOT EXISTS "Payment_fromUserId_idx" ON "Payment" ("fromUserId");`,
  `CREATE INDEX IF NOT EXISTS "Payment_status_idx" ON "Payment" ("status");`,
  `CREATE INDEX IF NOT EXISTS "Product_status_idx" ON "Product" ("status");`,
  `CREATE INDEX IF NOT EXISTS "Product_assignedUserId_idx" ON "Product" ("assignedUserId");`,
  `CREATE INDEX IF NOT EXISTS "Product_shipmentId_idx" ON "Product" ("shipmentId");`,
];

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const done: string[] = [];
  try {
    for (const sql of INDEXES) {
      await prisma.$executeRawUnsafe(sql);
      done.push(sql.match(/"([A-Za-z_]+_idx)"/)?.[1] ?? sql);
    }
    return NextResponse.json({ ok: true, created: done });
  } catch (err) {
    console.error("[migrate-indexes]", err);
    return NextResponse.json({ ok: false, created: done, error: String(err) }, { status: 500 });
  }
}
