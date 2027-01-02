// Цэвэр (prisma-гүй) санхүүгийн логик — тест хийхэд хялбар байхаар тусгаарлав.
// settings.ts эдгээрийг re-export хийдэг тул хуучин import-ууд хэвээр ажиллана.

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

// --- Ашгийн томьёоны хувилбар (versioning) ---
export interface ProfitFormula {
  addend: number;
  divisor: number;
  effectiveFrom: Date;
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
