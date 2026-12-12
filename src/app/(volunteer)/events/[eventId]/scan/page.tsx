"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { db } from "@/lib/firebase/client";
import { doc, onSnapshot } from "firebase/firestore";
import QRScanner from "@/components/scanner/QRScanner";
import { Check, X, AlertTriangle, Users, Search, ArrowLeft } from "lucide-react";

interface EventInfo {
  title: string;
  checkedInCount: number;
  soldCount: number;
}

interface CheckinResult {
  result: "success" | "already_used" | "invalid" | "cancelled";
  attendeeName?: string;
  ticketTypeName?: string;
  checkInTime?: string;
  scannerName?: string;
  message?: string;
}

interface TicketSummary {
  id: string;
  attendeeName: string;
  attendeeEmail: string;
  ticketTypeName: string;
  status: string;
}

type Mode = "camera" | "manual";

function playSound(type: "success" | "error") {
  try {
    const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === "success") {
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.4);
    } else {
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      osc.frequency.setValueAtTime(180, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.5);
    }
  } catch {
    // Audio context not available
  }
}

function haptic(type: "success" | "error") {
  if (!navigator.vibrate) return;
  if (type === "success") {
    navigator.vibrate(200);
  } else {
    navigator.vibrate([100, 50, 100]);
  }
}

