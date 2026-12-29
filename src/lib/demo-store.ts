import type {
  AdminEvent,
  AuditLogEntry,
  CheckInConfirmation,
  EventStatus,
  PublicEvent,
  ReceptionLookupResult,
  RegistrationRecord,
  StaffProfile,
  StaffRole,
  TicketBundle,
  TicketPass,
} from '@/types/domain';
import type { EventFormValues, RegistrationFormValues } from '@/lib/validators';
import { chileLocalInputToIso } from '@/lib/dates';

const STORAGE_KEY = 'tdn_v2_demo_db';
const DEMO_SESSION_KEY = 'tdn_v2_demo_session';

interface DemoDatabase {
  events: AdminEvent[];
  registrations: RegistrationRecord[];
  team: StaffProfile[];
  auditLogs: AuditLogEntry[];
}

function daysFromNow(days: number, hour = 16, minute = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

function makeAbbreviation(name: string): string {
  const cleaned = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
  const abbr = cleaned
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 6);
  return abbr || 'TDN';
}

function makeCode(abbreviation: string, number: number): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let prefix = '';
  for (let i = 0; i < 4; i++) {
    prefix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `${prefix}-${abbreviation}-${String(number % 1000).padStart(3, '0')}`;
}

function seedDatabase(): DemoDatabase {
  const talcaId = '11111111-1111-4111-8111-111111111111';
  const curicoId = '22222222-2222-4222-8222-222222222222';
  const linaresId = '33333333-3333-4333-8333-333333333333';
  const now = new Date().toISOString();

  const events: AdminEvent[] = [
    {
      id: talcaId,
      slug: 'tarde-de-novios-talca',
      name: 'Tarde de Novios · Talca',
      city: 'Talca',
      location: 'Centro de Eventos Olimpo, Av. San Miguel',
      mapsUrl: 'https://maps.google.com/?q=Talca+Maule+Chile',
      description:
        'Una tarde íntima para conversar cara a cara con fotógrafos, banqueteros, florerías, música en vivo y wedding planners del Maule. Degustaciones y asesoría personalizada.',
      coverImageUrl: '',
      startsAt: daysFromNow(28, 16, 0),
      endsAt: daysFromNow(28, 20, 30),
      opensAt: daysFromNow(-2, 9, 0),
      closesAt: daysFromNow(27, 23, 59),
      timezone: 'America/Santiago',
      status: 'open',
      capacity: 120,
      reservedPeople: 4,
      admittedPeople: 0,
      registrationCount: 2,
      abbreviation: 'TDNT',
      lastTicketNumber: 2,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: curicoId,
      slug: 'tarde-de-novios-curico',
      name: 'Tarde de Novios · Curicó',
      city: 'Curicó',
      location: 'Casona Viña Los Robles, Camino a Zapallar',
      mapsUrl: 'https://maps.google.com/?q=Curico+Maule+Chile',
      description:
        'Descubre propuestas de decoración, vestuario, pastelería y espacios de celebración en el corazón de Curicó. Ideal para parejas que comienzan a proyectar su matrimonio.',
      coverImageUrl: '',
      startsAt: daysFromNow(42, 16, 30),
      endsAt: daysFromNow(42, 20, 30),
      opensAt: daysFromNow(-1, 9, 0),
      closesAt: daysFromNow(41, 23, 59),
      timezone: 'America/Santiago',
      status: 'open',
      capacity: 90,
      reservedPeople: 2,
      admittedPeople: 0,
      registrationCount: 1,
      abbreviation: 'TDNC',
      lastTicketNumber: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: linaresId,
      slug: 'tarde-de-novios-linares',
      name: 'Tarde de Novios · Linares',
      city: 'Linares',
      location: 'Jardines del Valle, Ruta L-45',
      mapsUrl: 'https://maps.google.com/?q=Linares+Maule+Chile',
      description:
        'Próxima edición especial de primavera con proveedores locales de fotografía, catering y ambientación al aire libre. Cupos limitados.',
      coverImageUrl: '',
      startsAt: daysFromNow(65, 16, 0),
      endsAt: daysFromNow(65, 20, 0),
      opensAt: daysFromNow(5, 10, 0),
      closesAt: daysFromNow(64, 23, 59),
      timezone: 'America/Santiago',
      status: 'scheduled',
      capacity: 80,
      reservedPeople: 0,
      admittedPeople: 0,
      registrationCount: 0,
      abbreviation: 'TDNL',
      lastTicketNumber: 0,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const group1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const registrations: RegistrationRecord[] = [
    {
      id: 'reg-demo-1',
      bookingGroupId: group1,
      eventId: talcaId,
      ticketCode: 'K7M2-TDNT-001',
      registrationNumber: 1,
      accessToken: 'demo-token-talca-001',
      names: 'Camila Soto y Matías Rojas',
      email: 'camila.matias@ejemplo.cl',
      phone: '+56 9 8421 3340',
      weddingDate: '2027-02-14',
      city: 'Talca',
      source: 'Instagram',
      comments: 'Buscamos banquetería y fotografía.',
      partySize: 2,
      admitted: 0,
      status: 'confirmed',
      privacyAccepted: true,
      marketingAccepted: true,
      createdAt: daysFromNow(-1, 12, 15),
      updatedAt: daysFromNow(-1, 12, 15),
      cancelledAt: null,
      lastCheckinAt: null,
    },
    {
      id: 'reg-demo-2',
      bookingGroupId: group1,
      eventId: curicoId,
      ticketCode: 'P9R4-TDNC-001',
      registrationNumber: 1,
      accessToken: 'demo-token-curico-001',
      names: 'Camila Soto y Matías Rojas',
      email: 'camila.matias@ejemplo.cl',
      phone: '+56 9 8421 3340',
      weddingDate: '2027-02-14',
      city: 'Talca',
      source: 'Instagram',
      comments: 'Buscamos banquetería y fotografía.',
      partySize: 2,
      admitted: 0,
      status: 'confirmed',
      privacyAccepted: true,
      marketingAccepted: true,
      createdAt: daysFromNow(-1, 12, 15),
      updatedAt: daysFromNow(-1, 12, 15),
      cancelledAt: null,
      lastCheckinAt: null,
    },
    {
      id: 'reg-demo-3',
      bookingGroupId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      eventId: talcaId,
      ticketCode: 'W4X8-TDNT-002',
      registrationNumber: 2,
      accessToken: 'demo-token-talca-002',
      names: 'Francisca Muñoz y Sebastián Díaz',
      email: 'fran.seba@ejemplo.cl',
      phone: '+56 9 7110 8821',
      weddingDate: '2026-11-21',
      city: 'San Clemente',
      source: 'Recomendación de amigos/familia',
      comments: '',
      partySize: 2,
      admitted: 0,
      status: 'confirmed',
      privacyAccepted: true,
      marketingAccepted: false,
      createdAt: daysFromNow(-1, 18, 40),
      updatedAt: daysFromNow(-1, 18, 40),
      cancelledAt: null,
      lastCheckinAt: null,
    },
  ];

  const team: StaffProfile[] = [
    {
      id: 'demo-admin-1',
      email: 'admin@tardesdenovios.cl',
      fullName: 'Administrador Demo',
      role: 'admin',
      active: true,
      eventIds: [],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-coord-1',
      email: 'coordinacion@tardesdenovios.cl',
      fullName: 'Coordinación Maule',
      role: 'coordinator',
      active: true,
      eventIds: [talcaId, curicoId],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo-recep-1',
      email: 'recepcion@tardesdenovios.cl',
      fullName: 'Recepción Puerta',
      role: 'reception',
      active: true,
      eventIds: [talcaId, curicoId],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'audit-1',
      actorId: 'demo-admin-1',
      actorEmail: 'admin@tardesdenovios.cl',
      action: 'event.created',
      eventId: talcaId,
      details: { name: 'Tarde de Novios · Talca', status: 'open' },
      createdAt: daysFromNow(-2, 10, 0),
    },
  ];

  return { events, registrations, team, auditLogs };
}

function loadDb(): DemoDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as DemoDatabase;
    }
  } catch {
    // fallback to seed
  }
  const seeded = seedDatabase();
  saveDb(seeded);
  return seeded;
}

