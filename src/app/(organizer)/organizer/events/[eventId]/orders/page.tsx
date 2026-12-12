"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { db } from "@/lib/firebase/client";
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
  limit,
  startAfter,
  QueryDocumentSnapshot,
  DocumentData,
} from "firebase/firestore";
import { Search, RefreshCw, Mail } from "lucide-react";
import { LoadingScreen } from "@/components/common/LoadingScreen";
import { toast } from "sonner";

interface OrderRow {
  id: string;
  attendeeEmail: string;
  attendeeName: string;
  ticketTypes: string;
  totalKobo: number;
  status: string;
  createdAt: string;
  paystackReference: string;
}

const PAGE_SIZE = 20;

function formatNGN(kobo: number) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);
}

export default function OrdersPage() {
  const params = useParams();
  const eventId = params.eventId as string;

  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [refundTarget, setRefundTarget] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pendingRefundOrderId, setPendingRefundOrderId] = useState<string | null>(null);

  const loadOrders = useCallback(
    async (cursor: QueryDocumentSnapshot<DocumentData> | null = null) => {
      setLoading(true);
      try {
        let q = query(
          collection(db, "orders"),
          where("eventId", "==", eventId),
          orderBy("createdAt", "desc"),
          limit(PAGE_SIZE)
        );
        if (cursor) q = query(q, startAfter(cursor));

        const snap = await getDocs(q);
        const rows: OrderRow[] = snap.docs.map((d) => {
          const data = d.data();
          const items = data.items as Array<{ ticketTypeName: string; quantity: number }>;
          return {
            id: d.id,
            attendeeEmail: (data.guestEmail as string) ?? "",
            attendeeName:
              (data.attendeeDetails as Array<{ attendeeName: string }>)?.[0]?.attendeeName ?? "",
            ticketTypes: items.map((i) => `${i.ticketTypeName} ×${i.quantity}`).join(", "),
            totalKobo: (data.totalKobo as number) ?? 0,
            status: data.status as string,
            createdAt: data.createdAt?.toDate
              ? (data.createdAt.toDate() as Date).toLocaleDateString("en-NG", {
                day: "numeric",
                month: "short",
              })
              : "",
            paystackReference: data.paystackReference as string,
          };
        });

        if (cursor) {
          setOrders((prev) => [...prev, ...rows]);
        } else {
          setOrders(rows);
        }

        setLastDoc(snap.docs[snap.docs.length - 1] ?? null);
        setHasMore(snap.docs.length === PAGE_SIZE);
      } finally {
        setLoading(false);
      }
    },
    [eventId]
  );

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const filtered = orders.filter((o) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      o.attendeeEmail.toLowerCase().includes(q) ||
      o.attendeeName.toLowerCase().includes(q) ||
      o.id.toLowerCase().includes(q) ||
      o.paystackReference.toLowerCase().includes(q)
    );
  });

  const handleResendTicket = async (orderId: string) => {
    try {
      const res = await fetch(`/api/tickets/${orderId}/email`, { method: "POST" });
      if (res.ok) toast.success("Ticket email resent");
      else toast.error("Failed to resend ticket");
    } catch {
      toast.error("Failed to resend ticket");
    }
  };

  const handleRefund = async (orderId: string) => {
    setRefundTarget(orderId);
    setPendingRefundOrderId(orderId);
    setShowConfirm(true);
  };

  const confirmRefund = async () => {
    if (!pendingRefundOrderId) return;
    setShowConfirm(false);
    try {
      const res = await fetch("/api/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: pendingRefundOrderId }),
      });
      if (res.ok) {
        toast.success("Refund initiated");
        setOrders((prev) =>
          prev.map((o) =>
            o.id === pendingRefundOrderId ? { ...o, status: "refunded" } : o
          )
        );
      } else {
        const err = (await res.json()) as { error?: string };
        toast.error(err.error ?? "Refund failed");
      }
    } catch {
      toast.error("Refund failed");
    } finally {
      setRefundTarget(null);
      setPendingRefundOrderId(null);
    }
  };

  if (loading && orders.length === 0) return <LoadingScreen />;

  return (
    <div className="p-4 max-w-4xl mx-auto">
      <h1 className="text-xl font-bold mb-4">Orders</h1>

      {/* Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by email, name, order ID…"
          className="w-full border border-gray-200 rounded-xl pl-9 pr-4 py-2.5 text-sm outline-none focus:border-black"
        />
      </div>

      {/* Table */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Order ID</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Attendee</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Tickets</th>
                <th className="text-right px-3 py-2 font-medium text-gray-500">Amount</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Status</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Date</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((order) => (
                <tr key={order.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 font-mono text-xs text-gray-500">
                    {order.id.substring(0, 8)}…
                  </td>
                  <td className="px-3 py-2">
                    <p className="font-medium">{order.attendeeName || "—"}</p>
                    <p className="text-xs text-gray-400">{order.attendeeEmail}</p>
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-500 max-w-[160px] truncate">
                    {order.ticketTypes}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold">
                    {formatNGN(order.totalKobo)}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${order.status === "paid"
                          ? "bg-green-100 text-green-700"
                          : order.status === "refunded"
                            ? "bg-red-100 text-red-600"
                            : "bg-gray-100 text-gray-500"
                        }`}
                    >
                      {order.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-400">{order.createdAt}</td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1">
                      <button
                        onClick={() => void handleResendTicket(order.id)}
                        className="p-1.5 hover:bg-gray-100 rounded-lg"
                        title="Resend ticket"
                      >
                        <Mail className="w-3.5 h-3.5" />
                      </button>
                      {order.status === "paid" && (
                        <button
                          onClick={() => void handleRefund(order.id)}
                          disabled={refundTarget === order.id}
                          className="p-1.5 hover:bg-red-50 rounded-lg text-red-500"
                          title="Issue refund"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-gray-400">
                    No orders found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {hasMore && !search && (
        <button
          onClick={() => void loadOrders(lastDoc)}
          className="mt-4 w-full border border-gray-200 rounded-xl py-2.5 text-sm text-gray-600 hover:bg-gray-50"
        >
          Load more
        </button>
      )}

      {/* Refund confirmation sheet */}
      {showConfirm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end justify-center">
          <div className="bg-white w-full max-w-md rounded-t-3xl p-6 space-y-4">
            <h3 className="text-lg font-bold">Confirm Refund</h3>
            <p className="text-sm text-gray-500">
              This will initiate a full refund via Paystack and cancel the tickets. This
              action cannot be undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => { setShowConfirm(false); setPendingRefundOrderId(null); }}
                className="flex-1 border border-gray-200 rounded-xl py-3 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                onClick={() => void confirmRefund()}
                className="flex-1 bg-red-500 text-white rounded-xl py-3 text-sm font-semibold"
              >
                Confirm Refund
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
