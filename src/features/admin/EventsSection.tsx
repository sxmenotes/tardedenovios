import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Calendar,
  Copy,
  Edit3,
  ExternalLink,
  ImagePlus,
  MapPin,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import type { AdminEvent } from '@/types/domain';
import { api } from '@/lib/api';
import {
  formatChileDateTime,
  getComputedEventState,
  isUnlimitedCapacity,
  toChileDateTimeLocal,
  UNLIMITED_CAPACITY,
} from '@/lib/dates';
import { eventFormSchema, type EventFormValues } from '@/lib/validators';
import { EventStatusBadge } from '@/components/StatusBadge';

interface EventsSectionProps {
  events: AdminEvent[];
  isAdmin: boolean;
  onOpenEvent: (eventId: string) => void;
}

function defaultFormValues(): EventFormValues {
  const now = new Date();
  const in30 = new Date(now.getTime() + 30 * 86400_000);
  in30.setHours(16, 0, 0, 0);
  const in30End = new Date(in30.getTime() + 4 * 3600_000);
  const closes = new Date(in30.getTime() - 2 * 3600_000);

  return {
    name: '',
    city: 'Talca',
    location: '',
    mapsUrl: '',
    description: '',
    coverImageUrl: '',
    startsLocal: toChileDateTimeLocal(in30.toISOString()),
    endsLocal: toChileDateTimeLocal(in30End.toISOString()),
    opensLocal: toChileDateTimeLocal(now.toISOString()),
    closesLocal: toChileDateTimeLocal(closes.toISOString()),
    capacity: 100,
    status: 'open',
  };
}

