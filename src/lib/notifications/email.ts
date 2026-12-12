import sgMail from "@sendgrid/mail";

sgMail.setApiKey(process.env.SENDGRID_API_KEY ?? "");

const FROM_EMAIL = process.env.SENDGRID_FROM_EMAIL ?? "noreply@nexxar.com";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://nexxar.com";

function brandedTemplate(content: string, ctaHtml?: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Nexxar</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 20px; background: #f4f4f4; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; }
    .wrapper { max-width: 480px; margin: 0 auto; }
    .header { background: #000; color: #fff; padding: 28px 24px; border-radius: 12px 12px 0 0; text-align: center; }
    .header .logo { font-size: 22px; font-weight: 800; letter-spacing: -0.5px; }
    .body { background: #fff; padding: 28px 24px; border-radius: 0 0 12px 12px; }
    .cta-btn { display: inline-block; background: #000; color: #fff !important; text-decoration: none; padding: 14px 28px; border-radius: 8px; font-weight: 600; font-size: 15px; margin: 20px 0; }
    .footer { text-align: center; font-size: 12px; color: #888; margin-top: 16px; }
    h2 { margin: 0 0 16px; font-size: 20px; }
    p { font-size: 14px; color: #444; line-height: 1.6; margin: 0 0 12px; }
    .detail-block { background: #f9f9f9; border-radius: 8px; padding: 16px; margin: 16px 0; }
    .detail-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 14px; }
    .detail-label { color: #666; }
    .detail-value { font-weight: 600; color: #000; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <div class="logo">Nexxar</div>
    </div>
    <div class="body">
      ${content}
      ${ctaHtml ?? ""}
    </div>
    <div class="footer">Powered by Nexxar &mdash; Questions? <a href="${APP_URL}/contact" style="color:#666">Contact support</a></div>
  </div>
</body>
</html>`;
}

// ─── Order Confirmation ────────────────────────────────────────────────────────

export interface OrderForEmail {
  id: string;
  eventName: string;
  eventDate: string;
  eventVenue: string;
  totalKobo: number;
  currency: string;
  attendeeEmail: string;
  attendeeName: string;
}

export interface TicketForEmail {
  ticketId: string;
  ticketTypeName: string;
  qrDataUrl?: string;
}

export async function sendOrderConfirmation(
  order: OrderForEmail,
  tickets: TicketForEmail[]
): Promise<void> {
  const totalFormatted = formatAmount(order.totalKobo, order.currency);
  const ticketsHtml = tickets
    .map(
      (t) => `
    <div style="border:1px solid #eee;border-radius:8px;padding:12px;margin:8px 0;text-align:center;">
      <div style="font-weight:600;margin-bottom:8px;">${t.ticketTypeName}</div>
      ${t.qrDataUrl ? `<img src="${t.qrDataUrl}" alt="QR Code" style="width:160px;height:160px;" />` : ""}
      <div style="font-size:11px;color:#888;margin-top:6px;">Ticket ID: ${t.ticketId}</div>
    </div>`
    )
    .join("");

  const content = `
    <h2>🎟 Order Confirmed!</h2>
    <p>Hi ${order.attendeeName}, your order for <strong>${order.eventName}</strong> is confirmed.</p>
    <div class="detail-block">
      <div class="detail-row"><span class="detail-label">Event</span><span class="detail-value">${order.eventName}</span></div>
      <div class="detail-row"><span class="detail-label">Date</span><span class="detail-value">${order.eventDate}</span></div>
      <div class="detail-row"><span class="detail-label">Venue</span><span class="detail-value">${order.eventVenue}</span></div>
      <div class="detail-row"><span class="detail-label">Total Paid</span><span class="detail-value">${totalFormatted}</span></div>
      <div class="detail-row"><span class="detail-label">Order ID</span><span class="detail-value">${order.id}</span></div>
    </div>
    <p>Your tickets are below. Show the QR code at the door.</p>
    ${ticketsHtml}`;

  const cta = `<a href="${APP_URL}/tickets" class="cta-btn">View My Tickets</a>`;

  await sgMail.send({
    to: order.attendeeEmail,
    from: FROM_EMAIL,
    subject: `Order confirmed – ${order.eventName}`,
    html: brandedTemplate(content, cta),
  });
}

// ─── Payment Failed ────────────────────────────────────────────────────────────

export async function sendPaymentFailed(order: {
  id: string;
  eventName: string;
  attendeeEmail: string;
  attendeeName: string;
  paystackReference: string;
}): Promise<void> {
  const content = `
    <h2>⚠️ Payment Failed</h2>
    <p>Hi ${order.attendeeName}, your payment for <strong>${order.eventName}</strong> could not be processed.</p>
    <div class="detail-block">
      <div class="detail-row"><span class="detail-label">Event</span><span class="detail-value">${order.eventName}</span></div>
      <div class="detail-row"><span class="detail-label">Order ID</span><span class="detail-value">${order.id}</span></div>
    </div>
    <p>Your ticket hold has been released. You can try again below.</p>`;

  const cta = `<a href="${APP_URL}/events" class="cta-btn">Try Again</a>`;

  await sgMail.send({
    to: order.attendeeEmail,
    from: FROM_EMAIL,
    subject: `Payment failed – ${order.eventName}`,
    html: brandedTemplate(content, cta),
  });
}

// ─── Event Changed ─────────────────────────────────────────────────────────────

export async function sendEventChanged(
  event: {
    id: string;
    title: string;
    newDate?: string;
    newVenue?: string;
    reason?: string;
  },
  attendees: Array<{ email: string; name: string }>,
  changeType: "postponed" | "cancelled"
): Promise<void> {
  const isPostponed = changeType === "postponed";
  const subject = isPostponed
    ? `Important update: ${event.title} has been rescheduled`
    : `Important update: ${event.title} has been cancelled`;

  const content = `
    <h2>${isPostponed ? "📅 Event Rescheduled" : "❌ Event Cancelled"}</h2>
    <p>We have an important update about <strong>${event.title}</strong>.</p>
    ${event.reason ? `<p><strong>Reason:</strong> ${event.reason}</p>` : ""}
    ${
      isPostponed && event.newDate
        ? `<div class="detail-block">
        <div class="detail-row"><span class="detail-label">New Date</span><span class="detail-value">${event.newDate}</span></div>
        ${event.newVenue ? `<div class="detail-row"><span class="detail-label">New Venue</span><span class="detail-value">${event.newVenue}</span></div>` : ""}
      </div>`
        : ""
    }
    ${!isPostponed ? `<p>A full refund will be processed to your original payment method within 5–10 business days.</p>` : ""}`;

  const cta = `<a href="${APP_URL}/events/${event.id}" class="cta-btn">${isPostponed ? "View New Details" : "See My Orders"}</a>`;

  // Send to all attendees in batches
  const BATCH_SIZE = 100;
  for (let i = 0; i < attendees.length; i += BATCH_SIZE) {
    const batch = attendees.slice(i, i + BATCH_SIZE);
    const messages = batch.map((a) => ({
      to: a.email,
      from: FROM_EMAIL,
      subject,
      html: brandedTemplate(
        content.replace(/Hi ,/, `Hi ${a.name},`),
        cta
      ),
    }));
    await sgMail.send(messages);
  }
}

// ─── Volunteer Invite ──────────────────────────────────────────────────────────

export async function sendVolunteerInvite(
  volunteer: {
    email: string;
    role: string;
    gate?: string | null;
    shiftStart?: string | null;
    shiftEnd?: string | null;
    isNew?: boolean;
  },
  event: {
    id: string;
    title: string;
    startDate: string;
    venueName: string;
  }
): Promise<void> {
  const content = `
    <h2>🙋 You've been invited to volunteer!</h2>
    <p>You have been assigned as a <strong>${volunteer.role}</strong> for <strong>${event.title}</strong>.</p>
    <div class="detail-block">
      <div class="detail-row"><span class="detail-label">Event</span><span class="detail-value">${event.title}</span></div>
      <div class="detail-row"><span class="detail-label">Date</span><span class="detail-value">${event.startDate}</span></div>
      ${event.venueName ? `<div class="detail-row"><span class="detail-label">Venue</span><span class="detail-value">${event.venueName}</span></div>` : ""}
      ${volunteer.gate ? `<div class="detail-row"><span class="detail-label">Gate</span><span class="detail-value">${volunteer.gate}</span></div>` : ""}
      ${volunteer.shiftStart ? `<div class="detail-row"><span class="detail-label">Shift Start</span><span class="detail-value">${volunteer.shiftStart}</span></div>` : ""}
      ${volunteer.shiftEnd ? `<div class="detail-row"><span class="detail-label">Shift End</span><span class="detail-value">${volunteer.shiftEnd}</span></div>` : ""}
    </div>
    ${volunteer.isNew ? `<p>A Nexxar account has been created for you. Sign in to get started.</p>` : ""}`;

  const cta = `<a href="${APP_URL}/sign-in" class="cta-btn">Go to Volunteer Dashboard</a>`;

  await sgMail.send({
    to: volunteer.email,
    from: FROM_EMAIL,
    subject: `You're assigned to volunteer at ${event.title}`,
    html: brandedTemplate(content, cta),
  });
}

// ─── Payout Notification ───────────────────────────────────────────────────────

export async function sendPayoutNotification(
  organizer: { email: string; name: string },
  amountKobo: number
): Promise<void> {
  const formatted = formatAmount(amountKobo, "NGN");
  const content = `
    <h2>💰 Payout Sent</h2>
    <p>Hi ${organizer.name}, a payout of <strong>${formatted}</strong> has been initiated to your registered bank account.</p>
    <p>Allow 1–3 business days for funds to arrive. Contact support if you have questions.</p>`;

  const cta = `<a href="${APP_URL}/organizer/finance" class="cta-btn">View Finance</a>`;

  await sgMail.send({
    to: organizer.email,
    from: FROM_EMAIL,
    subject: `Payout of ${formatted} has been sent`,
    html: brandedTemplate(content, cta),
  });
}

// ─── Refund Notification ───────────────────────────────────────────────────────

export async function sendRefundNotification(
  order: { id: string; email: string },
  refundAmountKobo: number
): Promise<void> {
  const formatted = formatAmount(refundAmountKobo, "NGN");
  const content = `
    <h2>↩️ Refund Processed</h2>
    <p>Your refund of <strong>${formatted}</strong> for order <strong>${order.id}</strong> has been initiated.</p>
    <p>Allow 5–10 business days for the refund to appear on your statement.</p>`;

  await sgMail.send({
    to: order.email,
    from: FROM_EMAIL,
    subject: `Refund of ${formatted} processed`,
    html: brandedTemplate(content),
  });
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function formatAmount(kobo: number, currency: string): string {
  const major = kobo / 100;
  return new Intl.NumberFormat("en-NG", { style: "currency", currency }).format(
    major
  );
}
