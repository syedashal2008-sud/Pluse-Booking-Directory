import {
  checkSlotConflict,
  escapeHtml,
  formatDateReadable,
  formatTimeCompact,
  getSlotsForDate,
  minutesToTime,
  timeToMinutes,
  toDateKey,
} from '../conflictEngine.js';
import { createAppointment, getState, setState, updateAppointment } from '../state.js';
import { renderStatusLabel, showToast } from '../uiHelpers.js';

/**
 * Opens the interactive New / Edit Appointment modal with live conflict-free slot selection
 * and a dedicated Booking Confirmation screen upon save.
 */
export function openBookingModal(prefill = {}) {
  const state = getState();
  const overlay = document.getElementById('booking-modal-overlay');
  const panel = document.getElementById('booking-modal-panel');
  if (!overlay || !panel) return;

  const isEdit = Boolean(prefill.editBookingId);
  const existingBooking = isEdit
    ? state.appointments.find((a) => a.id === prefill.editBookingId)
    : null;

  const defaultService =
    (existingBooking && state.services.find((s) => s.id === existingBooking.serviceId)) ||
    (prefill.serviceId && state.services.find((s) => s.id === prefill.serviceId)) ||
    state.services[0];

  const draft = {
    clientMode: isEdit || prefill.clientId ? 'existing' : 'existing',
    clientId:
      (existingBooking && existingBooking.clientId) ||
      prefill.clientId ||
      (state.clients[0] ? state.clients[0].id : ''),
    clientName: '',
    clientEmail: '',
    clientPhone: '',
    clientOrg: '',
    serviceId: defaultService ? defaultService.id : '',
    date: (existingBooking && existingBooking.date) || prefill.date || state.selectedDate || toDateKey(new Date()),
    startTime: (existingBooking && existingBooking.startTime) || prefill.startTime || '',
    status: (existingBooking && existingBooking.status) || 'confirmed',
    notes: (existingBooking && existingBooking.notes) || '',
    errorMsg: '',
  };

  if (state.clients.length === 0) {
    draft.clientMode = 'new';
  }

  function getSelectedService() {
    return state.services.find((s) => s.id === draft.serviceId) || state.services[0];
  }

  function validateSelectedSlot() {
    const srv = getSelectedService();
    if (!draft.startTime || !srv) return;
    const conflict = checkSlotConflict(
      getState().appointments,
      { date: draft.date, startTime: draft.startTime, durationMinutes: srv.durationMinutes },
      isEdit ? existingBooking.id : null
    );
    if (conflict.hasConflict) {
      draft.startTime = '';
    }
  }

  // Ensure prefilled time is valid for the selected service duration, or pick first open slot if not explicitly passed
  validateSelectedSlot();
  if (!draft.startTime) {
    const srv = getSelectedService();
    const initialSlots = getSlotsForDate(
      state.appointments,
      draft.date,
      srv ? srv.durationMinutes : 60,
      isEdit ? existingBooking.id : null
    );
    const firstOpen = initialSlots.find((s) => s.available);
    if (firstOpen) {
      draft.startTime = firstOpen.startTime;
    }
  }

  function closeModal() {
    overlay.hidden = true;
    panel.innerHTML = '';
  }

  function renderForm() {
    const currentState = getState();
    const service = getSelectedService();
    const duration = service ? service.durationMinutes : 60;
    const slots = getSlotsForDate(
      currentState.appointments,
      draft.date,
      duration,
      isEdit ? existingBooking.id : null
    );

    const openSlotsCount = slots.filter((s) => s.available).length;
    const selectedSlotConflict = draft.startTime
      ? checkSlotConflict(
          currentState.appointments,
          { date: draft.date, startTime: draft.startTime, durationMinutes: duration },
          isEdit ? existingBooking.id : null
        )
      : { hasConflict: false, reason: '' };

    const endTimePreview = draft.startTime
      ? formatTimeCompact(minutesToTime(timeToMinutes(draft.startTime) + duration))
      : '';

    panel.innerHTML = `
      <div class="modal-header">
        <div>
          <h2 class="modal-title" id="booking-modal-title">${isEdit ? `Reschedule &amp; Edit ${escapeHtml(existingBooking.id)}` : 'Schedule New Appointment'}</h2>
          <p class="modal-subtitle">${isEdit ? 'Select a conflict-free time slot or update booking notes.' : 'Real-time conflict detection automatically locks already-booked time windows.'}</p>
        </div>
        <button type="button" class="icon-close-btn" id="close-booking-modal" aria-label="Close booking form">✕</button>
      </div>

      <form id="booking-engine-form" class="modal-form" novalidate>
        ${
          !isEdit
            ? `
          <div class="form-section">
            <div class="form-section-head">
              <span class="form-section-title">1. Client Information</span>
              <div class="segmented-control" role="group" aria-label="Client selection mode">
                <button type="button" class="segmented-btn ${draft.clientMode === 'existing' ? 'is-active' : ''}" data-client-mode="existing">Existing Client</button>
                <button type="button" class="segmented-btn ${draft.clientMode === 'new' ? 'is-active' : ''}" data-client-mode="new">New Client</button>
              </div>
            </div>

            ${
              draft.clientMode === 'existing'
                ? `
              <div class="form-field">
                <label class="form-label" for="bf-existing-client">Select Client <span class="req">*</span></label>
                <select id="bf-existing-client" class="form-select">
                  ${currentState.clients
                    .map(
                      (c) => `
                    <option value="${escapeHtml(c.id)}" ${draft.clientId === c.id ? 'selected' : ''}>
                      ${escapeHtml(c.name)} — ${escapeHtml(c.organization || c.email)}
                    </option>
                  `
                    )
                    .join('')}
                </select>
              </div>
            `
                : `
              <div class="form-grid-2">
                <div class="form-field">
                  <label class="form-label" for="bf-new-name">Full Name <span class="req">*</span></label>
                  <input type="text" id="bf-new-name" class="form-input" value="${escapeHtml(draft.clientName)}" placeholder="e.g. Morgan Ellis" required />
                </div>
                <div class="form-field">
                  <label class="form-label" for="bf-new-org">Organization</label>
                  <input type="text" id="bf-new-org" class="form-input" value="${escapeHtml(draft.clientOrg)}" placeholder="Company or organization" />
                </div>
              </div>
              <div class="form-grid-2">
                <div class="form-field">
                  <label class="form-label" for="bf-new-email">Email Address <span class="req">*</span></label>
                  <input type="email" id="bf-new-email" class="form-input" value="${escapeHtml(draft.clientEmail)}" placeholder="morgan@company.com" required />
                </div>
                <div class="form-field">
                  <label class="form-label" for="bf-new-phone">Phone Number <span class="req">*</span></label>
                  <input type="tel" id="bf-new-phone" class="form-input" value="${escapeHtml(draft.clientPhone)}" placeholder="+1 (555) 019-2834" required />
                </div>
              </div>
            `
            }
          </div>
        `
            : `
          <div class="edit-client-banner">
            <strong>Client:</strong> ${escapeHtml(existingBooking.clientName)} (${escapeHtml(existingBooking.clientEmail)})
          </div>
        `
        }

        <div class="form-section">
          <div class="form-section-head">
            <span class="form-section-title">${isEdit ? '1. Service &amp; Date' : '2. Service &amp; Date'}</span>
          </div>

          <div class="form-grid-2">
            <div class="form-field">
              <label class="form-label" for="bf-service">Service <span class="req">*</span></label>
              <select id="bf-service" class="form-select">
                ${currentState.services
                  .map(
                    (s) => `
                  <option value="${escapeHtml(s.id)}" ${draft.serviceId === s.id ? 'selected' : ''}>
                    ${escapeHtml(s.name)} (${s.durationMinutes} min · $${s.price})
                  </option>
                `
                  )
                  .join('')}
              </select>
            </div>

            <div class="form-field">
              <label class="form-label" for="bf-date">Appointment Date <span class="req">*</span></label>
              <input type="date" id="bf-date" class="form-input tabular-nums" value="${escapeHtml(draft.date)}" required />
            </div>
          </div>

          <div class="service-summary-strip">
            <span>Specialist: <strong>${escapeHtml(service ? service.specialist : '')}</strong></span>
            <span aria-hidden="true">·</span>
            <span class="tabular-nums">Duration: <strong>${duration} min</strong></span>
            <span aria-hidden="true">·</span>
            <span class="tabular-nums">Fee: <strong>$${service ? service.price : 0}</strong></span>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-head">
            <span class="form-section-title">${isEdit ? '2. Conflict-Free Time Slot' : '3. Conflict-Free Time Slot'}</span>
            <span class="slot-count-hint tabular-nums">${openSlotsCount} available on ${escapeHtml(formatDateReadable(draft.date, { month: 'short', day: 'numeric' }))}</span>
          </div>

          <div class="slot-period-groups" role="radiogroup" aria-label="Available appointment start times">
            ${[
              { title: 'Morning · 8:00 AM – 11:30 AM', min: 8 * 60, max: 12 * 60 },
              { title: 'Afternoon · 12:00 PM – 4:30 PM', min: 12 * 60, max: 17 * 60 },
              { title: 'Evening · 5:00 PM – 6:30 PM', min: 17 * 60, max: 19 * 60 },
            ]
              .map((group) => {
                const groupSlots = slots.filter((s) => {
                  const m = timeToMinutes(s.startTime);
                  return m >= group.min && m < group.max;
                });
                if (groupSlots.length === 0) return '';
                return `
                  <div class="slot-period-block">
                    <div class="slot-period-label">${group.title}</div>
                    <div class="slot-picker-grid">
                      ${groupSlots
                        .map((slot) => {
                          const isSelected = draft.startTime === slot.startTime && slot.available;
                          if (slot.available) {
                            return `
                              <button
                                type="button"
                                class="slot-choice-btn ${isSelected ? 'is-selected' : ''}"
                                data-pick-slot="${escapeHtml(slot.startTime)}"
                                aria-pressed="${isSelected}"
                              >
                                <span class="slot-choice-time tabular-nums">${escapeHtml(formatTimeCompact(slot.startTime))}</span>
                                <span class="slot-choice-sub">${isSelected ? 'Selected' : 'Open'}</span>
                              </button>
                            `;
                          }
                          return `
                            <button
                              type="button"
                              class="slot-choice-btn is-blocked"
                              disabled
                              aria-disabled="true"
                              title="${escapeHtml(slot.reason || slot.label)}"
                            >
                              <span class="slot-choice-time tabular-nums">${escapeHtml(formatTimeCompact(slot.startTime))}</span>
                              <span class="slot-choice-sub">${escapeHtml(slot.label)}</span>
                            </button>
                          `;
                        })
                        .join('')}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>

          <div class="conflict-status-bar ${
            draft.startTime && !selectedSlotConflict.hasConflict ? 'is-valid' : 'is-warning'
          }">
            ${
              draft.startTime && !selectedSlotConflict.hasConflict
                ? `✓ Conflict-free window locked: <strong>${escapeHtml(formatDateReadable(draft.date, { weekday: 'short', month: 'short', day: 'numeric' }))}</strong> · <span class="tabular-nums">${escapeHtml(formatTimeCompact(draft.startTime))} – ${escapeHtml(endTimePreview)}</span> (${duration} min)`
                : openSlotsCount === 0
                ? '✕ No open slots fit this service duration on the selected date. Choose another date or shorter service.'
                : 'Select an available time slot above to verify availability.'
            }
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-field">
            <label class="form-label" for="bf-status">Booking Status</label>
            <select id="bf-status" class="form-select">
              <option value="confirmed" ${draft.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
              <option value="pending" ${draft.status === 'pending' ? 'selected' : ''}>Pending Confirmation</option>
              ${isEdit ? `<option value="completed" ${draft.status === 'completed' ? 'selected' : ''}>Completed</option>` : ''}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="bf-notes">Session Notes</label>
            <input type="text" id="bf-notes" class="form-input" value="${escapeHtml(draft.notes)}" placeholder="Agenda, room link, or preparation notes..." />
          </div>
        </div>

        ${
          draft.errorMsg
            ? `<div class="inline-alert inline-alert-error" role="alert">${escapeHtml(draft.errorMsg)}</div>`
            : ''
        }

        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" id="cancel-booking-btn">Cancel</button>
          <button type="submit" class="btn btn-primary" ${!draft.startTime ? 'disabled' : ''}>
            ${isEdit ? 'Save Changes' : 'Confirm Booking'}
          </button>
        </div>
      </form>
    `;

    wireFormEvents();
  }

  function renderConfirmationScreen(booking) {
    panel.innerHTML = `
      <div class="confirmation-screen">
        <div class="confirmation-check-mark" aria-hidden="true">✓</div>
        <h2 class="confirmation-title" id="booking-modal-title">${isEdit ? 'Appointment Updated' : 'Appointment Confirmed'}</h2>
        <p class="confirmation-subtitle">
          Saved to your schedule with zero time-slot conflicts. Reference ID: <strong class="mono-inline tabular-nums">${escapeHtml(booking.id)}</strong>
        </p>

        <div class="confirmation-summary-card">
          <div class="conf-row">
            <span class="conf-label">Client</span>
            <span class="conf-value">${escapeHtml(booking.clientName)}</span>
          </div>
          <div class="conf-row">
            <span class="conf-label">Service</span>
            <span class="conf-value">${escapeHtml(booking.serviceName)} (${booking.durationMinutes} min)</span>
          </div>
          <div class="conf-row">
            <span class="conf-label">Specialist</span>
            <span class="conf-value">${escapeHtml(booking.specialist)}</span>
          </div>
          <div class="conf-row">
            <span class="conf-label">Date &amp; Time</span>
            <span class="conf-value tabular-nums">${escapeHtml(formatDateReadable(booking.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))} · ${escapeHtml(formatTimeCompact(booking.startTime))} – ${escapeHtml(formatTimeCompact(booking.endTime))}</span>
          </div>
          <div class="conf-row">
            <span class="conf-label">Status</span>
            <span class="conf-value">${renderStatusLabel(booking.status)}</span>
          </div>
          ${
            booking.notes
              ? `
            <div class="conf-row">
              <span class="conf-label">Notes</span>
              <span class="conf-value">${escapeHtml(booking.notes)}</span>
            </div>
          `
              : ''
          }
        </div>

        <div class="confirmation-actions">
          <button type="button" class="btn btn-secondary" id="conf-view-calendar">View in Day Schedule</button>
          ${!isEdit ? `<button type="button" class="btn btn-secondary" id="conf-book-another">Book Another</button>` : ''}
          <button type="button" class="btn btn-primary" id="conf-done-btn">Done</button>
        </div>
      </div>
    `;

    panel.querySelector('#conf-done-btn')?.addEventListener('click', closeModal);
    panel.querySelector('#conf-view-calendar')?.addEventListener('click', () => {
      setState({
        activeView: 'calendar',
        calendarMode: 'day',
        selectedDate: booking.date,
      });
      closeModal();
    });
    panel.querySelector('#conf-book-another')?.addEventListener('click', () => {
      closeModal();
      openBookingModal({ date: booking.date });
    });
  }

  function syncDraftInputs() {
    const existingSel = panel.querySelector('#bf-existing-client');
    if (existingSel) draft.clientId = existingSel.value;
    const nameIn = panel.querySelector('#bf-new-name');
    if (nameIn) draft.clientName = nameIn.value;
    const orgIn = panel.querySelector('#bf-new-org');
    if (orgIn) draft.clientOrg = orgIn.value;
    const emailIn = panel.querySelector('#bf-new-email');
    if (emailIn) draft.clientEmail = emailIn.value;
    const phoneIn = panel.querySelector('#bf-new-phone');
    if (phoneIn) draft.clientPhone = phoneIn.value;
    const statusSel = panel.querySelector('#bf-status');
    if (statusSel) draft.status = statusSel.value;
    const notesIn = panel.querySelector('#bf-notes');
    if (notesIn) draft.notes = notesIn.value;
  }

  function wireFormEvents() {
    panel.querySelector('#close-booking-modal')?.addEventListener('click', closeModal);
    panel.querySelector('#cancel-booking-btn')?.addEventListener('click', closeModal);

    panel.querySelectorAll('[data-client-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncDraftInputs();
        draft.clientMode = btn.getAttribute('data-client-mode');
        draft.errorMsg = '';
        renderForm();
      });
    });

    panel.querySelector('#bf-service')?.addEventListener('change', (e) => {
      syncDraftInputs();
      draft.serviceId = e.target.value;
      draft.errorMsg = '';
      validateSelectedSlot();
      renderForm();
    });

    panel.querySelector('#bf-date')?.addEventListener('change', (e) => {
      syncDraftInputs();
      if (e.target.value) {
        draft.date = e.target.value;
        draft.errorMsg = '';
        validateSelectedSlot();
        renderForm();
      }
    });

    panel.querySelectorAll('[data-pick-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        syncDraftInputs();
        draft.startTime = btn.getAttribute('data-pick-slot');
        draft.errorMsg = '';
        renderForm();
      });
    });

    const form = panel.querySelector('#booking-engine-form');
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      syncDraftInputs();

      if (!draft.date || !draft.startTime) {
        draft.errorMsg = 'Please choose a date and an available conflict-free time slot.';
        renderForm();
        return;
      }

      if (!isEdit && draft.clientMode === 'new') {
        if (!draft.clientName.trim() || !draft.clientEmail.trim() || !draft.clientPhone.trim()) {
          draft.errorMsg = 'Client name, email address, and phone number are required.';
          renderForm();
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.clientEmail.trim())) {
          draft.errorMsg = 'Please provide a valid email address.';
          renderForm();
          return;
        }
      }

      if (isEdit) {
        const res = updateAppointment(existingBooking.id, {
          serviceId: draft.serviceId,
          date: draft.date,
          startTime: draft.startTime,
          status: draft.status,
          notes: draft.notes,
        });
        if (!res.ok) {
          draft.errorMsg = res.error;
          renderForm();
          return;
        }
        showToast(`Updated appointment ${res.appointment.id}.`, 'success');
        renderConfirmationScreen(res.appointment);
      } else {
        const res = createAppointment({
          clientId: draft.clientMode === 'existing' ? draft.clientId : null,
          clientName: draft.clientName,
          clientEmail: draft.clientEmail,
          clientPhone: draft.clientPhone,
          clientOrg: draft.clientOrg,
          serviceId: draft.serviceId,
          date: draft.date,
          startTime: draft.startTime,
          status: draft.status,
          notes: draft.notes,
        });
        if (!res.ok) {
          draft.errorMsg = res.error;
          renderForm();
          return;
        }
        showToast(`Booking ${res.appointment.id} confirmed for ${res.appointment.clientName}.`, 'success');
        renderConfirmationScreen(res.appointment);
      }
    });
  }

  overlay.hidden = false;
  renderForm();
}
