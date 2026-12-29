import { ArrowRight, ArrowUpRight, Lock, MapPin, PauseCircle } from 'lucide-react';
import type { PublicEvent } from '@/types/domain';
import {
  EVENT_STATUS_LABELS,
  formatChileShortDate,
  getComputedEventState,
  isUnlimitedCapacity,
} from '@/lib/dates';
import { CountdownTimer } from '@/components/CountdownTimer';
import { cn } from '@/lib/cn';

interface EditionCardProps {
  event: PublicEvent;
  nowTick: number;
  onRegister: (eventId: string) => void;
  onCountdownZero: () => void;
}

export function EditionCard({
  event,
  nowTick,
  onRegister,
  onCountdownZero,
}: EditionCardProps) {
  const state = getComputedEventState(event, nowTick);
  const isOpen = state === 'open';
  const isScheduled = state === 'scheduled';
  const isPaused = state === 'paused';
  const short = formatChileShortDate(event.startsAt);
  const year = new Intl.DateTimeFormat('es-CL', {
    year: 'numeric',
    timeZone: 'America/Santiago',
  }).format(new Date(event.startsAt));

  const unlimited = isUnlimitedCapacity(event.capacity);
  const remaining = unlimited ? null : Math.max(0, event.capacity - event.reservedPeople);
  const occupiedPct = unlimited
    ? 0
    : Math.min(
        100,
        Math.round((event.reservedPeople / Math.max(1, event.capacity)) * 100),
      );

  return (
    <article className="edition-sheet-anim group relative overflow-hidden border border-[#d5c7ab] bg-[#fbf8f1] shadow-[0_18px_50px_-28px_rgba(22,35,27,0.18)] transition-all duration-300 hover:border-[#b5a07a] hover:shadow-[0_24px_60px_-26px_rgba(22,35,27,0.24)]">
      {/* Optional Cover Photo Header */}
      {event.coverImageUrl && (
        <div
          className={cn(
            'relative h-52 w-full overflow-hidden border-b border-[#dfd3bc] bg-[#e9e1d0]',
            isPaused && 'pointer-events-none select-none',
          )}
        >
          <img
            src={event.coverImageUrl}
            alt={event.name}
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#121d16]/55 via-transparent to-transparent" />
        </div>
      )}

      {/* Two-zone Perforated Pass Grid */}
      <div
        className={cn(
          'relative grid grid-cols-1 lg:grid-cols-[1fr_256px]',
          isPaused && 'pointer-events-none select-none opacity-80',
        )}
      >
        {/* Left Zone: Editorial Invitation Body */}
        <div className="relative p-6 sm:p-9">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-3.5 left-3.5 h-3 w-3 border-t border-l border-[#b8995b]/55"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-3.5 left-3.5 hidden h-3 w-3 border-b border-l border-[#b8995b]/55 lg:block"
          />

          {/* Top Meta Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e6dcc8] pb-4">
            <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#856d47]">
              {event.city ? `Edición · ${event.city}` : 'Edición oficial'}
            </span>

            <span
              className={cn(
                'inline-flex items-center gap-2 border px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em]',
                isOpen
                  ? 'border-[#2b5938]/30 bg-[#eaf1eb] text-[#1f472b]'
                  : isScheduled
                    ? 'border-[#b8995b]/45 bg-[#f5ebd6] text-[#785c2a]'
                    : 'border-[#cfc5b2] bg-[#efeae0] text-[#6d6658]',
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isOpen
                    ? 'bg-emerald-700 animate-pulse'
                    : isScheduled
                      ? 'bg-[#b8995b] animate-pulse'
                      : 'bg-[#8d8577]',
                )}
              />
              {EVENT_STATUS_LABELS[state]}
            </span>
          </div>

          {/* Date Numeral + Title Lockup */}
          <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-7">
            <div className="flex shrink-0 items-baseline gap-3 border-b border-[#e6dcc8] pb-4 sm:w-28 sm:flex-col sm:items-start sm:border-r sm:border-b-0 sm:pr-6 sm:pb-0">
              <span className="font-editorial text-5xl font-normal leading-none tracking-tight text-[#16231b] sm:text-[56px]">
                {short.day}
              </span>
              <div className="sm:mt-2">
                <span className="block text-xs font-semibold uppercase tracking-[0.22em] text-[#856d47]">
                  {short.month} · {year}
                </span>
                <span className="mt-1 block text-xs capitalize text-[#606b5f]">
                  {short.weekday} · {short.time} h
                </span>
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="font-editorial text-2xl font-normal leading-[1.15] text-[#16231b] sm:text-[32px]">
                {event.name}
              </h3>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-[#4a574b]">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8b6f47]" />
                  <span>{event.location}</span>
                </span>

                {event.mapsUrl && (
                  <a
                    href={event.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#35523d] underline decoration-[#b8995b] underline-offset-4 transition hover:text-[#16231b]"
                  >
                    Ver mapa
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                )}
              </div>

              {event.description && (
                <p className="mt-3.5 text-sm leading-relaxed text-[#5c675b]">
                  {event.description}
                </p>
              )}
            </div>
          </div>

          {isScheduled && (
            <div className="mt-7">
              <CountdownTimer opensAt={event.opensAt} onReachZero={onCountdownZero} />
            </div>
          )}

          {isOpen && (
            <div className="mt-7 border-t border-[#e8dfc9] pt-4">
              {unlimited ? (
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#16231b]">
                    Inscripción abierta · Sin límite de cupos
                  </span>
                  <span className="text-[11px] uppercase tracking-[0.16em] text-[#7a7160]">
                    Acceso libre
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#16231b]">
                      {remaining}{' '}
                      {remaining === 1 ? 'cupo disponible' : 'cupos disponibles'}
                    </span>
                    <span className="text-[11px] uppercase tracking-[0.16em] text-[#7a7160]">
                      Capacidad {event.capacity}
                    </span>
                  </div>
                  <div className="mt-2 h-[3px] w-full overflow-hidden bg-[#e6decb]">
                    <div
                      className="h-full bg-[#1e3126] transition-all duration-500"
                      style={{ width: `${Math.max(5, occupiedPct)}%` }}
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Right Zone: Perforated Die-Cut Ticket Stub (Single Registration Only) */}
        <div className="relative flex flex-col justify-between border-t border-dashed border-[#cbbda2] bg-[#f3ecdd]/65 p-6 text-[#16231b] sm:p-8 lg:border-t-0 lg:border-l">
          {/* Desktop top/bottom notches */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-3 -left-3 hidden h-6 w-6 rounded-full border border-[#d5c7ab] bg-[#f6f1e6] lg:block"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-3 -left-3 hidden h-6 w-6 rounded-full border border-[#d5c7ab] bg-[#f6f1e6] lg:block"
          />

          {/* Mobile left/right notches */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-3 -left-3 h-6 w-6 rounded-full border border-[#d5c7ab] bg-[#f6f1e6] lg:hidden"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-3 -right-3 h-6 w-6 rounded-full border border-[#d5c7ab] bg-[#f6f1e6] lg:hidden"
          />

          <div className="text-center">
            <span aria-hidden="true" className="font-editorial text-lg text-[#b8995b]">
              ✦
            </span>
            <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.24em] text-[#7c6d52]">
              Pase de acceso
            </p>
          </div>

          <div className="my-5">
            {isOpen ? (
              <button
                type="button"
                onClick={() => onRegister(event.id)}
                className="group/btn inline-flex w-full items-center justify-center gap-2.5 bg-[#16231b] px-5 py-4 text-xs font-semibold uppercase tracking-[0.18em] text-[#fbf8f1] transition-colors hover:bg-[#35523d]"
              >
                <span>Inscribirnos</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover/btn:translate-x-0.5" />
              </button>
            ) : isScheduled ? (
              <div className="border border-[#d8cbb3] bg-[#fbf8f1]/85 px-4 py-4 text-center">
                <Lock className="mx-auto h-4 w-4 text-[#8b6f47]" />
                <p className="mt-2 font-editorial text-base italic text-[#16231b]">
                  Aún no habilitada
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#667064]">
                  El botón de inscripción se activará apenas el contador llegue a cero.
                </p>
              </div>
            ) : (
              <div className="border border-[#dad0bc] bg-[#fbf8f1]/60 px-4 py-4 text-center">
                <p className="font-editorial text-base italic text-[#6d6658]">
                  {state === 'full'
                    ? 'Cupos agotados'
                    : state === 'paused'
                      ? 'Inscripción pausada'
                      : 'Convocatoria cerrada'}
                </p>
              </div>
            )}
          </div>

          <p className="text-center text-[10.5px] tracking-wide text-[#777162]">
            {isOpen
              ? '1 o 2 asistentes · QR inmediato'
              : isScheduled
                ? 'Horario Chile continental'
                : 'Red de Proveedores del Maule'}
          </p>
        </div>
      </div>

      {/* Frosted-Glass ("Empavonado") Overlay when Paused */}
      {isPaused && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-20 flex items-center justify-center bg-[#f6f1e6]/72 p-6 backdrop-blur-[6px]"
        >
          <div className="relative max-w-md border border-[#a8894c] bg-[#fbf8f1]/95 px-7 py-6 text-center shadow-[0_24px_60px_-24px_rgba(22,35,27,0.32)]">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-2.5 left-2.5 h-3 w-3 border-t border-l border-[#a8894c]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-2.5 bottom-2.5 h-3 w-3 border-r border-b border-[#a8894c]"
            />
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#cbb78e] bg-[#f4eee1] text-[#856d47]">
              <PauseCircle className="h-6 w-6" />
            </div>
            <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.24em] text-[#856d47]">
              Aviso temporal
            </p>
            <h4 className="mt-1.5 font-editorial text-2xl font-normal text-[#16231b]">
              Inscripciones pausadas
            </h4>
            <p className="mt-2 text-xs leading-relaxed text-[#4f5c50] sm:text-sm">
              Pausamos momentáneamente las inscripciones de esta edición. Vuelve a revisar en unos
              momentos o mantente atento a nuestras redes oficiales.
            </p>
          </div>
        </div>
      )}
    </article>
  );
}
