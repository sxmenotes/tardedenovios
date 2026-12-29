import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  BarChart3,
  CalendarRange,
  ExternalLink,
  LogOut,
  QrCode,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { api } from '@/lib/api';
import { isUnlimitedCapacity } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { OrganizerLogos } from '@/components/BrandLogo';
import { AdminAuthView } from '@/features/admin/AdminAuthView';
import { EventsSection } from '@/features/admin/EventsSection';
import { RegistrationsSection } from '@/features/admin/RegistrationsSection';
import { ReceptionSection } from '@/features/admin/ReceptionSection';
import { AnalyticsSection } from '@/features/admin/AnalyticsSection';
import { AuditSection, TeamSection } from '@/features/admin/TeamAuditSection';
import { cn } from '@/lib/cn';

type AdminTab = 'events' | 'registrations' | 'reception' | 'analytics' | 'team' | 'audit';

export function AdminDashboard() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<AdminTab>('events');
  const [selectedEventId, setSelectedEventId] = useState<string>('');

  const {
    data: session,
    isLoading: authLoading,
    refetch: refetchSession,
  } = useQuery({
    queryKey: ['admin-session'],
    queryFn: () => api.getCurrentProfile(),
  });

  // Listen to Supabase auth changes
  useEffect(() => {
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void refetchSession();
    });
    return () => subscription.unsubscribe();
  }, [refetchSession]);

  const profile = session?.profile?.active ? session.profile : null;
  const isAdmin = profile?.role === 'admin';
  const canManage = profile?.role === 'admin' || profile?.role === 'coordinator';

  const { data: events = [] } = useQuery({
    queryKey: ['admin-events'],
    queryFn: () => api.listAdminEvents(),
    enabled: Boolean(profile),
  });

  // Default selected event to first non-archived
  useEffect(() => {
    if (!events.length) return;
    if (!selectedEventId || !events.some((e) => e.id === selectedEventId)) {
      const preferred = events.find((e) => e.status !== 'archived') || events[0];
      setSelectedEventId(preferred.id);
    }
  }, [events, selectedEventId]);

  const { data: registrations = [], isLoading: regLoading } = useQuery({
    queryKey: ['admin-registrations', selectedEventId],
    queryFn: () => api.listRegistrations(selectedEventId),
    enabled: Boolean(profile && canManage && selectedEventId),
  });

  // Live Realtime updates for intranet
  useEffect(() => {
    const client = supabase;
    if (!client || !profile) return;
    const channel = client
      .channel('intranet-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['admin-events'] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registrations' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['admin-registrations'] });
        void queryClient.invalidateQueries({ queryKey: ['admin-events'] });
      })
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [profile, queryClient]);

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f8f3] text-sm text-[#657264]">
        Cargando intranet…
      </div>
    );
  }

  if (!profile) {
    return (
      <AdminAuthView
        signedInWithoutProfile={
          session?.userId ? { email: session.email } : null
        }
        onAuthenticated={() => void refetchSession()}
      />
    );
  }

  const activeEvent = events.find((e) => e.id === selectedEventId);

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: typeof CalendarRange;
    visible: boolean;
  }> = [
    { id: 'events', label: 'Eventos', icon: CalendarRange, visible: true },
    { id: 'registrations', label: 'Inscripciones', icon: Users, visible: canManage },
    { id: 'reception', label: 'Recepción QR', icon: QrCode, visible: true },
    { id: 'analytics', label: 'Analítica', icon: BarChart3, visible: canManage },
    { id: 'team', label: 'Equipo', icon: ShieldCheck, visible: isAdmin },
    { id: 'audit', label: 'Actividad', icon: Activity, visible: isAdmin },
  ];

  const handleSignOut = async () => {
    await api.signOut();
    queryClient.clear();
    await refetchSession();
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f5f7f2]">
      {api.isDemoMode && (
        <div className="bg-amber-950 px-4 py-1.5 text-center text-xs text-amber-100">
          <strong>Intranet en modo demostración local:</strong> los eventos que crees aquí aparecerán
          inmediatamente en el portal público (<code>/</code>) en este navegador.
        </div>
      )}

      {/* Topbar */}
      <header className="sticky top-0 z-30 border-b border-[#dfe5d9] bg-white px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <OrganizerLogos size="sm" variant="black" />
            <div>
              <p className="font-editorial text-lg font-semibold leading-none text-[#263b2e]">
                Tardes de Novios
              </p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6c7264]">
                Intranet de administración
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#d6ddd0] px-3.5 py-1.5 text-xs font-medium text-[#263b2e] hover:bg-[#edf1e8]"
            >
              Portal público
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-[#263b2e]">
                {profile.fullName || profile.email}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-[#657264]">{profile.role}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#d6ddd0] px-3 py-1.5 text-xs font-medium text-[#5c685c] hover:bg-stone-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
          </div>
        </div>
      </header>

      {/* Workspace */}
      <div className="flex flex-1 flex-col md:flex-row">
        {/* Sidebar */}
        <aside className="border-b border-[#dfe5d9] bg-[#eef2e9] p-3 md:w-60 md:shrink-0 md:border-r md:border-b-0 md:p-4">
          <nav className="flex gap-1.5 overflow-x-auto md:flex-col">
            {navItems
              .filter((item) => item.visible)
              .map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition',
                      isActive
                        ? 'bg-[#263b2e] text-white shadow-xs'
                        : 'text-[#4d5d4f] hover:bg-[#dfe7d7]',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
          </nav>
        </aside>

        {/* Main Panel */}
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl space-y-6">
            {/* Global Event Selector Bar */}
            {activeTab !== 'events' && activeTab !== 'team' && activeTab !== 'audit' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dfe5d9] bg-white px-4 py-3">
                <label className="flex flex-wrap items-center gap-2.5 text-xs font-semibold uppercase tracking-wider text-[#5d695b]">
                  Evento activo:
                  <select
                    value={selectedEventId}
                    onChange={(e) => setSelectedEventId(e.target.value)}
                    className="rounded-xl border border-[#cfd8ca] bg-[#f8faf6] px-3.5 py-2 text-sm font-medium normal-case tracking-normal text-[#263b2e] outline-none focus:border-[#36563e]"
                  >
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.name} (
                        {isUnlimitedCapacity(ev.capacity)
                          ? `${ev.reservedPeople} · Sin límite`
                          : `${ev.reservedPeople}/${ev.capacity}`}
                        )
                      </option>
                    ))}
                  </select>
                </label>
                <span className="inline-flex items-center gap-1.5 text-xs text-emerald-800">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Sincronizado en vivo
                </span>
              </div>
            )}

            {activeTab === 'events' && (
              <EventsSection
                events={events}
                isAdmin={isAdmin}
                onOpenEvent={(id) => {
                  setSelectedEventId(id);
                  setActiveTab(canManage ? 'registrations' : 'reception');
                }}
              />
            )}

            {activeTab === 'registrations' && canManage && (
              <RegistrationsSection
                event={activeEvent}
                registrations={registrations}
                isLoading={regLoading}
              />
            )}

            {activeTab === 'reception' && <ReceptionSection event={activeEvent} />}

            {activeTab === 'analytics' && canManage && (
              <AnalyticsSection event={activeEvent} registrations={registrations} />
            )}

            {activeTab === 'team' && isAdmin && <TeamSection events={events} />}

            {activeTab === 'audit' && isAdmin && <AuditSection />}
          </div>
        </main>
      </div>
    </div>
  );
}
