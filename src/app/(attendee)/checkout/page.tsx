"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import { trackCheckoutStarted, trackPaymentSuccess, trackPaymentFailed } from "@/lib/analytics";

interface PriceSummary {
  subtotalKobo: number;
  platformFeeKobo: number;
  paystackFeeKobo: number;
  totalKobo: number;
  promoDiscountKobo: number;
  currency: string;
}

interface AttendeeDetail {
  ticketTypeId: string;
  ticketTypeName: string;
  attendeeName: string;
  attendeeEmail: string;
}

function formatKobo(kobo: number): string {
  return `₦${(kobo / 100).toLocaleString("en-NG")}`;
}

function CountdownTimer({
  expiresAt,
  onExpire,
}: {
  expiresAt: string;
  onExpire: () => void;
}) {
  const [remaining, setRemaining] = useState(() =>
    Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))
  );

  useEffect(() => {
    if (remaining <= 0) {
      onExpire();
      return;
    }
    const timer = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          clearInterval(timer);
          onExpire();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresAt, onExpire, remaining]);

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const isUrgent = remaining < 60;

  return (
    <div
      className={`text-sm font-semibold tabular-nums ${isUrgent ? "text-red-500" : "text-text-secondary"}`}
    >
      ⏱ {mins}:{secs.toString().padStart(2, "0")} reserved
    </div>
  );
}

function CheckoutContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(false);

  // From query params (populated by TicketSelector)
  const reservationId = searchParams.get("reservationId");
  const eventId = searchParams.get("eventId");
  const eventSlug = searchParams.get("eventSlug") ?? "";
  const expiresAt = searchParams.get("expiresAt") ?? "";

  // Parsed items from query
  const [items, setItems] = useState<{ ticketTypeId: string; ticketTypeName: string; quantity: number; unitPriceKobo: number }[]>([]);
  const [priceSummary, setPriceSummary] = useState<PriceSummary | null>(null);
  const [attendeeDetails, setAttendeeDetails] = useState<AttendeeDetail[]>([]);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [orderId, setOrderId] = useState<string | null>(null);

  // Parse items from query
  useEffect(() => {
    try {
      const itemsParam = searchParams.get("items");
      const priceParam = searchParams.get("price");
      if (itemsParam) setItems(JSON.parse(decodeURIComponent(itemsParam)));
      if (priceParam) setPriceSummary(JSON.parse(decodeURIComponent(priceParam)));
    } catch {
      // bad params
    }
  }, [searchParams]);

  // Pre-fill attendee details from items
  useEffect(() => {
    if (items.length === 0) return;
    const details: AttendeeDetail[] = [];
    for (const item of items) {
      for (let i = 0; i < item.quantity; i++) {
        details.push({
          ticketTypeId: item.ticketTypeId,
          ticketTypeName: item.ticketTypeName,
          attendeeName: i === 0 && user?.displayName ? user.displayName : "",
          attendeeEmail: i === 0 && user?.email ? user.email : "",
        });
      }
    }
    setAttendeeDetails(details);
  }, [items, user]);

  const handleExpiry = useCallback(() => {
    // Release reservation on expiry
    if (reservationId) {
      fetch("/api/checkout/release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reservationId }),
      }).catch(() => { });
    }
    toast.error("Your reservation expired. Please select tickets again.");
    if (eventSlug) router.push(`/events/${eventSlug}`);
    else router.push("/");
  }, [reservationId, eventSlug, router]);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (!user) return { "Content-Type": "application/json" };
    const token = await user.getIdToken();
    return { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
  }, [user]);

  async function handleInitiatePayment() {
    if (!reservationId) return;
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/checkout/initiate", {
        method: "POST",
        headers,
        body: JSON.stringify({ reservationId, attendeeDetails }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Could not initiate payment");
        setLoading(false);
        return;
      }
      setOrderId(data.orderId);
      trackCheckoutStarted(data.orderId);

      // Free / zero-total checkout — skip Paystack entirely
      if (priceSummary?.totalKobo === 0) {
        const freeRes = await fetch("/api/checkout/free-complete", {
          method: "POST",
          headers,
          body: JSON.stringify({ orderId: data.orderId }),
        });
        const freeData = await freeRes.json();
        if (!freeRes.ok) {
          toast.error(freeData.error ?? "Could not complete free checkout");
          setLoading(false);
          return;
        }
        trackPaymentSuccess(data.orderId);
        router.push(`/checkout/success?orderId=${freeData.orderId as string}`);
        return;
      }

      // Dynamically load Paystack inline
      const PaystackPop = await loadPaystackScript();
      if (!PaystackPop) {
        toast.error("Could not load payment gateway");
        setLoading(false);
        return;
      }

      const handler = PaystackPop.setup({
        key: data.paystackPublicKey,
        email: attendeeDetails[0]?.attendeeEmail ?? user?.email ?? "",
        amount: data.totalKobo,
        ref: data.paystackReference,
        currency: "NGN",
        onSuccess: () => {
          trackPaymentSuccess(data.orderId);
          router.push(`/checkout/${data.orderId}`);
        },
        onCancel: () => {
          trackPaymentFailed(data.orderId, "user_cancelled");
          toast.error("Payment cancelled");
          setLoading(false);
        },
      });
      handler.openIframe();
    } catch (err) {
      console.error(err);
      toast.error("Payment failed. Please try again.");
      setLoading(false);
    }
  }

  function loadPaystackScript(): Promise<PaystackPop | null> {
    return new Promise((resolve) => {
      if (typeof window === "undefined") return resolve(null);
      if ((window as unknown as { PaystackPop?: PaystackPop }).PaystackPop) {
        return resolve((window as unknown as { PaystackPop: PaystackPop }).PaystackPop);
      }
      const script = document.createElement("script");
      script.src = "https://js.paystack.co/v1/inline.js";
      script.onload = () =>
        resolve((window as unknown as { PaystackPop: PaystackPop }).PaystackPop ?? null);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
  }

  if (!reservationId || !eventId || items.length === 0) {
    return (
      <div className="max-w-lg mx-auto px-4 py-10 text-center">
        <p className="text-text-secondary">No active reservation. Please select tickets first.</p>
        <Button className="mt-4" onClick={() => router.push("/")}>
          Browse Events
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-6 pb-32">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          {step > 1 && (
            <button
              onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}
              className="text-sm font-medium underline"
            >
              ← Back
            </button>
          )}
          <h1 className="text-lg font-bold">
            {step === 1 ? "Order Summary" : step === 2 ? "Your Details" : "Review & Pay"}
          </h1>
        </div>
        {expiresAt && (
          <CountdownTimer expiresAt={expiresAt} onExpire={handleExpiry} />
        )}
      </div>

      {/* Step indicators */}
      <div className="flex gap-2 mb-6">
        {([1, 2, 3] as const).map((s) => (
          <div
            key={s}
            className={`flex-1 h-1.5 rounded-full transition-colors ${s <= step ? "bg-black dark:bg-white" : "bg-border"}`}
          />
        ))}
      </div>

      {/* Step 1: Order Summary */}
      {step === 1 && priceSummary && (
        <div className="space-y-4">
          <div className="border border-border rounded-2xl divide-y divide-border">
            {items.map((item, i) => (
              <div key={i} className="flex justify-between items-center px-4 py-3">
                <div>
                  <p className="text-sm font-semibold">{item.ticketTypeName}</p>
                  <p className="text-xs text-text-secondary">× {item.quantity}</p>
                </div>
                <p className="text-sm font-semibold">
                  {formatKobo(item.unitPriceKobo * item.quantity)}
                </p>
              </div>
            ))}
          </div>

          {/* Price breakdown */}
          <div className="border border-border rounded-2xl p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span>Subtotal</span>
              <span>{formatKobo(priceSummary.subtotalKobo + (priceSummary.promoDiscountKobo ?? 0))}</span>
            </div>
            {(priceSummary.promoDiscountKobo ?? 0) > 0 && (
              <div className="flex justify-between text-sm text-green-600">
                <span>Discount</span>
                <span>−{formatKobo(priceSummary.promoDiscountKobo)}</span>
              </div>
            )}
            {priceSummary.platformFeeKobo > 0 && (
              <div className="flex justify-between text-sm text-text-secondary">
                <span>Platform fee</span>
                <span>{formatKobo(priceSummary.platformFeeKobo)}</span>
              </div>
            )}
            {priceSummary.paystackFeeKobo > 0 && (
              <div className="flex justify-between text-sm text-text-secondary">
                <span>Processing fee</span>
                <span>{formatKobo(priceSummary.paystackFeeKobo)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-base pt-2 border-t border-border">
              <span>Total</span>
              <span>{formatKobo(priceSummary.totalKobo)}</span>
            </div>
          </div>

          <Button className="w-full" onClick={() => setStep(2)}>
            Continue
          </Button>
        </div>
      )}

      {/* Step 2: Attendee Details */}
      {step === 2 && (
        <div className="space-y-4">
          {attendeeDetails.map((detail, i) => (
            <div key={i} className="border border-border rounded-2xl p-4 space-y-3">
              <p className="text-sm font-semibold text-text-secondary">
                {detail.ticketTypeName} #{i + 1}
              </p>
              <div>
                <label className="text-xs font-medium mb-1 block">Full Name</label>
                <Input
                  value={detail.attendeeName}
                  onChange={(e) => {
                    const updated = [...attendeeDetails];
                    updated[i] = { ...updated[i], attendeeName: e.target.value };
                    setAttendeeDetails(updated);
                  }}
                  placeholder="Attendee full name"
                />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block">Email</label>
                <Input
                  type="email"
                  value={detail.attendeeEmail}
                  onChange={(e) => {
                    const updated = [...attendeeDetails];
                    updated[i] = { ...updated[i], attendeeEmail: e.target.value };
                    setAttendeeDetails(updated);
                  }}
                  placeholder="ticket@example.com"
                />
              </div>
            </div>
          ))}

          {/* T&C */}
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-0.5 rounded"
            />
            <span className="text-xs text-text-secondary leading-relaxed">
              I agree to the{" "}
              <a href="/terms" className="underline">
                Terms & Conditions
              </a>{" "}
              and understand the event&apos;s refund policy.
            </span>
          </label>

          <Button
            className="w-full"
            disabled={
              !acceptedTerms ||
              attendeeDetails.some((d) => !d.attendeeName || !d.attendeeEmail)
            }
            onClick={() => setStep(3)}
          >
            Review Order
          </Button>
        </div>
      )}

      {/* Step 3: Review & Pay */}
      {step === 3 && priceSummary && (
        <div className="space-y-4">
          <div className="border border-border rounded-2xl divide-y divide-border">
            {attendeeDetails.map((detail, i) => (
              <div key={i} className="px-4 py-3">
                <p className="text-sm font-semibold">{detail.attendeeName}</p>
                <p className="text-xs text-text-secondary">
                  {detail.ticketTypeName} · {detail.attendeeEmail}
                </p>
              </div>
            ))}
          </div>

          <div className="border border-border rounded-2xl p-4 space-y-2">
            {priceSummary.platformFeeKobo > 0 && (
              <div className="flex justify-between text-sm text-text-secondary">
                <span>Platform fee</span>
                <span>{formatKobo(priceSummary.platformFeeKobo)}</span>
              </div>
            )}
            {priceSummary.paystackFeeKobo > 0 && (
              <div className="flex justify-between text-sm text-text-secondary">
                <span>Processing fee</span>
                <span>{formatKobo(priceSummary.paystackFeeKobo)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-lg pt-2 border-t border-border">
              <span>Total</span>
              <span>{formatKobo(priceSummary.totalKobo)}</span>
            </div>
          </div>

          <Button
            className="w-full text-base py-6"
            disabled={loading}
            onClick={handleInitiatePayment}
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <Spinner size={16} /> Processing...
              </span>
            ) : (
              `Pay ${formatKobo(priceSummary.totalKobo)}`
            )}
          </Button>

          <p className="text-xs text-text-secondary text-center">
            Secured by Paystack. Card details never touch our servers.
          </p>
        </div>
      )}
    </div>
  );
}

// Type shim for Paystack inline SDK
interface PaystackPop {
  setup: (config: {
    key: string;
    email: string;
    amount: number;
    ref: string;
    currency: string;
    onSuccess: (tx: unknown) => void;
    onCancel: () => void;
  }) => { openIframe: () => void };
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center min-h-[60vh]"><Spinner /></div>}>
      <CheckoutContent />
    </Suspense>
  );
}
