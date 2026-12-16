import type { TicketPass } from '@/types/domain';

function formatIcsTimestamp(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcs(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('\n', '\\n')
    .replaceAll(',', '\\,')
    .replaceAll(';', '\\;');
}

export function downloadTicketCalendar(ticket: TicketPass): void {
  const start = ticket.event.startsAt;
  const end =
    ticket.event.endsAt ||
    new Date(Date.parse(start) + 3 * 60 * 60 * 1000).toISOString();

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Red de Proveedores del Maule//Tardes de Novios//ES',
    'BEGIN:VEVENT',
    `UID:${ticket.id}@tardesdenovios.cl`,
    `DTSTAMP:${formatIcsTimestamp(new Date().toISOString())}`,
    `DTSTART:${formatIcsTimestamp(start)}`,
    `DTEND:${formatIcsTimestamp(end)}`,
    `SUMMARY:${escapeIcs(ticket.event.name)}`,
    `LOCATION:${escapeIcs(ticket.event.location)}`,
    `DESCRIPTION:${escapeIcs(`Entrada: ${ticket.ticketCode} · ${ticket.names} (${ticket.partySize} personas)`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');

  const blob = new Blob([lines], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `tarde-de-novios-${ticket.ticketCode}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
