import {
  addDays,
  checkSlotConflict,
  minutesToTime,
  timeToMinutes,
  toDateKey,
} from './conflictEngine.js';
import {
  generateBookingId,
  generateClientId,
  loadInitialData,
  resetAllDataToSeed,
  saveAppointments,
  saveClients,
} from './storage.js';

const initialData = loadInitialData();
const todayKey = toDateKey(new Date());

const state = {
  activeView: 'calendar', // 'calendar' | 'appointments' | 'clients' | 'services'
  calendarMode: 'week', // 'day' | 'week' | 'month'
  selectedDate: todayKey,
  searchQuery: '',
  filters: {
    status: 'all', // 'all' | 'confirmed' | 'pending' | 'completed' | 'cancelled'
    serviceId: 'all',
    specialist: 'all',
    dateRange: 'all', // 'all' | 'today' | 'upcoming' | 'past' (used in appointments table)
  },
  servicesDate: todayKey,
  services: initialData.services,
  clients: initialData.clients,
  appointments: initialData.appointments,
};

const listeners = new Set();

export function getState() {
  return state;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  for (const fn of listeners) {
    fn(state);
  }
}

export function setState(patch) {
  Object.assign(state, patch);
  notify();
}

export function updateFilters(filterPatch) {
  state.filters = { ...state.filters, ...filterPatch };
  notify();
}

/**
 * Computes dashboard KPIs dynamically from current appointments state.
 */
export function getDashboardMetrics(appointments = state.appointments) {
  const today = toDateKey(new Date());
  const total = appointments.length;
  const completed = appointments.filter((a) => a.status === 'completed').length;
  const cancelled = appointments.filter((a) => a.status === 'cancelled').length;
  const upcoming = appointments.filter(
    (a) => (a.status === 'confirmed' || a.status === 'pending') && a.date >= today
  ).length;
  const todayActive = appointments.filter(
    (a) => a.date === today && a.status !== 'cancelled'
  ).length;
  const confirmedRevenue = appointments
    .filter((a) => a.status === 'confirmed' || a.status === 'completed')
    .reduce((sum, a) => sum + (Number(a.price) || 0), 0);

  return {
    total,
    upcoming,
    completed,
    cancelled,
    todayActive,
    confirmedRevenue,
  };
}

/**
 * Filters appointments according to global search + active filter controls.
 */
