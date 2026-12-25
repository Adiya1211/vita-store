"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

// Админ тохиргоо: ханш, зарах үнийн томьёо, борлуулагчийн ашгийн томьёо
export default function FormulaSettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  // Ханш
  const [rate, setRate] = useState("");
  // Зарах үнэ: (Хямдарсан × multiplier + addend) × ханш
  const [multiplier, setMultiplier] = useState("");
  const [priceAddend, setPriceAddend] = useState("");
  // Борлуулагчийн ашиг: (Зарагдсан − (Хямдарсан + addend) × ханш × тоо) ÷ divisor
  const [profitAddend, setProfitAddend] = useState("");
  const [divisor, setDivisor] = useState("");
  const [profitFrom, setProfitFrom] = useState("");
  const [history, setHistory] = useState<{ addend: number; divisor: number; effectiveFrom: string }[]>([]);

  useEffect(() => {
    Promise.all([
      fetch("/api/exchange-rate").then((r) => r.json()),
      fetch("/api/price-formula").then((r) => r.json()),
      fetch("/api/profit-formula").then((r) => r.json()),
    ]).then(([ex, price, profit]) => {
      setRate(String(ex.rate ?? 0));
      setMultiplier(String(price.multiplier ?? 2));
      setPriceAddend(String(price.addend ?? 15));
      setProfitAddend(String(profit.addend ?? 5));
      setDivisor(String(profit.divisor ?? 2));
      setProfitFrom(profit.from ?? "2026-12-12");
      setHistory(profit.history ?? []);
      setLoading(false);
    });
  }, []);

  async function saveRate() {
    const val = Number(rate);
    if (!val || val <= 0) { toast.error("Ханш буруу"); return; }
    setSaving("rate");
    const res = await fetch("/api/exchange-rate", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rate: val }),
    }).then((r) => r.json());
    setSaving(null);
    toast.success(`Ханш хадгалагдлаа${res.recalculated ? ` — ${res.recalculated} барааны үнэ шинэчлэгдлээ` : ""}`);
  }

  async function savePrice() {
    const m = Number(multiplier), a = Number(priceAddend);
    if (!m || m <= 0 || Number.isNaN(a)) { toast.error("Утга буруу"); return; }
    setSaving("price");
    const res = await fetch("/api/price-formula", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ multiplier: m, addend: a }),
    }).then((r) => r.json());
    setSaving(null);
    toast.success(`Зарах үнийн томьёо хадгалагдлаа${res.recalculated ? ` — ${res.recalculated} бараа шинэчлэгдлээ` : ""}`);
  }

  async function saveProfit() {
    const a = Number(profitAddend), d = Number(divisor);
    if (Number.isNaN(a) || !d || d <= 0) { toast.error("Утга буруу"); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(profitFrom)) { toast.error("Огноо буруу"); return; }
    setSaving("profit");
    const res = await fetch("/api/profit-formula", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addend: a, divisor: d, from: profitFrom }),
    });
    setSaving(null);
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.success(
        data.versioned
          ? "Ашгийн томьёо хадгалагдлаа — одооноос хойшхи борлуулалтад шинэ томьёо үйлчилнэ"
          : "Ашгийн томьёо хадгалагдлаа"
      );
      // Түүхийг шинэчлэх
      const fresh = await fetch("/api/profit-formula").then((r) => r.json()).catch(() => null);
      if (fresh?.history) setHistory(fresh.history);
    } else {
      toast.error("Алдаа гарлаа");
    }
  }

  if (loading) return <div className="text-sm text-gray-400 mb-6">Тохиргоо ачааллаж байна...</div>;

  return (
    <div className="grid gap-4 md:grid-cols-3 mb-8">
      {/* Ханш */}
      <div className="bg-white rounded-lg border p-4 space-y-3">
        <h3 className="font-semibold text-sm text-gray-800">💱 Валютын ханш</h3>
        <div className="space-y-1.5">
          <Label className="text-xs text-gray-500">1 A$ = ₮</Label>
          <Input type="number" value={rate} onChange={(e) => setRate(e.target.value)} />
        </div>
        <p className="text-xs text-gray-400">Өөрчлөхөд зарагдаагүй барааны зарах үнэ автоматаар шинэчлэгдэнэ.</p>
        <Button size="sm" onClick={saveRate} disabled={saving === "rate"} className="w-full">
          {saving === "rate" ? "Хадгалж байна..." : "Хадгалах"}
        </Button>
      </div>

      {/* Зарах үнийн томьёо */}
      <div className="bg-white rounded-lg border p-4 space-y-3">
        <h3 className="font-semibold text-sm text-gray-800">🏷️ Зарах үнийн томьёо</h3>
        <p className="text-xs text-gray-500 font-mono">(Хямдарсан × a + b) × ханш</p>
        <div className="flex gap-2">
          <div className="flex-1 space-y-1.5">
            <Label className="text-xs text-gray-500">a (үржих)</Label>
            <Input type="number" step="any" value={multiplier} onChange={(e) => setMultiplier(e.target.value)} />
          </div>
          <div className="flex-1 space-y-1.5">
            <Label className="text-xs text-gray-500">b (нэмэх, $)</Label>
            <Input type="number" step="any" value={priceAddend} onChange={(e) => setPriceAddend(e.target.value)} />
          </div>
        </div>
        <p className="text-xs text-gray-400">Өөрчлөхөд зарагдаагүй бараанд автоматаар бодогдоно.</p>
        <Button size="sm" onClick={savePrice} disabled={saving === "price"} className="w-full">
          {saving === "price" ? "Хадгалж байна..." : "Хадгалах"}
        </Button>
      </div>

      {/* Борлуулагчийн ашгийн томьёо */}
      <div className="bg-white rounded-lg border p-4 space-y-3">
        <h3 className="font-semibold text-sm text-gray-800">💰 Борлуулагчийн ашгийн томьёо</h3>
        <p className="text-xs text-gray-500 font-mono">(Зарагдсан − (Хямдарсан + a) × ханш × тоо) ÷ b</p>
        <div className="flex gap-2">
          <div className="flex-1 space-y-1.5">
            <Label className="text-xs text-gray-500">a (нэмэх, $)</Label>
            <Input type="number" step="any" value={profitAddend} onChange={(e) => setProfitAddend(e.target.value)} />
          </div>
          <div className="flex-1 space-y-1.5">
            <Label className="text-xs text-gray-500">b (хуваах)</Label>
            <Input type="number" step="any" value={divisor} onChange={(e) => setDivisor(e.target.value)} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-gray-500">Ашиг бодож эхлэх огноо</Label>
          <Input type="date" value={profitFrom} onChange={(e) => setProfitFrom(e.target.value)} />
        </div>
        <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded px-2 py-1.5">
          ⚠️ Томьёог өөрчлөхөд зөвхөн <b>өөрчилсөн цагаас хойш</b> зарагдах бараанд шинэ томьёо үйлчилнэ. Өмнөх борлуулалтууд хуучин томьёогоороо хэвээр.
        </p>
        <Button size="sm" onClick={saveProfit} disabled={saving === "profit"} className="w-full">
          {saving === "profit" ? "Хадгалж байна..." : "Хадгалах"}
        </Button>

        {history.length > 0 && (
          <div className="pt-2 border-t">
            <p className="text-xs font-semibold text-gray-500 mb-1.5">Томьёоны түүх</p>
            <ul className="space-y-1">
              {history.map((h, i) => (
                <li key={i} className="text-xs text-gray-500 flex items-center justify-between gap-2">
                  <span className="font-mono">a={h.addend}, b={h.divisor}</span>
                  <span className="text-gray-400">
                    {new Date(h.effectiveFrom).toLocaleDateString("mn-MN")}-с
                    {i === 0 && <span className="ml-1 text-emerald-600 font-medium">(одоогийн)</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
