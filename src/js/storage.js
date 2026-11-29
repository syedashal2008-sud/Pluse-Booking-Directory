import { createSeedData } from './seedData.js';

const STORAGE_KEYS = {
  APPOINTMENTS: 'pulse_booking_appointments_v1',
  CLIENTS: 'pulse_booking_clients_v1',
  SERVICES: 'pulse_booking_services_v1',
};

function safeRead(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite(key, data) {
  try {
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Graceful degradation if storage quota is restricted
  }
}

export function loadInitialData() {
  const hasAppointments = window.localStorage.getItem(STORAGE_KEYS.APPOINTMENTS) !== null;
  const hasClients = window.localStorage.getItem(STORAGE_KEYS.CLIENTS) !== null;
  const hasServices = window.localStorage.getItem(STORAGE_KEYS.SERVICES) !== null;

  if (!hasAppointments || !hasClients || !hasServices) {
    const seed = createSeedData();
    if (!hasServices) safeWrite(STORAGE_KEYS.SERVICES, seed.services);
    if (!hasClients) safeWrite(STORAGE_KEYS.CLIENTS, seed.clients);
    if (!hasAppointments) safeWrite(STORAGE_KEYS.APPOINTMENTS, seed.appointments);
  }

  return {
    services: safeRead(STORAGE_KEYS.SERVICES, []),
    clients: safeRead(STORAGE_KEYS.CLIENTS, []),
    appointments: safeRead(STORAGE_KEYS.APPOINTMENTS, []),
  };
}

export function saveAppointments(appointments) {
  safeWrite(STORAGE_KEYS.APPOINTMENTS, appointments);
}

export function saveClients(clients) {
  safeWrite(STORAGE_KEYS.CLIENTS, clients);
}

export function resetAllDataToSeed() {
  const seed = createSeedData();
  safeWrite(STORAGE_KEYS.SERVICES, seed.services);
  safeWrite(STORAGE_KEYS.CLIENTS, seed.clients);
  safeWrite(STORAGE_KEYS.APPOINTMENTS, seed.appointments);
  return seed;
}

export function generateBookingId(existingAppointments) {
  let maxNum = 1040;
  for (const appt of existingAppointments) {
    const match = String(appt.id || '').match(/PB-(\d+)/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `PB-${maxNum + 1}`;
}

export function generateClientId(existingClients) {
  let maxNum = 108;
  for (const client of existingClients) {
    const match = String(client.id || '').match(/cli-(\d+)/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `cli-${maxNum + 1}`;
}

/**
 * Exports appointments array as a downloadable CSV file directly on the client.
 */
export function downloadAppointmentsCsv(appointments) {
  const headers = [
    'Booking ID',
    'Date',
    'Start Time',
    'End Time',
    'Duration (min)',
    'Status',
    'Client Name',
    'Client Email',
    'Client Phone',
    'Service',
    'Specialist',
    'Fee (USD)',
    'Notes',
  ];

  const escapeCsv = (val) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = appointments.map((a) =>
    [
      a.id,
      a.date,
      a.startTime,
      a.endTime,
      a.durationMinutes,
      a.status,
      a.clientName,
      a.clientEmail,
      a.clientPhone,
      a.serviceName,
      a.specialist,
      a.price,
      a.notes,
    ]
      .map(escapeCsv)
      .join(',')
  );

  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pulse-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
