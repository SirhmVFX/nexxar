import crypto from "crypto";

/**
 * Generate a QR token for a ticket using HMAC-SHA256.
 * Token = HMAC-SHA256(secret, `${ticketId}:${eventId}`) as hex
 */
export function generateQRToken(
  ticketId: string,
  eventId: string,
  secret: string
): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`${ticketId}:${eventId}`)
    .digest("hex");
}

/**
 * Verify a QR token for a ticket.
 * Uses timing-safe comparison to prevent timing attacks.
 */
export function verifyQRToken(
  token: string,
  ticketId: string,
  eventId: string,
  secret: string
): boolean {
  const expected = generateQRToken(ticketId, eventId, secret);
  if (token.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(token, "hex"),
      Buffer.from(expected, "hex")
    );
  } catch {
    return false;
  }
}
