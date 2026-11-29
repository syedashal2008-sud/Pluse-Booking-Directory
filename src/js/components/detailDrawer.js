import {
  escapeHtml,
  formatDateReadable,
  formatTimeCompact,
  getInitials,
} from '../conflictEngine.js';
import {
  deleteAppointment,
  getState,
  updateAppointment,
  updateAppointmentStatus,
} from '../state.js';
import { renderStatusLabel, showToast } from '../uiHelpers.js';

/**
 * Opens the Appointment Details slide-over drawer for inspecting, changing status,
 * editing notes, rescheduling, or deleting a booking.
 */
export function openDetailDrawer(bookingId, callbacks) {
  const overlay = document.getElementById('detail-drawer-overlay');
  const panel = document.getElementById('detail-drawer-panel');
  if (!overlay || !panel) return;

  let confirmAction = null; // 'cancel' | 'delete' | null

  function closeDrawer() {
    overlay.hidden = true;
    panel.innerHTML = '';
  }

  function render() {
    const state = getState();
    const appt = state.appointments.find((a) => a.id === bookingId);
    if (!appt) {
      closeDrawer();
      return;
    }

    panel.innerHTML = `
      <div class="drawer-header">
        <div>
          <div class="drawer-kicker mono-inline tabular-nums">${escapeHtml(appt.id)}</div>
          <h2 class="drawer-title" id="detail-drawer-title">${escapeHtml(appt.serviceName)}</h2>
        </div>
        <button type="button" class="icon-close-btn" id="close-detail-drawer" aria-label="Close appointment details">✕</button>
      </div>

      <div class="drawer-body">
        <div class="drawer-status-bar">
          <div>
            <div class="detail-label">Current Status</div>
            <div class="detail-status-display">${renderStatusLabel(appt.status)}</div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="drawer-reschedule-btn">Reschedule / Edit</button>
        </div>

        <section class="drawer-section">
          <div class="detail-label">Schedule &amp; Specialist</div>
          <div class="detail-grid">
            <div>
              <div class="detail-sub-label">Date</div>
              <div class="detail-val tabular-nums">${escapeHtml(formatDateReadable(appt.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}</div>
            </div>
            <div>
              <div class="detail-sub-label">Time Window</div>
              <div class="detail-val tabular-nums">${escapeHtml(formatTimeCompact(appt.startTime))} – ${escapeHtml(formatTimeCompact(appt.endTime))}</div>
            </div>
            <div>
              <div class="detail-sub-label">Duration</div>
              <div class="detail-val tabular-nums">${appt.durationMinutes} minutes</div>
            </div>
            <div>
              <div class="detail-sub-label">Fee</div>
              <div class="detail-val tabular-nums">$${Number(appt.price || 0).toFixed(2)}</div>
            </div>
            <div class="detail-span-2">
              <div class="detail-sub-label">Assigned Specialist</div>
              <div class="detail-val">${escapeHtml(appt.specialist)}</div>
            </div>
          </div>
        </section>

        <section class="drawer-section">
          <div class="detail-label">Client Information</div>
          <div class="drawer-client-card">
            <div class="avatar-monogram">${escapeHtml(getInitials(appt.clientName))}</div>
            <div>
              <div class="detail-val">${escapeHtml(appt.clientName)}</div>
              <div class="detail-sub-val">${escapeHtml(appt.clientEmail)}</div>
              <div class="detail-sub-val tabular-nums">${escapeHtml(appt.clientPhone)}</div>
            </div>
          </div>
        </section>

        <section class="drawer-section">
          <div class="detail-label">Status Management</div>
          <p class="detail-helper">Cancelled appointments release their time slot immediately for new bookings.</p>
          <div class="status-action-grid">
            <button
              type="button"
              class="btn btn-secondary btn-sm ${appt.status === 'confirmed' ? 'is-current-state' : ''}"
              data-set-status="confirmed"
              ${appt.status === 'confirmed' ? 'disabled' : ''}
            >Confirm Booking</button>
            <button
              type="button"
              class="btn btn-secondary btn-sm ${appt.status === 'pending' ? 'is-current-state' : ''}"
              data-set-status="pending"
              ${appt.status === 'pending' ? 'disabled' : ''}
            >Mark Pending</button>
            <button
              type="button"
              class="btn btn-secondary btn-sm ${appt.status === 'completed' ? 'is-current-state' : ''}"
              data-set-status="completed"
              ${appt.status === 'completed' ? 'disabled' : ''}
            >Mark Completed</button>
            ${
              appt.status !== 'cancelled'
                ? `<button type="button" class="btn btn-danger-outline btn-sm" id="trigger-cancel-appt">Cancel Appointment</button>`
                : ''
            }
          </div>

          ${
            confirmAction === 'cancel'
              ? `
            <div class="inline-confirm-box">
              <p>Cancel <strong>${escapeHtml(appt.id)}</strong> and free up ${escapeHtml(formatTimeCompact(appt.startTime))}–${escapeHtml(formatTimeCompact(appt.endTime))}?</p>
              <div class="inline-confirm-actions">
                <button type="button" class="btn btn-danger btn-sm" id="confirm-cancel-yes">Yes, Cancel Booking</button>
                <button type="button" class="btn btn-ghost btn-sm" id="confirm-cancel-no">Keep Booking</button>
              </div>
            </div>
          `
              : ''
          }
        </section>

        <section class="drawer-section">
          <label class="detail-label" for="drawer-notes-input">Appointment Notes</label>
          <textarea id="drawer-notes-input" class="form-textarea" rows="3" placeholder="Add preparation notes or session summary...">${escapeHtml(appt.notes)}</textarea>
          <div class="notes-save-row">
            <button type="button" class="btn btn-secondary btn-sm" id="save-notes-btn">Save Notes</button>
          </div>
        </section>

        <section class="drawer-section drawer-danger-zone">
          ${
            confirmAction === 'delete'
              ? `
            <div class="inline-confirm-box">
              <p>Permanently remove record <strong>${escapeHtml(appt.id)}</strong> from booking history?</p>
              <div class="inline-confirm-actions">
                <button type="button" class="btn btn-danger btn-sm" id="confirm-delete-yes">Delete Permanently</button>
                <button type="button" class="btn btn-ghost btn-sm" id="confirm-delete-no">Keep Record</button>
              </div>
            </div>
          `
              : `
            <button type="button" class="btn-text-danger" id="trigger-delete-appt">Delete booking record permanently</button>
          `
          }
        </section>
      </div>
    `;

    wireEvents(appt);
  }

  function wireEvents(appt) {
    panel.querySelector('#close-detail-drawer')?.addEventListener('click', closeDrawer);

    panel.querySelector('#drawer-reschedule-btn')?.addEventListener('click', () => {
      closeDrawer();
      callbacks.openBookingModal({ editBookingId: appt.id });
    });

    panel.querySelectorAll('[data-set-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextStatus = btn.getAttribute('data-set-status');
        const res = updateAppointmentStatus(appt.id, nextStatus);
        if (!res.ok) {
          showToast(res.error, 'error');
          return;
        }
        confirmAction = null;
        showToast(`${appt.id} updated to ${nextStatus}.`, 'success');
        render();
      });
    });

    panel.querySelector('#trigger-cancel-appt')?.addEventListener('click', () => {
      confirmAction = 'cancel';
      render();
    });

    panel.querySelector('#confirm-cancel-no')?.addEventListener('click', () => {
      confirmAction = null;
      render();
    });

    panel.querySelector('#confirm-cancel-yes')?.addEventListener('click', () => {
      const res = updateAppointmentStatus(appt.id, 'cancelled');
      if (res.ok) {
        confirmAction = null;
        showToast(`${appt.id} cancelled and slot freed.`, 'info');
        render();
      }
    });

    panel.querySelector('#save-notes-btn')?.addEventListener('click', () => {
      const notesVal = panel.querySelector('#drawer-notes-input')?.value || '';
      const res = updateAppointment(appt.id, { notes: notesVal });
      if (res.ok) {
        showToast('Session notes saved.', 'success');
        render();
      }
    });

    panel.querySelector('#trigger-delete-appt')?.addEventListener('click', () => {
      confirmAction = 'delete';
      render();
    });

    panel.querySelector('#confirm-delete-no')?.addEventListener('click', () => {
      confirmAction = null;
      render();
    });

    panel.querySelector('#confirm-delete-yes')?.addEventListener('click', () => {
      deleteAppointment(appt.id);
      closeDrawer();
      showToast(`Deleted booking ${appt.id}.`, 'info');
    });
  }

  overlay.hidden = false;
  render();
}
