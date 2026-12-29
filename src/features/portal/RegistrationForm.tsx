import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Calendar, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import type { PublicEvent } from '@/types/domain';
import {
  MAULE_CITIES,
  REGISTRATION_SOURCES,
  registrationFormSchema,
  type RegistrationFormValues,
} from '@/lib/validators';
import { formatChileDateTime } from '@/lib/dates';
import { api } from '@/lib/api';

interface RegistrationFormProps {
  event: PublicEvent;
  onBack: () => void;
}

export function RegistrationForm({ event, onBack }: RegistrationFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegistrationFormValues>({
    resolver: zodResolver(registrationFormSchema),
    defaultValues: {
      names: '',
      email: '',
      phone: '',
      partySize: 2,
      weddingDate: '',
      city: '',
      source: '',
      comments: '',
      privacyAccepted: false,
      marketingAccepted: false,
    },
  });

  const partySize = watch('partySize');

  const onSubmit = async (values: RegistrationFormValues) => {
    setServerError(null);
    try {
      const bundle = await api.registerForEvent(event.id, values, event);
      await queryClient.invalidateQueries({ queryKey: ['public-events'] });
      toast.success('¡Inscripción confirmada!');
      const token = bundle.tickets[0]?.accessToken || bundle.bookingGroupId;
      navigate(`/entrada/${token}`, {
        state: { bundle, justCreated: true },
      });
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No pudimos completar tu inscripción.';
      setServerError(message);
      toast.error(message);
    }
  };

  const inputClass =
    'mt-2 w-full border border-[#cfc3ab] bg-[#fffdf9] px-4 py-3 text-sm text-[#16231b] outline-none transition-colors focus:border-[#16231b]';

  return (
    <section className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#4c584c] transition hover:text-[#16231b]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Volver a las fechas
      </button>

      <div className="stationery-frame mt-6 shadow-[0_24px_65px_-28px_rgba(22,35,27,0.2)]">
        {/* Header of the single-event invitation form */}
        <div className="border-b border-[#e4dac5] bg-[#f4eee0]/65 px-7 py-8 sm:px-10">
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#8b6f47]">
            Registro de invitados
          </p>
          <h1 className="mt-2 font-editorial text-3xl font-normal text-[#16231b] sm:text-4xl">
            Completen su inscripción
          </h1>

          <div className="mt-6 border border-[#dcd0b8] bg-[#fffdf9] px-5 py-4">
            <p className="font-editorial text-xl text-[#16231b]">{event.name}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#646f63]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#8b6f47]" />
                {formatChileDateTime(event.startsAt)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#8b6f47]" />
                {event.location}
                {event.city ? ` · ${event.city}` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Form body */}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 px-7 py-8 sm:px-10" noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#49554a]">
                Nombres de ambos novios *
              </label>
              <input
                type="text"
                autoComplete="name"
                placeholder="Ej. María José y Cristóbal"
                {...register('names')}
                className={inputClass}
              />
              {errors.names && (
                <p className="mt-1 text-xs text-rose-800">{errors.names.message}</p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#49554a]">
                Correo electrónico *
              </label>
              <input
                type="email"
                autoComplete="email"
                placeholder="novios@correo.cl"
                {...register('email')}
                className={inputClass}
              />
              {errors.email && (
                <p className="mt-1 text-xs text-rose-800">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#49554a]">
                Teléfono / WhatsApp *
              </label>
              <input
                type="tel"
                autoComplete="tel"
                placeholder="+56 9 1234 5678"
                {...register('phone')}
                className={inputClass}
              />
              {errors.phone && (
                <p className="mt-1 text-xs text-rose-800">{errors.phone.message}</p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#49554a]">
                Asistentes *
              </label>
              <select {...register('partySize')} className={inputClass}>
                <option value={2}>Los dos · 2 personas</option>
                <option value={1}>Solo uno · 1 persona</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#49554a]">
                Fecha estimada de matrimonio{' '}
                <span className="font-normal normal-case tracking-normal text-[#7a8275]">
                  (opcional)
                </span>
              </label>
              <input type="date" {...register('weddingDate')} className={inputClass} />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#49554a]">
                Comuna de residencia *
              </label>
              <input
                type="text"
                list="maule-cities-list"
                placeholder="Ej. Talca, Curicó, Linares..."
                {...register('city')}
                className={inputClass}
              />
              <datalist id="maule-cities-list">
                {MAULE_CITIES.map((city) => (
                  <option key={city} value={city} />
                ))}
              </datalist>
              {errors.city && (
                <p className="mt-1 text-xs text-rose-800">{errors.city.message}</p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#49554a]">
                ¿Cómo supieron del evento? *
              </label>
              <select {...register('source')} className={inputClass}>
                <option value="">Seleccionar…</option>
                {REGISTRATION_SOURCES.map((source) => (
                  <option key={source} value={source}>
                    {source}
                  </option>
                ))}
              </select>
              {errors.source && (
                <p className="mt-1 text-xs text-rose-800">{errors.source.message}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#49554a]">
                Comentarios o servicios que buscan{' '}
                <span className="font-normal normal-case tracking-normal text-[#7a8275]">
                  (opcional)
                </span>
              </label>
              <textarea
                rows={3}
                placeholder="Ej. Fotografía, centro de eventos, banquetería..."
                {...register('comments')}
                className={inputClass}
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-[#e4dac5] pt-5">
            <label className="flex cursor-pointer items-start gap-3 text-sm text-[#16231b]">
              <input
                type="checkbox"
                {...register('privacyAccepted')}
                className="mt-1 h-4 w-4 accent-[#16231b]"
              />
              <span>
                Aceptamos el uso de nuestros datos para gestionar esta inscripción y emitir nuestro
                pase de acceso. *
              </span>
            </label>
            {errors.privacyAccepted && (
              <p className="pl-7 text-xs text-rose-800">{errors.privacyAccepted.message}</p>
            )}

            <label className="flex cursor-pointer items-start gap-3 text-sm text-[#576357]">
              <input
                type="checkbox"
                {...register('marketingAccepted')}
                className="mt-1 h-4 w-4 accent-[#16231b]"
              />
              <span>
                Deseamos recibir novedades y propuestas de los proveedores de la Red.
              </span>
            </label>
          </div>

          {serverError && (
            <div
              role="alert"
              className="border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-950"
            >
              {serverError}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="flex w-full items-center justify-center gap-3 bg-[#16231b] px-6 py-4 text-xs font-semibold uppercase tracking-[0.2em] text-[#fbf8f1] transition-colors hover:bg-[#35523d] disabled:cursor-wait disabled:opacity-60"
          >
            {isSubmitting ? (
              <span>Confirmando reserva…</span>
            ) : (
              <>
                <span>
                  Confirmar entrada · {partySize}{' '}
                  {Number(partySize) === 1 ? 'persona' : 'personas'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </section>
  );
}
