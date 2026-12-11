import type { Timestamp } from "firebase-admin/firestore";

// users/{uid}
export interface User {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  phone?: string;
  role: "attendee" | "organizer" | "volunteer" | "admin";
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// organizers/{id}
export interface Organizer {
  id: string;
  ownerUid: string;
  name: string;
  slug: string;
  logo?: string; // Cloudinary URL
  banner?: string; // Cloudinary URL
  bio?: string;
  website?: string;
  instagram?: string;
  twitter?: string;
  contactEmail: string;
  contactPhone?: string;
  paystackSubaccountCode?: string;
  paystackSubaccountId?: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
  bankCode?: string;
  kycStatus: "pending" | "submitted" | "approved" | "rejected";
  kycDocumentUrl?: string;
  status: "active" | "suspended" | "banned";
  verified: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// events/{id}
export interface Event {
  id: string;
  organizerId: string;
  title: string;
  slug: string;
  description: string; // rich text HTML
  category: string;
  tags: string[];
  coverImage: string; // Cloudinary URL
  gallery: string[];
  startDate: Timestamp;
  endDate: Timestamp;
  timezone: string;
  venueType: "physical" | "online";
  venueName?: string;
  venueAddress?: string;
  venueCity?: string;
  venueCoords?: { lat: number; lng: number };
  onlineLink?: string;
  status:
  | "draft"
  | "scheduled"
  | "published"
  | "paused"
  | "sold_out"
  | "ended"
  | "cancelled";
  visibility: "public" | "private" | "password";
  passwordHash?: string;
  refundPolicy: string;
  ageRestriction?: number;
  maxTicketsPerOrder: number;
  salesStart: Timestamp;
  salesEnd: Timestamp;
  terms?: string;
  currency: string; // 'NGN' at launch
  platformFeeRate: number; // e.g. 0.20 for 20%
  feeBearerPolicy: "buyer" | "organizer";
  totalCapacity: number;
  soldCount: number;
  checkedInCount: number;
  viewCount: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// events/{id}/ticketTypes/{ttId}
export interface TicketType {
  id: string;
  eventId: string;
  name: string;
  description?: string;
  priceKobo: number; // 0 for free
  quantity: number;
  soldCount: number;
  minPerOrder: number;
  maxPerOrder: number;
  salesStart: Timestamp;
  salesEnd: Timestamp;
  isHidden: boolean;
  accessCode?: string;
  isFree: boolean;
  isComplementary: boolean;
  sortOrder: number;
  createdAt: Timestamp;
}

// orders/{id}
export interface Order {
  id: string;
  userId?: string; // null for guest checkout
  guestEmail?: string;
  guestPhone?: string;
  eventId: string;
  organizerId: string;
  items: OrderItem[];
  subtotalKobo: number;
  platformFeeKobo: number;
  paystackFeeKobo: number;
  totalKobo: number;
  currency: string;
  platformFeeRate: number; // snapshot at purchase time, immutable
  feeBearerPolicy: "buyer" | "organizer";
  promoCodeId?: string;
  promoDiscountKobo: number;
  paystackReference: string;
  paystackTransactionId?: string;
  status:
  | "pending"
  | "paid"
  | "failed"
  | "refunded"
  | "partially_refunded"
  | "cancelled";
  fulfillmentStatus: "pending" | "fulfilled" | "failed";
  isWalkUp: boolean;
  walkUpPaymentMethod?: "cash" | "paystack";
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface OrderItem {
  ticketTypeId: string;
  ticketTypeName: string;
  quantity: number;
  unitPriceKobo: number;
  subtotalKobo: number;
}

// tickets/{id}
export interface Ticket {
  id: string;
  orderId: string;
  userId?: string;
  guestEmail?: string;
  eventId: string;
  organizerId: string;
  ticketTypeId: string;
  ticketTypeName: string;
  attendeeName: string;
  attendeeEmail: string;
  priceKobo: number;
  currency: string;
  status: "valid" | "used" | "refunded" | "cancelled" | "transferred";
  qrToken: string; // HMAC-signed token
  checkInId?: string;
  checkInTime?: Timestamp;
  issuedAt: Timestamp;
  updatedAt: Timestamp;
}

// checkins/{id}
export interface CheckIn {
  id: string;
  ticketId: string;
  eventId: string;
  organizerId: string;
  volunteerId: string;
  volunteerName: string;
  attendeeName: string;
  ticketTypeName: string;
  scanMethod: "qr" | "barcode" | "manual";
  result: "success" | "already_used" | "invalid" | "wrong_event" | "cancelled";
  deviceInfo?: string;
  undone: boolean;
  undoneBy?: string;
  undoneAt?: Timestamp;
  undoneReason?: string;
  scannedAt: Timestamp;
}

// promoCodes/{id}
export interface PromoCode {
  id: string;
  eventId: string;
  organizerId: string;
  code: string;
  discountType: "percentage" | "fixed";
  discountValue: number; // percentage 0-100 or kobo amount
  applicableTicketTypeIds: string[]; // empty = all
  usageLimit: number; // 0 = unlimited
  usedCount: number;
  expiresAt?: Timestamp;
  isActive: boolean;
  createdAt: Timestamp;
}

// reservations/{id}
export interface Reservation {
  id: string;
  eventId: string;
  userId?: string;
  guestEmail?: string;
  items: { ticketTypeId: string; quantity: number }[];
  promoCodeId?: string;
  expiresAt: Timestamp;
  status: "held" | "released" | "converted";
  createdAt: Timestamp;
}

// ledger/{id}
export interface LedgerEntry {
  id: string;
  type: "sale" | "platform_fee" | "refund" | "payout";
  orderId?: string;
  ticketId?: string;
  organizerId: string;
  eventId: string;
  amountKobo: number;
  currency: string;
  description: string;
  createdAt: Timestamp;
}
