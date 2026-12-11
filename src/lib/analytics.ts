"use client";

import type { Analytics } from "firebase/analytics";

let analyticsInstance: Analytics | null = null;

async function getAnalytics(): Promise<Analytics | null> {
  if (typeof window === "undefined") return null;
  try {
    const { getAnalytics: _getAnalytics, isSupported } = await import(
      "firebase/analytics"
    );
    const supported = await isSupported();
    if (!supported) return null;
    if (analyticsInstance) return analyticsInstance;
    const { default: app } = await import("./firebase/client");
    analyticsInstance = _getAnalytics(app);
    return analyticsInstance;
  } catch {
    return null;
  }
}

async function logEvent(eventName: string, params?: Record<string, string>): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const analytics = await getAnalytics();
    if (!analytics) return;
    const { logEvent: _logEvent } = await import("firebase/analytics");
    _logEvent(analytics, eventName, params);
  } catch {
    // Analytics is non-critical
  }
}

export function trackEventViewed(eventId: string): void {
  logEvent("event_viewed", { event_id: eventId });
}

export function trackTicketSelected(eventId: string, ticketTypeId: string): void {
  logEvent("ticket_selected", { event_id: eventId, ticket_type_id: ticketTypeId });
}

export function trackCheckoutStarted(orderId: string): void {
  logEvent("checkout_started", { order_id: orderId });
}

export function trackPaymentSuccess(orderId: string): void {
  logEvent("payment_success", { order_id: orderId });
}

export function trackPaymentFailed(orderId: string, reason: string): void {
  logEvent("payment_failed", { order_id: orderId, reason });
}
