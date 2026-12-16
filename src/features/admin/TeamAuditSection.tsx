import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Shield, UserCog } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatChileDateTime } from '@/lib/dates';
import type { AdminEvent, StaffRole } from '@/types/domain';

export function TeamSection({ events }: { events: AdminEvent[] }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<StaffRole>('reception');
  const [active, setActive] = useState(true);
  const [selectedEvents, setSelectedEvents] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const { data: team = [] } = useQuery({
    queryKey: ['admin-team'],
    queryFn: () => api.listTeam(),
  });

  const toggleEvent = (id: string) => {
    setSelectedEvents((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.upsertTeamMember({
        email,
        fullName,
        role,
        active,
        eventIds: role === 'admin' ? [] : selectedEvents,
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-team'] });
      toast.success('Permisos guardados correctamente.');
      setEmail('');
      setFullName('');
      setSelectedEvents([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el miembro.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8b7358]">
          Control de roles
        </p>
        <h1 className="mt-1 font-editorial text-3xl font-medium text-[#263b2e]">
          Equipo y permisos
        </h1>
        <p className="mt-1 text-sm text-[#657264]">
          Asigna roles de Administrador, Coordinación o Recepción por evento.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-[#dfe5d9] bg-white p-6 shadow-xs"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
              Correo del colaborador *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="persona@correo.cl"
              className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
              Nombre
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nombre y apellido"
              className="mt-1 w-full rounded-xl border border-[#cfd8ca] px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
              Rol
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              className="mt-1 w-full rounded-xl border border-[#cfd8ca] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#36563e]"
            >
              <option value="reception">Recepción (solo escáner QR)</option>
              <option value="coordinator">Coordinación (inscritos y reportes)</option>
              <option value="admin">Administrador (acceso total)</option>
            </select>
          </div>
        </div>

        {role !== 'admin' && events.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4b5b4e]">
              Eventos asignados
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {events.map((ev) => {
                const checked = selectedEvents.includes(ev.id);
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => toggleEvent(ev.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                      checked
                        ? 'border-[#36563e] bg-[#36563e] text-white'
                        : 'border-[#cfd8ca] bg-white text-[#263b2e] hover:bg-[#f2f5ee]'
                    }`}
                  >
                    {ev.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <label className="flex items-center gap-2 text-sm text-[#263b2e]">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="h-4 w-4 rounded"
            />
            Acceso activo
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-[#36563e] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#263b2e] disabled:opacity-60"
          >
            <UserCog className="h-4 w-4" />
            {saving ? 'Guardando…' : 'Guardar permisos'}
          </button>
        </div>
      </form>

      <div className="space-y-2.5">
        {team.map((member) => (
          <div
            key={member.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dfe5d9] bg-white px-5 py-4"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#edf1e8] text-[#36563e]">
                <Shield className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-[#263b2e]">
                  {member.fullName || member.email}
                </p>
                <p className="text-xs text-[#657264]">
                  {member.email} · <strong className="uppercase">{member.role}</strong> ·{' '}
                  {member.active ? 'Activo' : 'Inactivo'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setEmail(member.email);
                setFullName(member.fullName);
                setRole(member.role);
                setActive(member.active);
                setSelectedEvents(member.eventIds);
              }}
              className="rounded-full border border-[#d6ddd0] px-3.5 py-1.5 text-xs font-medium text-[#263b2e] hover:bg-[#edf1e8]"
            >
              Editar
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AuditSection() {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['admin-audit'],
    queryFn: () => api.listAuditLogs(),
  });

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8b7358]">
          Trazabilidad
        </p>
        <h1 className="mt-1 font-editorial text-3xl font-medium text-[#263b2e]">
          Actividad reciente
        </h1>
        <p className="mt-1 text-sm text-[#657264]">Últimas 100 acciones registradas.</p>
      </div>

      <div className="divide-y divide-[#eef2ea] overflow-hidden rounded-2xl border border-[#dfe5d9] bg-white">
        {isLoading ? (
          <p className="p-8 text-center text-sm text-[#657264]">Cargando actividad…</p>
        ) : logs.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#657264]">Sin registros de actividad aún.</p>
        ) : (
          logs.map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-xs">
              <div>
                <span className="rounded bg-[#edf1e8] px-2 py-0.5 font-mono font-semibold text-[#263b2e]">
                  {entry.action}
                </span>
                <span className="ml-2 font-medium text-[#4b5b4e]">{entry.actorEmail}</span>
                {Object.keys(entry.details).length > 0 && (
                  <span className="ml-2 text-[#758074]">{JSON.stringify(entry.details)}</span>
                )}
              </div>
              <span className="text-[#758074]">{formatChileDateTime(entry.createdAt)}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
