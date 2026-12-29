import type { CheckInState, ComputedEventState, PublicEvent, RegistrationRecord } from '@/types/domain';

export const CHILE_TIMEZONE = 'America/Santiago';

export function formatChileDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Fecha por confirmar';
  return new Intl.DateTimeFormat('es-CL', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: CHILE_TIMEZONE,
  }).format(date);
}

export function formatChileShortDate(iso: string): { day: string; month: string; weekday: string; time: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { day: '--', month: '---', weekday: '', time: '--:--' };
  }
  const day = new Intl.DateTimeFormat('es-CL', { day: '2-digit', timeZone: CHILE_TIMEZONE }).format(date);
  const month = new Intl.DateTimeFormat('es-CL', { month: 'short', timeZone: CHILE_TIMEZONE })
    .format(date)
    .replace('.', '');
  const weekday = new Intl.DateTimeFormat('es-CL', { weekday: 'long', timeZone: CHILE_TIMEZONE }).format(date);
  const time = new Intl.DateTimeFormat('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: CHILE_TIMEZONE,
  }).format(date);
  return { day, month, weekday, time };
}

export function toChileDateTimeLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const formatted = new Intl.DateTimeFormat('sv-SE', {
    timeZone: CHILE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
  return formatted.replace(' ', 'T');
}

/**
 * Converts a YYYY-MM-DDTHH:mm string entered in America/Santiago wall time to an ISO UTC timestamp.
 */
export function chileLocalInputToIso(localValue: string): string {
  if (!localValue) return '';
  const match = localValue.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return new Date(localValue).toISOString();

  const [, y, m, d, hh, mm] = match.map(Number);
  // Start with UTC guess and adjust iteratively using Intl America/Santiago offset
  let utcMs = Date.UTC(y, m - 1, d, hh, mm);
  for (let i = 0; i < 2; i++) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: CHILE_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(utcMs));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const renderedMs = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
    const desiredMs = Date.UTC(y, m - 1, d, hh, mm);
    utcMs += desiredMs - renderedMs;
  }
  return new Date(utcMs).toISOString();
}

export const UNLIMITED_CAPACITY = 100000;

export function isUnlimitedCapacity(capacity: number): boolean {
  return capacity >= UNLIMITED_CAPACITY;
}

export function getComputedEventState(event: Pick<PublicEvent, 'status' | 'opensAt' | 'closesAt' | 'capacity' | 'reservedPeople'>, nowMs = Date.now()): ComputedEventState {
  if (event.status === 'draft' || event.status === 'archived') {
    return event.status;
  }
  const opens = Date.parse(event.opensAt);
  const closes = Date.parse(event.closesAt);
  if (!Number.isFinite(opens) || !Number.isFinite(closes)) return 'closed';
  if (nowMs >= closes) return 'closed';
  if (event.status === 'closed') {
    return nowMs >= opens ? 'paused' : 'closed';
  }
  if (nowMs < opens) return 'scheduled';
  if (!isUnlimitedCapacity(event.capacity) && event.reservedPeople >= event.capacity) return 'full';
  return 'open';
}

export function getRegistrationCheckInState(reg: Pick<RegistrationRecord, 'status' | 'admitted' | 'partySize'>): CheckInState {
  if (reg.status === 'cancelled') return 'cancelled';
  if (reg.admitted <= 0) return 'pending';
  if (reg.admitted < reg.partySize) return 'partial';
  return 'complete';
}

export function getCountdownParts(targetIso: string, nowMs = Date.now()) {
  const diffSec = Math.max(0, Math.ceil((Date.parse(targetIso) - nowMs) / 1000));
  return {
    totalSeconds: diffSec,
    days: Math.floor(diffSec / 86400),
    hours: Math.floor((diffSec % 86400) / 3600),
    minutes: Math.floor((diffSec % 3600) / 60),
    seconds: diffSec % 60,
  };
}

export const EVENT_STATUS_LABELS: Record<ComputedEventState, string> = {
  draft: 'Borrador',
  scheduled: 'Próximamente',
  open: 'Inscripciones abiertas',
  paused: 'Inscripciones pausadas',
  full: 'Cupos completos',
  closed: 'Inscripciones cerradas',
  archived: 'Archivado',
};

export const CHECKIN_STATE_LABELS: Record<CheckInState, string> = {
  pending: 'Sin ingreso',
  partial: 'Ingreso parcial',
  complete: 'Ingreso completo',
  cancelled: 'Cancelada',
};
