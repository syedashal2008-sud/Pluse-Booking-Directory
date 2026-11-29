import {
  escapeHtml,
  formatDateReadable,
  formatTimeCompact,
  getSlotsForDate,
} from '../conflictEngine.js';
import { getState, setState } from '../state.js';

export function renderServicesView(container, callbacks) {
  const state = getState();
  const checkDate = state.servicesDate;
  const q = state.searchQuery.trim().toLowerCase();

  const services = state.services.filter((s) => {
    if (!q) return true;
    return [s.name, s.category, s.specialist, s.description].join(' ').toLowerCase().includes(q);
  });

  container.innerHTML = `
    <div class="view-stack">
      <section class="page-header-row">
        <div>
          <h1 class="page-title">Services &amp; Slot Availability</h1>
          <p class="page-subtitle">Inspect conflict-free time windows by service duration for any target date.</p>
        </div>
        <div class="page-header-actions">
          <label class="inline-date-control">
            <span>Checking availability for</span>
            <input type="date" id="services-date-picker" class="control-input" value="${escapeHtml(checkDate)}" aria-label="Check availability date" />
          </label>
        </div>
      </section>

      <section class="services-grid">
        ${services
          .map((srv) => {
            const slots = getSlotsForDate(state.appointments, checkDate, srv.durationMinutes);
            const openSlots = slots.filter((s) => s.available);

            return `
              <article class="surface-card service-card">
                <div class="service-card-head">
                  <div>
                    <div class="service-meta-line">${escapeHtml(srv.category)} · ${escapeHtml(srv.specialist)}</div>
                    <h3 class="service-card-title">${escapeHtml(srv.name)}</h3>
                  </div>
                  <div class="service-price-block tabular-nums">
                    <div class="service-price">$${srv.price}</div>
                    <div class="service-duration">${srv.durationMinutes} min</div>
                  </div>
                </div>

                <p class="service-desc">${escapeHtml(srv.description)}</p>

                <div class="service-slots-section">
                  <div class="service-slots-header">
                    <span>Open slots on ${escapeHtml(formatDateReadable(checkDate, { month: 'short', day: 'numeric' }))}</span>
                    <span class="tabular-nums">${openSlots.length} available</span>
                  </div>

                  <div class="service-slot-grid">
                    ${
                      openSlots.length === 0
                        ? `<span class="muted-note">Fully booked for ${srv.durationMinutes}-minute sessions on this date.</span>`
                        : openSlots
                            .slice(0, 8)
                            .map(
                              (slot) => `
                            <button
                              type="button"
                              class="quick-slot-btn tabular-nums"
                              data-book-service="${escapeHtml(srv.id)}"
                              data-book-date="${escapeHtml(checkDate)}"
                              data-book-time="${escapeHtml(slot.startTime)}"
                            >${escapeHtml(formatTimeCompact(slot.startTime))}</button>
                          `
                            )
                            .join('')
                    }
                  </div>
                </div>

                <div class="service-card-footer">
                  <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    data-book-service="${escapeHtml(srv.id)}"
                    data-book-date="${escapeHtml(checkDate)}"
                  >Book ${escapeHtml(srv.name)}</button>
                </div>
              </article>
            `;
          })
          .join('')}
      </section>
    </div>
  `;

  const datePicker = container.querySelector('#services-date-picker');
  if (datePicker) {
    datePicker.addEventListener('change', () => {
      if (datePicker.value) {
        setState({ servicesDate: datePicker.value });
      }
    });
  }

  container.querySelectorAll('[data-book-service]').forEach((btn) => {
    btn.addEventListener('click', () => {
      callbacks.openBookingModal({
        serviceId: btn.getAttribute('data-book-service'),
        date: btn.getAttribute('data-book-date') || checkDate,
        startTime: btn.getAttribute('data-book-time') || undefined,
      });
    });
  });
}
