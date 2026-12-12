"use client";

import { useState, useCallback, useRef } from "react";
import { useAuth } from "@/lib/auth/useAuth";
import { CheckCircle, XCircle, AlertCircle, ArrowLeft } from "lucide-react";
import Link from "next/link";
import QRScannerDefault from "@/components/scanner/QRScanner";

type ScanResult = "idle" | "loading" | "success" | "already_used" | "invalid" | "wrong_event";

interface ScanResponse {
  result: ScanResult;
  attendeeName?: string;
  ticketTypeName?: string;
  message?: string;
}

interface ScanPageProps {
  eventId: string;
}

const resultConfig: Record<
  Exclude<ScanResult, "idle" | "loading">,
  { bg: string; icon: React.ElementType; text: string; label: string }
> = {
  success: {
    bg: "bg-[#16a34a]",
    icon: CheckCircle,
    text: "text-white",
    label: "VALID",
  },
  already_used: {
    bg: "bg-[#d97706]",
    icon: AlertCircle,
    text: "text-white",
    label: "ALREADY USED",
  },
  invalid: {
    bg: "bg-[#dc2626]",
    icon: XCircle,
    text: "text-white",
    label: "INVALID",
  },
  wrong_event: {
    bg: "bg-[#dc2626]",
    icon: XCircle,
    text: "text-white",
    label: "WRONG EVENT",
  },
};

export function ScanPage({ eventId }: ScanPageProps) {
  const { user } = useAuth();
  const [scanResult, setScanResult] = useState<ScanResult>("idle");
  const [scanData, setScanData] = useState<ScanResponse | null>(null);
  const cooldownRef = useRef(false);
  const [scannerActive, setScannerActive] = useState(true);

  const handleDecode = useCallback(
    async (raw: string) => {
      if (cooldownRef.current || scanResult === "loading") return;
      cooldownRef.current = true;
      setScannerActive(false);
      setScanResult("loading");

      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (user) {
          const token = await user.getIdToken();
          headers["Authorization"] = `Bearer ${token}`;
        }

        const res = await fetch("/api/checkin", {
          method: "POST",
          headers,
          body: JSON.stringify({ qrData: raw, eventId }),
        });

        const data = (await res.json()) as ScanResponse;
        setScanData(data);
        setScanResult(data.result as ScanResult);
      } catch {
        setScanResult("invalid");
        setScanData({ result: "invalid", message: "Network error. Try again." });
      }

      // Auto-reset after 3 seconds
      setTimeout(() => {
        setScanResult("idle");
        setScanData(null);
        cooldownRef.current = false;
        setScannerActive(true);
      }, 3000);
    },
    [user, eventId, scanResult]
  );

  const isScanning = scanResult === "idle";
  const resultKey = scanResult !== "idle" && scanResult !== "loading"
    ? scanResult
    : null;
  const config = resultKey ? resultConfig[resultKey] : null;

  return (
    <div className="fixed inset-0 bg-black flex flex-col">
      {/* Top bar */}
      <div className="absolute top-0 left-0 right-0 z-20 flex items-center gap-3 px-4 pt-safe-area-pt pb-3 bg-gradient-to-b from-black/60 to-transparent">
        <Link
          href="/volunteer/events"
          className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white"
          aria-label="Back"
        >
          <ArrowLeft size={20} />
        </Link>
        <div>
          <p className="text-white font-semibold text-sm">Scan Tickets</p>
          <p className="text-white/60 text-xs">Point camera at QR code</p>
        </div>
      </div>

      {/* Scanner */}
      <div className="absolute inset-0">
        <QRScannerDefault onDecode={handleDecode} active={scannerActive} />
      </div>

      {/* Loading overlay */}
      {scanResult === "loading" && (
        <div className="absolute inset-0 z-30 bg-black/50 flex items-center justify-center">
          <div className="bg-white rounded-2xl px-8 py-6 text-center">
            <div className="w-8 h-8 border-2 border-black border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="font-semibold text-sm">Checking ticket…</p>
          </div>
        </div>
      )}

      {/* Result overlay */}
      {config && (
        <div
          className={`absolute inset-0 z-30 ${config.bg} flex flex-col items-center justify-center gap-5 p-8`}
        >
          <config.icon size={80} className={config.text} />
          <div className="text-center">
            <p className={`text-4xl font-black ${config.text}`}>{config.label}</p>
            {scanData?.attendeeName && (
              <p className={`text-xl font-semibold mt-3 ${config.text}`}>
                {scanData.attendeeName}
              </p>
            )}
            {scanData?.ticketTypeName && (
              <p className={`text-base opacity-80 mt-1 ${config.text}`}>
                {scanData.ticketTypeName}
              </p>
            )}
            {scanData?.message && (
              <p className={`text-sm opacity-70 mt-2 ${config.text}`}>
                {scanData.message}
              </p>
            )}
          </div>
          <p className={`text-sm opacity-50 mt-4 ${config.text}`}>
            Resuming in 3 seconds…
          </p>
        </div>
      )}

      {/* Idle hint */}
      {isScanning && (
        <div className="absolute bottom-8 left-0 right-0 z-20 flex justify-center px-4">
          <div className="bg-black/50 backdrop-blur rounded-2xl px-5 py-3 text-center">
            <p className="text-white text-sm font-medium">Align QR code within the frame</p>
          </div>
        </div>
      )}
    </div>
  );
}
