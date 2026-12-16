import { useMemo, useState } from 'react';
import { Download, Edit3, Search, Trash2, X, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import type { AdminEvent, CheckInState, RegistrationRecord } from '@/types/domain';
import { formatChileDateTime, getRegistrationCheckInState } from '@/lib/dates';
import { exportRegistrationsCsv } from '@/lib/csv';
import { CheckInStatusBadge } from '@/components/StatusBadge';
import { api } from '@/lib/api';

interface RegistrationsSectionProps {
  event: AdminEvent | undefined;
  registrations: RegistrationRecord[];
  isLoading: boolean;
}

export function RegistrationsSection({
  event,
  registrations,
  isLoading,
}: RegistrationsSectionProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | CheckInState>('all');
  const [editing, setEditing] = useState<RegistrationRecord | null>(null);
  const [editNames, setEditNames] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editComments, setEditComments] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('es-CL');
    return registrations.filter((reg) => {
      const state = getRegistrationCheckInState(reg);
      if (filter !== 'all' && state !== filter) return false;
      if (!q) return true;
      return `${reg.names} ${reg.email} ${reg.phone} ${reg.ticketCode} ${reg.city}`
        .toLocaleLowerCase('es-CL')
        .includes(q);
    });
  }, [registrations, search, filter]);

  const openModal = (reg: RegistrationRecord) => {
    setEditing(reg);
    setEditNames(reg.names);
    setEditPhone(reg.phone);
    setEditComments(reg.comments);
  };

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-registrations', event?.id] }),
      queryClient.invalidateQueries({ queryKey: ['admin-events'] }),
      queryClient.invalidateQueries({ queryKey: ['public-events'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-audit'] }),
    ]);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await api.updateRegistration(editing.id, {
        names: editNames,
        phone: editPhone,
        comments: editComments,
      });
      await refreshAll();
      toast.success('Datos actualizados.');
      setEditing(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo actualizar.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async (reg: RegistrationRecord) => {
    if (!confirm(`¿Cancelar la inscripción de "${reg.names}"? Se liberarán ${reg.partySize} cupos.`)) {
      return;
    }
    setSaving(true);
    try {
      await api.cancelRegistration(reg.id);
      await refreshAll();
      toast.success('Inscripción cancelada y cupos liberados.');
      setEditing(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cancelar.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (reg: RegistrationRecord) => {
    if (
      !confirm(
        `¿Eliminar definitivamente la ficha de "${reg.names}" (${reg.ticketCode})?\n\nSe borrará por completo de la base de datos y se liberarán sus cupos. Esta acción no se puede deshacer.`,
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      await api.deleteRegistration(reg.id);
      await refreshAll();
      toast.success('Ficha de inscripción eliminada definitivamente.');
      if (editing?.id === reg.id) setEditing(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar la ficha.');
    } finally {
      setSaving(false);
    }
  };

  if (!event) {
    return (
      <div className="rounded-2xl border border-[#dfe5d9] bg-white p-10 text-center text-sm text-[#657264]">
        Selecciona una Tarde de Novios en el selector superior para ver sus inscripciones.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8b7358]">
            {event.name}
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-medium text-[#263b2e]">
            Inscripciones
          </h1>
          <p className="mt-1 text-sm text-[#657264]">
            Mostrando <strong>{filtered.length}</strong> de {registrations.length} registros.
          </p>
        </div>

        <button
          type="button"
          disabled={filtered.length === 0}
          onClick={() => exportRegistrationsCsv(event, filtered)}
          className="inline-flex items-center gap-2 rounded-full border border-[#cfd8ca] bg-white px-4 py-2.5 text-xs font-semibold text-[#263b2e] transition hover:bg-[#edf1e8] disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar vista a CSV ({filtered.length})
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7a8478]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombres, correo, comuna o código QR..."
            className="w-full rounded-xl border border-[#cfd8ca] bg-white py-2.5 pr-4 pl-10 text-sm outline-none focus:border-[#36563e]"
          />
        </div>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as 'all' | CheckInState)}
          className="rounded-xl border border-[#cfd8ca] bg-white px-4 py-2.5 text-sm outline-none focus:border-[#36563e]"
        >
          <option value="all">Todos los estados</option>
          <option value="pending">Sin ingreso</option>
          <option value="partial">Ingreso parcial</option>
          <option value="complete">Ingreso completo</option>
          <option value="cancelled">Canceladas</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-[#dfe5d9] bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#e5ebe0] bg-[#f4f7f1] text-[11px] font-semibold uppercase tracking-wider text-[#627063]">
                <th className="px-4 py-3.5">Pareja / Contacto</th>
                <th className="px-4 py-3.5">Ticket</th>
                <th className="px-4 py-3.5">Comuna / Boda</th>
                <th className="px-4 py-3.5">Asistencia</th>
                <th className="px-4 py-3.5">Estado</th>
                <th className="px-4 py-3.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef2ea]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#657264]">
                    Cargando inscripciones…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#657264]">
                    No hay inscripciones que coincidan con el filtro actual.
                  </td>
                </tr>
              ) : (
                filtered.map((reg) => (
                  <tr key={reg.id} className="transition hover:bg-[#fafcf8]">
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#263b2e]">{reg.names}</p>
                      <p className="text-xs text-[#657264]">{reg.email}</p>
                      <p className="text-xs text-[#7a8478]">{reg.phone}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <code className="rounded bg-[#f2f5ee] px-2 py-1 font-mono text-xs font-semibold text-[#263b2e]">
                        {reg.ticketCode}
                      </code>
                      <p className="mt-1 text-[11px] text-[#7a8478]">#{reg.registrationNumber}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-medium text-[#263b2e]">{reg.city}</p>
                      <p className="text-xs text-[#7a8478]">
                        {reg.weddingDate ? `Boda: ${reg.weddingDate}` : 'Fecha por definir'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span className="font-semibold text-[#263b2e]">
                        {reg.admitted} / {reg.partySize}
                      </span>{' '}
                      <span className="text-[#7a8478]">personas</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <CheckInStatusBadge state={getRegistrationCheckInState(reg)} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openModal(reg)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#d6ddd0] px-3 py-1.5 text-xs font-medium text-[#263b2e] hover:bg-[#edf1e8]"
                        >
                          <Edit3 className="h-3 w-3" />
                          Ficha
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDelete(reg)}
                          title="Eliminar ficha definitivamente"
                          className="inline-flex items-center justify-center rounded-full border border-rose-200 p-1.5 text-rose-700 transition hover:bg-rose-50 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Registration Detail / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#18261d]/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-[#dfe5d9] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#ebefe6] pb-4">
              <div>
                <h2 className="font-editorial text-2xl font-medium text-[#263b2e]">
                  Ficha de inscripción
                </h2>
                <p className="mt-0.5 font-mono text-xs text-[#657264]">
                  {editing.ticketCode} · {editing.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-full p-2 text-[#657264] hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[#f7f9f4] p-3.5 text-xs">
              <div>
                <span className="text-[#758074]">Origen:</span>{' '}
                <strong className="text-[#263b2e]">{editing.source}</strong>
              </div>
              <div>
                <span className="text-[#758074]">Marketing:</span>{' '}
                <strong className="text-[#263b2e]">
                  {editing.marketingAccepted ? 'Autorizado' : 'No'}
                </strong>
              </div>
              <div className="col-span-2">
                <span className="text-[#758074]">Registrado el:</span>{' '}
                <strong className="text-[#263b2e]">{formatChileDateTime(editing.createdAt)}</strong>
              </div>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                  Nombres
                </label>
                <input
                  type="text"
                  required
                  value={editNames}
                  onChange={(e) => setEditNames(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                  Teléfono / WhatsApp
                </label>
                <input
                  type="text"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
                  Comentarios
                </label>
                <textarea
                  rows={3}
                  value={editComments}
                  onChange={(e) => setEditComments(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ebefe6] pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving || editing.status === 'cancelled' || editing.admitted > 0}
                    onClick={() => void handleCancel(editing)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50/60 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-40"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cancelar
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDelete(editing)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar ficha
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-full bg-[#36563e] px-5 py-2 text-xs font-semibold text-white hover:bg-[#263b2e] disabled:opacity-60"
                >
                  {saving ? 'Guardando…' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
