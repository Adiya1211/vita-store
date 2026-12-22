"use client";

import { useState } from "react";
import { Pencil, Check, X } from "lucide-react";

interface Props {
  multiplier: number;
  addend: number;
  isAdmin?: boolean;
  onChange?: (multiplier: number, addend: number) => void;
}

// Зарах үнийн томьёо: (хямдарсан үнэ × multiplier + addend) × ханш
export default function PriceFormulaBadge({ multiplier, addend, isAdmin, onChange }: Props) {
  const [editing, setEditing] = useState(false);
  const [mult, setMult] = useState("");
  const [add, setAdd] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    const m = Number(mult);
    const a = Number(add);
    if (!m || m <= 0 || Number.isNaN(a)) return;
    setSaving(true);
    await fetch("/api/price-formula", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ multiplier: m, addend: a }),
    });
    setSaving(false);
    setEditing(false);
    onChange?.(m, a);
  }

  if (editing) {
    return (
      <div className="flex items-center gap-1 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1 text-xs text-emerald-700">
        <span>(ХҮ ×</span>
        <input
          type="number"
          step="any"
          className="w-12 bg-transparent outline-none font-semibold"
          placeholder={String(multiplier)}
          value={mult}
          onChange={(e) => setMult(e.target.value)}
          autoFocus
        />
        <span>+</span>
        <input
          type="number"
          step="any"
          className="w-12 bg-transparent outline-none font-semibold"
          placeholder={String(addend)}
          value={add}
          onChange={(e) => setAdd(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") handleSave(); if (e.key === "Escape") setEditing(false); }}
        />
        <span>) × ханш</span>
        <button onClick={handleSave} disabled={saving} className="text-emerald-600 hover:text-emerald-800 ml-1">
          <Check size={13} />
        </button>
        <button onClick={() => setEditing(false)} className="text-gray-400 hover:text-gray-600">
          <X size={13} />
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 text-xs text-gray-400 bg-gray-50 border rounded-lg px-3 py-1.5">
      <span>
        Зарах үнэ = (ХҮ × <span className="font-semibold text-gray-700">{multiplier}</span>
        {" + "}<span className="font-semibold text-gray-700">{addend}</span>) × ханш
      </span>
      {isAdmin && (
        <button
          onClick={() => { setMult(String(multiplier)); setAdd(String(addend)); setEditing(true); }}
          className="ml-1 text-gray-300 hover:text-gray-500 transition-colors"
          title="Томьёо засах"
        >
          <Pencil size={11} />
        </button>
      )}
    </div>
  );
}
