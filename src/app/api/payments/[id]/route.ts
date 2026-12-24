import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSellerBalances } from "@/lib/payments";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const { action, rejectionNote, profit } = await req.json(); // action: "approve" | "reject"

  const payment = await prisma.payment.findUnique({
    where: { id },
    include: { fromUser: { select: { id: true, name: true } } },
  });
  if (!payment) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Админ зөвшөөрөх үед ашгийг (Y) засаж болно + дахин шалгалт
  let newProfit = payment.profit;
  if (action === "approve" && profit !== undefined && profit !== null) {
    const Y = Math.max(0, Number(profit) || 0);
    const X = payment.amount;
    // Тухайн баримтыг тооцохгүйгээр үлдэгдлийг бодно
    const bal = await getSellerBalances(payment.fromUserId, undefined, id);
    if (Y > X) {
      return NextResponse.json({ error: "Ашиг нь шилжүүлсэн мөнгөнөөс их байна" }, { status: 400 });
    }
    if (Y > bal.availableProfit) {
      return NextResponse.json({ error: `Ашиг цугларсан ашгаас (₮${bal.availableProfit.toLocaleString()}) их байна` }, { status: 400 });
    }
    // TODO: түр хассан — X + Y <= үлдэгдэл орлого шалгалт
    // if (X + Y > bal.availableMoney) {
    //   return NextResponse.json({ error: `Шилжүүлэг + ашиг нь үлдэгдэл орлогоос (₮${bal.availableMoney.toLocaleString()}) их байна` }, { status: 400 });
    // }
    newProfit = Y;
  }

  const updated = await prisma.payment.update({
    where: { id },
    data: {
      status: action === "approve" ? "APPROVED" : "REJECTED",
      profit: action === "approve" ? newProfit : payment.profit,
      rejectionNote: action === "reject" ? (rejectionNote || null) : null,
    },
  });

  // Send notification to staff
  const notifTitle =
    action === "approve" ? "🎉 Баяр хүргэе! Шилжүүлэлт зөвшөөрөгдлөө" : "Шилжүүлэлт татгаалагдлаа";
  const notifBody =
    action === "approve"
      ? (newProfit > 0
          ? `🎊 Таны ₮${payment.amount.toLocaleString()} шилжүүлэлт зөвшөөрөгдөж, ₮${newProfit.toLocaleString()} ашиг тань олгогдлоо. Баяр хүргэе, сайн ажиллаа! 💪`
          : `✅ Таны ₮${payment.amount.toLocaleString()} шилжүүлэлт зөвшөөрөгдлөө. Баярлалаа! 🙌`)
      : `Таны ₮${payment.amount.toLocaleString()} шилжүүлэлт татгаалагдлаа${rejectionNote ? `: ${rejectionNote}` : ""}`;

  await prisma.notification.create({
    data: {
      id: crypto.randomUUID(),
      userId: payment.fromUserId,
      title: notifTitle,
      body: notifBody,
    },
  });

  return NextResponse.json(updated);
}
