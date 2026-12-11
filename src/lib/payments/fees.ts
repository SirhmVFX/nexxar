/**
 * Fee calculation for Nexxar payments.
 * All calculations in integer kobo — never use floats for money.
 */

export interface FeeCalculationParams {
  subtotalKobo: number;
  platformFeeRate: number; // e.g. 0.20 for 20%
  feeBearerPolicy: "buyer" | "organizer";
  currency: string;
}

export interface FeeCalculationResult {
  subtotalKobo: number;
  platformFeeKobo: number;
  paystackFeeKobo: number;
  totalKobo: number; // what buyer pays
  organizerNetKobo: number; // what organizer receives
}

/**
 * Calculate Paystack fee for NGN transactions.
 * Formula: 1.5% + ₦100, capped at ₦2,000
 * Free transactions (0 kobo): no fee
 */
export function calculatePaystackFee(amountKobo: number): number {
  if (amountKobo === 0) return 0;
  const fee = Math.round(amountKobo * 0.015) + 10000; // 1.5% + ₦100 (in kobo)
  return Math.min(fee, 200000); // cap at ₦2,000
}

/**
 * Calculate all fees and amounts for a transaction.
 * Platform fee: percentage of ticket face value (subtotal) per paid ticket.
 * Paystack fee: 1.5% + ₦100 (capped ₦2,000) of the charged amount.
 * feeBearerPolicy:
 *   - 'buyer': buyer pays both fees on top of subtotal
 *   - 'organizer': fees deducted from organizer payout
 */
export function calculateFees(params: FeeCalculationParams): FeeCalculationResult {
  const { subtotalKobo, platformFeeRate, feeBearerPolicy, currency } = params;

  // Platform fee is always based on subtotal (ticket face value)
  const platformFeeKobo = Math.round(subtotalKobo * platformFeeRate);

  if (feeBearerPolicy === "buyer") {
    // Buyer pays: subtotal + platform fee + Paystack fee
    // Paystack fee is calculated on (subtotal + platform fee)
    const amountBeforePaystackFee = subtotalKobo + platformFeeKobo;
    const paystackFeeKobo = calculatePaystackFee(amountBeforePaystackFee);
    const totalKobo = amountBeforePaystackFee + paystackFeeKobo;
    const organizerNetKobo = subtotalKobo; // organizer gets full subtotal

    return {
      subtotalKobo,
      platformFeeKobo,
      paystackFeeKobo,
      totalKobo,
      organizerNetKobo,
    };
  } else {
    // Organizer pays: buyer pays subtotal only
    // Paystack fee calculated on subtotal
    const paystackFeeKobo = calculatePaystackFee(subtotalKobo);
    const totalKobo = subtotalKobo;
    // Organizer receives subtotal minus both fees
    const organizerNetKobo = subtotalKobo - platformFeeKobo - paystackFeeKobo;

    return {
      subtotalKobo,
      platformFeeKobo,
      paystackFeeKobo,
      totalKobo,
      organizerNetKobo,
    };
  }
}
