import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeSellerProfit,
  pickProfitFormula,
  SETTING_DEFAULTS,
  type AppSettings,
  type ProfitFormula,
} from "../src/lib/profit";

// Тестийн суурь тохиргоо (ханш тохируулсан)
const base: AppSettings = {
  ...SETTING_DEFAULTS,
  exchangeRate: 2400,
  profitAddend: 5,
  profitDivisor: 2,
  sellerProfitFrom: "2026-12-12",
};

const paidSale = {
  totalAmount: 90000,
  quantity: 1,
  paymentType: "PAID",
  soldAt: "2027-01-01",
  product: { discountedPrice: 10, costPrice: 20 },
};

test("computeSellerProfit: ханш 0 бол 0", () => {
  assert.equal(computeSellerProfit(paidSale, { ...base, exchangeRate: 0 }), 0);
});

test("computeSellerProfit: зээл (CREDIT) бол 0", () => {
  assert.equal(computeSellerProfit({ ...paidSale, paymentType: "CREDIT" }, base), 0);
});

test("computeSellerProfit: cutoff огнооноос өмнө бол 0", () => {
  assert.equal(computeSellerProfit({ ...paidSale, soldAt: "2026-12-01" }, base), 0);
});

test("computeSellerProfit: PAID, cutoff-ийн дараа — зөв тооцно", () => {
  // (90000 − (10+5)×2400×1) ÷ 2 = (90000 − 36000) ÷ 2 = 27000
  assert.equal(computeSellerProfit(paidSale, base), 27000);
});

test("computeSellerProfit: сөрөг ашиг бол 0", () => {
  assert.equal(computeSellerProfit({ ...paidSale, totalAmount: 1000 }, base), 0);
});

test("computeSellerProfit: discountedPrice байхгүй бол costPrice ашиглана", () => {
  // costAUD = 20: (90000 − (20+5)×2400) ÷ 2 = (90000 − 60000) ÷ 2 = 15000
  const s = { ...paidSale, product: { discountedPrice: null, costPrice: 20 } };
  assert.equal(computeSellerProfit(s, base), 15000);
});

test("computeSellerProfit: тоо хэмжээг үржүүлнэ", () => {
  // qty=2: (180000 − (10+5)×2400×2) ÷ 2 = (180000 − 72000) ÷ 2 = 54000
  const s = { ...paidSale, totalAmount: 180000, quantity: 2 };
  assert.equal(computeSellerProfit(s, base), 54000);
});

const versions: ProfitFormula[] = [
  { addend: 5, divisor: 2, effectiveFrom: new Date("2026-01-01") },
  { addend: 10, divisor: 3, effectiveFrom: new Date("2027-01-01") },
];

test("pickProfitFormula: хувилбаргүй бол fallback", () => {
  assert.deepEqual(pickProfitFormula([], "2027-06-01", { addend: 5, divisor: 2 }), { addend: 5, divisor: 2 });
});

test("pickProfitFormula: огноонд тохирох сүүлийн хувилбар", () => {
  assert.deepEqual(pickProfitFormula(versions, "2027-06-01", { addend: 99, divisor: 99 }), { addend: 10, divisor: 3 });
});

test("pickProfitFormula: дунд огноонд эртний хувилбар", () => {
  assert.deepEqual(pickProfitFormula(versions, "2026-06-01", { addend: 99, divisor: 99 }), { addend: 5, divisor: 2 });
});

test("pickProfitFormula: бүх хувилбараас өмнө бол эртнийг (baseline) авна", () => {
  assert.deepEqual(pickProfitFormula(versions, "2025-01-01", { addend: 99, divisor: 99 }), { addend: 5, divisor: 2 });
});

test("computeSellerProfit: огноонд үйлчлэх хувилбарын томьёог ашиглана", () => {
  // soldAt 2027-02-01 → version {10,3}: (90000 − (10+10)×2400) ÷ 3 = (90000 − 48000) ÷ 3 = 14000
  const s = { ...paidSale, soldAt: "2027-02-01" };
  assert.equal(computeSellerProfit(s, base, versions), 14000);
});
