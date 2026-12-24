import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getSettings, recalculateUnsoldSellingPrices } from "@/lib/settings";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await getSettings();
  if (settings.exchangeRate <= 0) {
    return NextResponse.json({ error: "Ханш тохируулаагүй байна. Эхлээд ханш оруулна уу." }, { status: 400 });
  }

  // Зөвхөн зарагдаагүй (quantity > 0) бараанд зарах үнийг дахин бодно
  try {
    const updated = await recalculateUnsoldSellingPrices(settings);
    return NextResponse.json({
      updated,
      rate: settings.exchangeRate,
      multiplier: settings.priceMultiplier,
      addend: settings.priceAddend,
    });
  } catch (err) {
    console.error("[recalculate] error:", err);
    return NextResponse.json(
      { error: "Дахин тооцоолоход алдаа гарлаа", detail: String(err) },
      { status: 500 }
    );
  }
}
