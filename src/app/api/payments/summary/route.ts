import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSettings, computeSellerProfit, getProfitFormulaVersions } from "@/lib/settings";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [users, sales, payments, settings, versions] = await Promise.all([
    prisma.user.findMany({ where: { role: "STAFF", isActive: true }, select: { id: true, name: true } }),
    prisma.sale.findMany({
      select: {
        soldById: true, totalAmount: true, quantity: true, paymentType: true, soldAt: true,
        product: { select: { discountedPrice: true, costPrice: true } },
      },
    }),
    prisma.payment.findMany({ select: { fromUserId: true, amount: true, profit: true, paidAt: true, status: true } }),
    getSettings(),
    getProfitFormulaVersions(),
  ]);

  const summary = users.map((u) => {
    const uSales = sales.filter((s) => s.soldById === u.id);
    const collected = uSales.filter((s) => s.paymentType === "PAID").reduce((sum, s) => sum + s.totalAmount, 0);
    const earnedProfit = Math.round(uSales.reduce((sum, s) => sum + computeSellerProfit(s, settings, versions), 0));

    const uPayments = payments.filter((p) => p.fromUserId === u.id);
    const approved = uPayments.filter((p) => p.status === "APPROVED");
    // Зөвшөөрөгдсөн: мөнгө (amount) + ашиг (profit) хоёул орлогоос хасагдана
    const transferred = approved.reduce((sum, p) => sum + p.amount, 0);
    const settledProfit = approved.reduce((sum, p) => sum + (p.profit ?? 0), 0);
    const pending = uPayments.filter((p) => p.status === "PENDING").reduce((sum, p) => sum + p.amount, 0);
    const lastPayment = uPayments
      .sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime())[0];

    return {
      userId: u.id,
      name: u.name,
      collected,
      transferred,
      pending,
      // Үлдэгдэл орлого = цугларсан − (шилжүүлсэн + олгогдсон ашиг)
      outstanding: collected - transferred - settledProfit,
      earnedProfit,
      settledProfit,
      outstandingProfit: earnedProfit - settledProfit,
      lastPaymentAt: lastPayment?.paidAt ?? null,
    };
  });

  return NextResponse.json(summary);
}
