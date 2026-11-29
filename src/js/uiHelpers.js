import { escapeHtml } from './conflictEngine.js';

export const STATUS_META = {
  confirmed: { label: 'Confirmed', className: 'status-confirmed', symbol: '✓' },
  pending: { label: 'Pending', className: 'status-pending', symbol: '◷' },
  completed: { label: 'Completed', className: 'status-completed', symbol: '●' },
  cancelled: { label: 'Cancelled', className: 'status-cancelled', symbol: '✕' },
};

/**
 * Renders an unboxed semantic status label with explicit icon + text (zero pill capsules).
 */
export function renderStatusLabel(status) {
  const meta = STATUS_META[status] || STATUS_META.pending;
  return `<span class="status-inline ${meta.className}"><span class="status-symbol" aria-hidden="true">${meta.symbol}</span><span>${escapeHtml(meta.label)}</span></span>`;
}

/**
 * Displays a crisp, non-blocking toast message.
 */
export function showToast(message, variant = 'info') {
  const region = document.getElementById('toast-region');
  if (!region) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${variant}`;
  toast.setAttribute('role', 'status');

  const icon = variant === 'success' ? '✓' : variant === 'error' ? '!' : 'i';
  toast.innerHTML = `
    <span class="toast-icon" aria-hidden="true">${icon}</span>
    <span class="toast-message">${escapeHtml(message)}</span>
  `;

  region.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.add('is-visible');
  });

  window.setTimeout(() => {
    toast.classList.remove('is-visible');
    window.setTimeout(() => {
      toast.remove();
    }, 220);
  }, 3400);
}

/**
 * Builds unique sorted list of specialist names from services.
 */
export function getSpecialists(services) {
  return [...new Set(services.map((s) => s.specialist))].sort();
}
