import {
  escapeHtml,
  formatTimeCompact,
  timeToMinutes,
  toDateKey,
} from './conflictEngine.js';
import { renderAppointmentsView } from './components/appointmentsView.js';
import { openBookingModal } from './components/bookingModal.js';
import { renderCalendarView } from './components/calendarView.js';
import { renderClientsView } from './components/clientsView.js';
import { openDetailDrawer } from './components/detailDrawer.js';
import { renderServicesView } from './components/servicesView.js';
import { getState, resetWorkspaceData, setState, subscribe } from './state.js';
import { showToast } from './uiHelpers.js';

const VIEW_LABELS = {
  calendar: 'Overview & Calendar',
  appointments: 'Bookings & History',
  clients: 'Client Directory',
  services: 'Services & Slots',
};

const callbacks = {
  openBookingModal: (prefill) => openBookingModal(prefill),
  openDetailDrawer: (bookingId) => openDetailDrawer(bookingId, callbacks),
};

function renderSidebarSummary(state) {
  const box = document.getElementById('sidebar-today-summary');
  if (!box) return;

  const todayKey = toDateKey(new Date());
  const todaysActive = state.appointments
    .filter((a) => a.date === todayKey && (a.status === 'confirmed' || a.status === 'pending'))
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const nextAppt = todaysActive[0] || null;

  box.innerHTML = `
    <div class="sidebar-summary-label">Today's Queue</div>
    <div class="sidebar-summary-count tabular-nums">${todaysActive.length} active session${todaysActive.length === 1 ? '' : 's'}</div>
    ${
      nextAppt
        ? `
      <button type="button" class="sidebar-next-btn" id="sidebar-next-appt-btn">
        <span class="sidebar-next-time tabular-nums">${escapeHtml(formatTimeCompact(nextAppt.startTime))}</span>
        <span class="sidebar-next-name">${escapeHtml(nextAppt.clientName)}</span>
      </button>
    `
        : `<div class="sidebar-summary-empty">No pending sessions today</div>`
    }
  `;

  if (nextAppt) {
    document.getElementById('sidebar-next-appt-btn')?.addEventListener('click', () => {
      closeMobileSidebar();
      callbacks.openDetailDrawer(nextAppt.id);
    });
  }
}

function renderActiveView() {
  const state = getState();
  const mainEl = document.getElementById('main-content');
  const titleEl = document.getElementById('topbar-view-title');

  const desktopSearch = document.getElementById('global-search-input');
  const mobileSearch = document.getElementById('mobile-search-input');
  if (desktopSearch && document.activeElement !== desktopSearch && desktopSearch.value !== state.searchQuery) {
    desktopSearch.value = state.searchQuery;
  }
  if (mobileSearch && document.activeElement !== mobileSearch && mobileSearch.value !== state.searchQuery) {
    mobileSearch.value = state.searchQuery;
  }

  if (titleEl) {
    titleEl.textContent = VIEW_LABELS[state.activeView] || 'Overview & Calendar';
  }

  document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
    const isCurrent = btn.getAttribute('data-view') === state.activeView;
    btn.classList.toggle('is-active', isCurrent);
    if (isCurrent) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });

  renderSidebarSummary(state);

  if (!mainEl) return;

  if (state.activeView === 'calendar') {
    renderCalendarView(mainEl, callbacks);
  } else if (state.activeView === 'appointments') {
    renderAppointmentsView(mainEl, callbacks);
  } else if (state.activeView === 'clients') {
    renderClientsView(mainEl, callbacks);
  } else if (state.activeView === 'services') {
    renderServicesView(mainEl, callbacks);
  }
}

function openMobileSidebar() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const menuBtn = document.getElementById('mobile-menu-btn');
  sidebar?.classList.add('is-open');
  backdrop?.classList.add('is-open');
  menuBtn?.setAttribute('aria-expanded', 'true');
}

