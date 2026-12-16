import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { Clock } from 'lucide-react';
import { formatChileDateTime, getCountdownParts } from '@/lib/dates';

interface CountdownTimerProps {
  opensAt: string;
  onReachZero?: () => void;
}

interface FlipCardUnitProps {
  value: string;
  label: string;
}

/**
 * Large, high-contrast mechanical Solari split-flap unit.
 * Uses synchronous DOM refs inside useLayoutEffect + monotonic 3D rotation (never crossing 0deg into -Z)
 * so there is zero React re-render race, zero z-fighting, and zero flicker on flip.
 */
function FlipCardUnit({ value, label }: FlipCardUnitProps) {
  const topStaticTextRef = useRef<HTMLSpanElement>(null);
  const bottomStaticTextRef = useRef<HTMLSpanElement>(null);
  const topFlapRef = useRef<HTMLDivElement>(null);
  const topFlapTextRef = useRef<HTMLSpanElement>(null);
  const topShadowRef = useRef<HTMLDivElement>(null);
  const bottomFlapRef = useRef<HTMLDivElement>(null);
  const bottomFlapTextRef = useRef<HTMLSpanElement>(null);
  const bottomHighlightRef = useRef<HTMLDivElement>(null);

  const displayedRef = useRef<string>(value);
  const initializedRef = useRef(false);
  const tlRef = useRef<gsap.core.Timeline | null>(null);

  useLayoutEffect(() => {
    const topStaticEl = topStaticTextRef.current;
    const bottomStaticEl = bottomStaticTextRef.current;
    const topFlapEl = topFlapRef.current;
    const topFlapTextEl = topFlapTextRef.current;
    const bottomFlapEl = bottomFlapRef.current;
    const bottomFlapTextEl = bottomFlapTextRef.current;

    if (
      !topStaticEl ||
      !bottomStaticEl ||
      !topFlapEl ||
      !topFlapTextEl ||
      !bottomFlapEl ||
      !bottomFlapTextEl
    ) {
      return;
    }

    // First mount: initialize all 4 layers synchronously without animation
    if (!initializedRef.current) {
      initializedRef.current = true;
      displayedRef.current = value;
      topStaticEl.textContent = value;
      bottomStaticEl.textContent = value;
      topFlapTextEl.textContent = value;
      bottomFlapTextEl.textContent = value;
      gsap.set([topFlapEl, bottomFlapEl], { autoAlpha: 0 });
      return;
    }

    if (value === displayedRef.current) return;

    const previous = displayedRef.current;
    displayedRef.current = value;

    // Kill any previous flip mid-flight cleanly
    tlRef.current?.kill();

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      topStaticEl.textContent = value;
      bottomStaticEl.textContent = value;
      topFlapTextEl.textContent = value;
      bottomFlapTextEl.textContent = value;
      gsap.set([topFlapEl, bottomFlapEl], { autoAlpha: 0 });
      return;
    }

    // Frame 0 setup:
    // - Static top already holds NEW value (covered by topFlap holding OLD value at 0deg)
    // - Static bottom holds OLD value (until bottomFlap holding NEW value unfolds from 90deg -> 0deg)
    topStaticEl.textContent = value;
    bottomStaticEl.textContent = previous;
    topFlapTextEl.textContent = previous;
    bottomFlapTextEl.textContent = value;

    gsap.set(topFlapEl, {
      autoAlpha: 1,
      rotateX: 0,
      z: 1,
      transformOrigin: '50% 100%',
    });
    gsap.set(bottomFlapEl, {
      autoAlpha: 0,
      rotateX: 90,
      z: 2,
      transformOrigin: '50% 0%',
    });
    if (topShadowRef.current) gsap.set(topShadowRef.current, { opacity: 0 });
    if (bottomHighlightRef.current) gsap.set(bottomHighlightRef.current, { opacity: 0.45 });

    const tl = gsap.timeline({
      onComplete: () => {
        bottomStaticEl.textContent = value;
        topFlapTextEl.textContent = value;
        gsap.set([topFlapEl, bottomFlapEl], { autoAlpha: 0 });
      },
    });

    // Phase 1: Top flap folds down 0deg -> -90deg (monotonic, always +Z in front of static top)
    tl.to(
      topFlapEl,
      {
        rotateX: -90,
        duration: 0.19,
        ease: 'power2.in',
      },
      0,
    );

    if (topShadowRef.current) {
      tl.to(
        topShadowRef.current,
        {
          opacity: 0.55,
          duration: 0.19,
          ease: 'power2.in',
        },
        0,
      );
    }

    // Hide top flap right at -90deg and reveal bottom flap at +90deg
    tl.set(topFlapEl, { autoAlpha: 0 }, 0.19);
    tl.set(bottomFlapEl, { autoAlpha: 1 }, 0.19);

    // Phase 2: Bottom flap drops +90deg -> 0deg (monotonic power3.out so it NEVER crosses 0deg into -Z!)
    tl.to(
      bottomFlapEl,
      {
        rotateX: 0,
        duration: 0.24,
        ease: 'power3.out',
      },
      0.19,
    );

    if (bottomHighlightRef.current) {
      tl.to(
        bottomHighlightRef.current,
        {
          opacity: 0,
          duration: 0.24,
          ease: 'power2.out',
        },
        0.19,
      );
    }

    tlRef.current = tl;
  }, [value]);

  useEffect(() => {
    return () => {
      tlRef.current?.kill();
    };
  }, []);

  const digitClass =
    'font-sans text-[36px] sm:text-[50px] font-bold tracking-tight tabular-nums text-[#fffaf0] select-none leading-none drop-shadow-[0_2px_3px_rgba(0,0,0,0.45)]';

  return (
    <div className="flex flex-col items-center">
      {/* 3D Perspective Stage */}
      <div
        style={{ perspective: '900px' }}
        className="relative h-[82px] w-full rounded-lg border border-[#d6b77b]/45 bg-[#0a110d] shadow-[0_14px_30px_-8px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.12)] sm:h-[108px]"
      >
        {/* Static Top Half */}
        <div className="absolute inset-x-0 top-0 h-1/2 overflow-hidden rounded-t-[7px] bg-gradient-to-b from-[#283c30] to-[#1d2d24]">
          <div className="flex h-[200%] w-full items-center justify-center">
            <span ref={topStaticTextRef} className={digitClass} />
          </div>
        </div>

        {/* Static Bottom Half */}
        <div className="absolute inset-x-0 bottom-0 h-1/2 overflow-hidden rounded-b-[7px] bg-gradient-to-b from-[#1a2920] to-[#131f18]">
          <div className="flex h-[200%] w-full -translate-y-1/2 items-center justify-center">
            <span ref={bottomStaticTextRef} className={digitClass} />
          </div>
        </div>

        {/* Animated Top Flap */}
        <div
          ref={topFlapRef}
          style={{ backfaceVisibility: 'hidden', transformStyle: 'preserve-3d' }}
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-1/2 overflow-hidden rounded-t-[7px] bg-gradient-to-b from-[#283c30] to-[#1d2d24] will-change-transform"
        >
          <div className="flex h-[200%] w-full items-center justify-center">
            <span ref={topFlapTextRef} className={digitClass} />
          </div>
          <div
            ref={topShadowRef}
            className="pointer-events-none absolute inset-0 bg-black opacity-0"
          />
        </div>

        {/* Animated Bottom Flap */}
        <div
          ref={bottomFlapRef}
          style={{ backfaceVisibility: 'hidden', transformStyle: 'preserve-3d' }}
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-1/2 overflow-hidden rounded-b-[7px] bg-gradient-to-b from-[#1a2920] to-[#131f18] shadow-[0_-6px_14px_rgba(0,0,0,0.45)] will-change-transform"
        >
          <div className="flex h-[200%] w-full -translate-y-1/2 items-center justify-center">
            <span ref={bottomFlapTextRef} className={digitClass} />
          </div>
          <div
            ref={bottomHighlightRef}
            className="pointer-events-none absolute inset-0 bg-black opacity-0"
          />
        </div>

        {/* Mechanical Split Groove + Brass Hinge Pins */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 z-30 h-[2px] -translate-y-1/2 bg-[#060b08] shadow-[0_1px_0_rgba(255,255,255,0.1)]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-0 z-30 h-3 w-1.5 -translate-y-1/2 rounded-r-xs bg-[#d8b97e]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-0 z-30 h-3 w-1.5 -translate-y-1/2 rounded-l-xs bg-[#d8b97e]"
        />
      </div>

      {/* High-contrast Solari Label */}
      <span className="mt-2.5 text-[10.5px] font-bold uppercase tracking-[0.24em] text-[#e5cba0] sm:text-xs">
        {label}
      </span>
    </div>
  );
}

export function CountdownTimer({ opensAt, onReachZero }: CountdownTimerProps) {
  const [parts, setParts] = useState(() => getCountdownParts(opensAt));

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = getCountdownParts(opensAt);
      setParts(next);
      if (next.totalSeconds === 0) {
        onReachZero?.();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [opensAt, onReachZero]);

  const units = [
    { key: 'days', label: 'Días', value: String(parts.days).padStart(2, '0') },
    { key: 'hours', label: 'Horas', value: String(parts.hours).padStart(2, '0') },
    { key: 'minutes', label: 'Minutos', value: String(parts.minutes).padStart(2, '0') },
    { key: 'seconds', label: 'Segundos', value: String(parts.seconds).padStart(2, '0') },
  ];

  return (
    <div
      role="timer"
      aria-label={`Apertura en ${parts.days} días, ${parts.hours} horas, ${parts.minutes} minutos y ${parts.seconds} segundos`}
      className="border border-[#c8a96e]/50 bg-[#121e17] p-5 text-[#fbf8f1] shadow-[0_18px_40px_-18px_rgba(12,20,15,0.65)] sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/12 pb-3.5">
        <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#e5cba0]">
          <Clock className="h-3.5 w-3.5 text-[#d8b97e]" />
          La inscripción se habilita en
        </span>
        <span className="text-xs font-medium text-[#d3dacd]">
          Apertura: {formatChileDateTime(opensAt)}
        </span>
      </div>

      <div className="mt-5 grid grid-cols-4 gap-2.5 sm:gap-4">
        {units.map((u) => (
          <FlipCardUnit key={u.key} value={u.value} label={u.label} />
        ))}
      </div>
    </div>
  );
}
