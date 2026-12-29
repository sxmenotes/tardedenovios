import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { demoStore } from '@/lib/demo-store';
import { chileLocalInputToIso } from '@/lib/dates';
import type {
  AdminEvent,
  AuditLogEntry,
  CheckInConfirmation,
  PublicEvent,
  ReceptionLookupResult,
  RegistrationRecord,
  StaffProfile,
  StaffRole,
  TicketBundle,
  TicketPass,
} from '@/types/domain';
import type { EventFormValues, RegistrationFormValues } from '@/lib/validators';

// Row mappers from snake_case PostgreSQL columns to camelCase TypeScript interfaces
function mapPublicEvent(row: Record<string, unknown>): PublicEvent {
  return {
    id: String(row.id),
    slug: String(row.slug ?? ''),
    name: String(row.name),
    city: String(row.city ?? ''),
    location: String(row.location),
    mapsUrl: String(row.maps_url ?? ''),
    description: String(row.description ?? ''),
    coverImageUrl: String(row.cover_image_url ?? ''),
    startsAt: String(row.starts_at),
    endsAt: row.ends_at ? String(row.ends_at) : null,
    opensAt: String(row.opens_at),
    closesAt: String(row.closes_at),
    timezone: String(row.timezone ?? 'America/Santiago'),
    status: row.status as PublicEvent['status'],
    capacity: Number(row.capacity),
    reservedPeople: Number(row.reserved_people ?? 0),
  };
}

