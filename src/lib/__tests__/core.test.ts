import { describe, expect, it } from 'vitest';
import {
  chileLocalInputToIso,
  getComputedEventState,
  getCountdownParts,
  getRegistrationCheckInState,
  isUnlimitedCapacity,
  toChileDateTimeLocal,
  UNLIMITED_CAPACITY,
} from '@/lib/dates';
import { escapeCsvCell } from '@/lib/csv';
import { eventFormSchema, registrationFormSchema } from '@/lib/validators';
import { EMPTY_EDITION_PHRASES, pickRandomEmptyPhrase } from '@/features/portal/emptyPhrases';

describe('Chile timezone & event state helpers', () => {
  it('round-trips America/Santiago datetime-local strings cleanly', () => {
    const input = '2026-11-14T16:30';
    const iso = chileLocalInputToIso(input);
    expect(toChileDateTimeLocal(iso)).toBe(input);
  });

  it('computes open, scheduled, full, and closed states accurately', () => {
    const base = {
      status: 'open' as const,
      opensAt: '2026-10-01T12:00:00.000Z',
      closesAt: '2026-10-20T12:00:00.000Z',
      capacity: 100,
      reservedPeople: 20,
    };

    expect(getComputedEventState(base, Date.parse('2026-09-25T12:00:00.000Z'))).toBe('scheduled');
    expect(getComputedEventState(base, Date.parse('2026-10-10T12:00:00.000Z'))).toBe('open');
    expect(getComputedEventState({ ...base, reservedPeople: 100 }, Date.parse('2026-10-10T12:00:00.000Z'))).toBe('full');
    expect(isUnlimitedCapacity(UNLIMITED_CAPACITY)).toBe(true);
    expect(isUnlimitedCapacity(100)).toBe(false);
    expect(
      getComputedEventState(
        { ...base, capacity: UNLIMITED_CAPACITY, reservedPeople: 100000 },
        Date.parse('2026-10-10T12:00:00.000Z'),
      ),
    ).toBe('open');
    expect(
      getComputedEventState({ ...base, status: 'closed' }, Date.parse('2026-10-10T12:00:00.000Z')),
    ).toBe('paused');
    expect(getComputedEventState(base, Date.parse('2026-10-21T12:00:00.000Z'))).toBe('closed');
    expect(getComputedEventState({ ...base, status: 'draft' }, Date.parse('2026-10-10T12:00:00.000Z'))).toBe('draft');
  });

  it('computes countdown parts without negative numbers', () => {
    const now = Date.parse('2026-10-01T00:00:00.000Z');
    const target = new Date(now + (2 * 86400 + 3 * 3600 + 15 * 60 + 42) * 1000).toISOString();
    expect(getCountdownParts(target, now)).toEqual({
      totalSeconds: 2 * 86400 + 3 * 3600 + 15 * 60 + 42,
      days: 2,
      hours: 3,
      minutes: 15,
      seconds: 42,
    });
    expect(getCountdownParts(new Date(now - 5000).toISOString(), now).totalSeconds).toBe(0);
  });

  it('computes registration check-in states accurately', () => {
    expect(getRegistrationCheckInState({ status: 'confirmed', admitted: 0, partySize: 2 })).toBe('pending');
    expect(getRegistrationCheckInState({ status: 'confirmed', admitted: 1, partySize: 2 })).toBe('partial');
    expect(getRegistrationCheckInState({ status: 'confirmed', admitted: 2, partySize: 2 })).toBe('complete');
    expect(getRegistrationCheckInState({ status: 'cancelled', admitted: 0, partySize: 2 })).toBe('cancelled');
  });
});

describe('CSV sanitization', () => {
  it('escapes quotes and neutralizes spreadsheet formula injection', () => {
    expect(escapeCsvCell('María "Cote"')).toBe('"María ""Cote"""');
    expect(escapeCsvCell('=HYPERLINK("http://evil")')).toBe('"\'=HYPERLINK(""http://evil"")"');
    expect(escapeCsvCell('+56 9 1234 5678')).toBe('"\'+56 9 1234 5678"');
  });
});

describe('Zod schemas', () => {
  it('validates registration form with optional wedding date', () => {
    const valid = registrationFormSchema.safeParse({
      names: 'Camila y Matías',
      email: 'NOVIOS@Ejemplo.CL ',
      phone: '+56 9 8765 4321',
      partySize: 2,
      weddingDate: '',
      city: 'Talca',
      source: 'Instagram',
      comments: '',
      privacyAccepted: true,
      marketingAccepted: false,
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.email).toBe('novios@ejemplo.cl');
    }
  });

  it('rejects event when closesLocal is after startsLocal', () => {
    const invalid = eventFormSchema.safeParse({
      name: 'Tarde de Novios · Talca',
      city: 'Talca',
      location: 'Centro Olimpo',
      mapsUrl: '',
      description: '',
      coverImageUrl: '',
      startsLocal: '2026-11-10T16:00',
      endsLocal: '',
      opensLocal: '2026-10-01T09:00',
      closesLocal: '2026-11-11T16:00',
      capacity: 100,
      status: 'open',
    });
    expect(invalid.success).toBe(false);
  });
});

describe('Empty edition randomized phrases', () => {
  it('provides 30 curated phrases with symbols and social media callouts', () => {
    expect(EMPTY_EDITION_PHRASES).toHaveLength(30);
    const headlines = new Set(EMPTY_EDITION_PHRASES.map((p) => p.headline));
    expect(headlines.size).toBe(30);
    const sample = pickRandomEmptyPhrase();
    expect(sample.symbol.length).toBeGreaterThan(0);
    expect(sample.subtext.toLowerCase()).toMatch(/(redes|canales) oficiales/);
  });
});
