import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// Түр диагностик — тодорхой борлуулагчийн борлуулалт бүр дээр
// борлуулагчийн ашиг яагаад бодогдсон/бодогдоогүйг харуулна.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const userName: string | undefined = body.userName;
  const email: string | undefined = body.email;

  // Ханш, cutoff татах
  let audToMnt = 0;
  let sellerProfitFrom = "2026-11-24";
  const [rateSetting, fromSetting] = await Promise.all([
    prisma.setting.findUnique({ where: { key: "exchange_rate" } }),
    prisma.setting.findUnique({ where: { key: "seller_profit_from" } }),
  ]);
  if (rateSetting) audToMnt = Number(rateSetting.value);
  if (fromSetting?.value) sellerProfitFrom = fromSetting.value;
  const cutoff = new Date(`${sellerProfitFrom}T00:00:00+08:00`);

  const user = await prisma.user.findFirst({
    where: email ? { email } : { name: userName },
  });
  if (!user) {
    return NextResponse.json({ error: `Борлуулагч олдсонгүй (${email || userName})` }, { status: 404 });
  }

  const sales = await prisma.sale.findMany({
    where: { soldById: user.id },
    select: {
      quantity: true,
      totalAmount: true,
      paymentType: true,
      soldAt: true,
      product: {
        select: {
          brand: true, name: true, barcode: true,
          discountedPrice: true, costPrice: true,
          shipment: { select: { name: true, sentAt: true } },
        },
      },
    },
    orderBy: { soldAt: "desc" },
  });

  let totalProfit = 0;
  const rows = sales.map((s) => {
    const reasons: string[] = [];
    if (audToMnt <= 0) reasons.push("Ханш тохируулаагүй");
    if (s.paymentType !== "PAID") reasons.push(`Төлбөр ${s.paymentType} (PAID биш)`);
    const shipAt = s.product?.shipment?.sentAt;
    if (!shipAt) reasons.push("Бараа ачаагүй (shipment алга)");
    else if (new Date(shipAt) < cutoff) reasons.push(`Ачаа cutoff-с өмнө (${s.product?.shipment?.name})`);

    const costAUD = s.product?.discountedPrice ?? s.product?.costPrice ?? 0;
    const profit = reasons.length === 0 ? (s.totalAmount - costAUD * audToMnt * s.quantity) / 2 : 0;
    totalProfit += profit;

    return {
      product: `${s.product?.brand} ${s.product?.name}`,
      barcode: s.product?.barcode,
      quantity: s.quantity,
      totalAmount: s.totalAmount,
      paymentType: s.paymentType,
      shipment: s.product?.shipment?.name ?? "— (ачаагүй)",
      shipmentSentAt: shipAt ?? null,
      counted: reasons.length === 0,
      profit: Math.round(profit),
      skipReasons: reasons,
    };
  });

  return NextResponse.json({
    userName: user.name,
    email: user.email,
    exchangeRate: audToMnt,
    cutoffDate: sellerProfitFrom,
    totalSales: sales.length,
    totalSellerProfit: Math.round(totalProfit),
    sales: rows,
  });
}
