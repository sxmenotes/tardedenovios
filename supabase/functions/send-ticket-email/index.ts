import { createClient } from 'jsr:@supabase/supabase-js@2';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage } from 'npm:pdf-lib@1.17.1';
import QRCode from 'npm:qrcode@1.5.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const CHILE_TZ = 'America/Santiago';
const MM_TO_PT = 2.83464567;

interface TicketEmailRequest {
  bookingGroupId: string;
  accessToken: string;
}

interface EventRecord {
  name?: string | null;
  city?: string | null;
  location?: string | null;
  maps_url?: string | null;
  starts_at?: string | null;
}

interface RegistrationRow {
  ticket_code: string;
  party_size: number;
  events: EventRecord | EventRecord[] | null;
}

interface BrandPngBytes {
  tdnLogo: Uint8Array | null;
  cimmaBlack: Uint8Array | null;
  cimmaWhite: Uint8Array | null;
  organizerBlack: Uint8Array | null;
  organizerWhite: Uint8Array | null;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sanitizeWinAnsi(value: string): string {
  // Keep printable ASCII, Latin-1 (Spanish accents/ñ/ü/¡/¿/·), and common typographic dashes/quotes.
  return value
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2022]/g, '')
    .trim();
}

function hex(color: string) {
  const clean = color.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidthPt: number,
  maxLines: number,
): string[] {
  const safe = sanitizeWinAnsi(text);
  if (!safe) return [''];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidthPt) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ') !== lines.join(' ')) {
    let last = lines[maxLines - 1];
    while (last.length > 1 && font.widthOfTextAtSize(`${last}...`, size) > maxWidthPt) {
      last = last.slice(0, -1);
    }
    lines[maxLines - 1] = `${last.trimEnd()}...`;
  }
  return lines;
}

async function fetchPngBytes(url: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function loadBrandPngs(siteUrl: string): Promise<BrandPngBytes> {
  if (!siteUrl) {
    return {
      tdnLogo: null,
      cimmaBlack: null,
      cimmaWhite: null,
      organizerBlack: null,
      organizerWhite: null,
    };
  }
  const [tdnLogo, cimmaBlack, cimmaWhite, organizerBlack, organizerWhite] = await Promise.all([
    fetchPngBytes(`${siteUrl}/logo-tdn.png`),
    fetchPngBytes(`${siteUrl}/logo-cimma-black.png`),
    fetchPngBytes(`${siteUrl}/logo-cimma-white.png`),
    fetchPngBytes(`${siteUrl}/logo-black.png`),
    fetchPngBytes(`${siteUrl}/logo-white.png`),
  ]);
  return { tdnLogo, cimmaBlack, cimmaWhite, organizerBlack, organizerWhite };
}

function formatEventDate(startsAt?: string | null) {
  if (!startsAt) {
    return { dateStr: 'Por confirmar', weekdayStr: '', timeStr: '' };
  }
  const d = new Date(startsAt);
  const dateStr = new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: CHILE_TZ,
  }).format(d);
  const rawWeekday = new Intl.DateTimeFormat('es-CL', {
    weekday: 'long',
    timeZone: CHILE_TZ,
  }).format(d);
  const weekdayStr = rawWeekday.charAt(0).toUpperCase() + rawWeekday.slice(1);
  const timeStr = new Intl.DateTimeFormat('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: CHILE_TZ,
  }).format(d);
  return { dateStr, weekdayStr, timeStr };
}

