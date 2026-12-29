import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import type { TicketPass } from '@/types/domain';
import { CHILE_TIMEZONE } from '@/lib/dates';

export async function generateTicketQrDataUrl(ticketCode: string): Promise<string> {
  return QRCode.toDataURL(ticketCode, {
    width: 480,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#131f18',
      light: '#ffffff',
    },
  });
}

export interface PdfBrandAssets {
  tdnLogo: string | null;
  cimmaBlack: string | null;
  cimmaWhite: string | null;
  organizerBlack: string | null;
  organizerWhite: string | null;
}

const assetCache: Partial<PdfBrandAssets> = {};

async function fetchAsDataUrl(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error(`Failed to read ${url}`));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function loadBrandAssets(): Promise<PdfBrandAssets> {
  const [tdnLogo, cimmaBlack, cimmaWhite, organizerBlack, organizerWhite] = await Promise.all([
    assetCache.tdnLogo !== undefined ? assetCache.tdnLogo : fetchAsDataUrl('/logo-tdn.png'),
    assetCache.cimmaBlack !== undefined
      ? assetCache.cimmaBlack
      : fetchAsDataUrl('/logo-cimma-black.png'),
    assetCache.cimmaWhite !== undefined
      ? assetCache.cimmaWhite
      : fetchAsDataUrl('/logo-cimma-white.png'),
    assetCache.organizerBlack !== undefined
      ? assetCache.organizerBlack
      : fetchAsDataUrl('/logo-black.png'),
    assetCache.organizerWhite !== undefined
      ? assetCache.organizerWhite
      : fetchAsDataUrl('/logo-white.png'),
  ]);
  assetCache.tdnLogo = tdnLogo;
  assetCache.cimmaBlack = cimmaBlack;
  assetCache.cimmaWhite = cimmaWhite;
  assetCache.organizerBlack = organizerBlack;
  assetCache.organizerWhite = organizerWhite;
  return { tdnLogo, cimmaBlack, cimmaWhite, organizerBlack, organizerWhite };
}

function drawCornerMark(
  doc: jsPDF,
  x: number,
  y: number,
  dx: 1 | -1,
  dy: 1 | -1,
  arm = 3.6,
) {
  doc.line(x, y, x + dx * arm, y);
  doc.line(x, y, x, y + dy * arm);
}

/**
 * Draws a single haute-couture 220 × 118 mm editorial wedding pass page:
 * - Left (0..148 mm): Warm cotton stationery invitation with double brass frame, TDN botanical seal,
 *   editorial serif guest & edition lockup, two-column date/venue grid, and black-silhouette organizer mark.
 * - Right (148..220 mm): Deep forest-espresso VIP stub with perforated notched seam, gold-pedestal QR,
 *   monospaced access plaque, and white-silhouette organizer seal.
 */
