"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

interface Payment {
  id: string;
  profit: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  paidAt: string;
}

const STORAGE_KEY = "celebratedPayoutId";

// Ашиг approve болсон үед (борлуулагч нэвтэрч ороход) салют буудна.
export default function PayoutConfetti() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [active, setActive] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState(0);

  // Шинэ зөвшөөрөгдсөн ашгийн олголт байгаа эсэхийг шалгах
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/payments");
        if (!res.ok) return;
        const payments: Payment[] = await res.json();
        const approvedWithProfit = payments
          .filter((p) => p.status === "APPROVED" && p.profit > 0)
          .sort((a, b) => new Date(b.paidAt).getTime() - new Date(a.paidAt).getTime());
        const latest = approvedWithProfit[0];
        if (!latest) return;

        const seen = (() => { try { return localStorage.getItem(STORAGE_KEY); } catch { return null; } })();
        if (seen === latest.id) return; // аль хэдийн тэмдэглэсэн

        try { localStorage.setItem(STORAGE_KEY, latest.id); } catch {}
        if (!cancelled) {
          setPayoutAmount(latest.profit);
          setActive(true);
        }
      } catch { /* дуугүй өнгөрөөнө */ }
    })();
    return () => { cancelled = true; };
  }, []);

  // Салютын анимаци
  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const DPR = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth;
    const H = window.innerHeight;
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    ctx.scale(DPR, DPR);

    const colors = ["#6366f1", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#3b82f6", "#ef4444"];
    type P = { x: number; y: number; vx: number; vy: number; size: number; color: string; rot: number; vrot: number; };
    const parts: P[] = [];

    // Хоёр талаас дэлбэрэх
    function burst(originX: number) {
      for (let i = 0; i < 90; i++) {
        const angle = Math.random() * Math.PI - Math.PI / 2; // дээш
        const speed = 6 + Math.random() * 9;
        parts.push({
          x: originX,
          y: H * 0.62,
          vx: Math.cos(angle) * speed * (Math.random() > 0.5 ? 1 : -1),
          vy: -Math.abs(Math.sin(angle) * speed) - 4,
          size: 5 + Math.random() * 6,
          color: colors[Math.floor(Math.random() * colors.length)],
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 0.3,
        });
      }
    }
    burst(W * 0.25);
    burst(W * 0.75);
    setTimeout(() => burst(W * 0.5), 250);

    let raf = 0;
    const start = performance.now();
    const DURATION = 3200;

    function frame(now: number) {
      const elapsed = now - start;
      ctx!.clearRect(0, 0, W, H);
      const fade = elapsed > DURATION - 800 ? Math.max(0, (DURATION - elapsed) / 800) : 1;
      for (const p of parts) {
        p.vy += 0.22;      // таталцал
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        ctx!.save();
        ctx!.globalAlpha = fade;
        ctx!.translate(p.x, p.y);
        ctx!.rotate(p.rot);
        ctx!.fillStyle = p.color;
        ctx!.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx!.restore();
      }
      if (elapsed < DURATION) {
        raf = requestAnimationFrame(frame);
      } else {
        setActive(false);
      }
    }
    raf = requestAnimationFrame(frame);

    toast.success(`🎉 Баяр хүргэе! ₮${payoutAmount.toLocaleString("mn-MN")} ашиг тань олгогдлоо!`, { duration: 5000 });

    return () => cancelAnimationFrame(raf);
  }, [active, payoutAmount]);

  if (!active) return null;
  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-[9999] pointer-events-none"
      style={{ width: "100vw", height: "100vh" }}
    />
  );
}
