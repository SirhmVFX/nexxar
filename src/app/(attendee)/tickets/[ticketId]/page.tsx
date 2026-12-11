"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { db } from "@/lib/firebase/client";
import { doc, onSnapshot } from "firebase/firestore";
import { QRCodeSVG } from "qrcode.react";
import { Spinner } from "@/components/ui/spinner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { use } from "react";

interface TicketData {
  id: string;
  ticketTypeName: string;
  attendeeName: string;
  attendeeEmail: string;
  status: "valid" | "used" | "cancelled" | "refunded" | "transferred";
  qrToken: string;
  eventId: string;
  priceKobo: number;
  currency: string;
  issuedAt: { _seconds: number } | null;
}

interface EventData {
  title: string;
  coverImage?: string;
  startDate?: { _seconds: number };
  venueName?: string;
  venueAddress?: string;
  venueType: string;
}

function formatKobo(kobo: number): string {
  if (kobo === 0) return "Free";
  return `₦${(kobo / 100).toLocaleString("en-NG")}`;
}

export default function TicketDetailPage({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  const { ticketId } = use(params);
  const router = useRouter();
  const [ticket, setTicket] = useState<TicketData | null>(null);
  const [event, setEvent] = useState<EventData | null>(null);
  const [loading, setLoading] = useState(true);

  // Wake lock
  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    if (typeof navigator !== "undefined" && "wakeLock" in navigator) {
      (navigator.wakeLock as WakeLock).request("screen").then((lock) => {
        wakeLock = lock;
      }).catch(() => { });
    }
    return () => {
      wakeLock?.release().catch(() => { });
    };
  }, []);

  // Screen brightness boost (white background fallback handled via CSS)
  useEffect(() => {
    const prevBg = document.body.style.backgroundColor;
    document.body.style.backgroundColor = "#ffffff";
    return () => {
      document.body.style.backgroundColor = prevBg;
    };
  }, []);

  useEffect(() => {
    const ticketRef = doc(db, "tickets", ticketId);
    const unsub = onSnapshot(ticketRef, async (snap) => {
      if (!snap.exists()) {
        setLoading(false);
        return;
      }
      const data = { id: snap.id, ...snap.data() } as TicketData;
      setTicket(data);
      setLoading(false);

      // Load event
      try {
        const { getDoc, doc: firestoreDoc } = await import("firebase/firestore");
        const { db: firestoreDb } = await import("@/lib/firebase/client");
        const eSnap = await getDoc(firestoreDoc(firestoreDb, "events", data.eventId));
        if (eSnap.exists()) {
          setEvent(eSnap.data() as EventData);
        }
      } catch {
        // non-critical
      }
    });
    return () => unsub();
  }, [ticketId]);

  async function handleShare() {
    if (typeof navigator?.share === "function") {
      try {
        await navigator.share({
          title: event?.title ?? "My Ticket",
          text: `My ticket for ${event?.title ?? "the event"}`,
          url: window.location.href,
        });
      } catch {
        // user cancelled share
      }
    } else {
      await navigator.clipboard.writeText(window.location.href);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Spinner />
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-text-secondary">Ticket not found.</p>
        <Button onClick={() => router.push("/tickets")}>My Tickets</Button>
      </div>
    );
  }

  const statusVariant =
    ticket.status === "valid"
      ? "valid"
      : ticket.status === "used"
        ? "secondary"
        : "invalid";

  const statusLabel =
    ticket.status === "valid"
      ? "Valid"
      : ticket.status === "used"
        ? "Used"
        : ticket.status.charAt(0).toUpperCase() + ticket.status.slice(1);

  const eventDate = event?.startDate?._seconds
    ? new Date(event.startDate._seconds * 1000).toLocaleDateString("en-NG", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    })
    : "";

  const venue =
    event?.venueType === "physical"
      ? event?.venueName ?? event?.venueAddress ?? ""
      : "Online Event";

  return (
    <div className="max-w-lg mx-auto px-4 py-6 pb-32 space-y-5">
      <div className="flex items-center gap-3 mb-2">
        <button onClick={() => router.back()} className="text-sm font-medium underline">
          ← Back
        </button>
        <h1 className="text-lg font-bold flex-1">Your Ticket</h1>
        <Badge variant={statusVariant as "valid" | "invalid" | "default" | "outline" | "secondary" | "attention"}>
          {statusLabel}
        </Badge>
      </div>

      {/* Event info */}
      {event && (
        <div className="border border-border rounded-2xl p-4 space-y-1">
          <p className="font-bold text-base">{event.title}</p>
          {eventDate && <p className="text-sm text-text-secondary">📅 {eventDate}</p>}
          {venue && <p className="text-sm text-text-secondary">📍 {venue}</p>}
        </div>
      )}

      {/* QR Code — large, centered, white background */}
      <div className="bg-white rounded-2xl p-6 flex flex-col items-center gap-4 border border-border">
        <QRCodeSVG
          value={`${ticket.id}|${ticket.qrToken}`}
          size={240}
          level="H"
          className="rounded-lg"
          bgColor="#ffffff"
          fgColor="#000000"
        />
        <p className="text-xs text-gray-500 font-mono text-center break-all">
          {ticket.id}
        </p>
      </div>

      {/* Ticket details */}
      <div className="border border-border rounded-2xl divide-y divide-border">
        <div className="flex justify-between px-4 py-3">
          <span className="text-sm text-text-secondary">Ticket Type</span>
          <span className="text-sm font-semibold">{ticket.ticketTypeName}</span>
        </div>
        <div className="flex justify-between px-4 py-3">
          <span className="text-sm text-text-secondary">Attendee</span>
          <span className="text-sm font-semibold">{ticket.attendeeName}</span>
        </div>
        <div className="flex justify-between px-4 py-3">
          <span className="text-sm text-text-secondary">Email</span>
          <span className="text-sm font-semibold truncate max-w-[180px]">
            {ticket.attendeeEmail}
          </span>
        </div>
        <div className="flex justify-between px-4 py-3">
          <span className="text-sm text-text-secondary">Price</span>
          <span className="text-sm font-semibold">{formatKobo(ticket.priceKobo)}</span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <a
          href={`/api/tickets/${ticket.id}/pdf`}
          target="_blank"
          rel="noreferrer"
          className="flex-1"
        >
          <Button variant="outline" className="w-full">
            Download PDF
          </Button>
        </a>
        <Button variant="outline" className="flex-1" onClick={handleShare}>
          Share Ticket
        </Button>
      </div>
    </div>
  );
}

// WakeLock type shim (not in all TS libs)
interface WakeLockSentinel {
  release(): Promise<void>;
}
interface WakeLock {
  request(type: string): Promise<WakeLockSentinel>;
}