export function EventsSection({ events, isAdmin, onOpenEvent }: EventsSectionProps) {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [togglingStatusId, setTogglingStatusId] = useState<string | null>(null);
  const [unlimitedCapacity, setUnlimitedCapacity] = useState(false);
  const [lastFiniteCapacity, setLastFiniteCapacity] = useState(100);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: defaultFormValues(),
  });

  const coverPreview = watch('coverImageUrl');

  const openCreate = () => {
    setEditingId(undefined);
    setUnlimitedCapacity(false);
    setLastFiniteCapacity(100);
    reset(defaultFormValues());
    setModalOpen(true);
  };

  const openEdit = (ev: AdminEvent) => {
    const isUnlim = isUnlimitedCapacity(ev.capacity);
    setEditingId(ev.id);
    setUnlimitedCapacity(isUnlim);
    setLastFiniteCapacity(isUnlim ? 100 : ev.capacity);
    reset({
      name: ev.name,
      city: ev.city,
      location: ev.location,
      mapsUrl: ev.mapsUrl,
      description: ev.description,
      coverImageUrl: ev.coverImageUrl,
      startsLocal: toChileDateTimeLocal(ev.startsAt),
      endsLocal: ev.endsAt ? toChileDateTimeLocal(ev.endsAt) : '',
      opensLocal: toChileDateTimeLocal(ev.opensAt),
      closesLocal: toChileDateTimeLocal(ev.closesAt),
      capacity: ev.capacity,
      status: ev.status,
    });
    setModalOpen(true);
  };

  const openDuplicate = (ev: AdminEvent) => {
    const isUnlim = isUnlimitedCapacity(ev.capacity);
    setEditingId(undefined);
    setUnlimitedCapacity(isUnlim);
    setLastFiniteCapacity(isUnlim ? 100 : ev.capacity);
    reset({
      name: `${ev.name} (Nueva edición)`,
      city: ev.city,
      location: ev.location,
      mapsUrl: ev.mapsUrl,
      description: ev.description,
      coverImageUrl: ev.coverImageUrl,
      startsLocal: toChileDateTimeLocal(ev.startsAt),
      endsLocal: ev.endsAt ? toChileDateTimeLocal(ev.endsAt) : '',
      opensLocal: toChileDateTimeLocal(ev.opensAt),
      closesLocal: toChileDateTimeLocal(ev.closesAt),
      capacity: ev.capacity,
      status: 'draft',
    });
    setModalOpen(true);
  };

  const handleUnlimitedToggle = (checked: boolean) => {
    setUnlimitedCapacity(checked);
    if (checked) {
      const current = Number(watch('capacity'));
      if (Number.isFinite(current) && current >= 1 && current < UNLIMITED_CAPACITY) {
        setLastFiniteCapacity(current);
      }
      setValue('capacity', UNLIMITED_CAPACITY, { shouldValidate: true, shouldDirty: true });
    } else {
      setValue('capacity', lastFiniteCapacity || 100, { shouldValidate: true, shouldDirty: true });
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      toast.error('La imagen debe pesar menos de 4 MB.');
      return;
    }
    setUploadingCover(true);
    try {
      const url = await api.uploadEventCover(file);
      setValue('coverImageUrl', url, { shouldDirty: true });
      toast.success('Portada cargada.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo subir la imagen.');
    } finally {
      setUploadingCover(false);
    }
  };

  const onSubmit = async (values: EventFormValues) => {
    try {
      await api.saveEvent(values, editingId);
      await queryClient.invalidateQueries({ queryKey: ['admin-events'] });
      await queryClient.invalidateQueries({ queryKey: ['public-events'] });
      toast.success(editingId ? 'Evento actualizado.' : 'Evento creado correctamente.');
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el evento.');
    }
  };

  const handleTogglePause = async (ev: AdminEvent, currentlyPaused: boolean) => {
    const nextStatus = currentlyPaused ? 'open' : 'closed';
    setTogglingStatusId(ev.id);
    try {
      await api.setEventStatus(ev.id, nextStatus);
      await queryClient.invalidateQueries({ queryKey: ['admin-events'] });
      await queryClient.invalidateQueries({ queryKey: ['public-events'] });
      toast.success(
        currentlyPaused
          ? 'Inscripciones reanudadas.'
          : 'Inscripciones pausadas temporalmente.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cambiar el estado.');
    } finally {
      setTogglingStatusId(null);
    }
  };

  const handleDelete = async (ev: AdminEvent) => {
    if (!confirm(`¿Eliminar el evento "${ev.name}"? Esta acción no se puede deshacer.`)) return;
    try {
      await api.deleteEvent(ev.id);
      await queryClient.invalidateQueries({ queryKey: ['admin-events'] });
      await queryClient.invalidateQueries({ queryKey: ['public-events'] });
      toast.success('Evento eliminado.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8b7358]">
            Gestión de ediciones
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-medium text-[#263b2e]">
            Tardes de Novios
          </h1>
          <p className="mt-1 text-sm text-[#657264]">
            Crea, publica y controla las fechas que aparecen en el portal público de inscripciones.
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-full bg-[#36563e] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#263b2e]"
          >
            <Plus className="h-4 w-4" />
            Crear nueva Tarde de Novios
          </button>
        )}
      </div>

      {events.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#cfc5b0] bg-white/80 p-12 text-center">
          <p className="font-editorial text-xl text-[#263b2e]">Aún no hay eventos creados</p>
          <p className="mt-1 text-sm text-[#657264]">
            Crea tu primera Tarde de Novios para comenzar a recibir inscripciones.
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreate}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#36563e] px-5 py-2.5 text-sm font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              Crear evento
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {events.map((ev) => {
            const state = getComputedEventState(ev);
            const unlimited = isUnlimitedCapacity(ev.capacity);
            const pct = unlimited ? 100 : Math.min(100, Math.round((ev.reservedPeople / ev.capacity) * 100));

            return (
              <article
                key={ev.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#dfe5d9] bg-white shadow-xs transition hover:shadow-md"
              >
                {ev.coverImageUrl && (
                  <img
                    src={ev.coverImageUrl}
                    alt={ev.name}
                    className="h-36 w-full object-cover"
                  />
                )}
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <EventStatusBadge state={state} />
                    <span className="rounded-md bg-[#f2f5ee] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#4c5c4f]">
                      {ev.abbreviation}
                    </span>
                  </div>

                  <h2 className="mt-3 font-editorial text-2xl font-medium text-[#263b2e]">
                    {ev.name}
                  </h2>

                  <div className="mt-2 space-y-1 text-xs text-[#657264]">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#8b7358]" />
                      {formatChileDateTime(ev.startsAt)}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#8b7358]" />
                      {ev.location}
                      {ev.city ? ` · ${ev.city}` : ''}
                    </p>
                  </div>

                  {/* Capacity progress */}
                  <div className="mt-4 rounded-xl bg-[#f7f9f4] p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#263b2e]">
                        <Users className="h-3.5 w-3.5 text-[#36563e]" />
                        {unlimited
                          ? `${ev.reservedPeople} personas · Sin límite (${ev.registrationCount} parejas)`
                          : `${ev.reservedPeople} / ${ev.capacity} personas (${ev.registrationCount} parejas)`}
                      </span>
                      <span className="font-medium text-emerald-800">
                        {ev.admittedPeople} ingresaron
                      </span>
                    </div>
                    {!unlimited && (
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#e3e9dc]">
                        <div
                          className="h-full rounded-full bg-[#36563e]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenEvent(ev.id)}
                      className="rounded-full bg-[#263b2e] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#36563e]"
                    >
                      Gestionar
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(ev)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#d6ddd0] px-3.5 py-2 text-xs font-medium text-[#263b2e] hover:bg-[#f2f5ee]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => openDuplicate(ev)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#d6ddd0] px-3.5 py-2 text-xs font-medium text-[#263b2e] hover:bg-[#f2f5ee]"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Duplicar
                        </button>
                        {(state === 'open' || state === 'full' || state === 'paused') && (
                          <button
                            type="button"
                            disabled={togglingStatusId === ev.id}
                            onClick={() => void handleTogglePause(ev, state === 'paused')}
                            className={
                              state === 'paused'
                                ? 'inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 disabled:opacity-60'
                                : 'inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950 transition hover:bg-amber-100 disabled:opacity-60'
                            }
                          >
                            {state === 'paused' ? (
                              <>
                                <PlayCircle className="h-3.5 w-3.5" />
                                Reanudar
                              </>
                            ) : (
                              <>
                                <PauseCircle className="h-3.5 w-3.5" />
                                Pausar inscripción
                              </>
                            )}
                          </button>
                        )}
                        {ev.registrationCount === 0 && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(ev)}
                            className="ml-auto inline-flex items-center gap-1 rounded-full p-2 text-xs text-rose-700 hover:bg-rose-50"
                            title="Eliminar evento sin inscripciones"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </>
                    )}
                    {!['draft', 'archived'].includes(ev.status) && (
                      <a
                        href="/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#36563e] hover:underline"
                      >
                        Ver portal
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Event Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#18261d]/60 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#dfe5d9] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4 border-b border-[#ebefe6] pb-4">
              <div>
                <h2 className="font-editorial text-2xl font-medium text-[#263b2e]">
                  {editingId ? 'Editar Tarde de Novios' : 'Nueva Tarde de Novios'}
                </h2>
                <p className="mt-0.5 text-xs text-[#657264]">
                  Horarios en zona horaria de Chile continental (America/Santiago).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full p-2 text-[#657264] hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                    Nombre de la edición *
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Tarde de Novios · Talca Primavera"
                    {...register('name')}
                    className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                  />
                  {errors.name && <p className="mt-1 text-xs text-rose-700">{errors.name.message}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                    Ciudad
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Talca, Curicó, Linares"
                    {...register('city')}
                    className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                      Cupo total (personas) *
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#36563e] select-none">
                      <input
                        type="checkbox"
                        checked={unlimitedCapacity}
                        onChange={(e) => handleUnlimitedToggle(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#36563e]"
                      />
                      Sin límite
                    </label>
                  </div>
                  {unlimitedCapacity ? (
                    <div className="mt-1 flex items-center justify-between rounded-xl border border-[#cfd8ca] bg-[#f4f7f1] px-3.5 py-2.5 text-sm font-medium text-[#36563e]">
                      <span>Sin límite de inscritos</span>
                      <span className="text-[11px] uppercase tracking-wider text-[#657264]">Ilimitado</span>
                    </div>
                  ) : (
                    <input
                      type="number"
                      min={1}
                      max={99999}
                      {...register('capacity')}
                      className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                    />
                  )}
                  {errors.capacity && !unlimitedCapacity && (
                    <p className="mt-1 text-xs text-rose-700">{errors.capacity.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                    Lugar / Dirección *
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Centro de Eventos Olimpo, Av. San Miguel"
                    {...register('location')}
                    className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                  />
                  {errors.location && (
                    <p className="mt-1 text-xs text-rose-700">{errors.location.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                    Enlace de Google Maps (opcional)
                  </label>
                  <input
                    type="url"
                    placeholder="https://maps.google.com/..."
                    {...register('mapsUrl')}
                    className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                  />
                  {errors.mapsUrl && (
                    <p className="mt-1 text-xs text-rose-700">{errors.mapsUrl.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                    Inicio del evento *
                  </label>
                  <input
                    type="datetime-local"
                    {...register('startsLocal')}
                    className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                    Término del evento (opcional)
                  </label>
                  <input
                    type="datetime-local"
                    {...register('endsLocal')}
                    className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                    Apertura de inscripciones *
                  </label>
                  <input
                    type="datetime-local"
                    {...register('opensLocal')}
                    className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                    Cierre de inscripciones *
                  </label>
                  <input
                    type="datetime-local"
                    {...register('closesLocal')}
                    className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                  />
                  {errors.closesLocal && (
                    <p className="mt-1 text-xs text-rose-700">{errors.closesLocal.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                    Estado de publicación *
                  </label>
                  <select
                    {...register('status')}
                    className="mt-1 w-full rounded-xl border border-[#cfd8ca] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                  >
                    <option value="draft">Borrador (oculto del portal público)</option>
                    <option value="scheduled">Programado (muestra cuenta regresiva hasta apertura)</option>
                    <option value="open">Publicado / Abierto (respeta apertura y cierre)</option>
                    <option value="closed">Cerrado (visible como finalizado)</option>
                    <option value="archived">Archivado (oculto, conserva historial y estadísticas)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                    Descripción pública
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Cuenta qué proveedores participarán, degustaciones o detalles especiales..."
                    {...register('description')}
                    className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                  />
                </div>

                {/* Cover image upload */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                    Imagen de portada (opcional)
                  </label>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#cfd8ca] bg-[#f7f9f4] px-4 py-2 text-xs font-semibold text-[#263b2e] hover:bg-[#edf1e8]">
                      <ImagePlus className="h-4 w-4 text-[#36563e]" />
                      {uploadingCover ? 'Subiendo…' : 'Subir foto'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleCoverUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="text"
                      placeholder="O pega la URL de una imagen"
                      {...register('coverImageUrl')}
                      className="min-w-[200px] flex-1 rounded-xl border border-[#cfd8ca] px-3.5 py-2 text-xs outline-none focus:border-[#36563e]"
                    />
                  </div>
                  {coverPreview && (
                    <div className="relative mt-2.5 overflow-hidden rounded-xl border border-[#dfe5d9]">
                      <img src={coverPreview} alt="Vista previa" className="h-32 w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setValue('coverImageUrl', '')}
                        className="absolute top-2 right-2 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-[#ebefe6] pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-full border border-[#d6ddd0] px-5 py-2.5 text-sm font-medium text-[#5c685c] hover:bg-stone-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-full bg-[#36563e] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#263b2e] disabled:opacity-60"
                >
                  {isSubmitting ? 'Guardando…' : editingId ? 'Guardar cambios' : 'Crear evento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
