import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ArrowDown } from 'lucide-react';
import {
  HERO_LANDSCAPE_PHOTOS,
  HERO_PORTRAIT_PHOTOS,
} from '@/features/portal/galleryManifest';

gsap.registerPlugin(useGSAP);

const SLIDE_DURATION_SEC = 5.6;

function shuffleList(items: readonly string[]): string[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function preloadImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = src;
  });
}

export function HeroSection() {
  const heroRef = useRef<HTMLElement>(null);
  const layerARef = useRef<HTMLImageElement>(null);
  const layerBRef = useRef<HTMLImageElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const activeSlotRef = useRef<'A' | 'B'>('A');
  const indexRef = useRef(0);
  const timerRef = useRef<gsap.core.Tween | null>(null);

  const playlist = useMemo(() => {
    const isPortraitScreen =
      typeof window !== 'undefined' && window.innerWidth < 680;
    const pool = isPortraitScreen
      ? [...HERO_PORTRAIT_PHOTOS, ...HERO_LANDSCAPE_PHOTOS]
      : HERO_LANDSCAPE_PHOTOS;
    return shuffleList(pool);
  }, []);

  const [initialSrc] = useState(() => playlist[0] ?? '/gallery/gal-1.jpg');
  const [secondSrc] = useState(() => playlist[1] ?? playlist[0] ?? '/gallery/gal-2.jpg');

  const advanceSlide = useCallback(async () => {
    if (playlist.length < 2) return;
    const layerA = layerARef.current;
    const layerB = layerBRef.current;
    if (!layerA || !layerB) return;

    const nextIndex = (indexRef.current + 1) % playlist.length;
    const nextUrl = playlist[nextIndex];
    await preloadImage(nextUrl);

    if (!layerARef.current || !layerBRef.current) return;
    indexRef.current = nextIndex;

    const incoming = activeSlotRef.current === 'A' ? layerB : layerA;
    const outgoing = activeSlotRef.current === 'A' ? layerA : layerB;
    activeSlotRef.current = activeSlotRef.current === 'A' ? 'B' : 'A';

    incoming.src = nextUrl;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    gsap.killTweensOf(incoming);
    gsap.set(incoming, {
      opacity: 0,
      scale: reduced ? 1 : 1.09,
      zIndex: 2,
    });
    gsap.set(outgoing, { zIndex: 1 });

    // Crossfade incoming photo over outgoing photo
    gsap.to(incoming, {
      opacity: 1,
      duration: 1.55,
      ease: 'power2.inOut',
    });

    if (!reduced) {
      gsap.to(incoming, {
        scale: 1.01,
        duration: SLIDE_DURATION_SEC + 1.6,
        ease: 'none',
      });
    }

    // Preload the one after next quietly in background
    const lookahead = playlist[(nextIndex + 1) % playlist.length];
    void preloadImage(lookahead);
  }, [playlist]);

  const scheduleCycle = useCallback(() => {
    timerRef.current?.kill();
    if (progressRef.current) {
      gsap.set(progressRef.current, { scaleX: 0, transformOrigin: 'left center' });
      timerRef.current = gsap.to(progressRef.current, {
        scaleX: 1,
        duration: SLIDE_DURATION_SEC,
        ease: 'none',
        onComplete: () => {
          void advanceSlide().then(() => {
            scheduleCycle();
          });
        },
      });
    }
  }, [advanceSlide]);

  useEffect(() => {
    const firstLayer = layerARef.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (firstLayer && !reduced) {
      gsap.fromTo(
        firstLayer,
        { scale: 1.09 },
        { scale: 1.01, duration: SLIDE_DURATION_SEC + 1.5, ease: 'none' },
      );
    }
    void preloadImage(secondSrc);
    scheduleCycle();

    return () => {
      timerRef.current?.kill();
    };
  }, [scheduleCycle, secondSrc]);

  // Entrance choreography for editorial typography
  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });

        tl.from('.hero-line', {
          yPercent: 112,
          opacity: 0,
          duration: 1.15,
          stagger: 0.12,
        })
          .from(
            '.hero-rule',
            {
              scaleX: 0,
              transformOrigin: 'left center',
              duration: 0.9,
              ease: 'expo.out',
            },
            '-=0.6',
          )
          .from(
            '.hero-aside',
            {
              y: 22,
              opacity: 0,
              duration: 0.9,
              stagger: 0.12,
            },
            '-=0.65',
          );
      });
    },
    { scope: heroRef },
  );

  return (
    <section
      ref={heroRef}
      className="relative flex min-h-[100svh] w-full flex-col justify-end overflow-hidden bg-[#0d1510] text-[#fbf8f1]"
    >
      {/* Double-buffered Full-Screen Event Photography */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          ref={layerARef}
          src={initialSrc}
          alt=""
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover object-[50%_30%] will-change-transform"
          style={{ zIndex: 2, opacity: 1 }}
        />
        <img
          ref={layerBRef}
          src={secondSrc}
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-[50%_30%] will-change-transform"
          style={{ zIndex: 1, opacity: 0 }}
        />

        {/* Editorial dark espresso-forest atmospheric grading (unifies flash & warm venue lighting) */}
        <div className="absolute inset-0 z-10 bg-gradient-to-t from-[#0b130e]/92 via-[#0f1913]/42 to-[#0b130e]/55" />
        <div className="absolute inset-0 z-10 bg-gradient-to-r from-[#0b130e]/75 via-transparent to-[#0b130e]/35" />
        <div className="film-grain absolute inset-0 z-10 opacity-70" />
      </div>

      {/* Editorial Asymmetric Magazine-Cover Composition */}
      <div className="relative z-20 mx-auto w-full max-w-7xl px-5 pt-36 pb-14 sm:px-8 sm:pb-20">
        <div className="grid items-end gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Primary Display Title */}
          <div className="lg:col-span-8">
            <h1 className="font-editorial text-[42px] font-normal leading-[1.04] tracking-tight text-[#fbf8f1] sm:text-6xl lg:text-[78px]">
              <span className="reveal-mask pb-1.5">
                <span className="hero-line inline-block">Donde su matrimonio</span>
              </span>
              <span className="reveal-mask pb-2">
                <span className="hero-line inline-block">
                  comienza a{' '}
                  <em className="font-editorial italic text-[#e5cba0]">vivirse.</em>
                </span>
              </span>
            </h1>

            {/* Clean architectural brass rule — generous spacing below text */}
            <div
              aria-hidden="true"
              className="hero-rule mt-6 h-px w-32 bg-[#cba96d] sm:w-44"
            />
          </div>

          {/* Right Editorial Lead & Action */}
          <div className="lg:col-span-4 lg:pb-1">
            <p className="hero-aside max-w-md text-sm leading-relaxed text-[#e3dfd4]/90 sm:text-base">
              Encuentros reales junto a los proveedores de matrimonios del Maule. Elijan su fecha y
              reserven su invitación.
            </p>

            <div className="hero-aside mt-7 flex items-center gap-5">
              <a
                href="#ediciones"
                className="group inline-flex items-center gap-3.5 border border-[#fbf8f1] bg-[#fbf8f1] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#142018] transition-all duration-300 hover:border-[#e5cba0] hover:bg-[#e5cba0]"
              >
                <span>Inscripciones</span>
                <ArrowDown className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-y-0.5" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Subtle Bottom Progress Hairline */}
      <div className="relative z-20 h-[2px] w-full bg-white/10">
        <div
          ref={progressRef}
          className="h-full w-full origin-left scale-x-0 bg-[#d8b97e]"
        />
      </div>
    </section>
  );
}
