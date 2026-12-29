interface RegisterPayload {
  eventId: string;
  eventSnapshot?: {
    id: string;
    name: string;
    city: string;
    location: string;
    mapsUrl: string;
    startsAt: string;
    endsAt: string | null;
    timezone: string;
  };
  values: {
    names: string;
    email: string;
    phone: string;
    weddingDate?: string;
    city: string;
    source: string;
    comments?: string;
    partySize: number;
    privacyAccepted: boolean;
    marketingAccepted?: boolean;
  };
}

interface BackupRow {
  mode: 'mirror' | 'emergency';
  createdAt: string;
  eventName: string;
  eventId: string;
  ticketCode: string;
  names: string;
  email: string;
  phone: string;
  partySize: number;
  weddingDate: string;
  city: string;
  source: string;
  marketingAccepted: boolean;
  comments: string;
}

function makeEmergencyCode(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let rand = '';
  for (let i = 0; i < 4; i++) {
    rand += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  const suffix = String(Math.floor(100 + Math.random() * 900));
  return `EMG-${rand}-${suffix}`;
}

async function sendToGoogleSheets(row: BackupRow): Promise<boolean> {
  const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim();
  const secret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET?.trim() || '';
  if (!webhookUrl) return false;

  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(4500),
      body: JSON.stringify({ secret, ...row }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function POST(request: Request): Promise<Response> {
  let payload: RegisterPayload;
  try {
    payload = (await request.json()) as RegisterPayload;
  } catch {
    return jsonResponse({ error: 'Solicitud inválida.' }, 400);
  }

  const { eventId, eventSnapshot, values } = payload;
  if (!eventId || !values?.names || !values?.email || !values?.phone) {
    return jsonResponse({ error: 'Faltan campos obligatorios.' }, 400);
  }

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const supabaseKey = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  const nowChile = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Santiago',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date());

  let supabaseOutage = false;

  if (supabaseUrl && supabaseKey) {
    try {
      const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/register_for_events`, {
        method: 'POST',
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(7000),
        body: JSON.stringify({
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
          p_marketing_accepted: Boolean(values.marketingAccepted),
        }),
      });

      if (rpcRes.ok) {
        const bundle = (await rpcRes.json()) as {
          bookingGroupId: string;
          tickets: Array<{
            id: string;
            ticketCode: string;
            accessToken: string;
            event: { name: string };
          }>;
        };
        const ticket = bundle.tickets?.[0];
        let mailSent = false;
        let mailError: string | null = null;

        // 1. Live mirror to Google Sheets & 2. Email dispatch via Supabase Edge Function
        // Both must be awaited before returning in Vercel Serverless so the runtime doesn't freeze early.
        if (ticket) {
          const emailHeaders: Record<string, string> = {
            apikey: supabaseKey,
            'Content-Type': 'application/json',
          };
          if (supabaseKey.startsWith('eyJ')) {
            emailHeaders.Authorization = `Bearer ${supabaseKey}`;
          }

          const [, emailResult] = await Promise.allSettled([
            sendToGoogleSheets({
              mode: 'mirror',
              createdAt: nowChile,
              eventName: ticket.event?.name || eventSnapshot?.name || 'Tarde de Novios',
              eventId,
              ticketCode: ticket.ticketCode,
              names: values.names.trim(),
              email: values.email.trim().toLowerCase(),
              phone: values.phone.trim(),
              partySize: values.partySize,
              weddingDate: values.weddingDate || '',
              city: values.city.trim(),
              source: values.source.trim(),
              marketingAccepted: Boolean(values.marketingAccepted),
              comments: values.comments?.trim() || '',
            }),
            fetch(`${supabaseUrl}/functions/v1/send-ticket-email`, {
              method: 'POST',
              headers: emailHeaders,
              signal: AbortSignal.timeout(9000),
              body: JSON.stringify({
                bookingGroupId: bundle.bookingGroupId,
                accessToken: ticket.accessToken,
              }),
            }).then(async (res) => {
              const rawText = await res.text().catch(() => '');
              if (!res.ok) {
                throw new Error(`HTTP ${res.status}: ${rawText}`);
              }
              const data = JSON.parse(rawText || '{}') as { sent?: boolean; skipped?: boolean; reason?: string };
              if (!data.sent) {
                throw new Error(data.reason || rawText || 'Email not sent');
              }
              return true;
            }),
          ]);

          if (emailResult.status === 'fulfilled') {
            mailSent = emailResult.value;
          } else {
            mailError =
              emailResult.reason instanceof Error
                ? emailResult.reason.message
                : String(emailResult.reason);
            console.error('[api/register] send-ticket-email failed:', mailError);
          }
        }

        return jsonResponse({ bundle, mode: 'primary', mailSent, mailError }, 200);
      }

      const errBody = (await rpcRes.json().catch(() => ({}))) as {
        code?: string;
        message?: string;
      };

      // Domain / business errors (duplicate email, closed, capacity full) -> return directly
      if (rpcRes.status >= 400 && rpcRes.status < 500 && rpcRes.status !== 429) {
        return jsonResponse(
          { error: errBody.message || 'No se pudo completar la inscripción.' },
          rpcRes.status,
        );
      }

      // 429 (rate/quota limit) or 5xx -> trigger emergency failover!
      supabaseOutage = true;
    } catch {
      // Network outage or timeout -> trigger emergency failover!
      supabaseOutage = true;
    }
  } else {
    supabaseOutage = true;
  }

  // Emergency Failover: Supabase is down or over quota -> save into Google Sheets Emergency tab
  if (supabaseOutage) {
    const emergencyCode = makeEmergencyCode();
    const savedInSheet = await sendToGoogleSheets({
      mode: 'emergency',
      createdAt: nowChile,
      eventName: eventSnapshot?.name || 'Tarde de Novios',
      eventId,
      ticketCode: emergencyCode,
      names: values.names.trim(),
      email: values.email.trim().toLowerCase(),
      phone: values.phone.trim(),
      partySize: values.partySize,
      weddingDate: values.weddingDate || '',
      city: values.city.trim(),
      source: values.source.trim(),
      marketingAccepted: Boolean(values.marketingAccepted),
      comments: values.comments?.trim() || '',
    });

    if (!savedInSheet) {
      return jsonResponse(
        {
          error:
            'El sistema de inscripciones está temporalmente sobrecargado. Por favor intenta nuevamente en unos minutos.',
        },
        503,
      );
    }

    const fallbackId = crypto.randomUUID();
    const bundle = {
      bookingGroupId: fallbackId,
      tickets: [
        {
          id: fallbackId,
          bookingGroupId: fallbackId,
          ticketCode: emergencyCode,
          accessToken: fallbackId,
          names: values.names.trim(),
          partySize: values.partySize,
          admitted: 0,
          status: 'confirmed',
          event: eventSnapshot || {
            id: eventId,
            name: 'Tarde de Novios',
            city: '',
            location: 'Por confirmar',
            mapsUrl: '',
            startsAt: new Date().toISOString(),
            endsAt: null,
            timezone: 'America/Santiago',
          },
        },
      ],
    };

    return jsonResponse({ bundle, mode: 'emergency' }, 200);
  }

  return jsonResponse({ error: 'Error inesperado.' }, 500);
}
