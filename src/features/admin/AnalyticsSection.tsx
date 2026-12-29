import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, HeartHandshake, MailCheck, Users } from 'lucide-react';
import type { AdminEvent, RegistrationRecord } from '@/types/domain';
import { isUnlimitedCapacity } from '@/lib/dates';

interface AnalyticsSectionProps {
  event: AdminEvent | undefined;
  registrations: RegistrationRecord[];
}

export function AnalyticsSection({ event, registrations }: AnalyticsSectionProps) {
  const stats = useMemo(() => {
    const active = registrations.filter((r) => r.status !== 'cancelled');
    const totalPeople = active.reduce((sum, r) => sum + r.partySize, 0);
    const totalAdmitted = active.reduce((sum, r) => sum + r.admitted, 0);
    const marketingOptIn = active.filter((r) => r.marketingAccepted).length;

    const countBy = (getter: (r: RegistrationRecord) => string, sortChrono = false) => {
      const map = new Map<string, number>();
      for (const r of active) {
        const key = getter(r);
        map.set(key, (map.get(key) ?? 0) + 1);
      }
      return [...map.entries()]
        .map(([name, total]) => ({ name, total }))
        .sort((a, b) => (sortChrono ? a.name.localeCompare(b.name) : b.total - a.total))
        .slice(0, 10);
    };

    return {
      activeCouples: active.length,
      totalPeople,
      totalAdmitted,
      marketingOptIn,
      bySource: countBy((r) => r.source || 'Sin dato'),
      byCity: countBy((r) => r.city || 'Sin dato'),
      byWeddingMonth: countBy((r) => (r.weddingDate ? r.weddingDate.slice(0, 7) : 'Sin definir'), true),
    };
  }, [registrations]);

  if (!event) {
    return (
      <div className="rounded-2xl border border-[#dfe5d9] bg-white p-10 text-center text-sm text-[#657264]">
        Selecciona una Tarde de Novios para ver su resumen y métricas.
      </div>
    );
  }

  const unlimited = isUnlimitedCapacity(event.capacity);
  const occupancy = unlimited ? 0 : Math.round((stats.totalPeople / event.capacity) * 100);
  const attendance =
    stats.totalPeople > 0 ? Math.round((stats.totalAdmitted / stats.totalPeople) * 100) : 0;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8b7358]">
          {event.name}
        </p>
        <h1 className="mt-1 font-editorial text-3xl font-medium text-[#263b2e]">
          Resumen y analítica
        </h1>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#dfe5d9] bg-white p-5">
          <div className="flex items-center justify-between text-[#657264]">
            <span className="text-xs font-semibold uppercase tracking-wider">Parejas inscritas</span>
            <HeartHandshake className="h-4 w-4 text-[#8b7358]" />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#263b2e]">{stats.activeCouples}</p>
          <p className="mt-1 text-xs text-[#758074]">Inscripciones activas</p>
        </div>

        <div className="rounded-2xl border border-[#dfe5d9] bg-white p-5">
          <div className="flex items-center justify-between text-[#657264]">
            <span className="text-xs font-semibold uppercase tracking-wider">Cupos reservados</span>
            <Users className="h-4 w-4 text-[#36563e]" />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#263b2e]">
            {stats.totalPeople}{' '}
            <span className="text-base font-normal text-[#758074]">
              {unlimited ? '· Sin límite' : `/ ${event.capacity}`}
            </span>
          </p>
          <p className="mt-1 text-xs text-[#758074]">
            {unlimited ? 'Cupos ilimitados' : `${occupancy}% de capacidad ocupada`}
          </p>
        </div>

        <div className="rounded-2xl border border-[#dfe5d9] bg-white p-5">
          <div className="flex items-center justify-between text-[#657264]">
            <span className="text-xs font-semibold uppercase tracking-wider">Ingresaron</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#263b2e]">{stats.totalAdmitted}</p>
          <p className="mt-1 text-xs text-[#758074]">{attendance}% de asistencia real</p>
        </div>

        <div className="rounded-2xl border border-[#dfe5d9] bg-white p-5">
          <div className="flex items-center justify-between text-[#657264]">
            <span className="text-xs font-semibold uppercase tracking-wider">Autorizan contacto</span>
            <MailCheck className="h-4 w-4 text-[#b69b61]" />
          </div>
          <p className="mt-3 text-3xl font-bold text-[#263b2e]">{stats.marketingOptIn}</p>
          <p className="mt-1 text-xs text-[#758074]">Parejas con permiso comercial</p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Cómo nos conocieron" data={stats.bySource} color="#36563e" />
        <ChartCard title="Comunas de residencia" data={stats.byCity} color="#8b7358" />
        <div className="lg:col-span-2">
          <ChartCard
            title="Meses estimados de matrimonio"
            data={stats.byWeddingMonth}
            color="#263b2e"
          />
        </div>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  data,
  color,
}: {
  title: string;
  data: Array<{ name: string; total: number }>;
  color: string;
}) {
  return (
    <div className="rounded-2xl border border-[#dfe5d9] bg-white p-6">
      <h2 className="font-editorial text-xl font-medium text-[#263b2e]">{title}</h2>
      {data.length === 0 ? (
        <p className="py-12 text-center text-sm text-[#758074]">Sin datos todavía.</p>
      ) : (
        <div className="mt-4 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e9eee3" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#5d695b' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5d695b' }} />
              <Tooltip
                contentStyle={{
                  borderRadius: 12,
                  borderColor: '#dfe5d9',
                  fontSize: 12,
                }}
              />
              <Bar dataKey="total" name="Parejas" fill={color} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
