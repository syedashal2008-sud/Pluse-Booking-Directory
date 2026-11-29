import {
  escapeHtml,
  formatDateReadable,
  formatTimeCompact,
  getInitials,
  timeToMinutes,
  toDateKey,
} from '../conflictEngine.js';
import { createClient, getState, setState } from '../state.js';
import { renderStatusLabel, showToast } from '../uiHelpers.js';

function getClientStats(client, appointments) {
  const today = toDateKey(new Date());
  const clientAppts = appointments
    .filter((a) => a.clientId === client.id)
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return timeToMinutes(b.startTime) - timeToMinutes(a.startTime);
    });

  const upcoming = clientAppts.filter(
    (a) => (a.status === 'confirmed' || a.status === 'pending') && a.date >= today
  );
  const completed = clientAppts.filter((a) => a.status === 'completed').length;
  const cancelled = clientAppts.filter((a) => a.status === 'cancelled').length;
  const totalSpend = clientAppts
    .filter((a) => a.status === 'confirmed' || a.status === 'completed')
    .reduce((sum, a) => sum + (Number(a.price) || 0), 0);
  const nextAppt = upcoming.length > 0 ? upcoming[upcoming.length - 1] : null;
  const lastAppt = clientAppts.find((a) => a.status === 'completed') || clientAppts[0] || null;

  return {
    total: clientAppts.length,
    upcomingCount: upcoming.length,
    completed,
    cancelled,
    totalSpend,
    nextAppt,
    lastAppt,
    history: clientAppts,
  };
}

export function openAddClientModal() {
  const overlay = document.getElementById('client-modal-overlay');
  const panel = document.getElementById('client-modal-panel');
  if (!overlay || !panel) return;

  panel.innerHTML = `
    <div class="modal-header">
      <div>
        <h2 class="modal-title" id="client-modal-title">Add New Client</h2>
        <p class="modal-subtitle">Save client contact details directly to your directory.</p>
      </div>
      <button type="button" class="icon-close-btn" id="close-client-modal" aria-label="Close modal">✕</button>
    </div>

    <form id="add-client-form" class="modal-form" novalidate>
      <div class="form-grid-2">
        <div class="form-field">
          <label class="form-label" for="nc-name">Full Name <span class="req">*</span></label>
          <input type="text" id="nc-name" class="form-input" placeholder="e.g. Jordan Rivera" required />
        </div>
        <div class="form-field">
          <label class="form-label" for="nc-org">Organization</label>
          <input type="text" id="nc-org" class="form-input" placeholder="Company or team name" />
        </div>
      </div>

      <div class="form-grid-2">
        <div class="form-field">
          <label class="form-label" for="nc-email">Email Address <span class="req">*</span></label>
          <input type="email" id="nc-email" class="form-input" placeholder="name@company.com" required />
        </div>
        <div class="form-field">
          <label class="form-label" for="nc-phone">Phone Number <span class="req">*</span></label>
          <input type="tel" id="nc-phone" class="form-input" placeholder="+1 (555) 234-5678" required />
        </div>
      </div>

      <div class="form-field">
        <label class="form-label" for="nc-notes">Preferences &amp; Notes</label>
        <textarea id="nc-notes" class="form-textarea" rows="3" placeholder="Scheduling preferences, billing context, or intake notes..."></textarea>
      </div>

      <div id="nc-error-banner" class="inline-alert inline-alert-error" hidden></div>

      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" id="cancel-add-client">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Client</button>
      </div>
    </form>
  `;

  overlay.hidden = false;
  document.getElementById('nc-name')?.focus();

  const closeModal = () => {
    overlay.hidden = true;
    panel.innerHTML = '';
  };

  panel.querySelector('#close-client-modal')?.addEventListener('click', closeModal);
  panel.querySelector('#cancel-add-client')?.addEventListener('click', closeModal);

  const form = panel.querySelector('#add-client-form');
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = panel.querySelector('#nc-name').value.trim();
    const organization = panel.querySelector('#nc-org').value.trim();
    const email = panel.querySelector('#nc-email').value.trim();
    const phone = panel.querySelector('#nc-phone').value.trim();
    const notes = panel.querySelector('#nc-notes').value.trim();
    const errEl = panel.querySelector('#nc-error-banner');

    if (!name || !email || !phone) {
      errEl.textContent = 'Full name, email address, and phone number are required.';
      errEl.hidden = false;
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errEl.textContent = 'Please enter a valid email address.';
      errEl.hidden = false;
      return;
    }

    const res = createClient({ name, organization, email, phone, notes });
    if (!res.ok) {
      errEl.textContent = res.error;
      errEl.hidden = false;
      return;
    }

    closeModal();
    showToast(`${res.client.name} added to client directory.`, 'success');
  });
}

