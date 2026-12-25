import { prisma } from "@/lib/prisma";
import { getSettings, computeSellerProfit, getProfitFormulaVersions, type AppSettings } from "@/lib/settings";

export interface SellerBalances {
  collected: number;        // PAID борлуулалтын нийт орлого
  earnedProfit: number;     // Олдсон нийт ашиг (томьёогоор)
  settledMoney: number;     // Зөвшөөрөгдсөн (amount + profit) нийлбэр
  settledProfit: number;    // Зөвшөөрөгдсөн олгогдсон ашиг
  outstandingMoney: number; // Үлдэгдэл орлого = collected − settledMoney (approved only)
  outstandingProfit: number;// Үлдэгдэл ашиг = earnedProfit − settledProfit (approved only)
  availableMoney: number;   // Шалгалтад: collected − (approved+pending)(amount+profit)
  availableProfit: number;  // Шалгалтад: earnedProfit − (approved+pending) profit
}

// Нэг борлуулагчийн мөнгө/ашгийн тэнцэл. excludePaymentId — тухайн баримтыг тооцохгүй (approve засах үед).
export async function getSellerBalances(
  userId: string,
  settings?: AppSettings,
  excludePaymentId?: string
): Promise<SellerBalances> {
  const s = settings ?? (await getSettings());
  const [sales, payments, versions] = await Promise.all([
    prisma.sale.findMany({
      where: { soldById: userId },
      select: {
        totalAmount: true, quantity: true, paymentType: true, soldAt: true,
        product: { select: { discountedPrice: true, costPrice: true } },
      },
    }),
    prisma.payment.findMany({
      where: { fromUserId: userId, ...(excludePaymentId ? { id: { not: excludePaymentId } } : {}) },
      select: { amount: true, profit: true, status: true },
    }),
    getProfitFormulaVersions(),
  ]);

  const collected = sales
    .filter((x) => x.paymentType === "PAID")
    .reduce((a, x) => a + x.totalAmount, 0);
  const earnedProfit = sales.reduce((a, x) => a + computeSellerProfit(x, s, versions), 0);

  const approved = payments.filter((p) => p.status === "APPROVED");
  const active = payments.filter((p) => p.status === "APPROVED" || p.status === "PENDING");

  const settledMoney = approved.reduce((a, p) => a + p.amount + (p.profit ?? 0), 0);
  const settledProfit = approved.reduce((a, p) => a + (p.profit ?? 0), 0);
  const usedMoney = active.reduce((a, p) => a + p.amount + (p.profit ?? 0), 0);
  const usedProfit = active.reduce((a, p) => a + (p.profit ?? 0), 0);

  return {
    collected,
    earnedProfit: Math.round(earnedProfit),
    settledMoney,
    settledProfit: Math.round(settledProfit),
    outstandingMoney: collected - settledMoney,
    outstandingProfit: Math.round(earnedProfit - settledProfit),
    availableMoney: collected - usedMoney,
    availableProfit: Math.round(earnedProfit - usedProfit),
  };
}