async function buildTicketPdfBase64(
  row: RegistrationRow,
  guestNames: string,
  assets: BrandPngBytes,
): Promise<string> {
  const ev = Array.isArray(row.events) ? row.events[0] : row.events;
  const W_MM = 220;
  const H_MM = 118;
  const SPLIT_X = 148;
  const STUB_W = W_MM - SPLIT_X;
  const STUB_CX = SPLIT_X + STUB_W / 2;

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Pase ${row.ticket_code} - Tardes de Novios`);
  pdf.setSubject(sanitizeWinAnsi(ev?.name || 'Tarde de Novios'));
  pdf.setAuthor('CIMMA · Red de Proveedores del Maule');

  const page = pdf.addPage([W_MM * MM_TO_PT, H_MM * MM_TO_PT]);

  const times = await pdf.embedFont(StandardFonts.TimesRoman);
  const timesBold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const timesItalic = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const timesBoldItalic = await pdf.embedFont(StandardFonts.TimesRomanBoldItalic);
  const helv = await pdf.embedFont(StandardFonts.Helvetica);
  const helvBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const courierBold = await pdf.embedFont(StandardFonts.CourierBold);

  const PAPER = hex('#FAF6EE');
  const PAPER_BADGE = hex('#F1E8D6');
  const DARK_STUB = hex('#131F18');
  const DARK_PLAQUE = hex('#1B2B21');
  const INK = hex('#142018');
  const FOREST_SOFT = hex('#24392B');
  const MUTED = hex('#5D665B');
  const BRASS = hex('#A8894C');
  const BRASS_LIGHT = hex('#CBB78E');
  const HAIRLINE = hex('#E2D6BE');
  const CHAMPAGNE = hex('#E5CBA0');
  const IVORY = hex('#FBF8F1');
  const WHITE = hex('#FFFFFF');
  const SUBTLE_LABEL = hex('#B8C2B5');

  // Top-left coordinate helpers (mm) matching src/lib/ticket-pdf.ts
  const fillRect = (x: number, y: number, w: number, h: number, color: ReturnType<typeof hex>) => {
    page.drawRectangle({
      x: x * MM_TO_PT,
      y: (H_MM - y - h) * MM_TO_PT,
      width: w * MM_TO_PT,
      height: h * MM_TO_PT,
      color,
    });
  };

  const strokeRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    borderColor: ReturnType<typeof hex>,
    borderWidthMm: number,
    fillColor?: ReturnType<typeof hex>,
  ) => {
    page.drawRectangle({
      x: x * MM_TO_PT,
      y: (H_MM - y - h) * MM_TO_PT,
      width: w * MM_TO_PT,
      height: h * MM_TO_PT,
      borderColor,
      borderWidth: borderWidthMm * MM_TO_PT,
      color: fillColor,
    });
  };

  const drawLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: ReturnType<typeof hex>,
    thicknessMm: number,
    dashArray?: number[],
  ) => {
    page.drawLine({
      start: { x: x1 * MM_TO_PT, y: (H_MM - y1) * MM_TO_PT },
      end: { x: x2 * MM_TO_PT, y: (H_MM - y2) * MM_TO_PT },
      color,
      thickness: thicknessMm * MM_TO_PT,
      dashArray: dashArray?.map((v) => v * MM_TO_PT),
    });
  };

  const drawText = (
    text: string,
    x: number,
    y: number,
    font: PDFFont,
    size: number,
    color: ReturnType<typeof hex>,
    align: 'left' | 'center' | 'right' = 'left',
  ) => {
    const clean = sanitizeWinAnsi(text);
    if (!clean) return;
    const widthPt = font.widthOfTextAtSize(clean, size);
    let xPt = x * MM_TO_PT;
    if (align === 'center') xPt -= widthPt / 2;
    if (align === 'right') xPt -= widthPt;
    page.drawText(clean, {
      x: xPt,
      y: (H_MM - y) * MM_TO_PT,
      font,
      size,
      color,
    });
  };

  const drawCornerMark = (x: number, y: number, dx: 1 | -1, dy: 1 | -1, arm = 3.6) => {
    drawLine(x, y, x + dx * arm, y, BRASS, 0.55);
    drawLine(x, y, x, y + dy * arm, BRASS, 0.55);
  };

  const safeEmbedPng = async (bytes: Uint8Array | null): Promise<PDFImage | null> => {
    if (!bytes) return null;
    try {
      return await pdf.embedPng(bytes);
    } catch {
      return null;
    }
  };

  const [tdnImg, cimmaBlackImg, cimmaWhiteImg, orgBlackImg, orgWhiteImg] = await Promise.all([
    safeEmbedPng(assets.tdnLogo),
    safeEmbedPng(assets.cimmaBlack),
    safeEmbedPng(assets.cimmaWhite),
    safeEmbedPng(assets.organizerBlack),
    safeEmbedPng(assets.organizerWhite),
  ]);

  // 1. Base surfaces
  fillRect(0, 0, SPLIT_X, H_MM, PAPER);
  fillRect(SPLIT_X, 0, STUB_W, H_MM, DARK_STUB);

  // Double-ruled stationery frame on left
  strokeRect(5, 5, SPLIT_X - 10, H_MM - 10, BRASS_LIGHT, 0.32);
  strokeRect(7.2, 7.2, SPLIT_X - 14.4, H_MM - 14.4, HAIRLINE, 0.18);

  drawCornerMark(5, 5, 1, 1);
  drawCornerMark(SPLIT_X - 5, 5, -1, 1);
  drawCornerMark(5, H_MM - 5, 1, -1);
  drawCornerMark(SPLIT_X - 5, H_MM - 5, -1, -1);

  // Inner antique gold frame on right VIP stub
  strokeRect(SPLIT_X + 5, 5, STUB_W - 10, H_MM - 10, BRASS, 0.28);

  // Perforated vertical brass seam + die-cut semicircular notches
  drawLine(SPLIT_X, 4.5, SPLIT_X, H_MM - 4.5, BRASS, 0.32, [1.2, 1.5]);
  page.drawCircle({ x: SPLIT_X * MM_TO_PT, y: H_MM * MM_TO_PT, size: 3.1 * MM_TO_PT, color: WHITE });
  page.drawCircle({ x: SPLIT_X * MM_TO_PT, y: 0, size: 3.1 * MM_TO_PT, color: WHITE });

  // 2. Left Sheet — Header Row
  let brandTextX = 12.5;
  if (tdnImg) {
    const logoH = 17.5;
    const logoW = (logoH * tdnImg.width) / tdnImg.height;
    page.drawImage(tdnImg, {
      x: 12 * MM_TO_PT,
      y: (H_MM - 10.5 - logoH) * MM_TO_PT,
      width: logoW * MM_TO_PT,
      height: logoH * MM_TO_PT,
    });
    brandTextX = 12 + logoW + 3.5;
  }

  drawText('TARDES DE NOVIOS', brandTextX, 18.2, times, 13, INK);
  drawText('Pase personal de invitación · Vive la experiencia', brandTextX, 23.4, timesItalic, 8.8, BRASS);

  // Attendance badge
  const partyLabel = row.party_size === 1 ? 'PASE · 1 PERSONA' : `PASE · ${row.party_size} PERSONAS`;
  strokeRect(101.5, 13.5, 34, 8.8, BRASS_LIGHT, 0.25, PAPER_BADGE);
  drawText(partyLabel, 118.5, 18.9, helvBold, 7.2, INK, 'center');

  drawLine(12, 30.5, 135.5, 30.5, HAIRLINE, 0.24);

  // 3. Left Sheet — Couple & Edition
  drawText('INVITACIÓN RESERVADA A NOMBRE DE', 12, 36.8, helvBold, 6.3, BRASS);

  let nameSize = 19.5;
  let nameLines: string[] = [];
  while (nameSize >= 12.5) {
    nameLines = wrapText(guestNames, timesBold, nameSize, 122 * MM_TO_PT, 2);
    if (nameLines.length <= 2) break;
    nameSize -= 1;
  }
  const lineStepMm = nameSize * 0.3528 * 1.15;
  nameLines.forEach((line, idx) => {
    drawText(line, 12, 44.2 + idx * lineStepMm, timesBold, nameSize, INK);
  });

  const afterNamesY = 44.2 + (nameLines.length - 1) * lineStepMm;
  const editionBlockY = Math.max(55.5, afterNamesY + 7.5);

  drawText('EDICIÓN CONVOCADA', 12, editionBlockY, helvBold, 6.3, BRASS);
  const editionName = ev?.name || 'Tarde de Novios';
  const editionLines = wrapText(editionName, timesBoldItalic, 13, 122 * MM_TO_PT, 2);
  editionLines.forEach((line, idx) => {
    drawText(line, 12, editionBlockY + 5.8 + idx * 5.4, timesBoldItalic, 13, FOREST_SOFT);
  });

  // 4. Left Sheet — Date & Venue Grid
  const gridTopY = 78.5;
  drawLine(12, gridTopY, 135.5, gridTopY, HAIRLINE, 0.22);
  drawLine(70, gridTopY + 2.5, 70, 96.5, HAIRLINE, 0.22);

  const { dateStr, weekdayStr, timeStr } = formatEventDate(ev?.starts_at);
  drawText('FECHA Y HORARIO', 12, gridTopY + 5, helvBold, 6, BRASS);
  drawText(dateStr, 12, gridTopY + 10.2, timesBold, 9.8, INK);
  if (weekdayStr && timeStr) {
    drawText(`${weekdayStr} · ${timeStr} h (Chile)`, 12, gridTopY + 14.8, helv, 7.8, MUTED);
  }

  drawText('LUGAR DEL ENCUENTRO', 74, gridTopY + 5, helvBold, 6, BRASS);
  const fullVenue = ev?.city
    ? `${ev.location || ''} · ${ev.city}`
    : ev?.location || 'Por confirmar';
  const venueLines = wrapText(fullVenue, times, 9.4, 61 * MM_TO_PT, 2);
  venueLines.forEach((line, idx) => {
    drawText(line, 74, gridTopY + 10.2 + idx * 4.2, times, 9.4, INK);
  });

  // 5. Left Sheet — Colophon (CIMMA first, then Red de Proveedores del Maule)
  drawLine(12, 99.5, 135.5, 99.5, HAIRLINE, 0.22);
  let orgTextX = 12;
  if (cimmaBlackImg) {
    const cH = 7.6;
    const cW = (cH * cimmaBlackImg.width) / cimmaBlackImg.height;
    page.drawImage(cimmaBlackImg, {
      x: orgTextX * MM_TO_PT,
      y: (H_MM - 101.5 - cH) * MM_TO_PT,
      width: cW * MM_TO_PT,
      height: cH * MM_TO_PT,
    });
    orgTextX += cW + 2.5;
  }
  if (orgBlackImg) {
    const orgH = 7.6;
    const orgW = (orgH * orgBlackImg.width) / orgBlackImg.height;
    page.drawImage(orgBlackImg, {
      x: orgTextX * MM_TO_PT,
      y: (H_MM - 101.5 - orgH) * MM_TO_PT,
      width: orgW * MM_TO_PT,
      height: orgH * MM_TO_PT,
    });
    orgTextX += orgW + 2.8;
  }

  drawText('ORGANIZA CIMMA · RED DE PROVEEDORES DEL MAULE', orgTextX, 106.2, helvBold, 5.2, MUTED);
  drawText('Ingreso conjunto o por separado', 135.5, 106.2, timesItalic, 7.4, BRASS, 'right');

  // 6. Right VIP Stub — Vector QR + Code Plaque + White Seal
  drawText('CONTROL DE ACCESO', STUB_CX, 13.5, helvBold, 6.3, CHAMPAGNE, 'center');
  drawLine(STUB_CX - 11, 16, STUB_CX + 11, 16, BRASS, 0.25);

  const qrBoxSize = 50;
  const qrBoxX = STUB_CX - qrBoxSize / 2;
  const qrBoxY = 19.5;
  strokeRect(qrBoxX - 1.2, qrBoxY - 1.2, qrBoxSize + 2.4, qrBoxSize + 2.4, BRASS, 0.26);
  fillRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, WHITE);

  // Draw crisp vector QR code matrix (zero canvas dependency)
  const qr = QRCode.create(row.ticket_code, { errorCorrectionLevel: 'M' });
  const moduleCount = qr.modules.size;
  const qrQuietPad = 2.6;
  const qrDrawable = qrBoxSize - qrQuietPad * 2;
  const cell = qrDrawable / moduleCount;

  for (let r = 0; r < moduleCount; r++) {
    for (let c = 0; c < moduleCount; c++) {
      if (qr.modules.get(r, c)) {
        fillRect(
          qrBoxX + qrQuietPad + c * cell,
          qrBoxY + qrQuietPad + r * cell,
          cell + 0.04,
          cell + 0.04,
          DARK_STUB,
        );
      }
    }
  }

  drawText('CÓDIGO DE ENTRADA', STUB_CX, 77.5, helvBold, 5.8, SUBTLE_LABEL, 'center');
  strokeRect(STUB_CX - 26, 80, 52, 10.5, BRASS, 0.28, DARK_PLAQUE);
  drawText(row.ticket_code, STUB_CX, 86.6, courierBold, 10.8, IVORY, 'center');

  const whiteMarks: Array<{ img: PDFImage; h: number }> = [];
  if (cimmaWhiteImg) whiteMarks.push({ img: cimmaWhiteImg, h: 9.2 });
  if (orgWhiteImg) whiteMarks.push({ img: orgWhiteImg, h: 9.2 });

  if (whiteMarks.length > 0) {
    const measured = whiteMarks.map((m) => ({
      img: m.img,
      h: m.h,
      w: (m.h * m.img.width) / m.img.height,
    }));
    const gap = 3.5;
    const totalW = measured.reduce((s, m) => s + m.w, 0) + gap * (measured.length - 1);
    let cursorX = STUB_CX - totalW / 2;
    for (const m of measured) {
      page.drawImage(m.img, {
        x: cursorX * MM_TO_PT,
        y: (H_MM - 95.8 - m.h) * MM_TO_PT,
        width: m.w * MM_TO_PT,
        height: m.h * MM_TO_PT,
      });
      cursorX += m.w + gap;
    }
  } else {
    drawText('CIMMA · Red de Proveedores del Maule', STUB_CX, 102, timesItalic, 6.8, CHAMPAGNE, 'center');
  }

  const pdfBytes = await pdf.save();
  return uint8ToBase64(pdfBytes);
}

Deno.serve(async (req: Request) => {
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
  const siteUrl = (
    Deno.env.get('PUBLIC_SITE_URL') || 'https://tardedenovios.vercel.app'
  ).replace(/\/$/, '');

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
      .select('ticket_code, party_size, events(name, city, location, maps_url, starts_at)')
      .eq('booking_group_id', bookingGroupId)
      .eq('status', 'confirmed');

    if (error || !rows?.length) {
      return new Response(JSON.stringify({ error: 'No active tickets found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const typedRows = rows as unknown as RegistrationRow[];
    const primaryRow = typedRows[0];
    const primaryEvent = Array.isArray(primaryRow.events) ? primaryRow.events[0] : primaryRow.events;
    const primaryEventName = primaryEvent?.name || 'Tarde de Novios';

    // Ticket viewer route uses accessToken (/entrada/:token)
    const bundleUrl = siteUrl ? `${siteUrl}/entrada/${encodeURIComponent(accessToken)}` : '';

    // Load brand PNGs once: used both for PDF generation and inline CID email images
    // (avoids external image URL domain mismatch warnings in Resend / Gmail)
    const brandPngs = await loadBrandPngs(siteUrl);

    const tdnLogoSrc = brandPngs.tdnLogo ? 'cid:logo-tdn' : '';
    const cimmaWhiteLogoSrc = brandPngs.cimmaWhite ? 'cid:logo-cimma-white' : '';
    const cimmaBlackLogoSrc = brandPngs.cimmaBlack ? 'cid:logo-cimma-black' : '';
    const orgWhiteLogoSrc = brandPngs.organizerWhite ? 'cid:logo-white' : '';
    const orgBlackLogoSrc = brandPngs.organizerBlack ? 'cid:logo-black' : '';

    const attachments: Array<{ filename: string; content: string; content_id?: string }> = [];
    if (brandPngs.tdnLogo) {
      attachments.push({
        filename: 'logo-tdn.png',
        content: uint8ToBase64(brandPngs.tdnLogo),
        content_id: 'logo-tdn',
      });
    }
    if (brandPngs.cimmaWhite) {
      attachments.push({
        filename: 'logo-cimma-white.png',
        content: uint8ToBase64(brandPngs.cimmaWhite),
        content_id: 'logo-cimma-white',
      });
    }
    if (brandPngs.cimmaBlack) {
      attachments.push({
        filename: 'logo-cimma-black.png',
        content: uint8ToBase64(brandPngs.cimmaBlack),
        content_id: 'logo-cimma-black',
      });
    }
    if (brandPngs.organizerWhite) {
      attachments.push({
        filename: 'logo-white.png',
        content: uint8ToBase64(brandPngs.organizerWhite),
        content_id: 'logo-white',
      });
    }
    if (brandPngs.organizerBlack) {
      attachments.push({
        filename: 'logo-black.png',
        content: uint8ToBase64(brandPngs.organizerBlack),
        content_id: 'logo-black',
      });
    }

    let hasPdfAttachment = false;
    try {
      const pdfResults = await Promise.allSettled(
        typedRows.map(async (row) => {
          const content = await buildTicketPdfBase64(row, verified.names, brandPngs);
          const safeCode = row.ticket_code.replace(/[^A-Za-z0-9-]/g, '');
          return { filename: `pase-${safeCode}.pdf`, content };
        }),
      );
      for (const result of pdfResults) {
        if (result.status === 'fulfilled') {
          attachments.push(result.value);
          hasPdfAttachment = true;
        }
      }
    } catch {
      // Never block email delivery if PDF generation fails unexpectedly
    }

    const itemsHtml = typedRows
      .map((row) => {
        const ev = Array.isArray(row.events) ? row.events[0] : row.events;
        const { dateStr, weekdayStr, timeStr } = formatEventDate(ev?.starts_at);
        const venueParts = [ev?.location, ev?.city].filter(Boolean).join(' · ');
        const partyLabel = row.party_size === 1 ? '1 persona' : `${row.party_size} personas`;

        return `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #CBB78E;border-radius:14px;background:#FFFFFF;margin:16px 0;overflow:hidden;">
          <tr>
            <td style="padding:20px 22px 16px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:top;">
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#A8894C;">Edición confirmada</div>
                    <div style="font-family:Georgia,'Times New Roman',serif;font-size:21px;font-style:italic;font-weight:700;color:#142018;margin:4px 0 0;line-height:1.25;">${escapeHtml(ev?.name ?? 'Tarde de Novios')}</div>
                  </td>
                  <td style="vertical-align:top;text-align:right;white-space:nowrap;">
                    <span style="display:inline-block;background:#F1E8D6;border:1px solid #CBB78E;color:#142018;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;padding:5px 10px;border-radius:6px;">${escapeHtml(partyLabel)}</span>
                  </td>
                </tr>
              </table>

              <div style="height:1px;background:#E2D6BE;margin:16px 0;"></div>

              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="width:50%;vertical-align:top;padding-right:10px;">
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#A8894C;">Fecha y hora</div>
                    <div style="font-family:Georgia,'Times New Roman',serif;font-size:15px;font-weight:700;color:#142018;margin-top:4px;">${escapeHtml(dateStr)}</div>
                    ${
                      weekdayStr && timeStr
                        ? `<div style="font-size:12px;color:#5D665B;margin-top:2px;">${escapeHtml(weekdayStr)} · ${escapeHtml(timeStr)} h</div>`
                        : ''
                    }
                  </td>
                  <td style="width:50%;vertical-align:top;padding-left:10px;border-left:1px solid #EAE0CC;">
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#A8894C;">Lugar</div>
                    <div style="font-family:Georgia,'Times New Roman',serif;font-size:14px;color:#142018;margin-top:4px;line-height:1.35;">${escapeHtml(venueParts || 'Por confirmar')}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background:#131F18;padding:14px 22px;border-top:1px dashed #A8894C;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#E5CBA0;">Código de entrada</div>
                    <div style="font-family:'Courier New',Courier,monospace;font-size:18px;font-weight:700;color:#FBF8F1;letter-spacing:0.08em;margin-top:2px;">${escapeHtml(row.ticket_code)}</div>
                  </td>
                  <td style="vertical-align:middle;text-align:right;font-size:11px;color:#B8C2B5;">
                    ${hasPdfAttachment ? 'PDF adjunto en este correo' : 'Código válido en recepción'}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>`;
      })
      .join('');

    const safeNames = escapeHtml(verified.names);
    const hasAttachment = hasPdfAttachment;
    const preheader = hasAttachment
      ? `Tu entrada PDF y código QR para ${primaryEventName} ya están listos.`
      : `Tu pase y código QR para ${primaryEventName} ya están confirmados.`;

    const subject =
      typedRows.length === 1
        ? `Tu pase está listo · ${primaryEventName} | Tardes de Novios`
        : `Tus ${typedRows.length} pases están listos · Tardes de Novios`;

    const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:#F2ECE0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#142018;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2ECE0;padding:28px 14px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FAF6EE;border:1px solid #E2D6BE;border-radius:20px;overflow:hidden;box-shadow:0 8px 30px rgba(19,31,24,0.08);">
            <!-- Deep Forest Editorial Header -->
            <tr>
              <td style="background:#131F18;padding:30px 28px 26px;text-align:center;border-bottom:2px solid #A8894C;">
                ${
                  tdnLogoSrc
                    ? `<div style="display:inline-block;background:#FAF6EE;border-radius:999px;padding:8px;border:1px solid #A8894C;margin-bottom:14px;">
                        <img src="${tdnLogoSrc}" alt="Tardes de Novios" width="64" height="64" style="display:block;width:64px;height:64px;object-fit:contain;" />
                       </div>`
                    : ''
                }
                <div style="font-size:10px;font-weight:700;letter-spacing:0.22em;text-transform:uppercase;color:#E5CBA0;">CIMMA · Red de Proveedores del Maule</div>
                <h1 style="font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:30px;line-height:1.18;color:#FBF8F1;margin:10px 0 8px;">¡Nos vemos en<br /><span style="font-style:italic;color:#E5CBA0;">Tardes de Novios!</span></h1>
                ${
                  cimmaWhiteLogoSrc || orgWhiteLogoSrc
                    ? `<div style="margin-top:14px;">
                        ${
                          cimmaWhiteLogoSrc
                            ? `<img src="${cimmaWhiteLogoSrc}" alt="CIMMA" height="24" style="display:inline-block;vertical-align:middle;height:24px;width:auto;opacity:0.92;margin:0 8px;" />`
                            : ''
                        }
                        ${
                          orgWhiteLogoSrc
                            ? `<img src="${orgWhiteLogoSrc}" alt="Red de Proveedores del Maule" height="24" style="display:inline-block;vertical-align:middle;height:24px;width:auto;opacity:0.92;margin:0 8px;" />`
                            : ''
                        }
                       </div>`
                    : ''
                }
              </td>
            </tr>

            <!-- Main Content -->
            <tr>
              <td style="padding:30px 28px 24px;">
                <p style="margin:0 0 12px;font-size:16px;line-height:1.6;color:#142018;">
                  Hola <strong>${safeNames}</strong>,
                </p>
                <p style="margin:0 0 18px;font-size:14.5px;line-height:1.65;color:#3E4A41;">
                  Tu inscripción quedó confirmada con éxito. ${
                    hasAttachment
                      ? 'Adjuntamos tu <strong>entrada oficial en PDF</strong> lista para llevar en tu celular o imprimir, y aquí tienes el resumen de tu pase:'
                      : 'Aquí tienes el resumen de tu pase y el acceso directo a tu código QR:'
                  }
                </p>

                ${itemsHtml}

                ${
                  bundleUrl
                    ? `<div style="text-align:center;margin:26px 0 22px;">
                        <a href="${escapeHtml(bundleUrl)}" style="display:inline-block;background:#131F18;color:#E5CBA0;text-decoration:none;font-size:14px;font-weight:600;letter-spacing:0.03em;padding:14px 28px;border-radius:999px;border:1px solid #A8894C;">
                          Ver y descargar mi entrada QR
                        </a>
                       </div>`
                    : ''
                }

                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1E8D6;border-radius:12px;border:1px solid #E2D6BE;margin-top:8px;">
                  <tr>
                    <td style="padding:14px 18px;font-size:12.5px;line-height:1.6;color:#3E4A41;">
                      <strong style="color:#142018;">Para el día del evento:</strong><br />
                      &bull; Presenta tu <strong>código QR</strong> (desde el PDF adjunto o el enlace) o tu código de entrada en recepción.<br />
                      &bull; Si asisten más de una persona con este pase, pueden ingresar <strong>juntos o por separado</strong>.
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Colophon Footer -->
            <tr>
              <td style="padding:20px 28px 26px;border-top:1px solid #E2D6BE;text-align:center;background:#F6F0E3;">
                ${
                  cimmaBlackLogoSrc || orgBlackLogoSrc
                    ? `<div style="margin-bottom:10px;">
                        ${
                          cimmaBlackLogoSrc
                            ? `<img src="${cimmaBlackLogoSrc}" alt="CIMMA" height="26" style="display:inline-block;vertical-align:middle;height:26px;width:auto;opacity:0.82;margin:0 8px;" />`
                            : ''
                        }
                        ${
                          orgBlackLogoSrc
                            ? `<img src="${orgBlackLogoSrc}" alt="Red de Proveedores del Maule" height="26" style="display:inline-block;vertical-align:middle;height:26px;width:auto;opacity:0.82;margin:0 8px;" />`
                            : ''
                        }
                       </div>`
                    : ''
                }
                <div style="font-size:11px;color:#5D665B;line-height:1.5;">
                  Organiza <strong>CIMMA · Red de Proveedores del Maule</strong> · Tardes de Novios<br />
                  Este es un correo automático de confirmación de asistencia.
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    const resendPayload: Record<string, unknown> = {
      from: mailFrom,
      to: [verified.email],
      subject,
      html,
    };
    if (attachments.length > 0) {
      resendPayload.attachments = attachments;
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `booking-${bookingGroupId}`,
      },
      body: JSON.stringify(resendPayload),
    });

    if (!res.ok) {
      const text = await res.text();
      return new Response(JSON.stringify({ sent: false, error: text }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ sent: true, pdfAttached: attachments.length > 0 }), {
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