export function openClientDetailModal(clientId, callbacks) {
  const state = getState();
  const client = state.clients.find((c) => c.id === clientId);
  if (!client) return;

  const stats = getClientStats(client, state.appointments);
  const overlay = document.getElementById('client-modal-overlay');
  const panel = document.getElementById('client-modal-panel');
  if (!overlay || !panel) return;

  panel.innerHTML = `
    <div class="modal-header">
      <div class="client-modal-head-info">
        <div class="avatar-monogram">${escapeHtml(getInitials(client.name))}</div>
        <div>
          <h2 class="modal-title" id="client-modal-title">${escapeHtml(client.name)}</h2>
          <p class="modal-subtitle">${escapeHtml(client.organization || 'Independent Client')} · ${escapeHtml(client.email)} · ${escapeHtml(client.phone)}</p>
        </div>
      </div>
      <button type="button" class="icon-close-btn" id="close-client-modal" aria-label="Close modal">✕</button>
    </div>

    <div class="client-detail-body">
      <div class="client-stats-strip">
        <div class="mini-stat">
          <span class="mini-stat-label">Total Bookings</span>
          <strong class="mini-stat-val tabular-nums">${stats.total}</strong>
        </div>
        <div class="mini-stat">
          <span class="mini-stat-label">Upcoming</span>
          <strong class="mini-stat-val tabular-nums">${stats.upcomingCount}</strong>
        </div>
        <div class="mini-stat">
          <span class="mini-stat-label">Completed</span>
          <strong class="mini-stat-val tabular-nums">${stats.completed}</strong>
        </div>
        <div class="mini-stat">
          <span class="mini-stat-label">Cancelled</span>
          <strong class="mini-stat-val tabular-nums">${stats.cancelled}</strong>
        </div>
      </div>

      ${
        client.notes
          ? `<div class="client-notes-box"><strong>Profile Notes:</strong> ${escapeHtml(client.notes)}</div>`
          : ''
      }

      <div class="client-history-section">
        <div class="section-heading-sm">Booking History</div>
        ${
          stats.history.length === 0
            ? `<p class="muted-note">No appointments recorded for this client yet.</p>`
            : `
          <div class="client-history-list">
            ${stats.history
              .map(
                (appt) => `
              <button type="button" class="history-row-btn" data-inspect-booking="${escapeHtml(appt.id)}">
                <div>
                  <div class="cell-primary">${escapeHtml(appt.serviceName)}</div>
                  <div class="cell-secondary tabular-nums">${escapeHtml(formatDateReadable(appt.date))} · ${escapeHtml(formatTimeCompact(appt.startTime))} – ${escapeHtml(formatTimeCompact(appt.endTime))} · ${escapeHtml(appt.id)}</div>
                </div>
                <div>${renderStatusLabel(appt.status)}</div>
              </button>
            `
              )
              .join('')}
          </div>
        `
        }
      </div>
    </div>

    <div class="modal-footer">
      <button type="button" class="btn btn-secondary" id="close-client-footer">Close</button>
      <button type="button" class="btn btn-primary" id="book-for-client-btn">+ Book Appointment</button>
    </div>
  `;

  overlay.hidden = false;

  const closeModal = () => {
    overlay.hidden = true;
    panel.innerHTML = '';
  };

  panel.querySelector('#close-client-modal')?.addEventListener('click', closeModal);
  panel.querySelector('#close-client-footer')?.addEventListener('click', closeModal);

  panel.querySelector('#book-for-client-btn')?.addEventListener('click', () => {
    closeModal();
    callbacks.openBookingModal({ clientId: client.id });
  });

  panel.querySelectorAll('[data-inspect-booking]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const bookingId = btn.getAttribute('data-inspect-booking');
      closeModal();
      callbacks.openDetailDrawer(bookingId);
    });
  });
}

