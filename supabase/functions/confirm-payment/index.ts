import { createServiceClient, handleCors, json } from '../_shared/utils.ts';
import { getCheckoutSession } from '../_shared/stripe.ts';
import { finalizePaidBooking } from '../_shared/booking.ts';
import { bookingRowToEmailData } from '../_shared/email.ts';
import { buildReceiptPdfBase64, verifyBookingSignature } from '../_shared/receipt.ts';

/** Resumen para la página de confirmación (solo de reservas ya pagadas). */
async function paidResponse(row: Record<string, unknown>, signature: string) {
  const data = bookingRowToEmailData(row, { paid: true });
  let pdfBase64: string | null = null;
  try {
    pdfBase64 = await buildReceiptPdfBase64(data);
  } catch (err) {
    console.error('PDF:', (err as Error).message);
  }
  // Solo se reporta si vino una firma (escaneo del QR del PDF).
  const verified = signature ? await verifyBookingSignature(data.confirmationCode, signature) : null;
  return json({
    paid: true,
    verified,
    booking: {
      confirmationCode: data.confirmationCode,
      patientName: data.patientName,
      startAt: data.startAt,
      endAt: data.endAt,
      depositAmountMxn: data.depositAmountMxn,
    },
    pdfBase64,
  });
}

/**
 * Verificación de respaldo del pago al volver de Stripe.
 * El sitio llama aquí con el código de confirmación; consultamos la sesión
 * en Stripe y, si está pagada, marcamos la reserva y enviamos el correo.
 * Funciona aunque el webhook no esté configurado.
 */
Deno.serve(async (req) => {
  const cors = handleCors(req);
  if (cors) return cors;

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ paid: false, message: 'JSON inválido' }, 400);
  }

  const code = (body?.code ?? '').toString().trim();
  const signature = (body?.signature ?? '').toString().trim().slice(0, 64);
  if (!code) return json({ paid: false, message: 'Falta el código' }, 400);

  const supabase = createServiceClient();

  const { data: booking } = await supabase
    .from('bookings')
    .select('*')
    .eq('confirmation_code', code)
    .maybeSingle();

  if (!booking) return json({ paid: false, message: 'Reserva no encontrada' }, 404);

  if (booking.deposit_paid || booking.payment_status === 'paid') {
    return paidResponse(booking, signature);
  }

  if (!booking.stripe_session_id) {
    return json({ paid: false, message: 'Sin sesión de pago asociada' });
  }

  const session = await getCheckoutSession(booking.stripe_session_id as string);
  const isPaid = session?.payment_status === 'paid' || session?.status === 'complete';

  if (!isPaid) {
    return json({ paid: false, message: 'El pago aún no se confirma' });
  }

  // Reclamo idempotente: solo el proceso que hace la transición pending→paid
  // crea el evento/cita y envía correos (evita duplicados con el webhook).
  const { data: claimed } = await supabase
    .from('bookings')
    .update({ deposit_paid: true, payment_status: 'paid' })
    .eq('id', booking.id)
    .eq('payment_status', 'pending')
    .select('*')
    .maybeSingle();

  if (claimed) {
    await finalizePaidBooking(supabase, claimed, {
      patientEmail: (claimed.patient_email as string | null) ??
        (session?.customer_details?.email as string | undefined) ?? null,
    });
  }

  return paidResponse(claimed ?? booking, signature);
});
