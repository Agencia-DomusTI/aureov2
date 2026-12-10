import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from 'npm:pdf-lib@1.17.1';
import QRCode from 'npm:qrcode@1.5.4';
import type { BookingEmailData } from './email.ts';

const SITE = 'https://aureoclinique.com';

/** Firma HMAC del código de cita: prueba que el comprobante lo emitió el servidor de Aureo. */
export async function signBookingCode(code: string): Promise<string> {
  const secret = Deno.env.get('RECEIPT_SIGNING_SECRET') ?? Deno.env.get('ADMIN_JWT_SECRET');
  if (!secret) throw new Error('Sin secreto para firmar comprobantes');
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(`receipt:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(code)));
  return [...mac.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Compara en tiempo constante una firma recibida contra la esperada. */
export async function verifyBookingSignature(code: string, signature: string): Promise<boolean> {
  const expected = await signBookingCode(code);
  const given = signature.trim().toUpperCase();
  if (given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

export const verificationUrl = (code: string, signature: string) =>
  `${SITE}/confirmacion?codigo=${encodeURIComponent(code)}&firma=${signature}`;

function drawQr(page: PDFPage, text: string, x: number, y: number, size: number) {
  const modules = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules;
  const n = modules.size;
  const cell = size / n;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules.get(r, c)) {
        page.drawRectangle({ x: x + c * cell, y: y + size - (r + 1) * cell, width: cell + 0.2, height: cell + 0.2, color: NAVY });
      }
    }
  }
}

const TZ = 'America/Mexico_City';
const LOGO_URL = 'https://aureoclinique.com/logosin.png';

const NAVY = rgb(14 / 255, 33 / 255, 56 / 255);
const NAVY_2 = rgb(22 / 255, 48 / 255, 79 / 255);
const GOLD = rgb(184 / 255, 151 / 255, 90 / 255);
const GOLD_SOFT = rgb(201 / 255, 168 / 255, 106 / 255);
const CREAM = rgb(244 / 255, 241 / 255, 234 / 255);
const CREAM_2 = rgb(250 / 255, 247 / 255, 241 / 255);
const LINE = rgb(239 / 255, 233 / 255, 221 / 255);
const GRAY = rgb(138 / 255, 143 / 255, 152 / 255);
const TEXT = rgb(91 / 255, 98 / 255, 112 / 255);
const GREEN = rgb(61 / 255, 122 / 255, 85 / 255);
const GREEN_BG = rgb(238 / 255, 245 / 255, 240 / 255);
const WHITE = rgb(1, 1, 1);
const MUTED_ON_NAVY = rgb(169 / 255, 180 / 255, 196 / 255);

const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(iso).toLocaleString('es-MX', { ...opts, timeZone: TZ });

// Las fuentes estándar solo cubren WinAnsi: quitamos lo que no puedan dibujar (emojis, etc.).
const safe = (s: string) => s.replace(/[^\x20-\x7E -ÿ]/g, '');

/** Rectángulo redondeado (pdf-lib no lo trae): y = borde inferior, como drawRectangle. */
function roundRect(
  page: PDFPage,
  x: number, y: number, w: number, h: number, r: number,
  opts: { color?: ReturnType<typeof rgb>; borderColor?: ReturnType<typeof rgb> },
) {
  const path = `M ${r} 0 H ${w - r} A ${r} ${r} 0 0 1 ${w} ${r} V ${h - r} A ${r} ${r} 0 0 1 ${w - r} ${h} ` +
    `H ${r} A ${r} ${r} 0 0 1 0 ${h - r} V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`;
  // drawSvgPath usa coordenadas SVG (y hacia abajo) desde el punto dado: anclamos arriba.
  page.drawSvgPath(path, { x, y: y + h, color: opts.color, borderColor: opts.borderColor, borderWidth: opts.borderColor ? 1 : 0 });
}

const centered = (page: PDFPage, text: string, y: number, size: number, font: PDFFont, color: ReturnType<typeof rgb>) => {
  const t = safe(text);
  page.drawText(t, { x: (page.getWidth() - font.widthOfTextAtSize(t, size)) / 2, y, size, font, color });
};

const spaced = (s: string) => s.split('').join(' ');

async function loadLogo(pdf: PDFDocument) {
  try {
    const res = await fetch(LOGO_URL);
    if (!res.ok) return null;
    return await pdf.embedPng(new Uint8Array(await res.arrayBuffer()));
  } catch {
    return null; // sin logo el PDF sale igual, con el nombre en texto
  }
}

/** PDF de una página: detalles de la cita + comprobante del anticipo. Devuelve base64. */
export async function buildReceiptPdfBase64(data: BookingEmailData): Promise<string> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Comprobante ${data.confirmationCode}`);
  pdf.setAuthor('Aureo Clinique');
  const page = pdf.addPage([595, 842]); // A4
  const W = page.getWidth();
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const serifItalic = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const mono = await pdf.embedFont(StandardFonts.CourierBold);

  page.drawRectangle({ x: 0, y: 0, width: W, height: 842, color: CREAM });

  // Logo
  const logo = await loadLogo(pdf);
  if (logo) {
    const w = 90;
    const h = (logo.height / logo.width) * w;
    page.drawImage(logo, { x: (W - w) / 2, y: 842 - 40 - h, width: w, height: h });
  } else {
    centered(page, spaced('AUREO CLINIQUE'), 780, 14, sansBold, GOLD);
  }

  // Tarjeta blanca
  const cardX = 48, cardW = W - 96, cardTop = 712, cardBottom = 96;
  roundRect(page, cardX, cardBottom, cardW, cardTop - cardBottom, 22, { color: WHITE });
  const inX = cardX + 36, inW = cardW - 72;

  // Etiqueta de estado
  const pill = spaced(data.paid ? 'PAGO RECIBIDO' : 'PAGO PENDIENTE');
  const pillW = sansBold.widthOfTextAtSize(pill, 8) + 28;
  roundRect(page, (W - pillW) / 2, 666, pillW, 22, 11, { color: data.paid ? GREEN_BG : CREAM_2 });
  centered(page, pill, 673, 8, sansBold, data.paid ? GREEN : GOLD);

  // Título
  centered(page, 'Comprobante de tu cita', 622, 30, serif, NAVY);
  centered(page, data.paid ? 'confirmada' : 'apartada', 590, 30, serifItalic, GOLD);
  const firstName = String(data.patientName ?? '').trim().split(/\s+/)[0] ?? '';
  centered(page, `${firstName ? `${firstName}, te` : 'Te'} esperamos para tu consulta de valoración.`, 562, 11, sans, TEXT);

  // Bloque azul con la fecha
  const blockY = 452, blockH = 86;
  roundRect(page, inX, blockY, inW, blockH, 16, { color: NAVY });
  roundRect(page, inX + 18, blockY + 13, 64, 60, 12, { color: NAVY_2 });
  const month = fmt(data.startAt, { month: 'short' }).replace('.', '').toUpperCase();
  const day = fmt(data.startAt, { day: 'numeric' });
  const mW = sansBold.widthOfTextAtSize(month, 9);
  page.drawText(month, { x: inX + 50 - mW / 2, y: blockY + 56, size: 9, font: sansBold, color: GOLD_SOFT });
  const dW = serif.widthOfTextAtSize(day, 30);
  page.drawText(day, { x: inX + 50 - dW / 2, y: blockY + 24, size: 30, font: serif, color: WHITE });
  const weekday = fmt(data.startAt, { weekday: 'long' }).toUpperCase();
  const time = `${fmt(data.startAt, { hour: 'numeric', minute: '2-digit' })} - ${fmt(data.endAt, { hour: 'numeric', minute: '2-digit' })}`;
  const tx = inX + 102;
  page.drawText(safe(spaced(weekday)), { x: tx, y: blockY + 58, size: 8, font: sans, color: GOLD_SOFT });
  page.drawText(safe(time), { x: tx, y: blockY + 36, size: 16, font: sansBold, color: WHITE });
  page.drawText(safe(fmt(data.startAt, { day: 'numeric', month: 'long', year: 'numeric' }) + ' · hora del centro de México'),
    { x: tx, y: blockY + 19, size: 9, font: sans, color: MUTED_ON_NAVY });

  // Detalles
  const amount = data.depositAmountMxn ?? 0;
  const rows: [string, string, PDFFont, ReturnType<typeof rgb>][] = [
    ['Paciente', data.patientName, sans, NAVY],
    ['Servicio', 'Consulta de valoración', sans, NAVY],
    ['Sucursal', 'Querétaro · Plaza Xentric, Zibatá', sans, NAVY],
    ['Anticipo', `$${amount.toFixed(2)} MXN · ${data.paid ? 'Pagado' : 'Pendiente'}`, sansBold, data.paid ? GREEN : GOLD],
    ['Método de pago', 'Tarjeta (Stripe)', sans, NAVY],
    ['Código', data.confirmationCode, mono, GOLD],
  ];
  let y = 418;
  for (const [label, value, font, color] of rows) {
    page.drawText(label, { x: inX, y, size: 10, font: sans, color: GRAY });
    const v = safe(value);
    const size = font === mono ? 12 : 11;
    page.drawText(v, { x: inX + inW - font.widthOfTextAtSize(v, size), y, size, font, color });
    page.drawLine({ start: { x: inX, y: y - 12 }, end: { x: inX + inW, y: y - 12 }, thickness: 1, color: LINE });
    y -= 32;
  }

  // Verificación: QR firmado + firma impresa
  const signature = await signBookingCode(data.confirmationCode);
  const boxY = 116, boxH = 104;
  roundRect(page, inX, boxY, inW, boxH, 12, { color: CREAM_2 });
  roundRect(page, inX + 12, boxY + 12, 80, 80, 8, { color: WHITE });
  drawQr(page, verificationUrl(data.confirmationCode, signature), inX + 17, boxY + 17, 70);
  const vx = inX + 108;
  page.drawText(spaced('COMPROBANTE FIRMADO'), { x: vx, y: boxY + 76, size: 8, font: sansBold, color: GOLD });
  page.drawText('Escanea el código QR para verificar que esta cita', { x: vx, y: boxY + 58, size: 9.5, font: sans, color: TEXT });
  page.drawText('es auténtica y está confirmada en Aureo Clinique.', { x: vx, y: boxY + 45, size: 9.5, font: sans, color: TEXT });
  page.drawText('Firma digital', { x: vx, y: boxY + 24, size: 8, font: sans, color: GRAY });
  page.drawText(signature.replace(/(.{4})(?=.)/g, '$1 '), { x: vx + 58, y: boxY + 23.5, size: 9.5, font: mono, color: NAVY });
  page.drawText('Presenta este comprobante al llegar. Reagenda por WhatsApp: +52 442 551 8956', { x: vx, y: boxY + 9, size: 7.5, font: sans, color: GRAY });

  // Pie
  centered(page, 'Aureo Clinique · Medicina Estética y Regenerativa', 64, 9, sans, GRAY);
  centered(page, 'Av. Paseo de las Pitahayas 55, Local 217, Zibatá, Querétaro', 50, 9, sans, GRAY);
  centered(page, 'aureoclinique.com', 34, 9, sansBold, GOLD);

  const bytes = await pdf.save();
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
