import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ArrowUpRight } from 'lucide-react';
import { api } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { getComputedEventState } from '@/lib/dates';
import { HeroSection } from '@/features/portal/HeroSection';
import { HowItWorksStrip } from '@/features/portal/HowItWorksStrip';
import { EditionCard } from '@/features/portal/EditionCard';
import { RegistrationForm } from '@/features/portal/RegistrationForm';
import { pickRandomEmptyPhrase } from '@/features/portal/emptyPhrases';

gsap.registerPlugin(useGSAP);

export function HomePage() {
  const queryClient = useQueryClient();
  const pageRef = useRef<HTMLDivElement>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [emptyPhrase] = useState(() => pickRandomEmptyPhrase());

  const {
    data: events = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ['public-events'],
    queryFn: () => api.listPublicEvents(),
    refetchInterval: 30_000,
  });

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const channel = client
      .channel('public-events-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'public_events' },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['public-events'] });
        },
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [queryClient]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const activeSelectedEvent = useMemo(() => {
    if (!selectedEventId) return null;
    const found = events.find((ev) => ev.id === selectedEventId);
    if (!found || getComputedEventState(found, nowTick) !== 'open') return null;
    return found;
  }, [events, selectedEventId, nowTick]);

  // Heading entrance always runs cleanly and never stays hidden
  useGSAP(
    () => {
      if (activeSelectedEvent) return;
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.section-heading-anim', {
          y: 18,
          opacity: 0,
          duration: 0.8,
          delay: 0.15,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });
      });
    },
    { scope: pageRef, dependencies: [Boolean(activeSelectedEvent)] },
  );

  useGSAP(
    () => {
      if (activeSelectedEvent || isLoading) return;
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        if (events.length > 0) {
          gsap.from('.edition-sheet-anim', {
            y: 26,
            opacity: 0,
            duration: 0.8,
            stagger: 0.12,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          });
        }

        if (!error && events.length === 0) {
          gsap.from('.empty-state-item', {
            y: 20,
            opacity: 0,
            duration: 0.85,
            stagger: 0.11,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          });

          gsap.to('.empty-symbol-float', {
            y: -6,
            rotate: 10,
            duration: 3.4,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          });

          gsap.to('.empty-ring-spin', {
            rotation: 360,
            duration: 42,
            repeat: -1,
            ease: 'none',
          });
        }
      });
    },
    { scope: pageRef, dependencies: [events.length, isLoading, error, Boolean(activeSelectedEvent)] },
  );

  const handleOpenRegistration = (eventId: string) => {
    setSelectedEventId(eventId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (activeSelectedEvent) {
    return (
      <div className="pt-22">
        <RegistrationForm
          event={activeSelectedEvent}
          onBack={() => setSelectedEventId(null)}
        />
      </div>
    );
  }

  return (
    <div ref={pageRef} className="pb-20">
      <HeroSection />
      <HowItWorksStrip />

      {/* Centered Editorial Section: Inscripciones disponibles */}
      <section id="ediciones" className="mx-auto max-w-5xl px-5 pt-20 pb-8 sm:px-8 sm:pt-28">
        <div className="mx-auto max-w-2xl text-center">
          <div
            aria-hidden="true"
            className="section-heading-anim flex items-center justify-center gap-4 text-[#b8995b]"
          >
            <span className="h-px w-14 bg-[#cbb689]" />
            <span className="font-editorial text-lg leading-none">✦</span>
            <span className="h-px w-14 bg-[#cbb689]" />
          </div>

          <h2 className="section-heading-anim mt-4 font-editorial text-4xl font-normal tracking-tight text-[#16231b] sm:text-5xl">
            Inscripciones disponibles
          </h2>

          {events.length > 0 && (
            <p className="section-heading-anim mt-3 text-sm text-[#5d685c] sm:text-base">
              Selecciona la edición a la que desean asistir para completar su inscripción.
            </p>
          )}
        </div>

        {isLoading && (
          <div className="mt-12 space-y-5">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-44 animate-pulse border border-[#dad0bc] bg-[#fbf8f1]/70"
              />
            ))}
          </div>
        )}

        {error && (
          <div className="mt-12 border border-rose-300/70 bg-rose-50/70 p-6 text-center text-sm text-rose-950">
            No pudimos cargar las ediciones en este momento. Intenta recargar la página.
          </div>
        )}

        {/* Bespoke Letterpress Stationery Sheet when no events are available (30 random phrases) */}
        {!isLoading && !error && events.length === 0 && (
          <div className="stationery-frame mx-auto mt-12 max-w-2xl px-7 py-16 text-center shadow-[0_20px_60px_-28px_rgba(22,35,27,0.18)] sm:px-14 sm:py-20">
            <div className="empty-state-item relative mx-auto flex h-18 w-18 items-center justify-center">
              <svg
                viewBox="0 0 80 80"
                fill="none"
                aria-hidden="true"
                className="empty-ring-spin absolute inset-0 h-full w-full"
              >
                <circle
                  cx="40"
                  cy="40"
                  r="36"
                  stroke="#c5ad7b"
                  strokeWidth="0.9"
                  strokeDasharray="2 7"
                />
              </svg>
              <span
                aria-hidden="true"
                className="empty-symbol-float inline-block font-editorial text-3xl text-[#8d6d43]"
              >
                {emptyPhrase.symbol}
              </span>
            </div>

            <p className="empty-state-item mx-auto mt-7 max-w-xl font-editorial text-2xl font-normal italic leading-snug text-[#16231b] sm:text-[32px]">
              “{emptyPhrase.headline}”
            </p>

            <div
              aria-hidden="true"
              className="empty-state-item mx-auto my-6 h-px w-12 bg-[#cbb689]"
            />

            <p className="empty-state-item mx-auto max-w-md text-sm leading-relaxed text-[#5c675b] sm:text-[15px]">
              {emptyPhrase.subtext}
            </p>

            <div className="empty-state-item mt-9">
              <a
                href="https://instagram.com/proveedores_delmaule"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 border border-[#16231b] bg-transparent px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#16231b] transition-colors duration-300 hover:bg-[#16231b] hover:text-[#fbf8f1]"
              >
                <span>Ver redes oficiales</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        )}

        {/* Editorial Die-Cut Invitation Passes (Single registration per edition) */}
        {!isLoading && events.length > 0 && (
          <div className="mt-12 space-y-8">
            {events.map((event) => (
              <EditionCard
                key={event.id}
                event={event}
                nowTick={nowTick}
                onRegister={handleOpenRegistration}
                onCountdownZero={() => setNowTick(Date.now())}
              />
            ))}
          </div>
        )}

        {events.length > 0 && (
          <div className="mt-10 text-center">
            <Link
              to="/recuperar"
              className="text-xs font-medium uppercase tracking-[0.16em] text-[#5e685d] underline decoration-[#b8995b] underline-offset-6 hover:text-[#16231b]"
            >
              ¿Ya tienen una reserva? Recuperar entrada
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