function closeMobileSidebar() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const menuBtn = document.getElementById('mobile-menu-btn');
  sidebar?.classList.remove('is-open');
  backdrop?.classList.remove('is-open');
  menuBtn?.setAttribute('aria-expanded', 'false');
}

function closeAllOverlays() {
  ['booking-modal-overlay', 'client-modal-overlay', 'detail-drawer-overlay'].forEach((id) => {
    const el = document.getElementById(id);
    if (el && !el.hidden) {
      el.hidden = true;
      const inner = el.firstElementChild;
      if (inner) inner.innerHTML = '';
    }
  });
}

function syncThemeButtons() {
  const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  document.querySelectorAll('[data-set-theme]').forEach((btn) => {
    const isActive = btn.getAttribute('data-set-theme') === current;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
}

function applyTheme(theme) {
  if (theme === 'dark') {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
  try {
    localStorage.setItem('pulse_booking_theme_v1', theme);
  } catch {}
  syncThemeButtons();
}

function bootstrap() {
  syncThemeButtons();
  document.querySelectorAll('[data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(btn.getAttribute('data-set-theme'));
    });
  });

  // Navigation clicks
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = btn.getAttribute('data-view');
      closeMobileSidebar();
      setState({ activeView: view });
    });
  });

  document.querySelector('[data-nav="calendar"]')?.addEventListener('click', (e) => {
    e.preventDefault();
    closeMobileSidebar();
    setState({ activeView: 'calendar' });
  });

  // Mobile sidebar toggles
  document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
    const sidebar = document.getElementById('sidebar');
    if (sidebar?.classList.contains('is-open')) {
      closeMobileSidebar();
    } else {
      openMobileSidebar();
    }
  });

  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

  // Global search (desktop + mobile)
  const searchInput = document.getElementById('global-search-input');
  const mobileSearchInput = document.getElementById('mobile-search-input');
  const syncSearch = (val) => {
    if (searchInput && searchInput.value !== val) searchInput.value = val;
    if (mobileSearchInput && mobileSearchInput.value !== val) mobileSearchInput.value = val;
    setState({ searchQuery: val });
  };
  searchInput?.addEventListener('input', (e) => syncSearch(e.target.value));
  mobileSearchInput?.addEventListener('input', (e) => syncSearch(e.target.value));

  // Topbar primary CTA
  document.getElementById('new-booking-btn')?.addEventListener('click', () => {
    callbacks.openBookingModal({});
  });

  // Reset demo data inline confirmation
  const resetBtn = document.getElementById('reset-demo-btn');
  const confirmBox = document.getElementById('reset-confirm-box');
  resetBtn?.addEventListener('click', () => {
    if (confirmBox) confirmBox.hidden = false;
    resetBtn.hidden = true;
  });

  document.getElementById('cancel-reset-btn')?.addEventListener('click', () => {
    if (confirmBox) confirmBox.hidden = true;
    if (resetBtn) resetBtn.hidden = false;
  });

  document.getElementById('confirm-reset-btn')?.addEventListener('click', () => {
    resetWorkspaceData();
    if (searchInput) searchInput.value = '';
    if (mobileSearchInput) mobileSearchInput.value = '';
    if (confirmBox) confirmBox.hidden = true;
    if (resetBtn) resetBtn.hidden = false;
    closeMobileSidebar();
    showToast('Sample schedule and client directory restored.', 'info');
  });

  // Backdrop click & Escape key to close active modals/drawers
  ['booking-modal-overlay', 'client-modal-overlay', 'detail-drawer-overlay'].forEach((id) => {
    const overlay = document.getElementById(id);
    overlay?.addEventListener('click', (e) => {
      if (e.target === overlay) {
        overlay.hidden = true;
        const inner = overlay.firstElementChild;
        if (inner) inner.innerHTML = '';
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllOverlays();
      closeMobileSidebar();
    }
  });

  // Subscribe to state updates & initial render
  subscribe(renderActiveView);
  renderActiveView();
}

document.addEventListener('DOMContentLoaded', bootstrap);
