export type EventStatus = 'draft' | 'scheduled' | 'open' | 'closed' | 'archived';

export type ComputedEventState = 'draft' | 'scheduled' | 'open' | 'paused' | 'full' | 'closed' | 'archived';

export type StaffRole = 'admin' | 'coordinator' | 'reception';

export type RegistrationStatus = 'confirmed' | 'cancelled';

export type CheckInState = 'pending' | 'partial' | 'complete' | 'cancelled';

export interface PublicEvent {
  id: string;
  slug: string;
  name: string;
  city: string;
  location: string;
  mapsUrl: string;
  description: string;
  coverImageUrl: string;
  startsAt: string; // ISO string
  endsAt: string | null;
  opensAt: string;
  closesAt: string;
  timezone: string;
  status: EventStatus;
  capacity: number;
  reservedPeople: number;
}

export interface AdminEvent extends PublicEvent {
  admittedPeople: number;
  registrationCount: number;
  abbreviation: string;
  lastTicketNumber: number;
  createdAt: string;
  updatedAt: string;
}

export interface TicketEventSummary {
  id: string;
  name: string;
  city: string;
  location: string;
  mapsUrl: string;
  startsAt: string;
  endsAt: string | null;
  timezone: string;
}

export interface TicketPass {
  id: string;
  bookingGroupId: string;
  ticketCode: string;
  accessToken: string;
  names: string;
  partySize: number;
  admitted: number;
  status: RegistrationStatus;
  event: TicketEventSummary;
}

export interface TicketBundle {
  bookingGroupId: string;
  tickets: TicketPass[];
}

export interface RegistrationRecord {
  id: string;
  bookingGroupId: string;
  eventId: string;
  ticketCode: string;
  registrationNumber: number;
  accessToken: string;
  names: string;
  email: string;
  phone: string;
  weddingDate: string | null;
  city: string;
  source: string;
  comments: string;
  partySize: number;
  admitted: number;
  status: RegistrationStatus;
  privacyAccepted: boolean;
  marketingAccepted: boolean;
  createdAt: string;
  updatedAt: string;
  cancelledAt: string | null;
  lastCheckinAt: string | null;
}

export interface ReceptionLookupResult {
  id: string;
  eventId: string;
  ticketCode: string;
  names: string;
  partySize: number;
  admitted: number;
  status: RegistrationStatus;
}

export interface CheckInConfirmation {
  id: string;
  names: string;
  ticketCode: string;
  partySize: number;
  admitted: number;
  remaining: number;
}

export interface StaffProfile {
  id: string;
  email: string;
  fullName: string;
  role: StaffRole;
  active: boolean;
  eventIds: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  actorEmail: string;
  action: string;
  eventId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}
