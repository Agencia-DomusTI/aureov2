import { buildReceiptPdfBase64 } from './receipt.ts';

const TZ = 'America/Mexico_City';

function fmtDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('es-MX', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: TZ,
    });
  } catch {
    return iso;
  }
}

function fmtTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString('es-MX', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: TZ,
    });
  } catch {
    return iso;
  }
}

export interface BookingEmailData {
  service: string;
  startAt: string;
  endAt: string;
  patientName: string;
  patientEmail?: string | null;
  patientPhone?: string | null;
  patientNotes?: string | null;
  durationMinutes?: number | null;
  confirmationCode: string;
  depositAmountMxn?: number | null;
  paid?: boolean;
}

const DEFAULT_DOCTOR_EMAIL = 'vmrmtoweb@gmail.com';

function getDoctorNotificationEmail() {
  const raw = Deno.env.get('DOCTOR_NOTIFICATION_EMAIL')?.trim();
  return raw || DEFAULT_DOCTOR_EMAIL;
}

const DEFAULT_FROM = 'Aureo Clinique <onboarding@resend.dev>';

/** Limpia comillas/espacios sobrantes y valida el formato del remitente. */
function normalizeFrom(raw?: string | null) {
  if (!raw) return DEFAULT_FROM;
  // Quita comillas envolventes (' o ") y espacios.
  const cleaned = raw.trim().replace(/^['"]+|['"]+$/g, '').trim();
  // Acepta "email@dominio" o "Nombre <email@dominio>".
  const valid = /^[^<>@\s]+@[^<>@\s]+\.[^<>@\s]+$/.test(cleaned) ||
    /^.+<[^<>@\s]+@[^<>@\s]+\.[^<>@\s]+>$/.test(cleaned);
  return valid ? cleaned : DEFAULT_FROM;
}

export async function sendEmail(opts: {
  to: string;
  subject: string;
  html: string;
  attachments?: { filename: string; content: string }[];
}) {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = normalizeFrom(Deno.env.get('EMAIL_FROM'));

  if (!apiKey) {
    console.warn('RESEND_API_KEY no configurado: se omite el envío de correo.');
    return false;
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [opts.to],
        subject: opts.subject,
        html: opts.html,
        ...(opts.attachments?.length ? { attachments: opts.attachments } : {}),
      }),
    });
    if (!res.ok) {
      console.error('Resend error:', await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error('Error enviando correo:', (err as Error).message);
    return false;
  }
}

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const MAPS_URL = 'https://maps.google.com/?q=' +
  encodeURIComponent('Plaza Xentric Anáhuac, Av. Paseo de las Pitahayas 55, Zibatá, Querétaro');
const WA_URL = 'https://wa.me/524425518956';

