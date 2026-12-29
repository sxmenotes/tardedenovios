import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { CalendarHeart, PenLine, QrCode } from 'lucide-react';
import { cn } from '@/lib/cn';

gsap.registerPlugin(useGSAP);

const STEPS = [
  {
    num: '01',
    icon: CalendarHeart,
    title: 'Elige tu edición',
    description:
      'Explora las Tardes de Novios abiertas y selecciona la fecha a la que deseas asistir.',
  },
  {
    num: '02',
    icon: PenLine,
    title: 'Registra tus datos',
    description:
      'Completa el formulario en menos de un minuto. La inscripción es 100 % gratuita.',
  },
  {
    num: '03',
    icon: QrCode,
    title: 'Recibe tu pase QR',
    description:
      'Descarga tu entrada al instante en pantalla y recíbela en PDF directo en tu correo.',
  },
] as const;

export function HowItWorksStrip() {
  const containerRef = useRef<HTMLElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % STEPS.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [paused]);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.how-step-anim', {
          y: 22,
          opacity: 0,
          duration: 0.75,
          stagger: 0.12,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });
      });
    },
    { scope: containerRef },
  );

  return (
    <section
      ref={containerRef}
      aria-label="Cómo inscribirse"
      className="relative border-b border-[#dfd3bc] bg-[#f4eee1]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="mx-auto max-w-5xl px-5 py-16 sm:px-8 sm:py-20">
        {/* Editorial Section Header */}
        <div className="how-step-anim mx-auto max-w-2xl text-center">
          <div className="flex items-center justify-center gap-3">
            <span aria-hidden="true" className="h-px w-10 bg-[#b8995b]" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#856d47]">
              Cómo funciona
            </span>
            <span aria-hidden="true" className="h-px w-10 bg-[#b8995b]" />
          </div>
          <h2 className="mt-3 font-editorial text-3xl font-normal tracking-tight text-[#16231b] sm:text-4xl">
            Tu inscripción en <span className="italic text-[#6e542b]">3 simples pasos</span>
          </h2>
        </div>

        {/* Dynamic Editorial Step Cards */}
        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            const isActive = idx === activeIndex;

            return (
              <button
                key={step.num}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setPaused(true);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={cn(
                  'how-step-anim group relative flex flex-col justify-between overflow-hidden border p-6 text-left transition-all duration-500 sm:p-7 focus:outline-none',
                  isActive
                    ? '-translate-y-1 border-[#a8894c] bg-[#fbf8f1] shadow-[0_20px_48px_-24px_rgba(22,35,27,0.28)]'
                    : 'border-[#d9ccb4] bg-[#fbf8f1]/80 hover:border-[#b8995b] hover:bg-[#fbf8f1]',
                )}
              >
                {/* Top animated brass accent bar */}
                <span
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute top-0 left-0 h-[3px] bg-[#a8894c] transition-all duration-500',
                    isActive ? 'w-full' : 'w-0 group-hover:w-1/2',
                  )}
                />

                {/* Corner L-marks on active card */}
                <span
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute right-3 bottom-3 h-3 w-3 border-r border-b transition-opacity duration-500',
                    isActive ? 'border-[#a8894c] opacity-100' : 'border-[#cbb78e] opacity-0',
                  )}
                />

                <div>
                  {/* Icon + Big Editorial Numeral Row */}
                  <div className="flex items-center justify-between gap-4">
                    <div
                      className={cn(
                        'flex h-14 w-14 shrink-0 items-center justify-center rounded-full border transition-all duration-500',
                        isActive
                          ? 'scale-105 border-[#a8894c] bg-[#16231b] text-[#e5cba0] shadow-[0_10px_24px_-12px_rgba(19,31,24,0.55)]'
                          : 'border-[#d4c5a7] bg-[#f4eee1] text-[#5e4d32] group-hover:border-[#a8894c]',
                      )}
                    >
                      <Icon className="h-6 w-6 transition-transform duration-500 group-hover:scale-110" />
                    </div>

                    <span
                      className={cn(
                        'font-editorial text-4xl font-normal leading-none transition-colors duration-500',
                        isActive ? 'text-[#a8894c]' : 'text-[#cbbba0]',
                      )}
                    >
                      {step.num}
                    </span>
                  </div>

                  <div className="mt-6">
                    <h3 className="font-editorial text-2xl font-normal leading-snug text-[#16231b]">
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-[15px] leading-relaxed text-[#424f44]">
                      {step.description}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
