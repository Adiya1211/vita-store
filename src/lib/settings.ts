import { prisma } from "@/lib/prisma";
import { SETTING_DEFAULTS, type AppSettings, type ProfitFormula } from "@/lib/profit";

// Цэвэр логикийг profit.ts-ээс re-export (хуучин import-ууд хэвээр ажиллана)
export { SETTING_DEFAULTS, pickProfitFormula, computeSellerProfit } from "@/lib/profit";
export type { AppSettings, ProfitFormula } from "@/lib/profit";

// Бүх тохиргоог нэг дор уншина (аль нэг нь байхгүй бол анхдагчаар)
export async function getSettings(): Promise<AppSettings> {
  const s = { ...SETTING_DEFAULTS };
  try {
    const rows = await prisma.setting.findMany({
      where: {
        key: {
          in: [
            "exchange_rate", "price_multiplier", "price_addend",
            "profit_addend", "profit_divisor", "seller_profit_from",
          ],
        },
      },
    });
    const map = new Map(rows.map((r) => [r.key, r.value]));

    const num = (key: string, cur: number, mustPositive = false): number => {
      const v = map.get(key);
      if (v === undefined) return cur;
      const n = Number(v);
      if (Number.isNaN(n)) return cur;
      if (mustPositive && n <= 0) return cur;
      return n;
    };

    s.exchangeRate = num("exchange_rate", s.exchangeRate);
    s.priceMultiplier = num("price_multiplier", s.priceMultiplier, true);
    s.priceAddend = num("price_addend", s.priceAddend);
    s.profitAddend = num("profit_addend", s.profitAddend);
    s.profitDivisor = num("profit_divisor", s.profitDivisor, true);
    const from = map.get("seller_profit_from");
    if (from) s.sellerProfitFrom = from;
  } catch { /* Setting хүснэгт байхгүй бол анхдагч */ }
  return s;
}

// Зарагдаагүй (quantity > 0) бүх барааны зарах үнийг одоогийн ханш/томьёогоор дахин бодно.
// Зарагдсан (quantity = 0) бараанд хүрэхгүй. Буцаах: шинэчилсэн мөрийн тоо.
export async function recalculateUnsoldSellingPrices(s?: AppSettings): Promise<number> {
  const cfg = s ?? (await getSettings());
  if (cfg.exchangeRate <= 0) return 0;
  const updated = await prisma.$executeRaw`
    UPDATE "Product"
    SET "sellingPrice" = ROUND(
      (COALESCE("discountedPrice", "costPrice" / 2.0) * ${cfg.priceMultiplier} + ${cfg.priceAddend}) * ${cfg.exchangeRate}
    )
    WHERE "quantity" > 0
  `;
  return Number(updated);
}

// Бүх хувилбарыг эртнээс нь эхлэн (effectiveFrom өсөхөөр) уншина.
// Хүснэгт байхгүй/хоосон бол [] буцаана (энэ үед одоогийн тохиргоогоор бодно).
export async function getProfitFormulaVersions(): Promise<ProfitFormula[]> {
  try {
    const rows = await prisma.profitFormulaVersion.findMany({
      orderBy: { effectiveFrom: "asc" },
      select: { addend: true, divisor: true, effectiveFrom: true },
    });
    return rows.map((r) => ({ addend: r.addend, divisor: r.divisor, effectiveFrom: r.effectiveFrom }));
  } catch {
    return [];
  }
}