export function buildConfirmationHtml(data: BookingEmailData) {
  const tz = { timeZone: TZ };
  const d = new Date(data.startAt);
  const day = d.toLocaleDateString('es-MX', { ...tz, day: 'numeric' });
  const month = d.toLocaleDateString('es-MX', { ...tz, month: 'short' }).replace('.', '').toUpperCase();
  const weekday = d.toLocaleDateString('es-MX', { ...tz, weekday: 'long' });
  const timeLabel = `${fmtTime(data.startAt)} – ${fmtTime(data.endAt)}`;
  const firstName = esc(String(data.patientName ?? '').trim().split(/\s+/)[0]);
  const amount = data.depositAmountMxn && data.depositAmountMxn > 0 ? data.depositAmountMxn : null;
  const serif = "'Cormorant Garamond',Georgia,'Times New Roman',serif";
  const sans = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
  const row = (label: string, value: string) =>
    `<tr><td style="padding:14px 0;border-bottom:1px solid #efe9dd;font-size:13px;color:#8a8f98;">${label}</td><td style="padding:14px 0;border-bottom:1px solid #efe9dd;font-size:14px;color:#0e2138;text-align:right;">${value}</td></tr>`;

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>Cita confirmada</title></head>
<body style="margin:0;padding:0;background:#f4f1ea;font-family:${sans};color:#0e2138;-webkit-font-smoothing:antialiased;">
<div style="display:none;max-height:0;overflow:hidden;">Tu consulta del ${esc(weekday)} ${esc(day)} a las ${esc(fmtTime(data.startAt))} está confirmada. Código ${esc(data.confirmationCode)}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ea;">
<tr><td align="center" style="padding:40px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
    <tr><td align="center" style="padding-bottom:28px;">
      <img src="https://aureoclinique.com/logosin.png" width="96" alt="Aureo Clinique" style="display:block;width:96px;height:auto;border:0;">
    </td></tr>
    <tr><td style="background:#ffffff;border-radius:24px;padding:44px 36px 36px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td align="center">
          <div style="display:inline-block;background:#eef5f0;color:#3d7a55;font-size:11px;font-weight:600;letter-spacing:2px;text-transform:uppercase;padding:7px 14px;border-radius:999px;">&#10003;&nbsp; Pago recibido</div>
          <h1 style="margin:20px 0 10px;font-family:${serif};font-size:34px;line-height:1.15;font-weight:500;color:#0e2138;">${firstName ? `${firstName}, tu cita` : 'Tu cita'}<br><em style="color:#b8975a;">está confirmada</em></h1>
          <p style="margin:0;font-size:15px;line-height:1.6;color:#5b6270;">Te esperamos para tu consulta de valoración.</p>
        </td></tr>
        <tr><td style="padding:32px 0 8px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0e2138;border-radius:18px;">
            <tr>
              <td width="96" align="center" style="padding:22px 0 22px 22px;">
                <div style="background:#16304f;border-radius:14px;padding:12px 0;width:74px;">
                  <div style="font-size:11px;letter-spacing:2px;color:#c9a86a;font-weight:600;">${esc(month)}</div>
                  <div style="font-family:${serif};font-size:36px;line-height:1;color:#ffffff;margin-top:4px;">${esc(day)}</div>
                </div>
              </td>
              <td style="padding:22px 22px 22px 18px;">
                <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#c9a86a;">${esc(weekday)}</div>
                <div style="font-size:20px;color:#ffffff;font-weight:600;margin-top:6px;">${esc(timeLabel)}</div>
                <div style="font-size:13px;color:#a9b4c4;margin-top:4px;">Hora del centro de México</div>
              </td>
            </tr>
          </table>
        </td></tr>
        <tr><td style="padding-top:12px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${row('Servicio', 'Consulta de valoración')}
            ${row('Sucursal', 'Querétaro · Plaza Xentric, Zibatá')}
            ${amount ? row('Anticipo', `<span style="color:#3d7a55;font-weight:600;">$${amount} MXN · Pagado</span>`) : ''}
            ${row('Código', `<span style="font-family:Menlo,Consolas,monospace;font-weight:700;letter-spacing:1px;color:#b8975a;">${esc(data.confirmationCode)}</span>`)}
          </table>
        </td></tr>
        <tr><td style="padding-top:28px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td width="50%" style="padding-right:6px;"><a href="${MAPS_URL}" style="display:block;text-align:center;background:#0e2138;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;letter-spacing:1px;padding:15px 0;border-radius:999px;">Cómo llegar</a></td>
            <td width="50%" style="padding-left:6px;"><a href="${WA_URL}" style="display:block;text-align:center;background:#ffffff;color:#0e2138;border:1px solid #d9d2c3;text-decoration:none;font-size:13px;font-weight:600;letter-spacing:1px;padding:14px 0;border-radius:999px;">WhatsApp</a></td>
          </tr></table>
        </td></tr>
        <tr><td style="padding-top:28px;">
          <div style="background:#faf7f1;border-radius:14px;padding:16px 18px;font-size:13px;line-height:1.6;color:#5b6270;">
            <strong style="color:#0e2138;">Tu comprobante va adjunto en PDF.</strong> Menciona tu código al llegar a recepción. Para reagendar, escríbenos por WhatsApp.
          </div>
        </td></tr>
      </table>
    </td></tr>
    <tr><td align="center" style="padding:28px 16px 0;font-size:12px;line-height:1.7;color:#9a9486;">
      Aureo Clinique · Medicina Estética y Regenerativa<br>
      Av. Paseo de las Pitahayas 55, Local 217, Zibatá, Querétaro<br>
      <a href="https://aureoclinique.com" style="color:#b8975a;text-decoration:none;">aureoclinique.com</a>
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;
}

export async function sendBookingConfirmationEmail(data: BookingEmailData) {
  if (!data.patientEmail) {
    console.warn('Reserva sin email de paciente: no se envía confirmación.');
    return false;
  }
  let attachments: { filename: string; content: string }[] | undefined;
  try {
    attachments = [{
      filename: `Aureo-cita-${data.confirmationCode}.pdf`,
      content: await buildReceiptPdfBase64(data),
    }];
  } catch (err) {
    // Sin PDF el correo igual sale: el paciente no se queda sin confirmación.
    console.error('No se pudo generar el PDF:', (err as Error).message);
  }
  return sendEmail({
    to: data.patientEmail,
    subject: `Cita confirmada · Consulta (${data.confirmationCode})`,
    html: buildConfirmationHtml(data),
    attachments,
  });
}

