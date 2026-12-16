import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Түр зориулалтын endpoint — тодорхой өдөр бүртгэгдсэн барааны тоог гаргах.
// Монголын цагийн бүс (UTC+8)-ээр тухайн хоногийг тооцно.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const dateStr: string = body.date || "2026-11-22"; // YYYY-MM-DD

  // Монгол цаг UTC+8 → тухайн хоногийн эхлэл/төгсгөлийг UTC руу хөрвүүлнэ
  const start = new Date(`${dateStr}T00:00:00+08:00`);
  const end = new Date(`${dateStr}T23:59:59.999+08:00`);

  const products = await prisma.product.findMany({
    where: { registeredAt: { gte: start, lte: end } },
    include: { assignedTo: { select: { name: true } } },
    orderBy: { registeredAt: "asc" },
  });

  const totalRecords = products.length;
  const totalQuantity = products.reduce((s, p) => s + p.quantity, 0);

  // Ажилтан тус бүрээр задаргаа
  const byStaff: Record<string, { records: number; quantity: number }> = {};
  for (const p of products) {
    const name = p.assignedTo?.name ?? "— (хуваарилаагүй)";
    if (!byStaff[name]) byStaff[name] = { records: 0, quantity: 0 };
    byStaff[name].records += 1;
    byStaff[name].quantity += p.quantity;
  }

  return NextResponse.json({
    date: dateStr,
    totalRecords,
    totalQuantity,
    byStaff,
    products: products.map((p) => ({
      brand: p.brand,
      name: p.name,
      quantity: p.quantity,
      status: p.status,
      assignedTo: p.assignedTo?.name ?? "—",
      registeredAt: p.registeredAt,
    })),
  });
}
