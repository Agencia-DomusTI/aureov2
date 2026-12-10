import { PDFDocument, rgb, StandardFonts } from 'npm:pdf-lib@1.17.1';
import type { BookingEmailData } from './email.ts';

const TZ = 'America/Mexico_City';
const NAVY = rgb(14 / 255, 33 / 255, 56 / 255);
const GOLD = rgb(201 / 255, 168 / 255, 106 / 255);
const GRAY = rgb(0.42, 0.45, 0.5);

const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(iso).toLocaleString('es-MX', { ...opts, timeZone: TZ });

// Helvetica estándar solo cubre WinAnsi: quitamos lo que no pueda dibujar (emojis, etc.).
const safe = (s: string) => s.replace(/[^\x20-\x7E -ÿ]/g, '');

/** PDF de una página: detalles de la cita + comprobante del anticipo. Devuelve base64. */
export async function buildReceiptPdfBase64(data: BookingEmailData): Promise<string> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]); // A4
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const { width } = page.getSize();

  page.drawRectangle({ x: 0, y: 722, width, height: 120, color: NAVY });
  page.drawText('AUREO CLINIQUE', { x: 50, y: 790, size: 12, font: bold, color: GOLD });
  page.drawText('Comprobante de cita y pago', { x: 50, y: 755, size: 22, font: bold, color: rgb(1, 1, 1) });

  const dateLabel = fmt(data.startAt, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const timeLabel = `${fmt(data.startAt, { hour: 'numeric', minute: '2-digit' })} - ${fmt(data.endAt, { hour: 'numeric', minute: '2-digit' })}`;
  const rows: [string, string][] = [
    ['Paciente', data.patientName],
    ['Servicio', 'Consulta de valoración médica'],
    ['Fecha', dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)],
    ['Horario', `${timeLabel} (hora CDMX)`],
    ['Sucursal', 'Querétaro · Plaza Xentric Anáhuac, Zibatá'],
    ['Código de confirmación', data.confirmationCode],
  ];

  let y = 680;
  page.drawText('DETALLES DE LA CITA', { x: 50, y, size: 10, font: bold, color: GOLD });
  y -= 28;
  for (const [label, value] of rows) {
    page.drawText(safe(label), { x: 50, y, size: 11, font, color: GRAY });
    page.drawText(safe(value), { x: 230, y, size: 11, font: bold, color: NAVY });
    y -= 24;
  }

  y -= 20;
  page.drawText('PAGO', { x: 50, y, size: 10, font: bold, color: GOLD });
  y -= 28;
  const amount = data.depositAmountMxn ?? 0;
  const payRows: [string, string][] = [
    ['Concepto', 'Anticipo de consulta'],
    ['Monto', `$${amount.toFixed(2)} MXN`],
    ['Estado', data.paid ? 'Pagado' : 'Pendiente'],
    ['Método', 'Tarjeta (Stripe)'],
  ];
  for (const [label, value] of payRows) {
    page.drawText(label, { x: 50, y, size: 11, font, color: GRAY });
    page.drawText(value, { x: 230, y, size: 11, font: bold, color: NAVY });
    y -= 24;
  }

  y -= 30;
  for (const line of [
    'Presenta este comprobante o tu código el día de tu cita.',
    'Para reagendar escríbenos por WhatsApp al +52 442 551 8956.',
  ]) {
    page.drawText(safe(line), { x: 50, y, size: 10, font, color: GRAY });
    y -= 16;
  }
  page.drawText('aureoclinique.com', { x: 50, y: 50, size: 9, font, color: GRAY });

  const bytes = await pdf.save();
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
