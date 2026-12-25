import { prisma } from "@/lib/prisma";

// Системийн тохиргоонуудын анхдагч утгууд
export const SETTING_DEFAULTS = {
  exchangeRate: 0,          // 1 A$ = ? ₮ (0 = тохируулаагүй)
  priceMultiplier: 2,       // Зарах үнэ = (Хямдарсан × multiplier + addend) × ханш
  priceAddend: 15,
  profitAddend: 5,          // Борлуулагчийн ашиг: (Зарагдсан − (Хямдарсан + profitAddend) × ханш × тоо) ÷ divisor
  profitDivisor: 2,
  sellerProfitFrom: "2026-12-12", // Энэ огнооноос хойш зарагдсан дээр ашиг бодно
};

export type AppSettings = typeof SETTING_DEFAULTS;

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

// --- Ашгийн томьёоны хувилбар (versioning) ---
export interface ProfitFormula {
  addend: number;
  divisor: number;
  effectiveFrom: Date;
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

// Тухайн огноонд (soldAt) үйлчлэх томьёог сонгоно: effectiveFrom <= soldAt
// нөхцөлийг хангах хамгийн сүүлийн хувилбар. Эртэвч бол хамгийн эртний.
export function pickProfitFormula(
  versions: ProfitFormula[],
  soldAt: Date | string,
  fallback: { addend: number; divisor: number }
): { addend: number; divisor: number } {
  if (!versions.length) return fallback;
  const t = new Date(soldAt).getTime();
  let chosen = versions[0]; // baseline (эртний)
  for (const v of versions) {
    if (v.effectiveFrom.getTime() <= t) chosen = v;
    else break;
  }
  return { addend: chosen.addend, divisor: chosen.divisor };
}

// Борлуулагчийн ашиг (нэг борлуулалтын). Нөхцөл хангаагүй бол 0.
// Томьёо: (Зарагдсан нийт дүн − (Хямдарсан үнэ + addend) × ханш × тоо) ÷ divisor
// Сөрөг гарвал 0. versions өгвөл борлуулалт зарагдсан үедээ идэвхтэй
// байсан томьёогоор бодно; үгүй бол одоогийн тохиргоогоор.
export function computeSellerProfit(
  sale: {
    totalAmount: number;
    quantity: number;
    paymentType: string;
    soldAt: Date | string;
    product?: { discountedPrice: number | null; costPrice: number } | null;
  },
  s: AppSettings,
  versions?: ProfitFormula[]
): number {
  if (s.exchangeRate <= 0) return 0;
  if (sale.paymentType !== "PAID") return 0;
  const cutoff = new Date(`${s.sellerProfitFrom}T00:00:00+08:00`);
  if (new Date(sale.soldAt) < cutoff) return 0;

  const { addend, divisor: rawDivisor } = pickProfitFormula(
    versions ?? [],
    sale.soldAt,
    { addend: s.profitAddend, divisor: s.profitDivisor }
  );
  const divisor = rawDivisor > 0 ? rawDivisor : 1;

  const costAUD = sale.product?.discountedPrice ?? sale.product?.costPrice ?? 0;
  const profit =
    (sale.totalAmount - (costAUD + addend) * s.exchangeRate * sale.quantity) / divisor;

  return profit > 0 ? Math.round(profit) : 0;
}
