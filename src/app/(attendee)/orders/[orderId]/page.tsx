"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/firebase/client";
import { doc, onSnapshot } from "firebase/firestore";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { QRCodeSVG } from "qrcode.react";
import { use } from "react";

interface TicketData {
  id: string;
  ticketTypeName: string;
  attendeeName: string;
  attendeeEmail: string;
  status: string;
  qrToken: string;
  eventId: string;
}

interface OrderData {
  id: string;
  status: string;
  fulfillmentStatus: string;
  eventId: string;
  totalKobo: number;
  currency: string;
  createdAt: { _seconds: number } | null;
}

export default function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = use(params);
  const router = useRouter();
  const [order, setOrder] = useState<OrderData | null>(null);
  const [tickets, setTickets] = useState<TicketData[]>([]);
  const [eventName, setEventName] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const orderRef = doc(db, "orders", orderId);
    const unsub = onSnapshot(orderRef, async (snap) => {
      if (!snap.exists()) {
        setLoading(false);
        return;
      }
      const data = { id: snap.id, ...snap.data() } as OrderData;
      setOrder(data);

      if (data.status === "pending") {
        // Still pending — redirect to status page
        router.replace(`/checkout/${orderId}`);
        return;
      }

      setLoading(false);

      // Load event name via API
      try {
        const { getDoc, doc: firestoreDoc } = await import("firebase/firestore");
        const { db: firestoreDb } = await import("@/lib/firebase/client");
        const eventSnap = await getDoc(firestoreDoc(firestoreDb, "events", data.eventId));
        if (eventSnap.exists()) {
          setEventName((eventSnap.data().title as string) ?? "");
        }
      } catch {
        // non-critical
      }
    });

    // Load tickets
    const loadTickets = async () => {
      const { query, collection, where, getDocs } = await import("firebase/firestore");
      const { db: firestoreDb } = await import("@/lib/firebase/client");
      try {
        const q = query(
          collection(firestoreDb, "tickets"),
          where("orderId", "==", orderId)
        );
        const snap = await getDocs(q);
        setTickets(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as TicketData));
      } catch {
        // non-critical
      }
    };
    loadTickets();

    return () => unsub();
  }, [orderId, router]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Spinner />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-text-secondary">Order not found.</p>
        <Button onClick={() => router.push("/")}>Back to Home</Button>
      </div>
    );
  }

  if (order.fulfillmentStatus === "pending") {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <Spinner className="mx-auto" />
        <h1 className="text-xl font-bold">Issuing your tickets…</h1>
        <p className="text-sm text-text-secondary">
          Payment confirmed. We&apos;re generating your tickets now.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-6 pb-32 space-y-6">
      {/* Success banner */}
      <div className="bg-black dark:bg-white text-white dark:text-black rounded-2xl p-5 text-center">
        <div className="text-3xl mb-2">🎉</div>
        <h1 className="text-lg font-bold">You&apos;re going!</h1>
        {eventName && <p className="text-sm opacity-80 mt-1">{eventName}</p>}
        <p className="text-xs opacity-60 mt-1">Order #{orderId.slice(0, 8).toUpperCase()}</p>
      </div>

      {/* Tickets */}
      <div className="space-y-4">
        <h2 className="font-bold">Your Tickets</h2>
        {tickets.length === 0 ? (
          <p className="text-sm text-text-secondary">Tickets are being prepared…</p>
        ) : (
          tickets.map((ticket) => (
            <div
              key={ticket.id}
              className="border border-border rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold text-sm">{ticket.ticketTypeName}</p>
                  <p className="text-xs text-text-secondary">{ticket.attendeeName}</p>
                </div>
                <Badge
                  variant={ticket.status === "valid" ? "default" : "secondary"}
                >
                  {ticket.status}
                </Badge>
              </div>

              {/* QR Code */}
              <div className="flex justify-center py-2">
                <QRCodeSVG
                  value={`${ticket.id}|${ticket.qrToken}`}
                  size={160}
                  level="H"
                  className="rounded-lg"
                />
              </div>

              <p className="text-xs text-text-secondary text-center font-mono">
                {ticket.id}
              </p>

              <div className="flex gap-2">
                <Link href={`/tickets/${ticket.id}`} className="flex-1">
                  <Button variant="outline" size="sm" className="w-full">
                    View Ticket
                  </Button>
                </Link>
                <a
                  href={`/api/tickets/${ticket.id}/pdf`}
                  className="flex-1"
                  target="_blank"
                  rel="noreferrer"
                >
                  <Button variant="outline" size="sm" className="w-full">
                    Download PDF
                  </Button>
                </a>
              </div>
            </div>
          ))
        )}
      </div>

      <Link href="/tickets">
        <Button className="w-full">View My Tickets</Button>
      </Link>
    </div>
  );
}
