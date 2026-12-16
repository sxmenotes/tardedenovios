import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { recoveryFormSchema, type RecoveryFormValues } from '@/lib/validators';
import type { TicketPass } from '@/types/domain';
import { TicketCard } from '@/components/TicketCard';

export function RecoverPage() {
  const [tickets, setTickets] = useState<TicketPass[] | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RecoveryFormValues>({
    resolver: zodResolver(recoveryFormSchema),
    defaultValues: { email: '', phoneLast4: '' },
  });

  const onSubmit = async (values: RecoveryFormValues) => {
    setErrorMsg(null);
    try {
      const found = await api.recoverMyTickets(values.email, values.phoneLast4);
      setTickets(found);
      toast.success(
        found.length === 1
          ? 'Encontramos tu entrada activa.'
          : `Encontramos ${found.length} entradas activas.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No encontramos inscripciones activas.';
      setErrorMsg(msg);
      setTickets(null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4c584c] hover:text-[#16231b]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Volver al inicio
      </Link>

      <div className="stationery-frame mx-auto mt-8 max-w-xl px-7 py-10 shadow-[0_20px_60px_-28px_rgba(22,35,27,0.18)] sm:px-11">
        <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#8b6f47]">
          Consulta de reserva
        </p>
        <h1 className="mt-2 font-editorial text-3xl font-normal text-[#16231b]">
          Recuperar mi entrada
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-[#5c675b]">
          Ingresa el correo utilizado en la inscripción y los{' '}
          <strong className="font-semibold text-[#16231b]">últimos 4 dígitos</strong> de tu
          teléfono.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-7 space-y-5" noValidate>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#49554a]">
              Correo de inscripción
            </label>
            <input
              type="email"
              placeholder="novios@correo.cl"
              {...register('email')}
              className="mt-2 w-full border border-[#cfc3ab] bg-[#fffdf9] px-4 py-3 text-sm outline-none transition-colors focus:border-[#16231b]"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-800">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#49554a]">
              Últimos 4 dígitos del teléfono
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              placeholder="Ej. 3340"
              {...register('phoneLast4')}
              className="mt-2 w-full border border-[#cfc3ab] bg-[#fffdf9] px-4 py-3 text-sm tracking-widest outline-none transition-colors focus:border-[#16231b]"
            />
            {errors.phoneLast4 && (
              <p className="mt-1 text-xs text-rose-800">{errors.phoneLast4.message}</p>
            )}
          </div>

          {errorMsg && (
            <div className="border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-950">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-2.5 bg-[#16231b] px-6 py-4 text-xs font-semibold uppercase tracking-[0.2em] text-[#fbf8f1] transition-colors hover:bg-[#35523d] disabled:opacity-60"
          >
            <Search className="h-3.5 w-3.5" />
            {isSubmitting ? 'Buscando…' : 'Buscar entrada'}
          </button>
        </form>
      </div>

      {tickets && tickets.length > 0 && (
        <div className="mt-12 space-y-6">
          <h2 className="font-editorial text-2xl text-[#16231b]">
            {tickets.length === 1 ? 'Entrada encontrada' : `Entradas encontradas (${tickets.length})`}
          </h2>
          {tickets.map((ticket) => (
            <TicketCard key={ticket.id} ticket={ticket} />
          ))}
        </div>
      )}
    </div>
  );
}
