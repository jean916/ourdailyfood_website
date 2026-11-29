"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { money } from "@/lib/orders";

interface Toast {
  id: number;
  text: string;
}

function beep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = 880;
    gain.gain.value = 0.1;
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.25);
    setTimeout(() => ctx.close(), 500);
  } catch {
    // Sound is optional.
  }
}

export default function LiveOrdersAlert() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [sound, setSound] = useState(true);
  const [live, setLive] = useState(false);
  const soundRef = useRef(true);
  const unread = useRef(0);
  const baseTitle = useRef("");

  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  useEffect(() => {
    baseTitle.current = document.title;

    const channel = supabase
      .channel("admin-orders-live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "orders" }, (payload) => {
        const row = payload.new as { customer_name?: string; total?: number | string };
        const id = Date.now();
        const text = `New order from ${row.customer_name ?? "a customer"} - ${money(row.total ?? 0)}`;

        setToasts((current) => [...current.slice(-2), { id, text }]);
        setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), 8000);

        if (soundRef.current) beep();

        if (!document.hasFocus()) {
          unread.current += 1;
          document.title = `(${unread.current}) New order - ${baseTitle.current}`;
        }

        window.dispatchEvent(new Event("orders-changed"));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders" }, () => {
        window.dispatchEvent(new Event("orders-changed"));
      })
      .subscribe((status) => setLive(status === "SUBSCRIBED"));

    const onFocus = () => {
      unread.current = 0;
      document.title = baseTitle.current;
    };
    window.addEventListener("focus", onFocus);

    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener("focus", onFocus);
      document.title = baseTitle.current;
    };
  }, []);

  return (
    <div className="fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
      {toasts.map((toast) => (
        <div key={toast.id} className="rounded-xl border border-yellow-300 bg-white p-4 shadow-lg">
          <p className="text-sm font-bold">{toast.text}</p>
          <Link href="/admin" className="mt-1 inline-block text-sm font-semibold text-yellow-700 hover:underline">
            View orders
          </Link>
        </div>
      ))}

      <div className="flex items-center gap-2 self-end rounded-full bg-black px-3 py-1 text-xs text-white">
        <span className={`h-2 w-2 rounded-full ${live ? "bg-green-400" : "bg-gray-500"}`} />
        {live ? "Live" : "Connecting..."}
        <button type="button" onClick={() => setSound(!sound)} className="ml-2 text-gray-300 hover:text-white">
          {sound ? "Sound on" : "Sound off"}
        </button>
      </div>
    </div>
  );
}