export function renderClientsView(container, callbacks) {
  const state = getState();
  const q = state.searchQuery.trim().toLowerCase();

  const filteredClients = state.clients.filter((c) => {
    if (!q) return true;
    return [c.name, c.email, c.phone, c.organization, c.notes]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  container.innerHTML = `
    <div class="view-stack">
      <section class="page-header-row">
        <div>
          <h1 class="page-title">Client Directory</h1>
          <p class="page-subtitle">View client profiles, upcoming bookings, and complete session histories.</p>
        </div>
        <div class="page-header-actions">
          <button type="button" class="btn btn-primary" id="add-client-btn">+ Add Client</button>
        </div>
      </section>

      ${
        filteredClients.length === 0
          ? `
        <section class="surface-card empty-state">
          <h3 class="empty-title">No clients match "${escapeHtml(state.searchQuery)}"</h3>
          <p class="empty-desc">Clear your search query or add a new client to the directory.</p>
          <div class="empty-actions">
            <button type="button" class="btn btn-secondary" id="clear-client-search">Clear Search</button>
            <button type="button" class="btn btn-primary" id="empty-add-client">Add Client</button>
          </div>
        </section>
      `
          : `
        <section class="clients-grid">
          ${filteredClients
            .map((client) => {
              const stats = getClientStats(client, state.appointments);
              return `
                <article class="surface-card client-card">
                  <div class="client-card-top">
                    <div class="avatar-monogram">${escapeHtml(getInitials(client.name))}</div>
                    <div class="client-card-identity">
                      <h3 class="client-card-name">${escapeHtml(client.name)}</h3>
                      <p class="client-card-org">${escapeHtml(client.organization || 'Independent Client')}</p>
                    </div>
                  </div>

                  <div class="client-card-contact">
                    <div>${escapeHtml(client.email)}</div>
                    <div class="tabular-nums">${escapeHtml(client.phone)}</div>
                  </div>

                  <div class="client-card-metrics tabular-nums">
                    <span><strong>${stats.total}</strong> total</span>
                    <span aria-hidden="true">·</span>
                    <span><strong>${stats.completed}</strong> done</span>
                    <span aria-hidden="true">·</span>
                    <span><strong>${stats.upcomingCount}</strong> upcoming</span>
                    <span aria-hidden="true">·</span>
                    <span><strong>$${stats.totalSpend.toLocaleString()}</strong></span>
                  </div>

                  <div class="client-card-next">
                    ${
                      stats.nextAppt
                        ? `Next: ${escapeHtml(formatDateReadable(stats.nextAppt.date))} at ${escapeHtml(formatTimeCompact(stats.nextAppt.startTime))}`
                        : stats.lastAppt
                        ? `Last visit: ${escapeHtml(formatDateReadable(stats.lastAppt.date))}`
                        : 'No appointments yet'
                    }
                  </div>

                  <div class="client-card-actions">
                    <button type="button" class="btn btn-secondary btn-sm" data-client-history="${escapeHtml(client.id)}">View History</button>
                    <button type="button" class="btn btn-primary btn-sm" data-book-client="${escapeHtml(client.id)}">Schedule</button>
                  </div>
                </article>
              `;
            })
            .join('')}
        </section>
      `
      }
    </div>
  `;

  container.querySelector('#add-client-btn')?.addEventListener('click', openAddClientModal);
  container.querySelector('#empty-add-client')?.addEventListener('click', openAddClientModal);

  container.querySelector('#clear-client-search')?.addEventListener('click', () => {
    setState({ searchQuery: '' });
    const searchInput = document.getElementById('global-search-input');
    if (searchInput) searchInput.value = '';
  });

  container.querySelectorAll('[data-client-history]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openClientDetailModal(btn.getAttribute('data-client-history'), callbacks);
    });
  });

  container.querySelectorAll('[data-book-client]').forEach((btn) => {
    btn.addEventListener('click', () => {
      callbacks.openBookingModal({ clientId: btn.getAttribute('data-book-client') });
    });
  });
}
