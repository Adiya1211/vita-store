"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Pencil } from "lucide-react";

export interface EditableSale {
  id: string;
  quantity: number;
  sellingPrice: number;
  actualPrice: number;
  bonus: number | null;
  paymentType: "PAID" | "CREDIT";
  note: string | null;
  customerName: string | null;
  soldAt: string;
  product: { brand: string; name: string; dosage: string | null };
}

interface Props {
  sale: EditableSale | null;
  onClose: () => void;
  onDone: () => void;
}

export default function EditSaleModal({ sale, onClose, onDone }: Props) {
  const [quantity, setQuantity] = useState("1");
  const [sellingPrice, setSellingPrice] = useState("");
  const [actualPrice, setActualPrice] = useState("");
  const [bonus, setBonus] = useState("");
  const [paymentType, setPaymentType] = useState<"PAID" | "CREDIT">("PAID");
  const [note, setNote] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [soldAt, setSoldAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (sale) {
      setQuantity(String(sale.quantity));
      setSellingPrice(String(sale.sellingPrice));
      setActualPrice(String(sale.actualPrice));
      setBonus(sale.bonus != null ? String(sale.bonus) : "");
      setPaymentType(sale.paymentType);
      setNote(sale.note ?? "");
      setCustomerName(sale.customerName ?? "");
      setSoldAt(sale.soldAt ? sale.soldAt.slice(0, 10) : "");
      setError("");
    }
  }, [sale]);

  if (!sale) return null;

  const totalAmount = (Number(actualPrice) || 0) * (Number(quantity) || 0);

  async function handleSubmit() {
    setError("");
    if (Number(quantity) < 1) { setError("Тоо 1-ээс их байх ёстой"); return; }
    if (!actualPrice) { setError("Зарагдсан үнэ оруулна уу"); return; }

    setSaving(true);
    const res = await fetch("/api/sales", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: sale!.id,
        quantity: Number(quantity),
        sellingPrice: Number(sellingPrice),
        actualPrice: Number(actualPrice),
        bonus: bonus ? Number(bonus) : null,
        paymentType,
        note: note || null,
        customerName: customerName || null,
        soldAt: soldAt || undefined,
      }),
    });
    setSaving(false);

    if (res.ok) {
      toast.success("Борлуулалт засагдлаа");
      onDone();
    } else {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Алдаа гарлаа");
      toast.error(d.error || "Алдаа гарлаа");
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-sm max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil size={16} className="text-indigo-500" />
            Борлуулалт засах
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-1 overflow-y-auto flex-1 -mx-1 px-1">
          {/* Бараа */}
          <div className="bg-gray-50 border rounded-lg px-3 py-2.5 space-y-0.5">
            <p className="font-medium text-sm">{sale.product.brand} {sale.product.name}</p>
            {sale.product.dosage && <p className="text-xs text-gray-500">{sale.product.dosage}</p>}
          </div>

          {/* Тоо ширхэг */}
          <div className="space-y-1">
            <Label>Тоо ширхэг <span className="text-red-500">*</span></Label>
            <Input
              type="number" min={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
            <p className="text-xs text-gray-400">Тоог өөрчилбөл барааны үлдэгдэл зөрүүгээр тохирно</p>
          </div>

          {/* Зарах үнэ */}
          <div className="space-y-1">
            <Label>Зарах үнэ (системийн)</Label>
            <Input
              type="number"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              placeholder="0"
            />
          </div>

          {/* Зарагдсан үнэ */}
          <div className="space-y-1">
            <Label>Зарагдсан үнэ <span className="text-red-500">*</span></Label>
            <Input
              type="number"
              value={actualPrice}
              onChange={(e) => setActualPrice(e.target.value)}
              placeholder="0"
            />
          </div>

          {/* Нийт дүн */}
          {totalAmount > 0 && (
            <div className="bg-green-50 border border-green-100 rounded-lg px-3 py-2 flex justify-between items-center">
              <span className="text-sm text-gray-600">Нийт дүн</span>
              <span className="font-bold text-green-700">₮{totalAmount.toLocaleString("mn-MN")}</span>
            </div>
          )}

          {/* Бонус */}
          <div className="space-y-1">
            <Label>Бонус (₮)</Label>
            <Input
              type="number"
              value={bonus}
              onChange={(e) => setBonus(e.target.value)}
              placeholder="0"
            />
          </div>

          {/* Төлбөрийн нөхцөл */}
          <div className="space-y-1">
            <Label>Төлбөрийн нөхцөл</Label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPaymentType("PAID")}
                className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${
                  paymentType === "PAID"
                    ? "bg-green-600 text-white border-green-600"
                    : "text-gray-600 hover:bg-gray-50"
                }`}
              >
                Төлөгдсөн
              </button>
              <button
                type="button"
                onClick={() => setPaymentType("CREDIT")}
                className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${
                  paymentType === "CREDIT"
                    ? "bg-orange-500 text-white border-orange-500"
                    : "text-gray-600 hover:bg-gray-50"
                }`}
              >
                Зээл
              </button>
            </div>
          </div>

          {/* Харилцагч */}
          <div className="space-y-1">
            <Label>Харилцагч</Label>
            <Input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Харилцагчийн нэр..."
            />
          </div>

          {/* Тэмдэглэл */}
          <div className="space-y-1">
            <Label>Тэмдэглэл</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Нэмэлт тэмдэглэл..."
            />
          </div>

          {/* Огноо */}
          <div className="space-y-1">
            <Label>Огноо</Label>
            <Input
              type="date"
              value={soldAt}
              onChange={(e) => setSoldAt(e.target.value)}
            />
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Цуцлах</Button>
          <Button onClick={handleSubmit} disabled={saving} className="gap-1.5">
            <Pencil size={14} />
            {saving ? "Хадгалж байна..." : "Хадгалах"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
