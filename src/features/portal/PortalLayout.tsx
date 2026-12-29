import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { OrganizerLogos } from '@/components/BrandLogo';
import { TdnLogo } from '@/components/TdnLogo';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';

export function PortalLayout() {
  const location = useLocation();
  const isHome = location.pathname === '/';
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 56);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [location.pathname]);

  // Over the full-screen dark photo Hero before scrolling: ivory ink on transparent glass
  const overHero = isHome && !scrolled;

  return (
    <div className="portal-backdrop flex min-h-screen flex-col overflow-x-clip">
      {api.isDemoMode && (
        <div className="relative z-50 bg-amber-950 px-4 py-2 text-center text-xs text-amber-100 no-print">
          <strong>Modo demostración local activo:</strong> configura{' '}
          <code className="rounded bg-white/10 px-1.5 py-0.5">.env.local</code> para conectar Supabase.
        </div>
      )}

      <header
        className={cn(
          'fixed inset-x-0 top-0 z-40 transition-all duration-500 no-print',
          overHero
            ? 'border-b border-white/12 bg-gradient-to-b from-black/50 via-black/20 to-transparent py-4'
            : 'border-b border-[#dad0bc]/90 bg-[#f6f1e6]/94 py-2.5 backdrop-blur-md',
        )}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          {/* Static Logo + Editorial Wordmark (no hover animation on logo) */}
          <Link to="/" className="flex items-center gap-3.5">
            <TdnLogo
              tone={overHero ? 'light' : 'dark'}
              className="h-13 w-auto sm:h-15"
            />
            <div className="leading-none">
              <span
                className={cn(
                  'block font-editorial text-xl font-medium tracking-tight transition-colors duration-500 sm:text-2xl',
                  overHero ? 'text-[#fbf8f1]' : 'text-[#16231b]',
                )}
              >
                Tardes de Novios
              </span>
              <span
                className={cn(
                  'mt-1.5 block text-[9.5px] font-medium uppercase tracking-[0.26em] transition-colors duration-500',
                  overHero ? 'text-[#e6d5b3]' : 'text-[#85704e]',
                )}
              >
                Vive la experiencia
              </span>
            </div>
          </Link>

          {/* Right: Intranet Button */}
          <Link
            to="/admin"
            className={cn(
              'inline-flex items-center gap-1.5 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] transition-all duration-300',
              overHero
                ? 'border border-white/35 bg-white/10 text-[#fbf8f1] backdrop-blur-xs hover:border-white hover:bg-white hover:text-[#16231b]'
                : 'border border-[#16231b]/25 bg-transparent text-[#16231b] hover:border-[#16231b] hover:bg-[#16231b] hover:text-[#fbf8f1]',
            )}
          >
            <Lock className="h-3 w-3" />
            <span>Intranet</span>
          </Link>
        </div>
      </header>

      {/* Spacer for non-fullscreen inner routes */}
      {!isHome && <div className="h-22 no-print" />}

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-24 border-t border-[#dad0bc] bg-[#efe9da] px-5 py-14 no-print">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 sm:flex-row">
          <div className="flex flex-wrap items-center gap-4">
            <OrganizerLogos size="sm" variant="black" />
            <div className="text-left">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#7e6d50]">
                Organiza
              </p>
              <p className="mt-0.5 font-editorial text-base text-[#16231b]">
                CIMMA · Red de Proveedores del Maule
              </p>
            </div>
          </div>

          <div className="text-center sm:text-right">
            <a
              href="https://instagram.com/proveedores_delmaule"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium uppercase tracking-[0.18em] text-[#16231b] underline decoration-[#b8995b] underline-offset-6 transition hover:text-[#35523d]"
            >
              Instagram · @proveedores_delmaule
            </a>
            <p className="mt-2 text-[11px] text-[#6d7569]">
              Tardes de Novios · Región del Maule, Chile
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
