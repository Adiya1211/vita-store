import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Тухайн витамины (бар код эсвэл brand||name||dosage) шилжүүлгийн түүх.
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sp = req.nextUrl.searchParams;
  const barcode = sp.get("barcode");
  const brand = sp.get("brand") ?? "";
  const name = sp.get("name") ?? "";
  const dosage = sp.get("dosage") ?? "";
  const groupKey = barcode ? barcode : `${brand}||${name}||${dosage}`;

  try {
    const transfers = await prisma.productTransfer.findMany({
      where: { groupKey },
      orderBy: { createdAt: "asc" },
      select: {
        id: true, fromName: true, toName: true, byName: true,
        quantity: true, note: true, createdAt: true,
      },
    });
    return NextResponse.json(transfers);
  } catch (e) {
    console.error("[products/history]", e);
    return NextResponse.json([], { status: 200 });
  }
}
