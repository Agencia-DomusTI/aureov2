import { adminFetch, adminInvoke } from './adminAuth';
import { fetchFunction, invokeFunction } from './supabase';

export async function getBookingConfig() {
  return invokeFunction('booking-config', { method: 'POST', body: {} });
}

export async function getAvailability(date, durationMinutes, service) {
  return fetchFunction('availability', {
    date,
    duration: String(durationMinutes),
    service: service || '',
  });
}

export async function createBooking(payload) {
  return invokeFunction('create-booking', { body: payload });
}

export async function confirmPayment(code, signature) {
  return invokeFunction('confirm-payment', { body: { code, signature } });
}

export async function getAdminDashboard({ monthOffset = 0 } = {}) {
  return adminFetch('admin-dashboard', {
    monthOffset: String(monthOffset),
  });
}

export async function deleteAdminBooking({ source, id }) {
  return adminInvoke('admin-delete-booking', {
    method: 'POST',
    body: { source, id },
  });
}

export async function resendBookingEmail({ id, includePatient = false } = {}) {
  return adminInvoke('admin-delete-booking', {
    method: 'POST',
    body: { action: 'resend-email', id, includePatient },
  });
}

export async function resendAllPaidBookingEmails() {
  return adminInvoke('admin-delete-booking', {
    method: 'POST',
    body: { action: 'resend-email', all: true },
  });
}

export async function getAdminSettings() {
  return adminFetch('admin-settings');
}

export async function saveAdminSettings(settings) {
  return adminInvoke('admin-settings', { method: 'PUT', body: settings });
}

export async function startGoogleConnect() {
  return adminInvoke('admin-google-auth');
}

export async function disconnectGoogleCalendar() {
  return adminInvoke('admin-google-disconnect', { method: 'POST' });
}
