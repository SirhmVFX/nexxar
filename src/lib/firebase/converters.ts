/**
 * Typed Firestore converters for all Nexxar collections.
 */
import type {
  FirestoreDataConverter,
  QueryDocumentSnapshot,
  SnapshotOptions,
} from "firebase/firestore";

// ---- Shared types ----

export type UserRole = "attendee" | "organizer" | "volunteer" | "admin";

export interface UserDoc {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  photoURL?: string;
  roles: UserRole[];
  // Firestore Timestamps stored as unknown to avoid importing the Timestamp class
  createdAt: unknown;
  updatedAt: unknown;
}

export interface OrganizerDoc {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  logoUrl?: string;
  bannerUrl?: string;
  bio?: string;
  contactEmail: string;
  phone?: string;
  socialLinks?: Record<string, string>;
  paystackSubaccountCode?: string;
  bankVerified: boolean;
  status: "pending" | "active" | "suspended";
  createdAt: unknown;
  updatedAt: unknown;
}

export type EventStatus =
  | "draft"
  | "scheduled"
  | "published"
  | "paused"
  | "sold_out"
  | "ended"
  | "cancelled";

export interface EventDoc {
  id: string;
  organizerId: string;
  title: string;
  slug: string;
  description: string;
  coverImageUrl?: string;
  galleryUrls?: string[];
  category: string;
  tags?: string[];
  startDate: unknown;
  endDate: unknown;
  timezone: string;
  venue?: {
    name: string;
    address: string;
    lat?: number;
    lng?: number;
  };
  onlineLink?: string;
  status: EventStatus;
  isPrivate: boolean;
  maxTicketsPerOrder: number;
  refundPolicy?: string;
  salesStart?: unknown;
  salesEnd?: unknown;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface TicketTypeDoc {
  id: string;
  eventId: string;
  name: string;
  description?: string;
  /** Price in kobo (0 for free tickets) */
  price: number;
  quantity: number;
  sold: number;
  minPerOrder: number;
  maxPerOrder: number;
  salesStart?: unknown;
  salesEnd?: unknown;
  isHidden: boolean;
  isFree: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export type OrderStatus = "pending" | "paid" | "refunded" | "cancelled";

export interface OrderDoc {
  id: string;
  userId: string;
  eventId: string;
  organizerId: string;
  items: Array<{
    ticketTypeId: string;
    name: string;
    price: number;
    quantity: number;
  }>;
  subtotal: number;
  platformFee: number;
  paystackFee: number;
  total: number;
  promoCodeId?: string;
  discount: number;
  status: OrderStatus;
  paystackReference?: string;
  paystackTransactionId?: string;
  createdAt: unknown;
  paidAt?: unknown;
  updatedAt: unknown;
}

export type TicketStatus = "valid" | "checked_in" | "cancelled" | "transferred";

export interface TicketDoc {
  id: string;
  orderId: string;
  eventId: string;
  organizerId: string;
  userId: string;
  ticketTypeId: string;
  ticketTypeName: string;
  holderName: string;
  holderEmail: string;
  qrCode: string;
  status: TicketStatus;
  checkedInAt?: unknown;
  checkedInBy?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface CheckinDoc {
  id: string;
  eventId: string;
  ticketId: string;
  userId: string;
  scannedBy: string;
  scannedAt: unknown;
  method: "qr" | "manual";
  result: "success" | "already_checked_in" | "invalid";
}

// ---- Converter factory ----
// Using DocumentData constraint (record shape) to satisfy FirestoreDataConverter

function makeConverter<T extends { id: string }>(): FirestoreDataConverter<T> {
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    toFirestore(doc: T): any {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { id: _id, ...data } = doc as Record<string, unknown>;
      return data;
    },
    fromFirestore(
      snapshot: QueryDocumentSnapshot,
      options: SnapshotOptions
    ): T {
      const data = snapshot.data(options);
      return { id: snapshot.id, ...data } as unknown as T;
    },
  };
}

export const userConverter = makeConverter<UserDoc & { id: string }>();
export const organizerConverter = makeConverter<OrganizerDoc>();
export const eventConverter = makeConverter<EventDoc>();
export const ticketTypeConverter = makeConverter<TicketTypeDoc>();
export const orderConverter = makeConverter<OrderDoc>();
export const ticketConverter = makeConverter<TicketDoc>();
export const checkinConverter = makeConverter<CheckinDoc>();
