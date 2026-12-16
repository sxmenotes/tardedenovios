import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { TicketBundle } from '@/types/domain';
import { TicketCard } from '@/components/TicketCard';

interface LocationState {
  bundle?: TicketBundle;
  justCreated?: boolean;
}

export function TicketBundlePage() {
  const { token = '' } = useParams();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? null;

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

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Enlace privado copiado.');
    } catch {
      toast.error('No pudimos copiar el enlace.');
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-20 text-center">
        <p className="text-sm text-[#646f63]">Cargando invitación…</p>
      </div>
    );
  }

  const ticket = bundle?.tickets[0];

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
    <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
      <div className="stationery-frame mb-8 px-7 py-7 sm:px-9 no-print">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#8b6f47]">
              {state?.justCreated ? 'Reserva confirmada' : 'Invitación activa'}
            </p>
            <h1 className="mt-1.5 font-editorial text-3xl font-normal text-[#16231b]">
              Su pase de acceso
            </h1>
            <p className="mt-1.5 text-sm text-[#5c675b]">
              Descarguen su pase en PDF o conserven este enlace privado para el día del encuentro.
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 border border-[#c7b99e] bg-white px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#16231b] transition hover:border-[#16231b]"
          >
            <Copy className="h-3.5 w-3.5" />
            Copiar enlace
          </button>
        </div>
      </div>

      <TicketCard ticket={ticket} />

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
