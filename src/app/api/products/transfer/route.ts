import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { productId, productIds, toUserId, quantity, note } = await req.json();

    // Бүлэглэсэн бараа — олон бичлэгийн id ирж болно. Нэг id ирвэл нэг элементтэй массив.
    const ids: string[] = Array.isArray(productIds) && productIds.length
      ? productIds
      : productId ? [productId] : [];

    if (!ids.length || !quantity || quantity < 1) {
      return NextResponse.json({ error: "Мэдээлэл дутуу байна" }, { status: 400 });
    }

    const products = await prisma.product.findMany({ where: { id: { in: ids } } });
    if (!products.length) {
      return NextResponse.json({ error: "Бүтээгдэхүүн олдсонгүй" }, { status: 404 });
    }

    const totalAvailable = products.reduce((sum, p) => sum + p.quantity, 0);
    if (quantity > totalAvailable) {
      return NextResponse.json({ error: "Шилжүүлэх тоо нийт тооноос их байна" }, { status: 400 });
    }

    const assignedUserId = toUserId && toUserId !== "none" ? toUserId : null;
    const transferNote = note?.trim() || null;

    // Шилжүүлгийн түүхэнд зориулж: хэнээс (одоогийн эзэмшигч) хэн рүү, нэрсийн хамт
    const fromUserId = products[0].assignedUserId ?? null;
    const nameIds = [fromUserId, assignedUserId].filter((x): x is string => !!x);
    const usersMap = new Map<string, string>(
      nameIds.length
        ? (await prisma.user.findMany({ where: { id: { in: nameIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name])
        : []
    );
    const ref = products[0];
    const groupKey = ref.barcode ? ref.barcode : `${ref.brand}||${ref.name}||${ref.dosage ?? ""}`;

    // Бага үлдэгдэлтэй мөрийг эхэлж бүтнээр нь шилжүүлж, хуваахыг багасгана
    const sorted = [...products].sort((a, b) => a.quantity - b.quantity);

    const ops: Prisma.PrismaPromise<unknown>[] = [];
    let remaining = quantity;

    for (const p of sorted) {
      if (remaining <= 0) break;
      const extra = {
        ...(typeof p.extraData === "object" && p.extraData !== null ? p.extraData : {}),
        transferNote,
      };

      if (remaining >= p.quantity) {
        // Мөрийг бүтнээр нь борлуулагч руу шилжүүлнэ
        ops.push(
          prisma.product.update({
            where: { id: p.id },
            data: { assignedUserId, status: "PENDING", extraData: extra },
          })
        );
        remaining -= p.quantity;
      } else {
        // Хэсэгчилсэн: эх мөрийг багасгаж, шилжүүлэх хэсгийг шинэ мөр болгож үүсгэнэ
        const keep = p.quantity - remaining;
        ops.push(
          prisma.product.update({
            where: { id: p.id },
            data: { quantity: keep, totalPrice: p.costPrice * keep },
          })
        );
        ops.push(
          prisma.product.create({
            data: {
              store: p.store,
              brand: p.brand,
              name: p.name,
              dosage: p.dosage,
              quantity: remaining,
              costPrice: p.costPrice,
              discountedPrice: p.discountedPrice,
              totalPrice: p.costPrice * remaining,
              sellingPrice: p.sellingPrice,
              barcode: p.barcode,
              imageUrl: p.imageUrl,
              colesUrl: p.colesUrl,
              registeredAt: p.registeredAt,
              assignedUserId,
              status: "PENDING",
              extraData: { ...extra, transferredFrom: p.id },
            },
          })
        );
        remaining = 0;
      }
    }

    await prisma.$transaction(ops);

    // Шилжүүлгийн түүх — ТУСДАА, блоклохгүй. Хүснэгт байхгүй/алдаа гарсан ч
    // шилжүүлэг амжилттай хэвээр (түүх бол хоёрдогч).
    try {
      await prisma.productTransfer.create({
        data: {
          id: crypto.randomUUID(),
          groupKey,
          productId: ref.id,
          brand: ref.brand,
          name: ref.name,
          dosage: ref.dosage,
          fromUserId,
          fromName: fromUserId ? usersMap.get(fromUserId) ?? null : null,
          toUserId: assignedUserId,
          toName: assignedUserId ? usersMap.get(assignedUserId) ?? null : null,
          quantity,
          note: transferNote,
          byUserId: session.user.id,
          byName: session.user.name ?? "",
        },
      });
    } catch (e) {
      console.error("[transfer] түүх бичиж чадсангүй (хүснэгт байхгүй?):", e);
    }

    return NextResponse.json({ ok: true, transferred: quantity });
  } catch (err) {
    console.error("[transfer] error:", err);
    return NextResponse.json({ error: "Серверийн алдаа гарлаа" }, { status: 500 });
  }
}