export function getFilteredAppointments({ applyDateRange = false } = {}) {
  const q = state.searchQuery.trim().toLowerCase();
  const today = toDateKey(new Date());
  const nextWeekEnd = addDays(today, 7);

  return state.appointments.filter((appt) => {
    if (state.filters.status !== 'all' && appt.status !== state.filters.status) {
      return false;
    }
    if (state.filters.serviceId !== 'all' && appt.serviceId !== state.filters.serviceId) {
      return false;
    }
    if (state.filters.specialist !== 'all' && appt.specialist !== state.filters.specialist) {
      return false;
    }

    if (applyDateRange) {
      if (state.filters.dateRange === 'today' && appt.date !== today) return false;
      if (
        state.filters.dateRange === 'upcoming' &&
        (appt.date < today || appt.date > nextWeekEnd)
      ) {
        return false;
      }
      if (state.filters.dateRange === 'past' && appt.date >= today) return false;
    }

    if (q) {
      const haystack = [
        appt.id,
        appt.clientName,
        appt.clientEmail,
        appt.clientPhone,
        appt.serviceName,
        appt.specialist,
        appt.notes,
        appt.date,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

/**
 * Creates a new appointment after running strict frontend conflict detection.
 * Optionally creates a new client record if clientMode === 'new'.
 */
export function createAppointment(payload) {
  const service = state.services.find((s) => s.id === payload.serviceId);
  if (!service) {
    return { ok: false, error: 'Please select a valid service.' };
  }

  const conflict = checkSlotConflict(state.appointments, {
    date: payload.date,
    startTime: payload.startTime,
    durationMinutes: service.durationMinutes,
  });

  if (conflict.hasConflict) {
    return { ok: false, error: conflict.reason || 'Selected time slot conflicts with an existing booking.' };
  }

  let client = null;
  let updatedClients = state.clients;

  if (payload.clientId) {
    client = state.clients.find((c) => c.id === payload.clientId) || null;
  }

  if (!client) {
    // Check if an existing client shares the same email
    const normEmail = String(payload.clientEmail || '').trim().toLowerCase();
    const existingByEmail = normEmail
      ? state.clients.find((c) => c.email.toLowerCase() === normEmail)
      : null;

    if (existingByEmail) {
      client = existingByEmail;
    } else {
      client = {
        id: generateClientId(state.clients),
        name: String(payload.clientName || '').trim(),
        email: String(payload.clientEmail || '').trim(),
        phone: String(payload.clientPhone || '').trim(),
        organization: String(payload.clientOrg || '').trim(),
        notes: String(payload.clientNotes || '').trim(),
        createdAt: toDateKey(new Date()),
      };
      updatedClients = [client, ...state.clients];
      saveClients(updatedClients);
    }
  }

  const endTime = minutesToTime(timeToMinutes(payload.startTime) + service.durationMinutes);
  const nowIso = new Date().toISOString();

  const newAppointment = {
    id: generateBookingId(state.appointments),
    clientId: client.id,
    clientName: client.name,
    clientEmail: client.email,
    clientPhone: client.phone,
    serviceId: service.id,
    serviceName: service.name,
    specialist: service.specialist,
    price: service.price,
    date: payload.date,
    startTime: payload.startTime,
    endTime,
    durationMinutes: service.durationMinutes,
    status: payload.status || 'confirmed',
    notes: String(payload.notes || '').trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const updatedAppointments = [newAppointment, ...state.appointments];
  saveAppointments(updatedAppointments);

  state.clients = updatedClients;
  state.appointments = updatedAppointments;
  state.selectedDate = payload.date;
  notify();

  return { ok: true, appointment: newAppointment };
}

/**
 * Updates an existing appointment (rescheduling, service change, or notes edit)
 * while enforcing conflict detection (excluding its own ID).
 */
export function updateAppointment(bookingId, patch) {
  const existing = state.appointments.find((a) => a.id === bookingId);
  if (!existing) {
    return { ok: false, error: 'Appointment not found.' };
  }

  const service = patch.serviceId
    ? state.services.find((s) => s.id === patch.serviceId)
    : state.services.find((s) => s.id === existing.serviceId);

  const nextDate = patch.date || existing.date;
  const nextStartTime = patch.startTime || existing.startTime;
  const nextDuration = service ? service.durationMinutes : existing.durationMinutes;
  const nextStatus = patch.status || existing.status;

  if (nextStatus !== 'cancelled') {
    const conflict = checkSlotConflict(
      state.appointments,
      { date: nextDate, startTime: nextStartTime, durationMinutes: nextDuration },
      bookingId
    );
    if (conflict.hasConflict) {
      return { ok: false, error: conflict.reason };
    }
  }

  const updated = {
    ...existing,
    ...patch,
    serviceId: service ? service.id : existing.serviceId,
    serviceName: service ? service.name : existing.serviceName,
    specialist: service ? service.specialist : existing.specialist,
    price: service ? service.price : existing.price,
    durationMinutes: nextDuration,
    date: nextDate,
    startTime: nextStartTime,
    endTime: minutesToTime(timeToMinutes(nextStartTime) + nextDuration),
    updatedAt: new Date().toISOString(),
  };

  const updatedAppointments = state.appointments.map((a) => (a.id === bookingId ? updated : a));
  saveAppointments(updatedAppointments);
  state.appointments = updatedAppointments;
  notify();

  return { ok: true, appointment: updated };
}

/**
 * Changes appointment status. If restoring a cancelled booking, re-verifies no slot conflict occurred meanwhile!
 */
export function updateAppointmentStatus(bookingId, nextStatus) {
  const existing = state.appointments.find((a) => a.id === bookingId);
  if (!existing) return { ok: false, error: 'Appointment not found.' };

  if (existing.status === 'cancelled' && nextStatus !== 'cancelled') {
    const conflict = checkSlotConflict(
      state.appointments,
      {
        date: existing.date,
        startTime: existing.startTime,
        durationMinutes: existing.durationMinutes,
      },
      bookingId
    );
    if (conflict.hasConflict) {
      return {
        ok: false,
        error: `Cannot reinstate ${bookingId}: ${conflict.reason}. Reschedule to an open slot first.`,
      };
    }
  }

  return updateAppointment(bookingId, { status: nextStatus });
}

/**
 * Permanently deletes an appointment from localStorage.
 */
export function deleteAppointment(bookingId) {
  const updated = state.appointments.filter((a) => a.id !== bookingId);
  saveAppointments(updated);
  state.appointments = updated;
  notify();
}

/**
 * Adds a new client directly to the Client Directory.
 */
export function createClient(clientPayload) {
  const email = String(clientPayload.email || '').trim();
  const duplicate = state.clients.find((c) => c.email.toLowerCase() === email.toLowerCase());
  if (duplicate) {
    return { ok: false, error: `A client with email ${email} already exists (${duplicate.name}).` };
  }

  const newClient = {
    id: generateClientId(state.clients),
    name: String(clientPayload.name || '').trim(),
    email,
    phone: String(clientPayload.phone || '').trim(),
    organization: String(clientPayload.organization || '').trim(),
    notes: String(clientPayload.notes || '').trim(),
    createdAt: toDateKey(new Date()),
  };

  const updatedClients = [newClient, ...state.clients];
  saveClients(updatedClients);
  state.clients = updatedClients;
  notify();
  return { ok: true, client: newClient };
}

/**
 * Restores initial seeded demo data.
 */
export function resetWorkspaceData() {
  const seed = resetAllDataToSeed();
  state.services = seed.services;
  state.clients = seed.clients;
  state.appointments = seed.appointments;
  state.selectedDate = toDateKey(new Date());
  state.searchQuery = '';
  state.filters = {
    status: 'all',
    serviceId: 'all',
    specialist: 'all',
    dateRange: 'all',
  };
  notify();
}
