"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

// A short demo route in Kigali, from the city centre towards Kicukiro.
const ROUTE: [number, number][] = [
  [-1.9441, 30.0619],
  [-1.9486, 30.0655],
  [-1.9531, 30.07],
  [-1.958, 30.0745],
  [-1.9625, 30.079],
  [-1.967, 30.085],
  [-1.9712, 30.091],
];

function buildPath(steps = 8) {
  const path: [number, number][] = [];
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const [lat1, lng1] = ROUTE[i];
    const [lat2, lng2] = ROUTE[i + 1];
    for (let s = 0; s < steps; s++) {
      path.push([lat1 + ((lat2 - lat1) * s) / steps, lng1 + ((lng2 - lng1) * s) / steps]);
    }
  }
  path.push(ROUTE[ROUTE.length - 1]);
  return path;
}

type Mode = "off" | "gps" | "demo";

export default function ShareLocation({ orderId }: { orderId: string }) {
  const [mode, setMode] = useState<Mode>("off");
  const [message, setMessage] = useState("");
  const [lastSent, setLastSent] = useState(0);
  const [now, setNow] = useState(0);
  const watchId = useRef<number | null>(null);
  const demoTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastSentRef = useRef(0);
  const stopped = useRef(false);

  function stopSharing() {
    if (watchId.current !== null) {
      navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    }
    if (demoTimer.current) {
      clearInterval(demoTimer.current);
      demoTimer.current = null;
    }
    setMode("off");
  }

  useEffect(() => {
    stopped.current = false;
    const clock = setInterval(() => setNow(Date.now()), 1000);

    return () => {
      stopped.current = true;
      clearInterval(clock);
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      if (demoTimer.current) clearInterval(demoTimer.current);
    };
  }, []);

  async function send(lat: number, lng: number, accuracy: number | null) {
    const { error } = await supabase.rpc("share_delivery_location", {
      p_order_id: orderId,
      p_lat: lat,
      p_lng: lng,
      p_accuracy: accuracy,
    });

    if (stopped.current) return;

    if (error) {
      setMessage(error.message);
      stopSharing();
      return;
    }

    lastSentRef.current = Date.now();
    setLastSent(lastSentRef.current);
    setMessage("");
  }

  function startGps() {
    setMessage("");

    if (!window.isSecureContext) {
      setMessage("GPS needs https or localhost. Use Simulate route for the demo.");
      return;
    }

    if (!navigator.geolocation) {
      setMessage("This device cannot share its location.");
      return;
    }

    setMode("gps");
    watchId.current = navigator.geolocation.watchPosition(
      (position) => {
        if (Date.now() - lastSentRef.current < 8000) return;
        send(position.coords.latitude, position.coords.longitude, position.coords.accuracy);
      },
      (error) => {
        setMessage(
          error.code === error.PERMISSION_DENIED
            ? "Location permission was denied. Allow it in the browser and try again."
            : "Could not read the location. Check that GPS is on."
        );
        stopSharing();
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
  }

  function startDemo() {
    setMessage("");
    setMode("demo");
    const path = buildPath();
    let index = 0;

    send(path[0][0], path[0][1], 5);
    demoTimer.current = setInterval(() => {
      index = Math.min(index + 1, path.length - 1);
      send(path[index][0], path[index][1], 5);
    }, 3000);
  }

  const seconds = lastSent && now ? Math.max(0, Math.round((now - lastSent) / 1000)) : null;

  return (
    <div className="mb-4 rounded-xl border border-yellow-300 bg-yellow-50 p-4">
      <p className="font-bold">Live location for the customer</p>

      {mode === "off" ? (
        <>
          <p className="mt-1 text-sm text-gray-700">
            The customer can follow you on a map while this order is out for delivery.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={startGps}
              className="rounded-lg bg-yellow-400 px-4 py-2 text-sm font-bold hover:bg-yellow-500"
            >
              Share my location (GPS)
            </button>
            <button
              type="button"
              onClick={startDemo}
              className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold hover:bg-gray-100"
            >
              Simulate route (demo)
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-gray-700">
            {mode === "gps" ? "Sharing your GPS position." : "Demo: moving along a route in Kigali."}{" "}
            {seconds !== null ? `Last sent ${seconds} s ago.` : "Sending the first position..."}
          </p>
          <button
            type="button"
            onClick={stopSharing}
            className="mt-3 rounded-lg border bg-white px-4 py-2 text-sm font-semibold hover:bg-gray-100"
          >
            Stop sharing
          </button>
        </>
      )}

      {message && <p className="mt-2 text-sm text-red-700">{message}</p>}
    </div>
  );
}
