/**
 * Google Apps Script — Webhook de Respaldo para Tardes de Novios
 * Planilla asociada:
 * https://docs.google.com/spreadsheets/d/18eGity5RCgmntK2M6lFZk1JrkTEcyxdH9uWX-wxPnfg/edit
 *
 * INSTRUCCIONES:
 * 1. Abre la planilla en Google Sheets -> menú "Extensiones" -> "Apps Script".
 * 2. Borra el contenido por defecto y pega este código completo.
 * 3. Cambia SECRET_TOKEN por una clave secreta larga inventada por ti.
 * 4. Haz clic en "Implementar" -> "Nueva implementación" -> Tipo: "Aplicación web".
 *    - Ejecutar como: "Yo"
 *    - Quién tiene acceso: "Cualquier persona"
 * 5. Copia la URL /exec resultante y agrégala en Vercel junto a tu clave:
 *    - GOOGLE_SHEETS_WEBHOOK_URL = https://script.google.com/macros/s/.../exec
 *    - GOOGLE_SHEETS_WEBHOOK_SECRET = tu-clave-secreta
 */

const SECRET_TOKEN = 'Samu2002';

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');

    if (SECRET_TOKEN && body.secret !== SECRET_TOKEN) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: 'Unauthorized' }),
      ).setMimeType(ContentService.MimeType.JSON);
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheetName =
      body.mode === 'emergency' ? 'Emergencia_Sin_Supabase' : 'Inscripciones_Espejo';
    const sheet = ss.getSheetByName(sheetName) || ss.getSheets()[0];

    sheet.appendRow([
      body.createdAt || new Date().toISOString(),
      body.mode === 'emergency' ? 'EMERGENCIA (Supabase caído)' : 'ESPEJO (Supabase OK)',
      body.eventName || '',
      body.eventId || '',
      body.ticketCode || '',
      body.names || '',
      body.email || '',
      body.phone || '',
      body.partySize || 2,
      body.weddingDate || '',
      body.city || '',
      body.source || '',
      body.marketingAccepted ? 'Sí' : 'No',
      body.comments || '',
    ]);

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, sheet: sheetName }),
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) }),
    ).setMimeType(ContentService.MimeType.JSON);
  }
}