function buildDoctorNotificationHtml(data: BookingEmailData) {
  const dateLabel = fmtDate(data.startAt);
  const timeLabel = `${fmtTime(data.startAt)} – ${fmtTime(data.endAt)}`;
  const durationLabel = data.durationMinutes ? `${data.durationMinutes} min` : '—';
  const depositRow =
    data.depositAmountMxn && data.depositAmountMxn > 0
      ? `<tr><td style="padding:6px 0;color:#6b7280;">Anticipo recibido</td><td style="padding:6px 0;color:#0e2138;font-weight:600;text-align:right;">$${data.depositAmountMxn} MXN</td></tr>`
      : '';
  const phoneRow = data.patientPhone
    ? `<tr><td style="padding:6px 0;color:#6b7280;">Teléfono</td><td style="padding:6px 0;color:#0e2138;font-weight:600;text-align:right;">${data.patientPhone}</td></tr>`
    : '';
  const emailRow = data.patientEmail
    ? `<tr><td style="padding:6px 0;color:#6b7280;">Email paciente</td><td style="padding:6px 0;color:#0e2138;font-weight:600;text-align:right;">${data.patientEmail}</td></tr>`
    : '';
  const notesBlock = data.patientNotes
    ? `<p style="margin:16px 0 0;font-size:14px;line-height:1.6;color:#374151;"><strong>Notas del paciente:</strong><br>${data.patientNotes}</p>`
    : '';

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f4f1ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#0e2138;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ea;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(14,33,56,0.08);">
        <tr><td style="background:#0e2138;padding:28px 32px;text-align:center;">
          <div style="color:#c9a86a;font-size:13px;letter-spacing:3px;text-transform:uppercase;">Aureo Clinique</div>
          <div style="color:#ffffff;font-size:22px;font-weight:600;margin-top:8px;">Nueva cita confirmada</div>
        </td></tr>
        <tr><td style="padding:32px;">
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;">
            Se recibió el anticipo y quedó confirmada una nueva cita en el calendario:
          </p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;border-top:1px solid #eee;border-bottom:1px solid #eee;margin-bottom:20px;">
            <tr><td style="padding:6px 0;color:#6b7280;">Paciente</td><td style="padding:6px 0;color:#0e2138;font-weight:600;text-align:right;">${data.patientName}</td></tr>
            ${phoneRow}
            ${emailRow}
            <tr><td style="padding:6px 0;color:#6b7280;">Tratamiento</td><td style="padding:6px 0;color:#0e2138;font-weight:600;text-align:right;">${data.service}</td></tr>
            <tr><td style="padding:6px 0;color:#6b7280;">Fecha</td><td style="padding:6px 0;color:#0e2138;font-weight:600;text-align:right;text-transform:capitalize;">${dateLabel}</td></tr>
            <tr><td style="padding:6px 0;color:#6b7280;">Horario</td><td style="padding:6px 0;color:#0e2138;font-weight:600;text-align:right;">${timeLabel}</td></tr>
            <tr><td style="padding:6px 0;color:#6b7280;">Duración</td><td style="padding:6px 0;color:#0e2138;font-weight:600;text-align:right;">${durationLabel}</td></tr>
            ${depositRow}
            <tr><td style="padding:6px 0;color:#6b7280;">Código</td><td style="padding:6px 0;color:#c9a86a;font-weight:700;text-align:right;">${data.confirmationCode}</td></tr>
          </table>
          ${notesBlock}
          <p style="margin:20px 0 0;font-size:12px;color:#9ca3af;">
            Reserva en línea · aureoclinique.com
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

export async function sendDoctorBookingNotificationEmail(data: BookingEmailData) {
  const to = getDoctorNotificationEmail();
  return sendEmail({
    to,
    subject: `Nueva cita · ${data.patientName} · ${data.service} (${data.confirmationCode})`,
    html: buildDoctorNotificationHtml(data),
  });
}

export function bookingRowToEmailData(
  booking: Record<string, unknown>,
  opts?: { patientEmail?: string | null; paid?: boolean },
): BookingEmailData {
  return {
    service: booking.service as string,
    startAt: booking.start_at as string,
    endAt: booking.end_at as string,
    patientName: booking.patient_name as string,
    patientEmail: opts?.patientEmail ?? (booking.patient_email as string | null),
    patientPhone: booking.patient_phone as string | null,
    patientNotes: booking.patient_notes as string | null,
    durationMinutes: booking.duration_minutes as number | null,
    confirmationCode: booking.confirmation_code as string,
    depositAmountMxn: booking.deposit_amount_mxn as number | null,
    paid: opts?.paid ?? true,
  };
}

export async function sendPaidBookingEmails(
  booking: Record<string, unknown>,
  opts?: { patientEmail?: string | null },
) {
  const data = bookingRowToEmailData(booking, { patientEmail: opts?.patientEmail, paid: true });
  const results = await Promise.allSettled([
    sendBookingConfirmationEmail(data),
    sendDoctorBookingNotificationEmail(data),
  ]);
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('Error enviando correo de cita:', result.reason);
    }
  }
}
