"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface TicketTypeClient {
  id: string;
  name: string;
  description?: string;
  priceKobo: number;
  quantity: number;
  soldCount: number;
  minPerOrder: number;
  maxPerOrder: number;
  isFree: boolean;
}

export interface TicketSelection {
  ticketTypeId: string;
  quantity: number;
}

interface TicketSelectorProps {
  ticketTypes: TicketTypeClient[];
  onSelectionChange?: (selections: TicketSelection[]) => void;
  onGetTickets?: (selections: TicketSelection[], promoCode: string, discountKobo: number, paystackFeeKobo: number) => void;
  eventId: string;
}

/** Paystack NGN fee: 1.5% + ₦100, capped at ₦2,000, waived for free orders. */
function calcPaystackFeeKobo(amountKobo: number): number {
  if (amountKobo === 0) return 0;
  const fee = Math.round(amountKobo * 0.015) + 10000; // 1.5% + ₦100 (in kobo)
  return Math.min(fee, 200000); // cap at ₦2,000
}

function formatPrice(kobo: number): string {
  if (kobo === 0) return "Free";
  return `₦${(kobo / 100).toLocaleString("en-NG")}`;
}

export function TicketSelector({
  ticketTypes,
  onSelectionChange,
  onGetTickets,
  eventId,
}: TicketSelectorProps) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [promoCode, setPromoCode] = useState("");
  const [promoStatus, setPromoStatus] = useState<
    "idle" | "loading" | "valid" | "invalid"
  >("idle");
  const [promoError, setPromoError] = useState("");
  const [discountKobo, setDiscountKobo] = useState(0);

  function setQty(ttId: string, qty: number) {
    const updated = { ...quantities, [ttId]: qty };
    setQuantities(updated);
    const selections = Object.entries(updated)
      .filter(([, q]) => q > 0)
      .map(([id, q]) => ({ ticketTypeId: id, quantity: q }));
    onSelectionChange?.(selections);
  }

  const subtotalBeforeDiscountKobo = ticketTypes.reduce((sum, tt) => {
    return sum + tt.priceKobo * (quantities[tt.id] ?? 0);
  }, 0);

  const postDiscountKobo = Math.max(0, subtotalBeforeDiscountKobo - discountKobo);
  const paystackFeeKobo = calcPaystackFeeKobo(postDiscountKobo);
  const totalKobo = postDiscountKobo + paystackFeeKobo;

  const hasSelection = Object.values(quantities).some((q) => q > 0);
  const router = useRouter();

  async function handleApplyPromo() {
    if (!promoCode.trim()) return;
    setPromoStatus("loading");
    setPromoError("");
    try {
      const res = await fetch("/api/promo-codes/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: promoCode.trim(),
          eventId,
          subtotalKobo: subtotalBeforeDiscountKobo,
        }),
      });
      const data = await res.json();
      if (data.valid) {
        setPromoStatus("valid");
        setDiscountKobo(data.discountKobo ?? 0);
      } else {
        setPromoStatus("invalid");
        setPromoError(data.error ?? "Invalid promo code");
        setDiscountKobo(0);
      }
    } catch {
      setPromoStatus("invalid");
      setPromoError("Could not apply promo code");
    }
  }

  async function handleGetTickets() {
    if (!hasSelection) return;
    const selections = Object.entries(quantities)
      .filter(([, q]) => q > 0)
      .map(([id, q]) => ({ ticketTypeId: id, quantity: q }));

    if (onGetTickets) {
      onGetTickets(selections, promoCode, discountKobo, paystackFeeKobo);
      return;
    }

    // Default: reserve and navigate to checkout
    try {
      const res = await fetch("/api/checkout/reserve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, items: selections }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error ?? "Could not reserve tickets");
        return;
      }

      // Build items with names and prices for the checkout page
      const enrichedItems = selections.map((s) => {
        const tt = ticketTypes.find((t) => t.id === s.ticketTypeId);
        return {
          ticketTypeId: s.ticketTypeId,
          ticketTypeName: tt?.name ?? s.ticketTypeId,
          quantity: s.quantity,
          unitPriceKobo: tt?.priceKobo ?? 0,
        };
      });

      const params = new URLSearchParams({
        reservationId: data.reservationId,
        eventId,
        expiresAt: data.expiresAt,
        items: encodeURIComponent(JSON.stringify(enrichedItems)),
        price: encodeURIComponent(JSON.stringify(data.priceSummary)),
      });

      router.push(`/checkout?${params.toString()}`);
    } catch {
      alert("Could not reserve tickets. Please try again.");
    }
  }

  return (
    <div className="space-y-3">
      {ticketTypes.map((tt) => {
        const available = tt.quantity - tt.soldCount;
        const qty = quantities[tt.id] ?? 0;
        const maxBuy = Math.min(tt.maxPerOrder, available);
        const isSoldOut = available <= 0;

        return (
          <div
            key={tt.id}
            className="border border-border rounded-2xl p-4 bg-white dark:bg-black"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm">{tt.name}</p>
                {tt.description && (
                  <p className="text-xs text-text-secondary mt-0.5 line-clamp-2">
                    {tt.description}
                  </p>
                )}
                <p className="text-sm font-semibold mt-1">
                  {formatPrice(tt.priceKobo)}
                </p>
                {isSoldOut && (
                  <p className="text-xs text-red-500 mt-0.5">Sold out</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={qty <= 0 || isSoldOut}
                  onClick={() => setQty(tt.id, Math.max(0, qty - 1))}
                  className="w-8 h-8 rounded-full border border-border flex items-center justify-center text-lg font-semibold disabled:opacity-40 hover:bg-surface"
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span className="w-6 text-center text-sm font-semibold">
                  {qty}
                </span>
                <button
                  type="button"
                  disabled={qty >= maxBuy || isSoldOut}
                  onClick={() =>
                    setQty(tt.id, Math.min(maxBuy, qty + 1))
                  }
                  className="w-8 h-8 rounded-full border border-border flex items-center justify-center text-lg font-semibold disabled:opacity-40 hover:bg-surface"
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        );
      })}

      {/* Promo code */}
      {hasSelection && (
        <div className="border border-border rounded-2xl p-4 bg-white dark:bg-black space-y-2">
          <p className="text-sm font-semibold">Promo Code</p>
          <div className="flex gap-2">
            <Input
              value={promoCode}
              onChange={(e) => {
                setPromoCode(e.target.value.toUpperCase());
                setPromoStatus("idle");
                setDiscountKobo(0);
              }}
              placeholder="Enter code"
              className="flex-1"
              disabled={promoStatus === "loading"}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={handleApplyPromo}
              disabled={!promoCode.trim() || promoStatus === "loading"}
            >
              Apply
            </Button>
          </div>
          {promoStatus === "valid" && (
            <p className="text-xs text-valid">
              ✓ Code applied — ₦{(discountKobo / 100).toLocaleString()} off
            </p>
          )}
          {promoStatus === "invalid" && (
            <p className="text-xs text-invalid">{promoError}</p>
          )}
        </div>
      )}

      {/* Summary */}
      {hasSelection && (
        <div className="border border-border rounded-2xl p-4 bg-white dark:bg-black space-y-1">
          <div className="flex justify-between text-sm">
            <span>Subtotal</span>
            <span>₦{(subtotalBeforeDiscountKobo / 100).toLocaleString()}</span>
          </div>
          {discountKobo > 0 && (
            <div className="flex justify-between text-sm text-valid">
              <span>Discount</span>
              <span>−₦{(discountKobo / 100).toLocaleString()}</span>
            </div>
          )}
          {paystackFeeKobo > 0 && (
            <div className="flex justify-between text-sm text-text-secondary">
              <span>Paystack fee</span>
              <span>₦{(paystackFeeKobo / 100).toLocaleString()}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold border-t border-border pt-2 mt-2">
            <span>Total</span>
            <span>₦{(totalKobo / 100).toLocaleString()}</span>
          </div>
        </div>
      )}

      <Button
        className="w-full"
        disabled={!hasSelection}
        onClick={handleGetTickets}
      >
        {hasSelection ? "Get Tickets" : "Select Tickets"}
      </Button>
    </div>
  );
}
