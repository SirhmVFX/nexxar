"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { db } from "@/lib/firebase/client";
import { doc, onSnapshot } from "firebase/firestore";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { use } from "react";

interface OrderData {
  status: string;
  fulfillmentStatus: string;
}

export default function CheckoutStatusPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = use(params);
  const router = useRouter();
  const [order, setOrder] = useState<OrderData | null>(null);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const orderRef = doc(db, "orders", orderId);
    const unsub = onSnapshot(
      orderRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as OrderData;
        setOrder(data);

        if (data.status === "paid") {
          router.replace(`/orders/${orderId}`);
        }
      },
      (err) => {
        console.error("Order listener error:", err);
      }
    );

    // Timeout after 2 minutes
    const timeout = setTimeout(() => setTimedOut(true), 2 * 60 * 1000);

    return () => {
      unsub();
      clearTimeout(timeout);
    };
  }, [orderId, router]);

  if (order?.status === "failed" || timedOut) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <div className="text-4xl">❌</div>
        <h1 className="text-xl font-bold">Payment not confirmed</h1>
        <p className="text-sm text-text-secondary">
          We could not confirm your payment. If money left your account, it will be refunded within 3–5 business days.
        </p>
        <Button onClick={() => router.push("/")}>Back to Home</Button>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
      <Spinner className="mx-auto" />
      <h1 className="text-xl font-bold">Confirming your payment…</h1>
      <p className="text-sm text-text-secondary">
        This usually takes a few seconds. Please don&apos;t close this page.
      </p>
    </div>
  );
}
