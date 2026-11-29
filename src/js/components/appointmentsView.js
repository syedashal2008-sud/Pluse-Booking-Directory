import {
  escapeHtml,
  formatDateReadable,
  formatTimeCompact,
  timeToMinutes,
} from '../conflictEngine.js';
import {
  getFilteredAppointments,
  getState,
  setState,
  updateAppointmentStatus,
  updateFilters,
} from '../state.js';
import { downloadAppointmentsCsv } from '../storage.js';
import { getSpecialists, renderStatusLabel, showToast } from '../uiHelpers.js';

export function renderAppointmentsView(container, callbacks) {
  const state = getState();
  const specialists = getSpecialists(state.services);

  const filtered = getFilteredAppointments({ applyDateRange: true }).sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
  });

  const hasFilters =
    state.filters.status !== 'all' ||
    state.filters.serviceId !== 'all' ||
    state.filters.specialist !== 'all' ||
    state.filters.dateRange !== 'all' ||
    state.searchQuery.trim() !== '';

  container.innerHTML = `
    <div class="view-stack">
      <section class="page-header-row">
        <div>
          <h1 class="page-title">Bookings &amp; History</h1>
          <p class="page-subtitle">Manage active appointments, verify past sessions, and update booking statuses.</p>
        </div>
        <div class="page-header-actions">
          <button type="button" class="btn btn-secondary" id="export-csv-btn">
            Export CSV
          </button>
          <button type="button" class="btn btn-primary" id="appts-new-btn">
            + New Appointment
          </button>
        </div>
      </section>

      <section class="calendar-toolbar" aria-label="Appointments directory filters">
        <div class="calendar-filter-row">
          <div class="segmented-control" role="group" aria-label="Filter by date range">
            ${[
              { id: 'all', label: 'All Dates' },
              { id: 'today', label: 'Today' },
              { id: 'upcoming', label: 'Next 7 Days' },
              { id: 'past', label: 'Past History' },
            ]
              .map(
                (r) => `
              <button
                type="button"
                class="segmented-btn ${state.filters.dateRange === r.id ? 'is-active' : ''}"
                data-range-filter="${r.id}"
              >${r.label}</button>
            `
              )
              .join('')}
          </div>

          <div class="filter-select-group">
            <select class="control-select" id="appts-filter-status" aria-label="Filter by status">
              <option value="all" ${state.filters.status === 'all' ? 'selected' : ''}>All Statuses</option>
              <option value="confirmed" ${state.filters.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
              <option value="pending" ${state.filters.status === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="completed" ${state.filters.status === 'completed' ? 'selected' : ''}>Completed</option>
              <option value="cancelled" ${state.filters.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
            </select>

            <select class="control-select" id="appts-filter-service" aria-label="Filter by service">
              <option value="all">All Services</option>
              ${state.services
                .map(
                  (s) => `
                <option value="${escapeHtml(s.id)}" ${state.filters.serviceId === s.id ? 'selected' : ''}>
                  ${escapeHtml(s.name)}
                </option>
              `
                )
                .join('')}
            </select>

            <select class="control-select" id="appts-filter-specialist" aria-label="Filter by specialist">
              <option value="all">All Specialists</option>
              ${specialists
                .map(
                  (sp) => `
                <option value="${escapeHtml(sp)}" ${state.filters.specialist === sp ? 'selected' : ''}>
                  ${escapeHtml(sp)}
                </option>
              `
                )
                .join('')}
            </select>

            ${
              hasFilters
                ? `<button type="button" class="btn btn-ghost btn-sm" id="appts-clear-filters">Reset</button>`
                : ''
            }
          </div>
        </div>
      </section>

      <section class="surface-card table-card">
        <div class="table-meta-bar">
          <span class="tabular-nums">${filtered.length} appointment${filtered.length === 1 ? '' : 's'} shown</span>
        </div>

        ${
          filtered.length === 0
            ? `
          <div class="empty-state">
            <h3 class="empty-title">No matching appointments found</h3>
            <p class="empty-desc">Try clearing active filters or schedule a new conflict-free booking.</p>
            <div class="empty-actions">
              ${hasFilters ? `<button type="button" class="btn btn-secondary" id="empty-reset-btn">Clear Filters</button>` : ''}
              <button type="button" class="btn btn-primary" id="empty-book-btn">Schedule Appointment</button>
            </div>
          </div>
        `
            : `
          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Date &amp; Time</th>
                  <th>Client</th>
                  <th>Service &amp; Specialist</th>
                  <th>Status</th>
                  <th class="num-col">Duration</th>
                  <th class="num-col">Fee</th>
                  <th class="actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${filtered
                  .map(
                    (appt) => `
                  <tr class="table-row-interactive" data-row-booking="${escapeHtml(appt.id)}">
                    <td class="mono-cell tabular-nums">${escapeHtml(appt.id)}</td>
                    <td>
                      <div class="cell-primary tabular-nums">${escapeHtml(formatDateReadable(appt.date, { month: 'short', day: 'numeric', year: 'numeric' }))}</div>
                      <div class="cell-secondary tabular-nums">${escapeHtml(formatTimeCompact(appt.startTime))} – ${escapeHtml(formatTimeCompact(appt.endTime))}</div>
                    </td>
                    <td>
                      <div class="cell-primary">${escapeHtml(appt.clientName)}</div>
                      <div class="cell-secondary">${escapeHtml(appt.clientEmail)}</div>
                    </td>
                    <td>
                      <div class="cell-primary">${escapeHtml(appt.serviceName)}</div>
                      <div class="cell-secondary">${escapeHtml(appt.specialist)}</div>
                    </td>
                    <td>${renderStatusLabel(appt.status)}</td>
                    <td class="num-col tabular-nums">${appt.durationMinutes} min</td>
                    <td class="num-col tabular-nums">$${Number(appt.price || 0).toFixed(0)}</td>
                    <td class="actions-col">
                      <div class="row-actions">
                        <button type="button" class="btn btn-ghost btn-xs" data-open-booking="${escapeHtml(appt.id)}">Details</button>
                        ${
                          appt.status === 'pending'
                            ? `<button type="button" class="btn btn-ghost btn-xs text-success" data-quick-status="confirmed" data-booking-id="${escapeHtml(appt.id)}">Confirm</button>`
                            : appt.status === 'confirmed'
                            ? `<button type="button" class="btn btn-ghost btn-xs text-success" data-quick-status="completed" data-booking-id="${escapeHtml(appt.id)}">Complete</button>`
                            : ''
                        }
                      </div>
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `
        }
      </section>
    </div>
  `;

  // Wire handlers
  const exportBtn = container.querySelector('#export-csv-btn');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      if (filtered.length === 0) {
        showToast('No appointments match current filters to export.', 'error');
        return;
      }
      downloadAppointmentsCsv(filtered);
      showToast(`Exported ${filtered.length} bookings to CSV.`, 'success');
    });
  }

  const newBtn = container.querySelector('#appts-new-btn');
  if (newBtn) {
    newBtn.addEventListener('click', () => callbacks.openBookingModal({}));
  }

  container.querySelectorAll('[data-range-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      updateFilters({ dateRange: btn.getAttribute('data-range-filter') });
    });
  });

  const stSel = container.querySelector('#appts-filter-status');
  if (stSel) stSel.addEventListener('change', () => updateFilters({ status: stSel.value }));

  const srvSel = container.querySelector('#appts-filter-service');
  if (srvSel) srvSel.addEventListener('change', () => updateFilters({ serviceId: srvSel.value }));

  const spSel = container.querySelector('#appts-filter-specialist');
  if (spSel) spSel.addEventListener('change', () => updateFilters({ specialist: spSel.value }));

  const clearFilters = () => {
    setState({ searchQuery: '' });
    const searchInput = document.getElementById('global-search-input');
    if (searchInput) searchInput.value = '';
    updateFilters({ status: 'all', serviceId: 'all', specialist: 'all', dateRange: 'all' });
  };

  container.querySelector('#appts-clear-filters')?.addEventListener('click', clearFilters);
  container.querySelector('#empty-reset-btn')?.addEventListener('click', clearFilters);
  container.querySelector('#empty-book-btn')?.addEventListener('click', () => callbacks.openBookingModal({}));

  container.querySelectorAll('[data-open-booking]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.openDetailDrawer(btn.getAttribute('data-open-booking'));
    });
  });

  container.querySelectorAll('[data-row-booking]').forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      callbacks.openDetailDrawer(row.getAttribute('data-row-booking'));
    });
  });

  container.querySelectorAll('[data-quick-status]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-booking-id');
      const nextStatus = btn.getAttribute('data-quick-status');
      const res = updateAppointmentStatus(id, nextStatus);
      if (res.ok) {
        showToast(`Booking ${id} marked ${nextStatus}.`, 'success');
      } else {
        showToast(res.error, 'error');
      }
    });
  });
}
