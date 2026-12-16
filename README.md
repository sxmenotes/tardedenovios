# Tardes de Novios · Red de Proveedores del Maule

Plataforma moderna construida desde cero con **Vite + React 19 + TypeScript + Tailwind CSS v4 + Supabase** para gestionar las ediciones de **Tardes de Novios** e inscripciones de parejas.

## Qué incluye

- **Portal público (`/`)**:
  - Catálogo en vivo de las próximas Tardes de Novios con cuenta regresiva *split-flap* y cupos disponibles.
  - **Inscripción individual por edición**: cada pareja elige una Tarde de Novios a la vez, completa sus datos y recibe su pase de acceso confirmado al instante.
  - **Entradas oficiales (`/entrada/:token`)**: código QR, ID corto legible (`A7K2-TDNT-023`), descarga de pase PDF vectorial, botón para calendario (`.ics`) y enlace de Google Maps.
  - **Recuperación inmediata (`/recuperar`)**: consulta con correo + últimos 4 dígitos del teléfono.
- **Intranet de administración (`/admin`)**:
  - Autenticación con **Supabase Auth** y roles (`admin`, `coordinator`, `reception`).
  - **Eventos**: crear, editar, subir imagen de portada, duplicar, programar apertura/cierre en horario de Chile continental y archivar sin perder historial.
  - **Inscripciones en vivo**: búsqueda, filtros por estado de ingreso, edición de ficha, cancelación con devolución automática de cupos y exportación CSV segura.
  - **Recepción QR**: escáner con cámara (móvil y computador) + búsqueda manual, validación atómica e ingreso parcial (1 o 2 personas).
  - **Analítica**: KPIs y gráficos interactivos por origen, comuna y mes estimado de matrimonio.
  - **Equipo y actividad**: asignación de permisos por evento y trazabilidad de acciones.

## Desarrollo local

```bash
npm install
npm run dev
```

Si todavía no configuras `.env.local`, la aplicación inicia automáticamente en **Modo demostración local** (con 3 eventos de ejemplo en Talca, Curicó y Linares guardados en tu navegador) para que puedas probar todo el flujo del portal y la intranet al instante.

## Conectar tu proyecto nuevo de Supabase (5 minutos)

1. Crea un proyecto nuevo en [supabase.com](https://supabase.com).
2. Ve a **SQL Editor** en tu panel de Supabase, copia y ejecuta completo el archivo [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql).
3. Copia `.env.example` a `.env.local` y pega tu **Project URL** y tu **Anon / Publishable Key** (desde *Settings → API*):
   ```env
   VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
   VITE_SUPABASE_ANON_KEY=tu-clave-publica
   ```
4. Inicia la app (`npm run dev`), entra a `/admin`, crea tu cuenta inicial y haz clic en **"Activar como primer Administrador"** (solo funciona una vez cuando aún no hay administradores).
5. *(Opcional — Correos con Resend)*: Despliega la Edge Function [`supabase/functions/send-ticket-email/index.ts`](supabase/functions/send-ticket-email/index.ts) y configura los secrets `RESEND_API_KEY`, `MAIL_FROM` y `PUBLIC_SITE_URL` en Supabase.

## Despliegue en Vercel

1. Sube este repositorio a GitHub.
2. Importa el proyecto en [Vercel](https://vercel.com) (detectará **Vite** automáticamente).
3. Agrega las variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `GOOGLE_SHEETS_WEBHOOK_URL` y `GOOGLE_SHEETS_WEBHOOK_SECRET` en *Settings → Environment Variables*.
4. Publica. El archivo `vercel.json` ya incluye el rewrite SPA y cabeceras de seguridad, y `/api/register` activa automáticamente el espejo en vivo + modo emergencia hacia Google Sheets.

## Plan de respaldo (Google Sheets + Modo Emergencia)

1. Planilla creada en tu Google Drive: **Respaldo Inscripciones · Tardes de Novios** (`Inscripciones_Espejo` y `Emergencia_Sin_Supabase`).
2. Abre la planilla → **Extensiones → Apps Script**, pega el código de [`docs/google-apps-script-respaldo.gs`](docs/google-apps-script-respaldo.gs), define tu `SECRET_TOKEN` e impleméntalo como **Aplicación web** (*Cualquier persona*).
3. Copia la URL `/exec` en Vercel (`GOOGLE_SHEETS_WEBHOOK_URL`) junto a tu clave (`GOOGLE_SHEETS_WEBHOOK_SECRET`).

## Scripts útiles

```bash
npm run dev        # Servidor de desarrollo Vite
npm run typecheck  # Verificación estricta de TypeScript
npm test           # Pruebas unitarias con Vitest
npm run build      # Compilación de producción en dist/
npm run preview    # Vista previa local del build de producción
```
