import sgMail from "@sendgrid/mail";
import QRCode from "qrcode";

sgMail.setApiKey(process.env.SENDGRID_API_KEY ?? "");

export interface TicketEmailData {
  eventName: string;
  eventDate: string;
  eventVenue: string;
  attendeeName: string;
  ticketType: string;
  ticketId: string;
  qrToken: string;
  attendeeEmail: string;
}

async function buildTicketEmail(ticket: TicketEmailData): Promise<string> {
  const qrPayload = `${ticket.ticketId}|${ticket.qrToken}`;
  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 300,
    margin: 2,
    color: { dark: "#000000", light: "#ffffff" },
  });

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Your Ticket – ${ticket.eventName}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f5f5f5; margin: 0; padding: 20px; }
    .container { max-width: 480px; margin: 0 auto; background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 2px 20px rgba(0,0,0,0.1); }
    .header { background: #000; color: #fff; padding: 32px 24px; text-align: center; }
    .header h1 { margin: 0; font-size: 20px; font-weight: 700; }
    .header p { margin: 8px 0 0; font-size: 14px; opacity: 0.7; }
    .body { padding: 24px; }
    .event-name { font-size: 22px; font-weight: 700; margin-bottom: 4px; }
    .detail-row { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 12px; }
    .detail-icon { font-size: 18px; }
    .detail-text { font-size: 14px; color: #333; }
    .ticket-box { border: 2px dashed #000; border-radius: 12px; padding: 20px; text-align: center; margin: 20px 0; }
    .ticket-box h3 { margin: 0 0 8px; font-size: 16px; }
    .ticket-id { font-family: monospace; font-size: 12px; color: #666; word-break: break-all; margin-top: 8px; }
    .qr-img { width: 200px; height: 200px; border-radius: 8px; }
    .footer { background: #f9f9f9; padding: 16px 24px; text-align: center; font-size: 12px; color: #888; border-top: 1px solid #eee; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Nexxar</h1>
      <p>Your ticket is confirmed</p>
    </div>
    <div class="body">
      <div class="event-name">${ticket.eventName}</div>

      <div class="detail-row">
        <span class="detail-icon">📅</span>
        <span class="detail-text">${ticket.eventDate}</span>
      </div>
      <div class="detail-row">
        <span class="detail-icon">📍</span>
        <span class="detail-text">${ticket.eventVenue}</span>
      </div>
      <div class="detail-row">
        <span class="detail-icon">👤</span>
        <span class="detail-text">${ticket.attendeeName}</span>
      </div>

      <div class="ticket-box">
        <h3>${ticket.ticketType}</h3>
        <img src="${qrDataUrl}" alt="QR Code" class="qr-img" />
        <p class="ticket-id">Ticket ID: ${ticket.ticketId}</p>
      </div>

      <p style="font-size:13px;color:#555;text-align:center;">
        Show this QR code at the door for entry. Do not share this ticket.
      </p>
    </div>
    <div class="footer">
      Powered by Nexxar &mdash; Questions? Contact the event organizer.
    </div>
  </div>
</body>
</html>
`;
}

export async function sendTicketEmails(tickets: TicketEmailData[]): Promise<void> {
  const fromEmail = process.env.SENDGRID_FROM_EMAIL ?? "tickets@nexxar.com";

  const messages = await Promise.all(
    tickets.map(async (ticket) => {
      const html = await buildTicketEmail(ticket);
      return {
        to: ticket.attendeeEmail,
        from: fromEmail,
        subject: `Your ticket for ${ticket.eventName}`,
        html,
      };
    })
  );

  await sgMail.send(messages);
}

export async function sendSingleTicketEmail(ticket: TicketEmailData): Promise<void> {
  const fromEmail = process.env.SENDGRID_FROM_EMAIL ?? "tickets@nexxar.com";
  const html = await buildTicketEmail(ticket);
  await sgMail.send({
    to: ticket.attendeeEmail,
    from: fromEmail,
    subject: `Your ticket for ${ticket.eventName}`,
    html,
  });
}
