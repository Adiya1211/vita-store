import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Түр зориулалтын endpoint — тодорхой өдөр бүртгэгдсэн, тодорхой ажилтны
// бараануудыг нэртэй ачаанд (Shipment) холбоно.
// preview: true  → зөвхөн тохирох бараануудыг харуулна (бичихгүй)
// confirm: true   → бодит өөрчлөлт хийж, shipmentId-г онооно
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const dateStr: string = body.date || "2026-11-22";
  const userName: string = body.userName || "Янжмаа";
  const shipmentName: string = body.shipmentName || "MOZ-2026/11/24";
  const sentAtStr: string = body.sentAt || "2026-11-24";
  const confirm: boolean = body.confirm === true;

  // Монгол цаг UTC+8-аар тухайн хоногийн муж
  const start = new Date(`${dateStr}T00:00:00+08:00`);
  const end = new Date(`${dateStr}T23:59:59.999+08:00`);

  const targetUser = await prisma.user.findFirst({ where: { name: userName } });
  if (!targetUser) {
    return NextResponse.json({ error: `Хэрэглэгч "${userName}" олдсонгүй` }, { status: 404 });
  }

  // Тохирох бараанууд
  const matched = await prisma.product.findMany({
    where: {
      registeredAt: { gte: start, lte: end },
      assignedUserId: targetUser.id,
    },
    select: {
      id: true, brand: true, name: true, quantity: true,
      status: true, barcode: true, shipmentId: true,
    },
    orderBy: { registeredAt: "asc" },
  });

  const totalQuantity = matched.reduce((s, p) => s + p.quantity, 0);

  // Урьдчилан харах — бичихгүй
  if (!confirm) {
    return NextResponse.json({
      preview: true,
      message: `Тохирох ${matched.length} бичлэг, нийт ${totalQuantity}ш. Бичихийн тулд confirm: true дамжуулна уу.`,
      shipmentName,
      sentAt: sentAtStr,
      userName,
      date: dateStr,
      matchedRecords: matched.length,
      totalQuantity,
      products: matched.map((p) => ({
        brand: p.brand, name: p.name, quantity: p.quantity,
        status: p.status, barcode: p.barcode,
        alreadyHasShipment: p.shipmentId !== null,
      })),
    });
  }

  // Ачаа үүсгэх эсвэл байгаа нэгийг олох
  let shipment = await prisma.shipment.findFirst({ where: { name: shipmentName } });
  if (!shipment) {
    shipment = await prisma.shipment.create({
      data: { name: shipmentName, sentAt: new Date(`${sentAtStr}T00:00:00+08:00`) },
    });
  }

  const ids = matched.map((p) => p.id);
  const updated = await prisma.product.updateMany({
    where: { id: { in: ids } },
    data: { shipmentId: shipment.id },
  });

  return NextResponse.json({
    ok: true,
    message: `${updated.count} бараа "${shipmentName}" ачаанд холбогдлоо (нийт ${totalQuantity}ш).`,
    shipmentId: shipment.id,
    shipmentName,
    updatedCount: updated.count,
    totalQuantity,
  });
}
