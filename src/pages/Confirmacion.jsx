import { useEffect, useState } from 'react';
import { confirmPayment } from '../lib/bookingApi';
import '../components/BookingCalendar.css';
import './Confirmacion.css';

const TZ = 'America/Mexico_City';
const fmtDate = (iso) => {
  const s = new Date(iso).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const fmtTime = (iso) =>
  new Date(iso).toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: TZ });

/** Página a la que regresa Stripe tras pagar: /confirmacion?codigo=AUREO-XXXXX */
const Confirmacion = () => {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('codigo') ?? '';
  const signature = params.get('firma') ?? '';
  const [state, setState] = useState({ status: code ? 'loading' : 'error' });

  useEffect(() => {
    if (!code) return undefined;
    let cancelled = false;
    // El webhook de Stripe puede tardar unos segundos: reintentamos antes de rendirnos.
    const check = async (attempt) => {
      try {
        const res = await confirmPayment(code, signature);
        if (cancelled) return;
        if (res?.paid) {
          setState({ status: 'paid', booking: res.booking, pdf: res.pdfBase64, verified: res.verified });
          return;
        }
      } catch {
        /* reintento abajo */
      }
      if (cancelled) return;
      if (attempt < 5) setTimeout(() => check(attempt + 1), 2500);
      else setState({ status: 'pending' });
    };
    check(0);
    return () => { cancelled = true; };
  }, [code, signature]);

  const downloadPdf = () => {
    const bytes = Uint8Array.from(atob(state.pdf), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `Aureo-cita-${code}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const { booking } = state;

  return (
    <main className="confirm-page">
      <a href="/" className="confirm-page__logo">
        <img src="/logosin.png" alt="Áureo Clinique" />
      </a>

      <div className="bk-widget bk-widget--result">
        {state.status === 'loading' && (
          <div className="bk-result">
            <div className="bk-loading">
              <span className="bk-loading__spinner" />
              Confirmando tu pago…
            </div>
          </div>
        )}

        {state.status === 'paid' && booking && (
          <div className="bk-result bk-result--success">
            <div className="bk-result__ring"><span className="bk-result__icon">✓</span></div>
            {state.verified === true && (
              <p className="confirm-page__badge confirm-page__badge--ok">✓ Comprobante auténtico · firma verificada</p>
            )}
            {state.verified === false && (
              <p className="confirm-page__badge confirm-page__badge--bad">La firma de este comprobante no coincide. Verifícalo con la clínica.</p>
            )}
            <h3>¡Cita confirmada!</h3>
            <p>Gracias, {booking.patientName}. Recibimos tu pago de ${booking.depositAmountMxn} MXN.</p>
            <dl className="confirm-page__details">
              <div><dt>Servicio</dt><dd>Consulta de valoración</dd></div>
              <div><dt>Fecha</dt><dd>{fmtDate(booking.startAt)}</dd></div>
              <div><dt>Horario</dt><dd>{fmtTime(booking.startAt)} – {fmtTime(booking.endAt)}</dd></div>
              <div><dt>Sucursal</dt><dd>Querétaro · Zibatá</dd></div>
              <div><dt>Código</dt><dd><strong>{booking.confirmationCode}</strong></dd></div>
            </dl>
            {state.pdf && (
              <button type="button" className="btn-primary bk-cta" onClick={downloadPdf}>
                Descargar comprobante (PDF)
              </button>
            )}
            <p className="bk-result__wa-hint">
              También te enviamos tu comprobante al correo que usaste en el pago.
            </p>
            <a href="/" className="confirm-page__back">← Volver al sitio</a>
          </div>
        )}

        {(state.status === 'pending' || state.status === 'error') && (
          <div className="bk-result bk-result--pending_payment">
            <div className="bk-result__ring"><span className="bk-result__icon">◷</span></div>
            <h3>{state.status === 'error' ? 'No encontramos tu cita' : 'Estamos confirmando tu pago'}</h3>
            <p>
              {state.status === 'error'
                ? 'El enlace no tiene un código de cita válido.'
                : `Tu pago puede tardar unos minutos en reflejarse. Código: ${code}. Te llegará la confirmación por correo.`}
            </p>
            <a
              href={`https://wa.me/524425518956?text=${encodeURIComponent(`Hola, acabo de pagar mi consulta. Código: ${code}`)}`}
              className="btn-primary bk-cta"
              target="_blank"
              rel="noopener noreferrer"
            >
              Escribir por WhatsApp
            </a>
            <a href="/" className="confirm-page__back">← Volver al sitio</a>
          </div>
        )}
      </div>
    </main>
  );
};

export default Confirmacion;