export default function ScanPage() {
  const params = useParams();
  const eventId = params.eventId as string;
  const router = useRouter();

  const [event, setEvent] = useState<EventInfo | null>(null);
  const [mode, setMode] = useState<Mode>("camera");
  const [scannerActive, setScannerActive] = useState(true);
  const [overlay, setOverlay] = useState<CheckinResult | null>(null);
  const [scanning, setScanning] = useState(false);
  const overlayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Manual search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<TicketSummary[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // Real-time event data
  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, "events", eventId), (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      setEvent({
        title: data.title as string,
        checkedInCount: (data.checkedInCount as number) ?? 0,
        soldCount: (data.soldCount as number) ?? 0,
      });
    });
    return () => unsubscribe();
  }, [eventId]);

  const showOverlay = useCallback((result: CheckinResult) => {
    setOverlay(result);
    setScannerActive(false);

    if (overlayTimer.current) clearTimeout(overlayTimer.current);
    overlayTimer.current = setTimeout(() => {
      setOverlay(null);
      setScannerActive(true);
    }, 2500);
  }, []);

  const handleDecode = useCallback(
    async (rawValue: string) => {
      if (scanning) return;
      setScanning(true);

      try {
        const res = await fetch("/api/checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            qrToken: rawValue,
            eventId,
            scanMethod: "qr",
            deviceInfo: navigator.userAgent.substring(0, 100),
          }),
        });

        const data = (await res.json()) as CheckinResult;

        if (data.result === "success") {
          playSound("success");
          haptic("success");
        } else {
          playSound("error");
          haptic("error");
        }

        showOverlay(data);
      } catch {
        showOverlay({ result: "invalid", message: "Network error. Please try again." });
        playSound("error");
        haptic("error");
      } finally {
        setScanning(false);
      }
    },
    [eventId, scanning, showOverlay]
  );

  const handleManualCheckin = useCallback(
    async (ticketId: string) => {
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrToken: ticketId, // server will handle lookup by ticketId via manual path
          eventId,
          scanMethod: "manual",
        }),
      });
      const data = (await res.json()) as CheckinResult;

      if (data.result === "success") {
        playSound("success");
        haptic("success");
      } else {
        playSound("error");
        haptic("error");
      }

      showOverlay(data);
    },
    [eventId, showOverlay]
  );

  const handleSearch = useCallback(async () => {
    if (!searchQuery.trim()) return;
    setSearchLoading(true);
    try {
      const res = await fetch(
        `/api/checkin/search?eventId=${eventId}&q=${encodeURIComponent(searchQuery)}`
      );
      const data = (await res.json()) as { tickets: TicketSummary[] };
      setSearchResults(data.tickets ?? []);
    } finally {
      setSearchLoading(false);
    }
  }, [eventId, searchQuery]);

  const getOverlayColors = (result: string) => {
    if (result === "success") return "bg-green-500";
    if (result === "already_used") return "bg-amber-500";
    return "bg-red-500";
  };

  const getOverlayIcon = (result: string) => {
    if (result === "success") return <Check className="w-20 h-20" />;
    if (result === "already_used") return <AlertTriangle className="w-20 h-20" />;
    return <X className="w-20 h-20" />;
  };

  return (
    <div className="fixed inset-0 bg-black text-white flex flex-col">
      {/* Top bar */}
      <div className="flex-shrink-0 px-4 py-3 flex items-center gap-3 bg-black/80 backdrop-blur-sm z-10">
        <button onClick={() => router.back()} className="p-1">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm truncate">{event?.title ?? "Loading…"}</p>
          <div className="flex items-center gap-1 text-xs text-gray-400">
            <Users className="w-3 h-3" />
            <span>
              {event?.checkedInCount ?? 0} / {event?.soldCount ?? 0} checked in
            </span>
          </div>
        </div>

        {/* Progress bar */}
        <div className="w-16 h-1.5 bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-green-400 transition-all"
            style={{
              width: event?.soldCount
                ? `${Math.min(100, ((event.checkedInCount ?? 0) / event.soldCount) * 100)}%`
                : "0%",
            }}
          />
        </div>
      </div>

      {/* Mode toggle */}
      <div className="flex-shrink-0 flex gap-2 px-4 py-2 bg-black z-10">
        <button
          onClick={() => setMode("camera")}
          className={`flex-1 py-2 rounded-xl text-sm font-medium transition-colors ${
            mode === "camera" ? "bg-white text-black" : "bg-white/10 text-white"
          }`}
        >
          Camera
        </button>
        <button
          onClick={() => setMode("manual")}
          className={`flex-1 py-2 rounded-xl text-sm font-medium transition-colors ${
            mode === "manual" ? "bg-white text-black" : "bg-white/10 text-white"
          }`}
        >
          Manual
        </button>
      </div>

      {/* Main content */}
      <div className="flex-1 relative overflow-hidden">
        {mode === "camera" ? (
          <QRScanner onDecode={(v) => void handleDecode(v)} active={scannerActive} />
        ) : (
          <div className="h-full overflow-y-auto p-4 space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") void handleSearch(); }}
                placeholder="Search name, email, order ID…"
                className="flex-1 bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-sm text-white placeholder-gray-500 outline-none focus:border-white/40"
              />
              <button
                onClick={() => void handleSearch()}
                disabled={searchLoading}
                className="bg-white text-black px-4 rounded-xl font-semibold text-sm"
              >
                <Search className="w-4 h-4" />
              </button>
            </div>

            {searchResults.map((ticket) => (
              <div
                key={ticket.id}
                className="bg-white/5 border border-white/10 rounded-xl p-3 flex items-center justify-between"
              >
                <div>
                  <p className="font-semibold text-sm">{ticket.attendeeName}</p>
                  <p className="text-xs text-gray-400">{ticket.ticketTypeName}</p>
                  <p className="text-xs text-gray-500">{ticket.attendeeEmail}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      ticket.status === "valid"
                        ? "bg-green-500/20 text-green-400"
                        : ticket.status === "used"
                        ? "bg-gray-500/20 text-gray-400"
                        : "bg-red-500/20 text-red-400"
                    }`}
                  >
                    {ticket.status}
                  </span>
                  {ticket.status === "valid" && (
                    <button
                      onClick={() => void handleManualCheckin(ticket.id)}
                      className="bg-white text-black text-xs px-3 py-1.5 rounded-lg font-semibold"
                    >
                      Check In
                    </button>
                  )}
                </div>
              </div>
            ))}

            {searchResults.length === 0 && searchQuery && !searchLoading && (
              <p className="text-center text-gray-500 py-8 text-sm">No results found</p>
            )}
          </div>
        )}

        {/* Result overlay */}
        {overlay && (
          <div
            className={`absolute inset-0 flex flex-col items-center justify-center z-20 ${getOverlayColors(overlay.result)} text-white`}
          >
            <div className="animate-bounce-once">
              {getOverlayIcon(overlay.result)}
            </div>
            <p className="text-2xl font-bold mt-4">
              {overlay.result === "success"
                ? "Check In!"
                : overlay.result === "already_used"
                ? "Already Used"
                : overlay.result === "cancelled"
                ? "Cancelled"
                : "Invalid"}
            </p>
            {overlay.attendeeName && (
              <p className="text-lg mt-1">{overlay.attendeeName}</p>
            )}
            {overlay.ticketTypeName && (
              <p className="text-sm mt-0.5 opacity-80">{overlay.ticketTypeName}</p>
            )}
            {overlay.checkInTime && (
              <p className="text-xs mt-2 opacity-70">
                Previously scanned at {new Date(overlay.checkInTime).toLocaleTimeString()}
              </p>
            )}
            {overlay.message && !overlay.attendeeName && (
              <p className="text-sm mt-2 opacity-80 text-center px-8">{overlay.message}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
