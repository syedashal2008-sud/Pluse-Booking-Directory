/**
 * Pulse Booking Directory – Conflict-Free Appointment Engine
 * Pure JavaScript date, time-slot, and overlap conflict resolution utilities.
 */

export const BUSINESS_START_MIN = 8 * 60; // 08:00
export const BUSINESS_END_MIN = 19 * 60; // 19:00
export const SLOT_STEP_MIN = 30; // 30-minute intervals

/**
 * Escapes unsafe HTML characters before interpolating dynamic strings into templates.
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formats a Date object as local YYYY-MM-DD.
 */
export function toDateKey(date) {
  const d = date instanceof Date ? date : parseDateKey(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string into a local Date at midnight.
 */
export function parseDateKey(dateKey) {
  if (dateKey instanceof Date) {
    return new Date(dateKey.getFullYear(), dateKey.getMonth(), dateKey.getDate());
  }
  const [y, m, d] = String(dateKey).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/**
 * Adds a signed number of days to a YYYY-MM-DD key or Date and returns YYYY-MM-DD.
 */
export function addDays(dateOrKey, days) {
  const d = parseDateKey(dateOrKey);
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

/**
 * Converts "HH:MM" (24h) to total minutes since midnight.
 */
export function timeToMinutes(timeStr) {
  const [hh, mm] = String(timeStr || '00:00').split(':').map(Number);
  return (hh || 0) * 60 + (mm || 0);
}

/**
 * Converts total minutes since midnight to "HH:MM" (24h).
 */
export function minutesToTime(totalMinutes) {
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Formats "HH:MM" to crisp 12-hour display e.g. "09:30 AM".
 */
export function formatTime12h(timeStr) {
  const total = timeToMinutes(timeStr);
  const hh24 = Math.floor(total / 60);
  const mm = total % 60;
  const period = hh24 >= 12 ? 'PM' : 'AM';
  const hh12 = hh24 % 12 === 0 ? 12 : hh24 % 12;
  return `${String(hh12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${period}`;
}

/**
 * Formats "HH:MM" to compact 24h/12h label for dense grids e.g. "9:30 AM".
 */
export function formatTimeCompact(timeStr) {
  const total = timeToMinutes(timeStr);
  const hh24 = Math.floor(total / 60);
  const mm = total % 60;
  const period = hh24 >= 12 ? 'PM' : 'AM';
  const hh12 = hh24 % 12 === 0 ? 12 : hh24 % 12;
  return `${hh12}:${String(mm).padStart(2, '0')} ${period}`;
}

/**
 * Formats YYYY-MM-DD into human-readable date string.
 */
export function formatDateReadable(dateKey, options = {}) {
  const d = parseDateKey(dateKey);
  return d.toLocaleDateString('en-US', {
    weekday: options.weekday || undefined,
    month: options.month || 'short',
    day: 'numeric',
    year: options.year || 'numeric',
  });
}

/**
 * Returns Monday-Sunday week array of YYYY-MM-DD keys containing anchorDateKey.
 */
export function getWeekDateKeys(anchorDateKey) {
  const d = parseDateKey(anchorDateKey);
  const dayOfWeek = d.getDay(); // 0 Sun .. 6 Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMonday);
  const keys = [];
  for (let i = 0; i < 7; i++) {
    keys.push(toDateKey(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)));
  }
  return keys;
}

/**
 * Returns 42-cell (6 weeks x 7 days, Mon-Sun) calendar matrix for the month of anchorDateKey.
 */
export function getMonthGridKeys(anchorDateKey) {
  const d = parseDateKey(anchorDateKey);
  const year = d.getFullYear();
  const month = d.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const startDay = firstOfMonth.getDay(); // 0 Sun .. 6 Sat
  const offset = startDay === 0 ? -6 : 1 - startDay;
  const gridStart = new Date(year, month, 1 + offset);

  const cells = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    cells.push({
      dateKey: toDateKey(cellDate),
      dayNumber: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === month,
    });
  }
  return cells;
}

/**
 * Determines whether an appointment occupies calendar time (cancelled bookings free up slots).
 */
export function isBlockingStatus(status) {
  return status !== 'cancelled';
}

/**
 * Core conflict detector:
 * Checks whether a candidate (date, startTime, durationMinutes) overlaps any active booking.
 * Returns { hasConflict: boolean, conflictBooking: object | null, reason: string }
 */
export function checkSlotConflict(appointments, candidate, excludeBookingId = null) {
  const { date, startTime, durationMinutes } = candidate;
  if (!date || !startTime || !durationMinutes) {
    return { hasConflict: true, conflictBooking: null, reason: 'Missing date, time, or duration.' };
  }

  const candStart = timeToMinutes(startTime);
  const candEnd = candStart + Number(durationMinutes);

  if (candStart < BUSINESS_START_MIN || candEnd > BUSINESS_END_MIN) {
    return {
      hasConflict: true,
      conflictBooking: null,
      reason: `Outside operating hours (${formatTimeCompact(minutesToTime(BUSINESS_START_MIN))} – ${formatTimeCompact(minutesToTime(BUSINESS_END_MIN))}).`,
    };
  }

  for (const appt of appointments) {
    if (excludeBookingId && appt.id === excludeBookingId) continue;
    if (appt.date !== date) continue;
    if (!isBlockingStatus(appt.status)) continue;

    const existingStart = timeToMinutes(appt.startTime);
    const existingEnd = existingStart + Number(appt.durationMinutes);

    // Strict half-open interval overlap: [candStart, candEnd) intersects [existingStart, existingEnd)
    if (candStart < existingEnd && candEnd > existingStart) {
      const exactMatch = candStart === existingStart;
      const reason = exactMatch
        ? `Booked by ${appt.clientName} (${formatTimeCompact(appt.startTime)}–${formatTimeCompact(appt.endTime)})`
        : `Overlaps ${appt.clientName} (${formatTimeCompact(appt.startTime)}–${formatTimeCompact(appt.endTime)})`;
      return {
        hasConflict: true,
        conflictBooking: appt,
        reason,
      };
    }
  }

  return { hasConflict: false, conflictBooking: null, reason: '' };
}

/**
 * Builds the complete list of 30-min candidate start slots for a given date and service duration,
 * tagging each slot as available, booked, overlap, or out-of-hours.
 */
export function getSlotsForDate(appointments, dateKey, durationMinutes = 60, excludeBookingId = null) {
  const slots = [];
  const duration = Number(durationMinutes) || 30;

  for (let min = BUSINESS_START_MIN; min < BUSINESS_END_MIN; min += SLOT_STEP_MIN) {
    const startTime = minutesToTime(min);
    const endMin = min + duration;
    const endTime = minutesToTime(endMin);

    if (endMin > BUSINESS_END_MIN) {
      slots.push({
        startTime,
        endTime,
        available: false,
        state: 'beyond-hours',
        label: 'Exceeds closing',
        conflictBooking: null,
      });
      continue;
    }

    const result = checkSlotConflict(
      appointments,
      { date: dateKey, startTime, durationMinutes: duration },
      excludeBookingId
    );

    if (result.hasConflict) {
      const isExact = result.conflictBooking && timeToMinutes(result.conflictBooking.startTime) === min;
      slots.push({
        startTime,
        endTime,
        available: false,
        state: isExact ? 'booked' : 'overlap',
        label: isExact ? 'Booked' : 'Overlap',
        reason: result.reason,
        conflictBooking: result.conflictBooking,
      });
    } else {
      slots.push({
        startTime,
        endTime,
        available: true,
        state: 'available',
        label: 'Available',
        reason: '',
        conflictBooking: null,
      });
    }
  }

  return slots;
}

/**
 * Generates clean 2-letter initials from a full name.
 */
export function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
