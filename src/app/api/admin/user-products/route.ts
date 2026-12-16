import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Түр зориулалтын диагностик — хэрэглэгч тус бүрийн барааны тоо, ширхэгийг харах.
// Шаардвал нэг хэрэглэгчийн бүх бичлэгийг дэлгэрэнгүй буцаана.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const detailFor: string | undefined = body.userName; // нэрээр дэлгэрэнгүй

  const users = await prisma.user.findMany({ select: { id: true, name: true } });
  const products = await prisma.product.findMany({
    select: {
      id: true,
      brand: true,
      name: true,
      quantity: true,
      status: true,
      barcode: true,
      assignedUserId: true,
      registeredAt: true,
    },
  });

  // Хэрэглэгч тус бүрийн нийлбэр
  const summary = users.map((u) => {
    const owned = products.filter((p) => p.assignedUserId === u.id);
    return {
      name: u.name,
      records: owned.length,
      quantity: owned.reduce((s, p) => s + p.quantity, 0),
    };
  });

  // Хуваарилаагүй
  const unassigned = products.filter((p) => !p.assignedUserId);
  summary.push({
    name: "— (хуваарилаагүй)",
    records: unassigned.length,
    quantity: unassigned.reduce((s, p) => s + p.quantity, 0),
  });

  const result: {
    totalRecords: number;
    totalQuantity: number;
    summary: typeof summary;
    detail?: unknown;
  } = {
    totalRecords: products.length,
    totalQuantity: products.reduce((s, p) => s + p.quantity, 0),
    summary,
  };

  if (detailFor) {
    const targetUser = users.find((u) => u.name === detailFor);
    const detailRecords = products.filter((p) =>
      targetUser ? p.assignedUserId === targetUser.id : false
    );
    result.detail = {
      userName: detailFor,
      records: detailRecords.map((p) => ({
        brand: p.brand,
        name: p.name,
        quantity: p.quantity,
        status: p.status,
        barcode: p.barcode,
        registeredAt: p.registeredAt,
      })),
    };
  }

  return NextResponse.json(result);
}