function mapAdminEvent(row: Record<string, unknown>): AdminEvent {
  return {
    ...mapPublicEvent(row),
    admittedPeople: Number(row.admitted_people ?? 0),
    registrationCount: Number(row.registration_count ?? 0),
    abbreviation: String(row.abbreviation ?? 'TDN'),
    lastTicketNumber: Number(row.last_ticket_number ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapRegistration(row: Record<string, unknown>): RegistrationRecord {
  return {
    id: String(row.id),
    bookingGroupId: String(row.booking_group_id),
    eventId: String(row.event_id),
    ticketCode: String(row.ticket_code),
    registrationNumber: Number(row.registration_number),
    accessToken: String(row.access_token),
    names: String(row.names),
    email: String(row.email),
    phone: String(row.phone),
    weddingDate: row.wedding_date ? String(row.wedding_date) : null,
    city: String(row.city),
    source: String(row.source),
    comments: String(row.comments ?? ''),
    partySize: Number(row.party_size),
    admitted: Number(row.admitted ?? 0),
    status: row.status as RegistrationRecord['status'],
    privacyAccepted: Boolean(row.privacy_accepted),
    marketingAccepted: Boolean(row.marketing_accepted),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    cancelledAt: row.cancelled_at ? String(row.cancelled_at) : null,
    lastCheckinAt: row.last_checkin_at ? String(row.last_checkin_at) : null,
  };
}

function mapProfile(row: Record<string, unknown>): StaffProfile {
  return {
    id: String(row.id),
    email: String(row.email),
    fullName: String(row.full_name ?? ''),
    role: row.role as StaffRole,
    active: Boolean(row.active),
    eventIds: Array.isArray(row.event_ids) ? row.event_ids.map(String) : [],
    createdAt: row.created_at ? String(row.created_at) : undefined,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

function mapAudit(row: Record<string, unknown>): AuditLogEntry {
  return {
    id: String(row.id),
    actorId: row.actor_id ? String(row.actor_id) : null,
    actorEmail: String(row.actor_email ?? ''),
    action: String(row.action),
    eventId: row.event_id ? String(row.event_id) : null,
    details: (row.details as Record<string, unknown>) ?? {},
    createdAt: String(row.created_at),
  };
}

export const api = {
  isDemoMode: !isSupabaseConfigured,

  // -------------------- PUBLIC PORTAL --------------------

  async listPublicEvents(): Promise<PublicEvent[]> {
    if (!supabase) return demoStore.listPublicEvents();
    try {
      const { data, error } = await supabase
        .from('public_events')
        .select('*')
        .order('starts_at', { ascending: true });
      if (error) throw new Error(error.message);
      const mapped = (data ?? []).map(mapPublicEvent);
      try {
        localStorage.setItem('tdn_v2_public_events_cache', JSON.stringify(mapped));
      } catch {
        // Ignore storage quota errors
      }
      return mapped;
    } catch (err) {
      // Failover cache: keep the portal usable if Supabase is temporarily unreachable
      try {
        const cached = localStorage.getItem('tdn_v2_public_events_cache');
        if (cached) return JSON.parse(cached) as PublicEvent[];
      } catch {
        // Ignore cache parse errors
      }
      throw err;
    }
  },

  async registerForEvent(
    eventId: string,
    values: RegistrationFormValues,
    eventSnapshot?: PublicEvent,
  ): Promise<TicketBundle> {
    if (!eventId) throw new Error('Selecciona una Tarde de Novios.');
    if (!supabase) return demoStore.registerForEvent(eventId, values);

    // Primary path in production (Vercel): /api/register handles Supabase + Google Sheets mirror + emergency failover
    try {
      const apiRes = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId,
          eventSnapshot: eventSnapshot
            ? {
                id: eventSnapshot.id,
                name: eventSnapshot.name,
                city: eventSnapshot.city,
                location: eventSnapshot.location,
                mapsUrl: eventSnapshot.mapsUrl,
                startsAt: eventSnapshot.startsAt,
                endsAt: eventSnapshot.endsAt,
                timezone: eventSnapshot.timezone,
              }
            : undefined,
          values,
        }),
      });

      if (apiRes.status !== 404) {
        const payload = (await apiRes.json().catch(() => ({}))) as {
          bundle?: TicketBundle;
          error?: string;
        };
        if (!apiRes.ok || !payload.bundle) {
          throw new Error(payload.error || 'No se pudo completar la inscripción.');
        }
        return payload.bundle;
      }
    } catch (err) {
      // If /api/register returned a domain/server error, propagate it; if 404 (local `npm run dev`), fall back to direct RPC
      if (err instanceof Error && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }

    const { data, error } = await supabase.rpc('register_for_events', {
      p_event_ids: [eventId],
      p_names: values.names,
      p_email: values.email,
      p_phone: values.phone,
      p_wedding_date: values.weddingDate || null,
      p_city: values.city,
      p_source: values.source,
      p_comments: values.comments || '',
      p_party_size: values.partySize,
      p_privacy_accepted: values.privacyAccepted,
      p_marketing_accepted: values.marketingAccepted,
    });

    if (error) throw new Error(error.message);
    const bundle = data as TicketBundle;

    const firstToken = bundle.tickets[0]?.accessToken;
    if (firstToken) {
      void supabase.functions
        .invoke('send-ticket-email', {
          body: {
            bookingGroupId: bundle.bookingGroupId,
            accessToken: firstToken,
          },
        })
        .catch(() => {
          // Optional email worker
        });
    }

    return bundle;
  },

  async getTicketBundle(token: string): Promise<TicketBundle> {
    if (!supabase) return demoStore.getTicketBundle(token);
    const { data, error } = await supabase.rpc('get_ticket_bundle', { p_token: token });
    if (error) throw new Error(error.message);
    return data as TicketBundle;
  },

  async recoverMyTickets(email: string, phoneLast4: string): Promise<TicketPass[]> {
    if (!supabase) return demoStore.recoverTickets(email, phoneLast4);
    const { data, error } = await supabase.rpc('recover_my_tickets', {
      p_email: email,
      p_phone_last4: phoneLast4,
    });
    if (error) throw new Error(error.message);
    return ((data as { tickets: TicketPass[] })?.tickets ?? []);
  },

  // -------------------- AUTH & STAFF SESSION --------------------

  async getCurrentProfile(): Promise<{ userId: string | null; email: string | null; profile: StaffProfile | null }> {
    if (!supabase) {
      const demo = demoStore.getSession();
      return { userId: demo?.id ?? null, email: demo?.email ?? null, profile: demo };
    }
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) return { userId: null, email: null, profile: null };

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return {
      userId: user.id,
      email: user.email ?? null,
      profile: data ? mapProfile(data) : null,
    };
  },

  async signIn(email: string, password: string): Promise<void> {
    if (!supabase) {
      demoStore.signInDemo('admin');
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error('Credenciales inválidas. Revisa tu correo y contraseña.');
  },

  async signUpAdmin(email: string, password: string): Promise<void> {
    if (!supabase) {
      demoStore.signInDemo('admin');
      return;
    }
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) throw new Error(error.message);
  },

  async bootstrapFirstAdmin(fullName: string): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase.rpc('bootstrap_first_admin', { p_full_name: fullName });
    if (error) throw new Error(error.message);
  },

  async resetPassword(email: string): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/admin`,
    });
    if (error) throw new Error(error.message);
  },

  async signOut(): Promise<void> {
    if (!supabase) {
      demoStore.signOutDemo();
      return;
    }
    await supabase.auth.signOut();
  },

  // -------------------- ADMIN EVENTS --------------------

  async listAdminEvents(): Promise<AdminEvent[]> {
    if (!supabase) return demoStore.listAdminEvents();
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .order('starts_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapAdminEvent);
  },

  async saveEvent(values: EventFormValues, editingId?: string): Promise<AdminEvent> {
    if (!supabase) return demoStore.saveEvent(values, editingId);

    const payload = {
      name: values.name,
      city: values.city,
      location: values.location,
      maps_url: values.mapsUrl,
      description: values.description,
      cover_image_url: values.coverImageUrl,
      starts_at: chileLocalInputToIso(values.startsLocal),
      ends_at: values.endsLocal ? chileLocalInputToIso(values.endsLocal) : null,
      opens_at: chileLocalInputToIso(values.opensLocal),
      closes_at: chileLocalInputToIso(values.closesLocal),
      capacity: values.capacity,
      status: values.status,
    };

    if (editingId) {
      const { data, error } = await supabase
        .from('events')
        .update(payload)
        .eq('id', editingId)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return mapAdminEvent(data);
    }

    const { data, error } = await supabase
      .from('events')
      .insert(payload)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapAdminEvent(data);
  },

  async setEventStatus(eventId: string, status: AdminEvent['status']): Promise<AdminEvent> {
    if (!supabase) {
      return demoStore.setEventStatus(eventId, status);
    }
    const { data, error } = await supabase
      .from('events')
      .update({ status })
      .eq('id', eventId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapAdminEvent(data);
  },

  async deleteEvent(eventId: string): Promise<void> {
    if (!supabase) {
      demoStore.deleteEvent(eventId);
      return;
    }
    const { error } = await supabase.from('events').delete().eq('id', eventId);
    if (error) throw new Error(error.message);
  },

  async uploadEventCover(file: File): Promise<string> {
    if (!supabase) {
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
        reader.readAsDataURL(file);
      });
    }
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const path = `covers/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('event-covers').upload(path, file, {
      cacheControl: '3600',
      upsert: false,
    });
    if (error) throw new Error(error.message);
    const { data } = supabase.storage.from('event-covers').getPublicUrl(path);
    return data.publicUrl;
  },

  // -------------------- REGISTRATIONS & RECEPTION --------------------

  async listRegistrations(eventId: string): Promise<RegistrationRecord[]> {
    if (!eventId) return [];
    if (!supabase) return demoStore.listRegistrations(eventId);
    const { data, error } = await supabase
      .from('registrations')
      .select('*')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapRegistration);
  },

  async updateRegistration(id: string, data: { names: string; phone: string; comments: string }): Promise<void> {
    if (!supabase) {
      demoStore.updateRegistration(id, data);
      return;
    }
    const { error } = await supabase.rpc('update_registration_details', {
      p_registration_id: id,
      p_names: data.names,
      p_phone: data.phone,
      p_comments: data.comments,
    });
    if (error) throw new Error(error.message);
  },

  async cancelRegistration(id: string): Promise<void> {
    if (!supabase) {
      demoStore.cancelRegistration(id);
      return;
    }
    const { error } = await supabase.rpc('cancel_registration', { p_registration_id: id });
    if (error) throw new Error(error.message);
  },

  async deleteRegistration(id: string): Promise<void> {
    if (!supabase) {
      demoStore.deleteRegistration(id);
      return;
    }
    const { error } = await supabase.rpc('delete_registration', { p_registration_id: id });
    if (error) throw new Error(error.message);
  },

  async lookupForCheckIn(eventId: string, query: string): Promise<ReceptionLookupResult> {
    if (!supabase) return demoStore.lookupForCheckIn(eventId, query);
    const { data, error } = await supabase.rpc('lookup_ticket_for_checkin', {
      p_event_id: eventId,
      p_query: query,
    });
    if (error) throw new Error(error.message);
    return data as ReceptionLookupResult;
  },

  async performCheckIn(
    eventId: string,
    registrationId: string,
    quantity: number,
    expectedAdmitted: number,
  ): Promise<CheckInConfirmation> {
    if (!supabase) return demoStore.performCheckIn(eventId, registrationId, quantity, expectedAdmitted);
    const { data, error } = await supabase.rpc('perform_checkin', {
      p_event_id: eventId,
      p_registration_id: registrationId,
      p_quantity: quantity,
      p_expected_admitted: expectedAdmitted,
    });
    if (error) throw new Error(error.message);
    return data as CheckInConfirmation;
  },

  // -------------------- TEAM & AUDIT --------------------

  async listTeam(): Promise<StaffProfile[]> {
    if (!supabase) return demoStore.listTeam();
    const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapProfile);
  },

  async upsertTeamMember(data: {
    email: string;
    fullName: string;
    role: StaffRole;
    active: boolean;
    eventIds: string[];
  }): Promise<void> {
    if (!supabase) {
      demoStore.upsertTeamMember(data);
      return;
    }
    const { error } = await supabase.rpc('upsert_team_member', {
      p_email: data.email,
      p_full_name: data.fullName,
      p_role: data.role,
      p_active: data.active,
      p_event_ids: data.eventIds,
    });
    if (error) throw new Error(error.message);
  },

  async listAuditLogs(): Promise<AuditLogEntry[]> {
    if (!supabase) return demoStore.listAuditLogs();
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapAudit);
  },
};
