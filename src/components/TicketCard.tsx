import { useEffect, useState } from 'react';
import { CalendarPlus, Download, ExternalLink, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import type { TicketPass } from '@/types/domain';
import { OrganizerLogos } from '@/components/BrandLogo';
import { TdnLogo } from '@/components/TdnLogo';
import { formatChileDateTime } from '@/lib/dates';
import { downloadSingleTicketPdf, generateTicketQrDataUrl } from '@/lib/ticket-pdf';
import { downloadTicketCalendar } from '@/lib/calendar';

export function TicketCard({ ticket }: { ticket: TicketPass }) {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    generateTicketQrDataUrl(ticket.ticketCode)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        // Fallback shows ticket code
      });
    return () => {
      active = false;
    };
  }, [ticket.ticketCode]);

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadSingleTicketPdf(ticket);
      toast.success(`Pase ${ticket.ticketCode} descargado en PDF.`);
    } catch {
      toast.error('No pudimos generar el PDF. Puedes mostrar tu código QR desde pantalla.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <article className="overflow-hidden border border-[#c8b58e] bg-[#faf6ee] shadow-[0_24px_65px_-28px_rgba(19,31,24,0.28)]">
      {/* Asymmetric Two-Panel Couture Pass (matches redesigned PDF) */}
      <div className="relative grid grid-cols-1 md:grid-cols-[1.55fr_1fr]">
        {/* Left Panel: Warm Cotton Invitation Sheet */}
        <div className="relative p-7 sm:p-9">
          {/* Inner brass corner accents */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3.5 left-3.5 h-3.5 w-3.5 border-t border-l border-[#a8894c]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3.5 left-3.5 hidden h-3.5 w-3.5 border-b border-l border-[#a8894c] md:block"
          />

          {/* Top Emblem & Attendance Plaque */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e2d6be] pb-5">
            <div className="flex items-center gap-3.5">
              <TdnLogo className="h-14 w-auto" />
              <div>
                <p className="font-editorial text-lg font-medium tracking-wide text-[#142018]">
                  Tardes de Novios
                </p>
                <p className="font-editorial text-xs italic text-[#8b6f47]">
                  Pase personal de invitación
                </p>
              </div>
            </div>

            <span className="border border-[#cbb78e] bg-[#f1e8d6] px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#142018]">
              Pase · {ticket.partySize} {ticket.partySize === 1 ? 'persona' : 'personas'}
            </span>
          </div>

          {/* Centerpiece: Invited Couple & Edition */}
          <div className="mt-6 space-y-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#8b6f47]">
                Invitación reservada a nombre de
              </p>
              <p className="mt-1.5 font-editorial text-3xl font-normal leading-tight text-[#142018]">
                {ticket.names}
              </p>
            </div>

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#8b6f47]">
                Edición convocada
              </p>
              <p className="mt-1 font-editorial text-xl italic text-[#24392b]">
                {ticket.event.name}
              </p>
            </div>
          </div>

          {/* Date/Time & Venue Grid */}
          <div className="mt-6 grid gap-5 border-t border-[#e2d6be] pt-5 sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#8b6f47]">
                Fecha y horario
              </p>
              <p className="mt-1 text-sm font-medium text-[#142018]">
                {formatChileDateTime(ticket.event.startsAt)}
              </p>
              <p className="mt-0.5 text-xs text-[#5d665b]">Horario Chile continental</p>
            </div>

            <div className="sm:border-l sm:border-[#e2d6be] sm:pl-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#8b6f47]">
                Lugar del encuentro
              </p>
              <p className="mt-1 flex items-start gap-1.5 text-sm text-[#142018]">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8b6f47]" />
                <span>
                  {ticket.event.location}
                  {ticket.event.city ? ` · ${ticket.event.city}` : ''}
                </span>
              </p>
              {ticket.event.mapsUrl && (
                <a
                  href={ticket.event.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#35523d] underline decoration-[#b8995b] underline-offset-4 hover:text-[#142018]"
                >
                  Ver ubicación
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>

          {/* Bottom Organizer Colophon (CIMMA first, then Red de Proveedores del Maule) */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#e2d6be] pt-4">
            <div className="flex items-center gap-3">
              <OrganizerLogos variant="black" size="xs" />
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#5d665b]">
                Organiza CIMMA · Red de Proveedores del Maule
              </span>
            </div>
            <span className="font-editorial text-xs italic text-[#8b6f47]">
              Ingreso conjunto o por separado
            </span>
          </div>
        </div>

        {/* Right Panel: Dark Forest-Espresso Perforated VIP QR Stub */}
        <div className="relative flex flex-col items-center justify-between border-t border-dashed border-[#b8995b] bg-[#131f18] p-7 text-center text-[#fbf8f1] md:border-t-0 md:border-l">
          {/* Die-cut semicircular ticket notches on perforated seam */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-3 -left-3 hidden h-6 w-6 rounded-full border border-[#c8b58e] bg-[#f6f1e6] md:block"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-3 -left-3 hidden h-6 w-6 rounded-full border border-[#c8b58e] bg-[#f6f1e6] md:block"
          />

          {/* Inner antique gold hairline frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3.5 border border-[#b8995b]/45"
          />

          <div className="relative z-10">
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#e5cba0]">
              Control de acceso
            </p>
            <span className="mx-auto mt-2 block h-px w-10 bg-[#b8995b]" />
          </div>

          {/* Gold-framed QR Pedestal */}
          <div className="relative z-10 my-5 border border-[#b8995b]/70 p-1.5">
            <div className="bg-white p-2.5">
              {qrUrl ? (
                <img
                  src={qrUrl}
                  alt={`Código QR ${ticket.ticketCode}`}
                  className="h-42 w-42"
                />
              ) : (
                <div className="flex h-42 w-42 items-center justify-center text-xs text-[#657264]">
                  Generando QR…
                </div>
              )}
            </div>
          </div>

          {/* Access Code Plaque */}
          <div className="relative z-10 w-full max-w-[210px]">
            <p className="text-[9.5px] font-semibold uppercase tracking-[0.22em] text-[#b8c2b5]">
              Código de entrada
            </p>
            <code className="mt-1.5 block border border-[#b8995b]/70 bg-[#1b2b21] px-3 py-2 font-mono text-sm font-bold tracking-widest text-[#fbf8f1]">
              {ticket.ticketCode}
            </code>
          </div>

          {/* White Silhouette Organizer Seals (CIMMA first) */}
          <div className="relative z-10 mt-5">
            <OrganizerLogos variant="white" size="xs" className="mx-auto opacity-90" />
          </div>
        </div>
      </div>

      {/* Action Bar below the Pass */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#dfd3bc] bg-[#f3ecdd] px-6 py-4.5 no-print">
        <p className="text-xs font-medium text-[#4a574b] sm:text-sm">
          Descarguen su pase oficial en PDF para presentarlo el día del evento.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => downloadTicketCalendar(ticket)}
            className="inline-flex items-center gap-2 border border-[#bfa982] bg-[#faf6ee] px-4.5 py-3 text-xs font-semibold uppercase tracking-[0.15em] text-[#142018] transition hover:border-[#142018] hover:bg-white"
          >
            <CalendarPlus className="h-4 w-4" />
            Calendario
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2.5 border border-[#a8894c] bg-[#16231b] px-7 py-3 text-xs font-bold uppercase tracking-[0.16em] text-[#e5cba0] shadow-[0_12px_28px_-12px_rgba(22,35,27,0.6)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#24392b] hover:text-[#fbf8f1] disabled:opacity-60 sm:text-[13px]"
          >
            <Download className="h-4.5 w-4.5" />
            {downloading ? 'Generando PDF…' : 'Descargar pase PDF'}
          </button>
        </div>
      </div>
    </article>
  );
}