function saveDb(db: DemoDatabase): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function toTicketPass(reg: RegistrationRecord, ev: AdminEvent): TicketPass {
  return {
    id: reg.id,
    bookingGroupId: reg.bookingGroupId,
    ticketCode: reg.ticketCode,
    accessToken: reg.accessToken,
    names: reg.names,
    partySize: reg.partySize,
    admitted: reg.admitted,
    status: reg.status,
    event: {
      id: ev.id,
      name: ev.name,
      city: ev.city,
      location: ev.location,
      mapsUrl: ev.mapsUrl,
      startsAt: ev.startsAt,
      endsAt: ev.endsAt,
      timezone: ev.timezone,
    },
  };
}

export const demoStore = {
  getSession(): StaffProfile | null {
    try {
      const raw = localStorage.getItem(DEMO_SESSION_KEY);
      return raw ? (JSON.parse(raw) as StaffProfile) : null;
    } catch {
      return null;
    }
  },

  signInDemo(role: StaffRole = 'admin'): StaffProfile {
    const db = loadDb();
    const profile = db.team.find((m) => m.role === role) || db.team[0];
    localStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(profile));
    return profile;
  },

  signOutDemo(): void {
    localStorage.removeItem(DEMO_SESSION_KEY);
  },

  listPublicEvents(): PublicEvent[] {
    const db = loadDb();
    return db.events
      .filter((e) => !['draft', 'archived'].includes(e.status))
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  },

  listAdminEvents(): AdminEvent[] {
    const db = loadDb();
    return [...db.events].sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
  },

  saveEvent(values: EventFormValues, editingId?: string): AdminEvent {
    const db = loadDb();
    const now = new Date().toISOString();
    const startsAt = chileLocalInputToIso(values.startsLocal);
    const endsAt = values.endsLocal ? chileLocalInputToIso(values.endsLocal) : null;
    const opensAt = chileLocalInputToIso(values.opensLocal);
    const closesAt = chileLocalInputToIso(values.closesLocal);

    if (editingId) {
      const index = db.events.findIndex((e) => e.id === editingId);
      if (index === -1) throw new Error('Evento no encontrado.');
      const existing = db.events[index];
      if (values.capacity < existing.reservedPeople) {
        throw new Error('El cupo no puede ser menor a las personas ya inscritas.');
      }
      const updated: AdminEvent = {
        ...existing,
        name: values.name,
        city: values.city,
        location: values.location,
        mapsUrl: values.mapsUrl,
        description: values.description,
        coverImageUrl: values.coverImageUrl,
        startsAt,
        endsAt,
        opensAt,
        closesAt,
        capacity: values.capacity,
        status: values.status as EventStatus,
        updatedAt: now,
      };
      db.events[index] = updated;
      db.auditLogs.unshift({
        id: crypto.randomUUID(),
        actorId: this.getSession()?.id ?? null,
        actorEmail: this.getSession()?.email ?? 'admin@demo',
        action: 'event.updated',
        eventId: updated.id,
        details: { name: updated.name, status: updated.status },
        createdAt: now,
      });
      saveDb(db);
      return updated;
    }

    const id = crypto.randomUUID();
    const created: AdminEvent = {
      id,
      slug: `${values.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${id.slice(0, 6)}`,
      name: values.name,
      city: values.city,
      location: values.location,
      mapsUrl: values.mapsUrl,
      description: values.description,
      coverImageUrl: values.coverImageUrl,
      startsAt,
      endsAt,
      opensAt,
      closesAt,
      timezone: 'America/Santiago',
      status: values.status as EventStatus,
      capacity: values.capacity,
      reservedPeople: 0,
      admittedPeople: 0,
      registrationCount: 0,
      abbreviation: makeAbbreviation(values.name),
      lastTicketNumber: 0,
      createdAt: now,
      updatedAt: now,
    };
    db.events.unshift(created);
    db.auditLogs.unshift({
      id: crypto.randomUUID(),
      actorId: this.getSession()?.id ?? null,
      actorEmail: this.getSession()?.email ?? 'admin@demo',
      action: 'event.created',
      eventId: created.id,
      details: { name: created.name, status: created.status },
      createdAt: now,
    });
    saveDb(db);
    return created;
  },

  setEventStatus(eventId: string, status: AdminEvent['status']): AdminEvent {
    const db = loadDb();
    const idx = db.events.findIndex((e) => e.id === eventId);
    if (idx === -1) throw new Error('Evento no encontrado.');
    const updated: AdminEvent = {
      ...db.events[idx],
      status,
      updatedAt: new Date().toISOString(),
    };
    db.events[idx] = updated;
    saveDb(db);
    return updated;
  },

  deleteEvent(eventId: string): void {
    const db = loadDb();
    const ev = db.events.find((e) => e.id === eventId);
    if (!ev) return;
    if (ev.registrationCount > 0) {
      throw new Error('No puedes eliminar un evento con inscripciones. Cámbialo a estado Archivado.');
    }
    db.events = db.events.filter((e) => e.id !== eventId);
    saveDb(db);
  },

  registerForEvent(eventId: string, values: RegistrationFormValues): TicketBundle {
    const db = loadDb();
    if (!eventId) throw new Error('Selecciona una Tarde de Novios.');
    const uniqueIds = [eventId];

    const nowMs = Date.now();
    const email = values.email.trim().toLowerCase();
    const selectedEvents: AdminEvent[] = [];

    for (const eid of uniqueIds) {
      const ev = db.events.find((e) => e.id === eid);
      if (!ev) throw new Error('Uno de los eventos seleccionados ya no existe.');
      if (
        !['open', 'scheduled'].includes(ev.status) ||
        nowMs < Date.parse(ev.opensAt) ||
        nowMs >= Date.parse(ev.closesAt)
      ) {
        throw new Error(`Las inscripciones para "${ev.name}" no están abiertas.`);
      }
      const duplicate = db.registrations.some(
        (r) => r.eventId === ev.id && r.email === email && r.status !== 'cancelled',
      );
      if (duplicate) {
        throw new Error(`Ya tienes una inscripción activa con este correo para "${ev.name}".`);
      }
      if (ev.reservedPeople + values.partySize > ev.capacity) {
        throw new Error(`No quedan cupos suficientes para "${ev.name}".`);
      }
      selectedEvents.push(ev);
    }

    const bookingGroupId = crypto.randomUUID();
    const now = new Date().toISOString();
    const tickets: TicketPass[] = [];

    for (const ev of selectedEvents) {
      ev.reservedPeople += values.partySize;
      ev.registrationCount += 1;
      ev.lastTicketNumber += 1;
      const ticketCode = makeCode(ev.abbreviation, ev.lastTicketNumber);
      const reg: RegistrationRecord = {
        id: crypto.randomUUID(),
        bookingGroupId,
        eventId: ev.id,
        ticketCode,
        registrationNumber: ev.lastTicketNumber,
        accessToken: crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '').slice(0, 16),
        names: values.names.trim(),
        email,
        phone: values.phone.trim(),
        weddingDate: values.weddingDate || null,
        city: values.city.trim(),
        source: values.source.trim(),
        comments: values.comments?.trim() || '',
        partySize: values.partySize,
        admitted: 0,
        status: 'confirmed',
        privacyAccepted: true,
        marketingAccepted: Boolean(values.marketingAccepted),
        createdAt: now,
        updatedAt: now,
        cancelledAt: null,
        lastCheckinAt: null,
      };
      db.registrations.unshift(reg);
      tickets.push(toTicketPass(reg, ev));
    }

    saveDb(db);
    return { bookingGroupId, tickets };
  },

  getTicketBundle(token: string): TicketBundle {
    const db = loadDb();
    const clean = token.trim();
    const match = db.registrations.find(
      (r) => (r.accessToken === clean || r.bookingGroupId === clean) && r.status !== 'cancelled',
    );
    if (!match) throw new Error('No encontramos entradas activas asociadas a este enlace.');

    const groupRegs = db.registrations.filter(
      (r) => r.bookingGroupId === match.bookingGroupId && r.status !== 'cancelled',
    );
    const tickets = groupRegs
      .map((r) => {
        const ev = db.events.find((e) => e.id === r.eventId);
        return ev ? toTicketPass(r, ev) : null;
      })
      .filter((t): t is TicketPass => t !== null)
      .sort((a, b) => Date.parse(a.event.startsAt) - Date.parse(b.event.startsAt));

    return { bookingGroupId: match.bookingGroupId, tickets };
  },

  recoverTickets(email: string, phoneLast4: string): TicketPass[] {
    const db = loadDb();
    const cleanEmail = email.trim().toLowerCase();
    const last4 = phoneLast4.replace(/\D/g, '');
    const regs = db.registrations.filter(
      (r) =>
        r.email === cleanEmail &&
        r.phone.replace(/\D/g, '').endsWith(last4) &&
        r.status !== 'cancelled',
    );
    if (!regs.length) {
      throw new Error('No encontramos inscripciones activas que coincidan con ese correo y teléfono.');
    }
    return regs
      .map((r) => {
        const ev = db.events.find((e) => e.id === r.eventId);
        return ev ? toTicketPass(r, ev) : null;
      })
      .filter((t): t is TicketPass => t !== null)
      .sort((a, b) => Date.parse(a.event.startsAt) - Date.parse(b.event.startsAt));
  },

  listRegistrations(eventId: string): RegistrationRecord[] {
    const db = loadDb();
    return db.registrations
      .filter((r) => r.eventId === eventId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  },

  updateRegistration(id: string, data: { names: string; phone: string; comments: string }): void {
    const db = loadDb();
    const reg = db.registrations.find((r) => r.id === id);
    if (!reg) throw new Error('Inscripción no encontrada.');
    reg.names = data.names.trim();
    reg.phone = data.phone.trim();
    reg.comments = data.comments.trim();
    reg.updatedAt = new Date().toISOString();
    saveDb(db);
  },

  cancelRegistration(id: string): void {
    const db = loadDb();
    const reg = db.registrations.find((r) => r.id === id);
    if (!reg) throw new Error('Inscripción no encontrada.');
    if (reg.status === 'cancelled') return;
    if (reg.admitted > 0) throw new Error('No se puede cancelar una inscripción que ya registró ingresos.');
    reg.status = 'cancelled';
    reg.cancelledAt = new Date().toISOString();
    const ev = db.events.find((e) => e.id === reg.eventId);
    if (ev) {
      ev.reservedPeople = Math.max(0, ev.reservedPeople - reg.partySize);
      ev.registrationCount = Math.max(0, ev.registrationCount - 1);
    }
    db.auditLogs.unshift({
      id: crypto.randomUUID(),
      actorId: this.getSession()?.id ?? null,
      actorEmail: this.getSession()?.email ?? 'admin@demo',
      action: 'registration.cancelled',
      eventId: reg.eventId,
      details: { ticketCode: reg.ticketCode, names: reg.names },
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
  },

  deleteRegistration(id: string): void {
    const db = loadDb();
    const index = db.registrations.findIndex((r) => r.id === id);
    if (index === -1) throw new Error('Inscripción no encontrada.');
    const reg = db.registrations[index];
    db.registrations.splice(index, 1);

    if (reg.status !== 'cancelled') {
      const ev = db.events.find((e) => e.id === reg.eventId);
      if (ev) {
        ev.reservedPeople = Math.max(0, ev.reservedPeople - reg.partySize);
        ev.admittedPeople = Math.min(
          ev.reservedPeople,
          Math.max(0, ev.admittedPeople - reg.admitted),
        );
        ev.registrationCount = Math.max(0, ev.registrationCount - 1);
      }
    }

    db.auditLogs.unshift({
      id: crypto.randomUUID(),
      actorId: this.getSession()?.id ?? null,
      actorEmail: this.getSession()?.email ?? 'admin@demo',
      action: 'registration.deleted',
      eventId: reg.eventId,
      details: { ticketCode: reg.ticketCode, names: reg.names, email: reg.email },
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
  },

  lookupForCheckIn(eventId: string, query: string): ReceptionLookupResult {
    const db = loadDb();
    const q = query.trim();
    const reg = db.registrations.find(
      (r) =>
        r.eventId === eventId &&
        (r.ticketCode.toUpperCase() === q.toUpperCase() ||
          r.accessToken === q ||
          (q.includes('@') && r.email === q.toLowerCase() && r.status !== 'cancelled')),
    );
    if (!reg) throw new Error('Entrada no encontrada para esta edición.');
    return {
      id: reg.id,
      eventId: reg.eventId,
      ticketCode: reg.ticketCode,
      names: reg.names,
      partySize: reg.partySize,
      admitted: reg.admitted,
      status: reg.status,
    };
  },

  performCheckIn(eventId: string, registrationId: string, quantity: number, expectedAdmitted: number): CheckInConfirmation {
    const db = loadDb();
    const reg = db.registrations.find((r) => r.id === registrationId && r.eventId === eventId);
    if (!reg || reg.status === 'cancelled') throw new Error('Inscripción inexistente o cancelada.');
    if (reg.admitted !== expectedAdmitted) throw new Error('La entrada cambió recientemente. Vuelve a consultarla.');
    if (reg.admitted + quantity > reg.partySize) throw new Error('Esta entrada ya completó todos sus ingresos.');
    reg.admitted += quantity;
    reg.lastCheckinAt = new Date().toISOString();
    const ev = db.events.find((e) => e.id === eventId);
    if (ev) ev.admittedPeople += quantity;
    db.auditLogs.unshift({
      id: crypto.randomUUID(),
      actorId: this.getSession()?.id ?? null,
      actorEmail: this.getSession()?.email ?? 'recepcion@demo',
      action: 'registration.checkin',
      eventId,
      details: { ticketCode: reg.ticketCode, names: reg.names, quantity },
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return {
      id: reg.id,
      names: reg.names,
      ticketCode: reg.ticketCode,
      partySize: reg.partySize,
      admitted: reg.admitted,
      remaining: reg.partySize - reg.admitted,
    };
  },

  listTeam(): StaffProfile[] {
    return loadDb().team;
  },

  upsertTeamMember(data: { email: string; fullName: string; role: StaffRole; active: boolean; eventIds: string[] }): void {
    const db = loadDb();
    const email = data.email.trim().toLowerCase();
    const existing = db.team.find((m) => m.email === email);
    if (existing) {
      existing.fullName = data.fullName;
      existing.role = data.role;
      existing.active = data.active;
      existing.eventIds = data.eventIds;
      existing.updatedAt = new Date().toISOString();
    } else {
      db.team.push({
        id: crypto.randomUUID(),
        email,
        fullName: data.fullName,
        role: data.role,
        active: data.active,
        eventIds: data.eventIds,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
    saveDb(db);
  },

  listAuditLogs(): AuditLogEntry[] {
    return loadDb().auditLogs.slice(0, 100);
  },
};
