import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface TicketEmailRequest {
  bookingGroupId: string;
  accessToken: string;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const resendKey = Deno.env.get('RESEND_API_KEY');
  const mailFrom = Deno.env.get('MAIL_FROM') || 'Tardes de Novios <entradas@tardesdenovios.cl>';
  const siteUrl = (Deno.env.get('PUBLIC_SITE_URL') || '').replace(/\/$/, '');

  if (!resendKey) {
    return new Response(JSON.stringify({ skipped: true, reason: 'RESEND_API_KEY not configured' }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const { bookingGroupId, accessToken } = (await req.json()) as TicketEmailRequest;
    if (!bookingGroupId || !accessToken) {
      return new Response(JSON.stringify({ error: 'Missing credentials' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verify bookingGroupId + accessToken directly against the database (prevents email relay abuse)
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    const { data: verified } = await admin
      .from('registrations')
      .select('booking_group_id, email, names')
      .eq('booking_group_id', bookingGroupId)
      .eq('access_token', accessToken)
      .eq('status', 'confirmed')
      .maybeSingle();

    if (!verified) {
      return new Response(JSON.stringify({ error: 'Unauthorized booking reference' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: rows, error } = await admin
      .from('registrations')
      .select('ticket_code, party_size, events(name, location, starts_at)')
      .eq('booking_group_id', bookingGroupId)
      .eq('status', 'confirmed');

    if (error || !rows?.length) {
      return new Response(JSON.stringify({ error: 'No active tickets found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const bundleUrl = siteUrl ? `${siteUrl}/entrada/${bookingGroupId}` : '';

    const itemsHtml = rows
      .map((row) => {
        const ev = Array.isArray(row.events) ? row.events[0] : row.events;
        const dateStr = ev?.starts_at
          ? new Intl.DateTimeFormat('es-CL', {
              dateStyle: 'long',
              timeStyle: 'short',
              timeZone: 'America/Santiago',
            }).format(new Date(ev.starts_at))
          : '';
        return `
        <div style="border:1px solid #e3dac7;border-radius:12px;padding:16px;margin:12px 0;background:#fffdf8;">
          <div style="font-size:12px;color:#6c7264;text-transform:uppercase;letter-spacing:0.08em;">Edición</div>
          <div style="font-size:18px;font-weight:600;color:#263b2e;margin:4px 0;">${ev?.name ?? 'Tarde de Novios'}</div>
          <div style="font-size:14px;color:#415c45;">${dateStr} · ${ev?.location ?? ''}</div>
          <div style="margin-top:10px;font-family:monospace;font-size:15px;font-weight:700;color:#263b2e;background:#edf0e6;display:inline-block;padding:6px 12px;border-radius:6px;">
            ${row.ticket_code} (${row.party_size} ${row.party_size === 1 ? 'persona' : 'personas'})
          </div>
        </div>`;
      })
      .join('');

    const html = `
      <div style="font-family:Inter,system-ui,sans-serif;max-width:600px;margin:0 auto;background:#fbf7ef;padding:32px;border-radius:16px;color:#263b2e;">
        <p style="font-size:11px;letter-spacing:0.15em;text-transform:uppercase;color:#8b7358;margin:0;">Red de Proveedores del Maule</p>
        <h1 style="font-family:Georgia,serif;font-weight:500;font-size:28px;margin:8px 0 16px;">¡Nos vemos en Tardes de Novios!</h1>
        <p style="line-height:1.6;">Hola <strong>${verified.names}</strong>, confirmamos tu inscripción a ${
          rows.length === 1 ? 'la siguiente edición' : `las siguientes ${rows.length} ediciones`
        }:</p>
        ${itemsHtml}
        ${
          bundleUrl
            ? `<p style="margin-top:24px;"><a href="${bundleUrl}" style="display:inline-block;background:#36563e;color:#fff;text-decoration:none;padding:12px 24px;border-radius:999px;font-weight:600;">Ver y descargar mis entradas QR</a></p>`
            : ''
        }
        <p style="font-size:12px;color:#6c7264;margin-top:28px;">Presenta tu código QR o ID de ticket en recepción. Pueden ingresar juntos o por separado.</p>
      </div>
    `;

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `booking-${bookingGroupId}`,
      },
      body: JSON.stringify({
        from: mailFrom,
        to: [verified.email],
        subject:
          rows.length === 1
            ? `Tu entrada · Tardes de Novios`
            : `Tus ${rows.length} entradas · Tardes de Novios`,
        html,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      return new Response(JSON.stringify({ sent: false, error: text }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ sent: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ sent: false, error: String(err) }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
