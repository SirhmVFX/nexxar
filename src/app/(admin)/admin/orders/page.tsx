"use client";

import { useState } from "react";
import { db } from "@/lib/firebase/client";
import { collection, getDocs, query, where, limit } from "firebase/firestore";
import { Search, Mail } from "lucide-react";
import { toast } from "sonner";

interface OrderResult {
  id: string;
  attendeeEmail: string;
  totalKobo: number;
  status: string;
  paystackReference: string;
  createdAt: string;
}

function formatNGN(kobo: number) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);
}

export default function AdminOrdersPage() {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<OrderResult[]>([]);
  const [loading, setLoading] = useState(false);

  const handleSearch = async () => {
    if (!search.trim()) return;
    setLoading(true);
    try {
      // Try matching by email
      const emailSnap = await getDocs(
        query(
          collection(db, "orders"),
          where("guestEmail", "==", search.trim()),
          limit(20)
        )
      );

      const rows: OrderResult[] = emailSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          attendeeEmail: (data.guestEmail as string) ?? "",
          totalKobo: (data.totalKobo as number) ?? 0,
          status: data.status as string,
          paystackReference: data.paystackReference as string,
          createdAt: data.createdAt?.toDate
            ? (data.createdAt.toDate() as Date).toLocaleDateString("en-NG", {
              day: "numeric",
              month: "short",
            })
            : "",
        };
      });

      setResults(rows);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async (orderId: string) => {
    try {
      const res = await fetch(`/api/tickets/${orderId}/email`, { method: "POST" });
      if (res.ok) toast.success("Ticket email resent");
      else toast.error("Failed to resend");
    } catch {
      toast.error("Failed to resend");
    }
  };

  return (
    <div className="p-4 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Orders</h1>

      <div className="flex gap-2 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void handleSearch(); }}
            placeholder="Search by email or reference…"
            className="w-full border border-gray-200 rounded-xl pl-9 pr-4 py-2.5 text-sm outline-none focus:border-black"
          />
        </div>
        <button
          onClick={() => void handleSearch()}
          disabled={loading}
          className="bg-black text-white px-4 rounded-xl text-sm font-semibold"
        >
          Search
        </button>
      </div>

      {results.length > 0 && (
        <div className="border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Order ID</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Email</th>
                <th className="text-right px-3 py-2 font-medium text-gray-500">Amount</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Status</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Date</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {results.map((o) => (
                <tr key={o.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 font-mono text-xs text-gray-500">{o.id.substring(0, 8)}…</td>
                  <td className="px-3 py-2">{o.attendeeEmail}</td>
                  <td className="px-3 py-2 text-right font-semibold">{formatNGN(o.totalKobo)}</td>
                  <td className="px-3 py-2">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${o.status === "paid" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                      {o.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-400">{o.createdAt}</td>
                  <td className="px-3 py-2">
                    <button
                      onClick={() => void handleResend(o.id)}
                      className="p-1.5 hover:bg-gray-100 rounded-lg"
                      title="Resend ticket"
                    >
                      <Mail className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {results.length === 0 && search && !loading && (
        <p className="text-center text-gray-400 py-10 text-sm">No orders found</p>
      )}
    </div>
  );
}
