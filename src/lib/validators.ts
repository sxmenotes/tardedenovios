import { z } from 'zod';

export const MAULE_CITIES = [
  'Talca',
  'Curicó',
  'Linares',
  'Cauquenes',
  'Constitución',
  'Molina',
  'San Javier',
  'Parral',
  'San Clemente',
  'Maule',
  'Otra comuna',
] as const;

export const REGISTRATION_SOURCES = [
  'Instagram',
  'Facebook',
  'TikTok',
  'Recomendación de amigos/familia',
  'Proveedor de la Red',
  'Búsqueda en Google',
  'Otro',
] as const;

export const registrationFormSchema = z.object({
  names: z
    .string()
    .trim()
    .min(3, 'Ingresa los nombres de los novios.')
    .max(160, 'Máximo 160 caracteres.'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Ingresa un correo electrónico válido.')
    .max(254),
  phone: z
    .string()
    .trim()
    .min(8, 'Ingresa un teléfono o WhatsApp válido.')
    .max(30, 'Teléfono demasiado largo.')
    .regex(/^\+?[\d\s()-]{8,30}$/, 'Usa solo números, espacios o +56.'),
  partySize: z.coerce.number().int().min(1).max(2),
  weddingDate: z.string(),
  city: z.string().trim().min(2, 'Indica tu comuna de residencia.').max(100),
  source: z.string().trim().min(2, 'Cuéntanos cómo supiste del evento.').max(100),
  comments: z.string().trim().max(1000, 'Máximo 1000 caracteres.'),
  privacyAccepted: z.boolean().refine((v) => v === true, {
    message: 'Debes aceptar el uso de datos para gestionar tus entradas.',
  }),
  marketingAccepted: z.boolean(),
});

export type RegistrationFormValues = z.infer<typeof registrationFormSchema>;

export const eventFormSchema = z
  .object({
    name: z.string().trim().min(3, 'Nombre demasiado corto.').max(140),
    city: z.string().trim().max(100),
    location: z.string().trim().min(3, 'Indica el lugar del evento.').max(240),
    mapsUrl: z
      .string()
      .trim()
      .max(500)
      .refine((v) => !v || /^https?:\/\/.+/.test(v), 'Debe comenzar con https://'),
    description: z.string().trim().max(3000),
    coverImageUrl: z.string().trim().max(1000),
    startsLocal: z.string().min(10, 'Selecciona fecha y hora del evento.'),
    endsLocal: z.string(),
    opensLocal: z.string().min(10, 'Selecciona apertura de inscripciones.'),
    closesLocal: z.string().min(10, 'Selecciona cierre de inscripciones.'),
    capacity: z.coerce.number().int().min(1, 'Mínimo 1 persona.').max(100000),
    status: z.enum(['draft', 'scheduled', 'open', 'closed', 'archived']),
  })
  .refine((data) => new Date(data.opensLocal) < new Date(data.closesLocal), {
    message: 'La apertura debe ser anterior al cierre.',
    path: ['closesLocal'],
  })
  .refine((data) => new Date(data.closesLocal) <= new Date(data.startsLocal), {
    message: 'El cierre no puede ser posterior al inicio del evento.',
    path: ['closesLocal'],
  });

export type EventFormValues = z.infer<typeof eventFormSchema>;

export const recoveryFormSchema = z.object({
  email: z.string().trim().toLowerCase().email('Ingresa un correo válido.'),
  phoneLast4: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'Ingresa los últimos 4 dígitos de tu teléfono.'),
});

export type RecoveryFormValues = z.infer<typeof recoveryFormSchema>;
