"use client";

import { useEffect, useState } from "react";
import { X, ArrowRight, Package, Clock } from "lucide-react";

export interface HistoryProduct {
  barcode: string | null;
  brand: string;
  name: string;
  dosage: string | null;
}

interface Transfer {
  id: string;
  fromName: string | null;
  toName: string | null;
  byName: string;
  quantity: number;
  note: string | null;
  createdAt: string;
}

export default function ProductHistoryModal({
  product,
  onClose,
}: {
  product: HistoryProduct | null;
  onClose: () => void;
}) {
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!product) return;
    setLoading(true);
    const qs = new URLSearchParams({
      barcode: product.barcode ?? "",
      brand: product.brand,
      name: product.name,
      dosage: product.dosage ?? "",
    });
    fetch(`/api/products/history?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => { setTransfers(Array.isArray(d) ? d : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [product]);

  if (!product) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-semibold text-gray-900 truncate">Шилжүүлгийн түүх</h2>
            <p className="text-sm text-gray-500 truncate">
              {product.brand}
              {product.dosage && <span className="text-gray-400 ml-1">{product.dosage}</span>}
              {" · "}{product.name}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 shrink-0">
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5">
          {loading ? (
            <p className="text-center text-gray-400 text-sm py-8">Уншиж байна...</p>
          ) : transfers.length === 0 ? (
            <div className="text-center py-8">
              <Package size={28} className="mx-auto text-gray-300 mb-2" />
              <p className="text-gray-400 text-sm">Шилжүүлгийн түүх алга</p>
              <p className="text-gray-300 text-xs mt-1">Энэ витаминыг хэн нэгэн рүү шилжүүлээгүй байна</p>
            </div>
          ) : (
            <ol className="relative border-l-2 border-gray-100 ml-2 space-y-5">
              {transfers.map((t) => (
                <li key={t.id} className="ml-5">
                  <span className="absolute -left-[9px] w-4 h-4 rounded-full bg-emerald-500 border-2 border-white" />
                  <div className="flex items-center gap-2 flex-wrap text-sm">
                    <span className="font-medium text-gray-700">{t.fromName ?? "Агуулах"}</span>
                    <ArrowRight size={14} className="text-emerald-500 shrink-0" />
                    <span className="font-medium text-gray-700">{t.toName ?? "Хуваарилагдаагүй"}</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                      {t.quantity}ш
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-gray-400 mt-1">
                    <Clock size={11} />
                    {new Date(t.createdAt).toLocaleString("mn-MN", { dateStyle: "medium", timeStyle: "short" })}
                    <span className="text-gray-300">·</span>
                    <span>{t.byName}</span>
                  </div>
                  {t.note && <p className="text-xs text-gray-500 mt-1 bg-gray-50 rounded-md px-2 py-1">{t.note}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