export async function drawTicketPage(
  doc: jsPDF,
  ticket: TicketPass,
  assets: PdfBrandAssets,
): Promise<void> {
  const W = 220;
  const H = 118;
  const SPLIT_X = 148;
  const STUB_W = W - SPLIT_X;
  const STUB_CX = SPLIT_X + STUB_W / 2; // 184

  const PAPER = '#FAF6EE';
  const PAPER_BADGE = '#F1E8D6';
  const DARK_STUB = '#131F18';
  const DARK_PLAQUE = '#1B2B21';
  const INK = '#142018';
  const FOREST_SOFT = '#24392B';
  const MUTED = '#5D665B';
  const BRASS = '#A8894C';
  const BRASS_LIGHT = '#CBB78E';
  const HAIRLINE = '#E2D6BE';
  const CHAMPAGNE = '#E5CBA0';
  const IVORY = '#FBF8F1';

  const qrDataUrl = await generateTicketQrDataUrl(ticket.ticketCode);

  const startDate = new Date(ticket.event.startsAt);
  const dateStr = new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: CHILE_TIMEZONE,
  }).format(startDate);
  const weekdayStr = new Intl.DateTimeFormat('es-CL', {
    weekday: 'long',
    timeZone: CHILE_TIMEZONE,
  }).format(startDate);
  const timeStr = new Intl.DateTimeFormat('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: CHILE_TIMEZONE,
  }).format(startDate);

  // ---------------------------------------------------------------------------
  // 1. Base Surfaces (Warm Cotton Left + Deep Espresso-Forest Right Stub)
  // ---------------------------------------------------------------------------
  doc.setFillColor(PAPER);
  doc.rect(0, 0, SPLIT_X, H, 'F');

  doc.setFillColor(DARK_STUB);
  doc.rect(SPLIT_X, 0, STUB_W, H, 'F');

  // Double-ruled stationery frame on left cotton sheet
  doc.setDrawColor(BRASS_LIGHT);
  doc.setLineWidth(0.32);
  doc.rect(5, 5, SPLIT_X - 10, H - 10, 'S');

  doc.setDrawColor(HAIRLINE);
  doc.setLineWidth(0.18);
  doc.rect(7.2, 7.2, SPLIT_X - 14.4, H - 14.4, 'S');

  // Sculpted brass corner L-accents on left sheet
  doc.setDrawColor(BRASS);
  doc.setLineWidth(0.55);
  drawCornerMark(doc, 5, 5, 1, 1);
  drawCornerMark(doc, SPLIT_X - 5, 5, -1, 1);
  drawCornerMark(doc, 5, H - 5, 1, -1);
  drawCornerMark(doc, SPLIT_X - 5, H - 5, -1, -1);

  // Inner antique gold frame on right dark VIP stub
  doc.setDrawColor(BRASS);
  doc.setLineWidth(0.28);
  doc.rect(SPLIT_X + 5, 5, STUB_W - 10, H - 10, 'S');

  // Perforated vertical brass seam + die-cut semicircular ticket notches
  doc.setDrawColor(BRASS);
  doc.setLineWidth(0.32);
  doc.setLineDashPattern([1.2, 1.5], 0);
  doc.line(SPLIT_X, 4.5, SPLIT_X, H - 4.5);
  doc.setLineDashPattern([], 0);

  doc.setFillColor('#FFFFFF');
  doc.circle(SPLIT_X, 0, 3.1, 'F');
  doc.circle(SPLIT_X, H, 3.1, 'F');

  // ---------------------------------------------------------------------------
  // 2. Left Cotton Sheet — Header Row (TDN Botanical Seal + Attendance Plaque)
  // ---------------------------------------------------------------------------
  let brandTextX = 12.5;
  if (assets.tdnLogo) {
    try {
      const props = doc.getImageProperties(assets.tdnLogo);
      const logoH = 17.5;
      const logoW = (logoH * props.width) / props.height;
      doc.addImage(assets.tdnLogo, 'PNG', 12, 10.5, logoW, logoH);
      brandTextX = 12 + logoW + 3.5;
    } catch {
      // Fallback to text-only header if logo fails
    }
  }

  doc.setFont('times', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(INK);
  doc.text('TARDES DE NOVIOS', brandTextX, 18.2);

  doc.setFont('times', 'italic');
  doc.setFontSize(8.8);
  doc.setTextColor(BRASS);
  doc.text('Pase personal de invitación · Vive la experiencia', brandTextX, 23.4);

  // Attendance badge top-right of left sheet
  const partyLabel =
    ticket.partySize === 1 ? 'PASE · 1 PERSONA' : `PASE · ${ticket.partySize} PERSONAS`;
  doc.setFillColor(PAPER_BADGE);
  doc.setDrawColor(BRASS_LIGHT);
  doc.setLineWidth(0.25);
  doc.rect(101.5, 13.5, 34, 8.8, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(INK);
  doc.text(partyLabel, 118.5, 18.9, { align: 'center' });

  // Header divider hairline
  doc.setDrawColor(HAIRLINE);
  doc.setLineWidth(0.24);
  doc.line(12, 30.5, 135.5, 30.5);

  // ---------------------------------------------------------------------------
  // 3. Left Cotton Sheet — Invited Couple & Edition Centerpiece
  // ---------------------------------------------------------------------------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.3);
  doc.setTextColor(BRASS);
  doc.text('INVITACIÓN RESERVADA A NOMBRE DE', 12, 36.8);

  // Auto-fit couple names up to 2 lines cleanly
  let nameSize = 19.5;
  let nameLines: string[] = [];
  while (nameSize >= 12.5) {
    doc.setFont('times', 'bold');
    doc.setFontSize(nameSize);
    nameLines = doc.splitTextToSize(ticket.names, 122) as string[];
    if (nameLines.length <= 2) break;
    nameSize -= 1;
  }
  if (nameLines.length > 2) {
    nameLines = [nameLines[0], `${nameLines[1].slice(0, -1)}…`];
  }

  doc.setFont('times', 'bold');
  doc.setFontSize(nameSize);
  doc.setTextColor(INK);
  doc.text(nameLines, 12, 44.2, { lineHeightFactor: 1.12 });

  const afterNamesY = 44.2 + (nameLines.length - 1) * (nameSize * 0.3528 * 1.12);
  const editionBlockY = Math.max(55.5, afterNamesY + 7.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.3);
  doc.setTextColor(BRASS);
  doc.text('EDICIÓN CONVOCADA', 12, editionBlockY);

  let editionSize = 13.5;
  let editionLines: string[] = [];
  while (editionSize >= 10.5) {
    doc.setFont('times', 'bolditalic');
    doc.setFontSize(editionSize);
    editionLines = doc.splitTextToSize(ticket.event.name, 122) as string[];
    if (editionLines.length <= 1 || editionSize <= 10.5) break;
    editionSize -= 0.75;
  }
  editionLines = editionLines.slice(0, 2);

  doc.setFont('times', 'bolditalic');
  doc.setFontSize(editionSize);
  doc.setTextColor(FOREST_SOFT);
  doc.text(editionLines, 12, editionBlockY + 5.8, { lineHeightFactor: 1.12 });

  // ---------------------------------------------------------------------------
  // 4. Left Cotton Sheet — Architectural Date & Location Grid
  // ---------------------------------------------------------------------------
  const gridTopY = 78.5;
  doc.setDrawColor(HAIRLINE);
  doc.setLineWidth(0.22);
  doc.line(12, gridTopY, 135.5, gridTopY);
  doc.line(70, gridTopY + 2.5, 70, 96.5);

  // Col 1: Fecha y horario
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.setTextColor(BRASS);
  doc.text('FECHA Y HORARIO', 12, gridTopY + 5);

  doc.setFont('times', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(INK);
  doc.text(dateStr, 12, gridTopY + 10.2);

  const capitalizedWeekday = weekdayStr.charAt(0).toUpperCase() + weekdayStr.slice(1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(MUTED);
  doc.text(`${capitalizedWeekday} · ${timeStr} h (Chile)`, 12, gridTopY + 14.8);

  // Col 2: Ubicación
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.setTextColor(BRASS);
  doc.text('LUGAR DEL ENCUENTRO', 74, gridTopY + 5);

  const fullVenue = ticket.event.city
    ? `${ticket.event.location} · ${ticket.event.city}`
    : ticket.event.location;
  doc.setFont('times', 'normal');
  doc.setFontSize(9.4);
  doc.setTextColor(INK);
  const venueLines = (doc.splitTextToSize(fullVenue, 61) as string[]).slice(0, 2);
  doc.text(venueLines, 74, gridTopY + 10.2, { lineHeightFactor: 1.18 });

  // ---------------------------------------------------------------------------
  // 5. Left Cotton Sheet — Bottom Colophon (CIMMA first, then Red de Proveedores)
  // ---------------------------------------------------------------------------
  doc.setDrawColor(HAIRLINE);
  doc.setLineWidth(0.22);
  doc.line(12, 99.5, 135.5, 99.5);

  let orgTextX = 12;
  if (assets.cimmaBlack) {
    try {
      const props = doc.getImageProperties(assets.cimmaBlack);
      const cH = 7.6;
      const cW = (cH * props.width) / props.height;
      doc.addImage(assets.cimmaBlack, 'PNG', orgTextX, 101.5, cW, cH);
      orgTextX += cW + 2.5;
    } catch {
      // ignore
    }
  }
  if (assets.organizerBlack) {
    try {
      const props = doc.getImageProperties(assets.organizerBlack);
      const orgH = 7.6;
      const orgW = (orgH * props.width) / props.height;
      doc.addImage(assets.organizerBlack, 'PNG', orgTextX, 101.5, orgW, orgH);
      orgTextX += orgW + 2.8;
    } catch {
      // ignore
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.2);
  doc.setTextColor(MUTED);
  doc.text('ORGANIZA CIMMA · RED DE PROVEEDORES DEL MAULE', orgTextX, 106.2);

  doc.setFont('times', 'italic');
  doc.setFontSize(7.4);
  doc.setTextColor(BRASS);
  doc.text('Ingreso conjunto o por separado', 135.5, 106.2, { align: 'right' });

  // ---------------------------------------------------------------------------
  // 6. Right Dark VIP Stub — Gold-Framed QR Pedestal, Code Plaque & White Seal
  // ---------------------------------------------------------------------------
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.3);
  doc.setTextColor(CHAMPAGNE);
  doc.text('CONTROL DE ACCESO', STUB_CX, 13.5, { align: 'center' });

  doc.setDrawColor(BRASS);
  doc.setLineWidth(0.25);
  doc.line(STUB_CX - 11, 16, STUB_CX + 11, 16);

  // Outer gold hairline around QR pedestal
  const qrBoxSize = 50;
  const qrBoxX = STUB_CX - qrBoxSize / 2;
  const qrBoxY = 19.5;

  doc.setDrawColor(BRASS);
  doc.setLineWidth(0.26);
  doc.rect(qrBoxX - 1.2, qrBoxY - 1.2, qrBoxSize + 2.4, qrBoxSize + 2.4, 'S');

  doc.setFillColor('#FFFFFF');
  doc.rect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 'F');
  doc.addImage(qrDataUrl, 'PNG', qrBoxX + 1.8, qrBoxY + 1.8, qrBoxSize - 3.6, qrBoxSize - 3.6);

  // Code Plaque
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.8);
  doc.setTextColor('#B8C2B5');
  doc.text('CÓDIGO DE ENTRADA', STUB_CX, 77.5, { align: 'center' });

  doc.setFillColor(DARK_PLAQUE);
  doc.setDrawColor(BRASS);
  doc.setLineWidth(0.28);
  doc.rect(STUB_CX - 26, 80, 52, 10.5, 'FD');

  doc.setFont('courier', 'bold');
  doc.setFontSize(10.8);
  doc.setTextColor(IVORY);
  doc.text(ticket.ticketCode, STUB_CX, 86.6, { align: 'center' });

  // White Silhouette Organizer Marks on Dark Stub (CIMMA first, then Red)
  const whiteMarks: Array<{ data: string; h: number }> = [];
  if (assets.cimmaWhite) whiteMarks.push({ data: assets.cimmaWhite, h: 9.2 });
  if (assets.organizerWhite) whiteMarks.push({ data: assets.organizerWhite, h: 9.2 });

  if (whiteMarks.length > 0) {
    try {
      const measured = whiteMarks.map((m) => {
        const p = doc.getImageProperties(m.data);
        return { data: m.data, h: m.h, w: (m.h * p.width) / p.height };
      });
      const gap = 3.5;
      const totalW = measured.reduce((s, m) => s + m.w, 0) + gap * (measured.length - 1);
      let cursorX = STUB_CX - totalW / 2;
      for (const m of measured) {
        doc.addImage(m.data, 'PNG', cursorX, 95.8, m.w, m.h);
        cursorX += m.w + gap;
      }
    } catch {
      // ignore
    }
  } else {
    doc.setFont('times', 'italic');
    doc.setFontSize(6.8);
    doc.setTextColor(CHAMPAGNE);
    doc.text('CIMMA · Red de Proveedores del Maule', STUB_CX, 102, { align: 'center' });
  }
}

export async function downloadSingleTicketPdf(ticket: TicketPass): Promise<void> {
  const assets = await loadBrandAssets();
  const doc = new jsPDF({ unit: 'mm', format: [220, 118], orientation: 'landscape', compress: true });
  await drawTicketPage(doc, ticket, assets);
  doc.setProperties({
    title: `Pase ${ticket.ticketCode} · Tardes de Novios`,
    subject: ticket.event.name,
    author: 'CIMMA · Red de Proveedores del Maule',
  });
  const safeCode = ticket.ticketCode.replace(/[^A-Za-z0-9-]/g, '');
  doc.save(`pase-${safeCode}.pdf`);
}
