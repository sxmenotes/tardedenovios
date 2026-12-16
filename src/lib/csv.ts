import type { AdminEvent, RegistrationRecord } from '@/types/domain';
import { CHECKIN_STATE_LABELS, formatChileDateTime, getRegistrationCheckInState } from '@/lib/dates';

export function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  // Protect Excel / Google Sheets against CSV formula injection
  if (/^[\s]*[=+@-]/.test(str) || /^[\t\r\n]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replaceAll('"', '""')}"`;
}

export function exportRegistrationsCsv(event: AdminEvent, registrations: RegistrationRecord[]): void {
  const headers = [
    'Evento',
    'Código de entrada',
    'N° Inscripción',
    'Nombres',
    'Correo',
    'Teléfono',
    'Comuna',
    'Fecha estimada de boda',
    'Cómo supo del evento',
    'Personas',
    'Ingresaron',
    'Estado',
    'Autoriza contacto comercial',
    'Comentarios',
    'Fecha de inscripción',
  ];

  const rows = registrations.map((r) => [
    event.name,
    r.ticketCode,
    r.registrationNumber,
    r.names,
    r.email,
    r.phone,
    r.city,
    r.weddingDate || 'Sin definir',
    r.source,
    r.partySize,
    r.admitted,
    CHECKIN_STATE_LABELS[getRegistrationCheckInState(r)],
    r.marketingAccepted ? 'Sí' : 'No',
    r.comments,
    formatChileDateTime(r.createdAt),
  ]);

  const content =
    '\ufeff' +
    [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');

  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `inscripciones-${event.slug || event.id}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
