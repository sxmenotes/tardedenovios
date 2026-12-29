import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ArrowLeft, Check, Copy, Download, MailCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { downloadSingleTicketPdf } from '@/lib/ticket-pdf';
import type { TicketBundle } from '@/types/domain';
import { TicketCard } from '@/components/TicketCard';

gsap.registerPlugin(useGSAP);

interface LocationState {
  bundle?: TicketBundle;
  justCreated?: boolean;
}

export function TicketBundlePage() {
  const { token = '' } = useParams();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? null;
  const pageRef = useRef<HTMLDivElement>(null);
  const [downloadingTop, setDownloadingTop] = useState(false);

  const {
    data: bundle,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['ticket-bundle', token],
    queryFn: () => api.getTicketBundle(token),
    initialData: state?.bundle,
    enabled: Boolean(token),
  });

  const ticket = bundle?.tickets[0];

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [token]);

  useGSAP(
    () => {
      if (!ticket) return;
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

        tl.from('.confirm-seal-pop', {
          scale: 0.4,
          opacity: 0,
          duration: 0.65,
          ease: 'back.out(1.8)',
          clearProps: 'transform,opacity',
        })
          .from(
            '.confirm-stagger',
            {
              y: 18,
              opacity: 0,
              duration: 0.6,
              stagger: 0.08,
              clearProps: 'transform,opacity',
            },
            '-=0.3',
          )
          .from(
            '.confirm-ticket-reveal',
            {
              y: 26,
              opacity: 0,
              duration: 0.7,
              clearProps: 'transform,opacity',
            },
            '-=0.25',
          );

        gsap.to('.confirm-ring-spin', {
          rotation: 360,
          duration: 28,
          repeat: -1,
          ease: 'none',
        });

        gsap.to('.confirm-sparkle-float', {
          y: -5,
          opacity: 0.65,
          duration: 2.2,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
      });
    },
    { scope: pageRef, dependencies: [Boolean(ticket)] },
  );

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Enlace privado copiado.');
    } catch {
      toast.error('No pudimos copiar el enlace.');
    }
  };

  const handleDownloadTopPdf = async () => {
    if (!ticket) return;
    setDownloadingTop(true);
    try {
      await downloadSingleTicketPdf(ticket);
      toast.success(`Pase ${ticket.ticketCode} descargado en PDF.`);
    } catch {
      toast.error('No pudimos generar el PDF. Puedes mostrar tu código QR desde pantalla.');
    } finally {
      setDownloadingTop(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-20 text-center">
        <p className="text-sm text-[#646f63]">Cargando invitación…</p>
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="mx-auto max-w-xl px-5 py-16 text-center">
        <div className="stationery-frame px-8 py-12">
          <h1 className="font-editorial text-2xl text-[#16231b]">Entrada no disponible</h1>
          <p className="mt-2 text-sm text-[#646f63]">
            {error instanceof Error
              ? error.message
              : 'No encontramos una entrada activa asociada a este enlace.'}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              to="/recuperar"
              className="bg-[#16231b] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#fbf8f1] hover:bg-[#35523d]"
            >
              Recuperar entrada
            </Link>
            <Link
              to="/"
              className="border border-[#c7b99e] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#16231b] hover:border-[#16231b]"
            >
              Volver al inicio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={pageRef} className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-12">
      {/* Celebratory Editorial Approval Banner */}
      <div className="relative mb-9 overflow-hidden border border-[#a8894c] bg-[#16231b] px-6 py-9 text-center text-[#fbf8f1] shadow-[0_26px_70px_-28px_rgba(19,31,24,0.55)] sm:px-10 sm:py-11 no-print">
        {/* Inner antique gold corner accents */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 border-t border-l border-[#e5cba0]/70"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-3.5 right-3.5 h-4 w-4 border-t border-r border-[#e5cba0]/70"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3.5 left-3.5 h-4 w-4 border-b border-l border-[#e5cba0]/70"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-3.5 bottom-3.5 h-4 w-4 border-r border-b border-[#e5cba0]/70"
        />

        {/* Animated Approval Seal */}
        <div className="confirm-seal-pop relative mx-auto flex h-22 w-22 items-center justify-center">
          <svg
            viewBox="0 0 96 96"
            fill="none"
            aria-hidden="true"
            className="confirm-ring-spin absolute inset-0 h-full w-full"
          >
            <circle
              cx="48"
              cy="48"
              r="44"
              stroke="#e5cba0"
              strokeWidth="1.2"
              strokeDasharray="4 7"
            />
          </svg>
          <div className="flex h-15 w-15 items-center justify-center rounded-full border-2 border-[#e5cba0] bg-[#1f3b2c] text-[#e5cba0] shadow-[0_0_28px_rgba(229,203,160,0.22)]">
            <Check className="h-7 w-7 stroke-[2.6]" />
          </div>
          <Sparkles
            aria-hidden="true"
            className="confirm-sparkle-float absolute -top-1 -right-1 h-4 w-4 text-[#e5cba0]"
          />
        </div>

        {/* Status Pill */}
        <div className="confirm-stagger mt-5 inline-flex items-center gap-2 border border-emerald-400/35 bg-emerald-500/15 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.22em] text-emerald-200">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          {state?.justCreated ? '¡Inscripción aprobada!' : 'Inscripción confirmada'}
        </div>

        {/* Closing Editorial Headline */}
        <h1 className="confirm-stagger mt-4 font-editorial text-3xl font-normal leading-tight text-[#fbf8f1] sm:text-5xl">
          ¡Nos vemos en <span className="italic text-[#e5cba0]">Tardes de Novios!</span>
        </h1>

        <p className="confirm-stagger mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#e3ddd0] sm:text-base">
          Su cupo quedó reservado con éxito. Donde su matrimonio comienza a vivirse, ahora con su
          entrada lista para presentar en recepción.
        </p>

        {/* Email Sent Notice */}
        <div className="confirm-stagger mx-auto mt-6 flex max-w-2xl items-start gap-3.5 border border-[#e5cba0]/30 bg-white/[0.06] px-5 py-4 text-left">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e5cba0]/45 bg-[#1f3126] text-[#e5cba0]">
            <MailCheck className="h-4.5 w-4.5" />
          </div>
          <div className="text-xs leading-relaxed text-[#ece6d9] sm:text-sm">
            <p className="font-semibold text-[#fbf8f1]">
              Enviamos un correo electrónico con tu entrada y toda la información del evento.
            </p>
            <p className="mt-1 text-[#c9c4b8]">
              Incluye el resumen de fecha, lugar, tu código QR y el pase oficial adjunto en PDF. Si
              no lo ves en unos minutos, revisa tu carpeta de Spam o Promociones.
            </p>
          </div>
        </div>

        {/* Prominent Primary Download CTA + Copy Link */}
        <div className="confirm-stagger mt-7 flex flex-wrap items-center justify-center gap-3.5">
          <button
            type="button"
            disabled={downloadingTop}
            onClick={handleDownloadTopPdf}
            className="inline-flex items-center gap-2.5 bg-[#e5cba0] px-7 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-[#16231b] shadow-[0_14px_34px_-10px_rgba(229,203,160,0.45)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#f1dcb6] disabled:opacity-60 sm:text-[13px]"
          >
            <Download className="h-4.5 w-4.5" />
            {downloadingTop ? 'Generando PDF…' : 'Descargar mi entrada PDF'}
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-2 border border-[#e5cba0]/45 bg-transparent px-5 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#fbf8f1] transition hover:border-[#e5cba0] hover:bg-white/10"
          >
            <Copy className="h-4 w-4" />
            Copiar enlace privado
          </button>
        </div>
      </div>

      <div className="confirm-ticket-reveal">
        <TicketCard ticket={ticket} />
      </div>

      <div className="mt-10 border-t border-[#dad0bc] pt-6 no-print">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4c584c] hover:text-[#16231b]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
