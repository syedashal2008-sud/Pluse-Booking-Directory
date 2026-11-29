import {
  addDays,
  BUSINESS_END_MIN,
  BUSINESS_START_MIN,
  escapeHtml,
  formatDateReadable,
  formatTimeCompact,
  getMonthGridKeys,
  getSlotsForDate,
  getWeekDateKeys,
  minutesToTime,
  parseDateKey,
  SLOT_STEP_MIN,
  timeToMinutes,
  toDateKey,
} from '../conflictEngine.js';
import {
  getDashboardMetrics,
  getFilteredAppointments,
  getState,
  setState,
  updateFilters,
} from '../state.js';
import { getSpecialists, renderStatusLabel } from '../uiHelpers.js';

function getPeriodTitle(calendarMode, selectedDate) {
  const d = parseDateKey(selectedDate);
  if (calendarMode === 'day') {
    return d.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }
  if (calendarMode === 'week') {
    const weekKeys = getWeekDateKeys(selectedDate);
    const start = parseDateKey(weekKeys[0]);
    const end = parseDateKey(weekKeys[6]);
    const startStr = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const endStr = end.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    return `${startStr} – ${endStr}`;
  }
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function shiftPeriod(calendarMode, selectedDate, direction) {
  if (calendarMode === 'day') {
    return addDays(selectedDate, direction);
  }
  if (calendarMode === 'week') {
    return addDays(selectedDate, direction * 7);
  }
  const d = parseDateKey(selectedDate);
  const nextMonth = new Date(d.getFullYear(), d.getMonth() + direction, 1);
  return toDateKey(nextMonth);
}

function renderWorkspaceBanner(state) {
  const todayKey = toDateKey(new Date());
  const todaySlots = getSlotsForDate(state.appointments, todayKey, 60);
  const open60Slots = todaySlots.filter((s) => s.available);
  const nextOpen = open60Slots[0] || null;
  const readableToday = formatDateReadable(todayKey, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return `
    <section class="workspace-hero-strip" aria-label="Today's scheduling summary">
      <div class="workspace-hero-copy">
        <div class="workspace-hero-date tabular-nums">${escapeHtml(readableToday)}</div>
        <h1 class="workspace-hero-title">Schedule &amp; Conflict-Free Engine</h1>
      </div>
      <div class="workspace-hero-actions">
        <div class="hero-availability-note tabular-nums">
          <strong>${open60Slots.length}</strong> open 1-hr windows today
        </div>
        ${
          nextOpen
            ? `
          <button
            type="button"
            class="btn btn-primary"
            data-book-slot-date="${escapeHtml(todayKey)}"
            data-book-slot-time="${escapeHtml(nextOpen.startTime)}"
          >
            Book Next Slot · ${escapeHtml(formatTimeCompact(nextOpen.startTime))}
          </button>
        `
            : `
          <button type="button" class="btn btn-primary" data-book-slot-date="${escapeHtml(todayKey)}">
            Schedule Appointment
          </button>
        `
        }
      </div>
    </section>
  `;
}

function renderDashboardKpis(metrics) {
  const completionRate = metrics.total > 0 ? Math.round((metrics.completed / metrics.total) * 100) : 0;
  const cancelRate = metrics.total > 0 ? Math.round((metrics.cancelled / metrics.total) * 100) : 0;
  const activeShare = metrics.total > 0 ? Math.round((metrics.upcoming / metrics.total) * 100) : 0;

  return `
    <section class="kpi-strip" aria-label="Appointment summary metrics">
      <article class="kpi-card">
        <div class="kpi-head-row">
          <div class="kpi-label">Total Appointments</div>
          <span class="kpi-ratio tabular-nums">$${metrics.confirmedRevenue.toLocaleString()}</span>
        </div>
        <div class="kpi-value tabular-nums">${metrics.total}</div>
        <div class="kpi-meter"><span class="kpi-meter-fill is-accent" style="width: 100%"></span></div>
        <div class="kpi-sub">All recorded bookings &amp; billable value</div>
      </article>

      <article class="kpi-card">
        <div class="kpi-head-row">
          <div class="kpi-label">Upcoming Bookings</div>
          <span class="kpi-ratio tabular-nums">${activeShare}%</span>
        </div>
        <div class="kpi-value tabular-nums">${metrics.upcoming}</div>
        <div class="kpi-meter"><span class="kpi-meter-fill is-accent" style="width: ${activeShare}%"></span></div>
        <div class="kpi-sub">${metrics.todayActive} active session${metrics.todayActive === 1 ? '' : 's'} today</div>
      </article>

      <article class="kpi-card">
        <div class="kpi-head-row">
          <div class="kpi-label">Completed Sessions</div>
          <span class="kpi-ratio tabular-nums">${completionRate}%</span>
        </div>
        <div class="kpi-value tabular-nums kpi-value-success">${metrics.completed}</div>
        <div class="kpi-meter"><span class="kpi-meter-fill is-success" style="width: ${completionRate}%"></span></div>
        <div class="kpi-sub">Verified fulfilled appointments</div>
      </article>

      <article class="kpi-card">
        <div class="kpi-head-row">
          <div class="kpi-label">Cancellations</div>
          <span class="kpi-ratio tabular-nums">${cancelRate}%</span>
        </div>
        <div class="kpi-value tabular-nums kpi-value-danger">${metrics.cancelled}</div>
        <div class="kpi-meter"><span class="kpi-meter-fill is-danger" style="width: ${cancelRate}%"></span></div>
        <div class="kpi-sub">Released back to open slots</div>
      </article>
    </section>
  `;
}

function renderCalendarToolbar(state) {
  const specialists = getSpecialists(state.services);
  const periodTitle = getPeriodTitle(state.calendarMode, state.selectedDate);
  const hasActiveFilters =
    state.filters.status !== 'all' ||
    state.filters.serviceId !== 'all' ||
    state.filters.specialist !== 'all' ||
    state.searchQuery.trim() !== '';

  return `
    <section class="calendar-toolbar" aria-label="Calendar controls and filters">
      <div class="calendar-toolbar-row">
        <div class="calendar-nav-group">
          <div class="btn-group" role="group" aria-label="Navigate calendar period">
            <button type="button" class="btn btn-secondary btn-sm" data-cal-nav="-1" aria-label="Previous period">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-cal-today="true">Today</button>
            <button type="button" class="btn btn-secondary btn-sm" data-cal-nav="1" aria-label="Next period">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>
            </button>
          </div>
          <h2 class="calendar-period-title">${escapeHtml(periodTitle)}</h2>
        </div>

        <div class="calendar-controls-right">
          <input
            type="date"
            class="control-input control-date-jump"
            id="calendar-date-jump"
            value="${escapeHtml(state.selectedDate)}"
            aria-label="Jump to date"
          />

          <div class="segmented-control" role="tablist" aria-label="Calendar view mode">
            <button type="button" role="tab" aria-selected="${state.calendarMode === 'day'}" class="segmented-btn ${state.calendarMode === 'day' ? 'is-active' : ''}" data-cal-mode="day">Daily</button>
            <button type="button" role="tab" aria-selected="${state.calendarMode === 'week'}" class="segmented-btn ${state.calendarMode === 'week' ? 'is-active' : ''}" data-cal-mode="week">Weekly</button>
            <button type="button" role="tab" aria-selected="${state.calendarMode === 'month'}" class="segmented-btn ${state.calendarMode === 'month' ? 'is-active' : ''}" data-cal-mode="month">Monthly</button>
          </div>
        </div>
      </div>

      <div class="calendar-filter-row">
        <div class="segmented-control" role="group" aria-label="Filter by appointment status">
          ${['all', 'confirmed', 'pending', 'completed', 'cancelled']
            .map(
              (st) => `
            <button
              type="button"
              class="segmented-btn ${state.filters.status === st ? 'is-active' : ''}"
              data-filter-status="${st}"
            >${st === 'all' ? 'All Statuses' : st.charAt(0).toUpperCase() + st.slice(1)}</button>
          `
            )
            .join('')}
        </div>

        <div class="filter-select-group">
          <select class="control-select" id="cal-filter-service" aria-label="Filter by service">
            <option value="all">All Services</option>
            ${state.services
              .map(
                (srv) => `
              <option value="${escapeHtml(srv.id)}" ${state.filters.serviceId === srv.id ? 'selected' : ''}>
                ${escapeHtml(srv.name)} (${srv.durationMinutes}m)
              </option>
            `
              )
              .join('')}
          </select>

          <select class="control-select" id="cal-filter-specialist" aria-label="Filter by specialist">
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
            hasActiveFilters
              ? `<button type="button" class="btn btn-ghost btn-sm" id="cal-clear-filters">Clear Filters</button>`
              : ''
          }
        </div>
      </div>
    </section>
  `;
}

function renderDailyView(state, filteredAppointments) {
  const dateKey = state.selectedDate;
  const dayAppointments = filteredAppointments
    .filter((a) => a.date === dateKey)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  // Unfiltered slots for conflict-free booking availability sidebar
  const slotOverview = getSlotsForDate(state.appointments, dateKey, 30);
  const availableCount = slotOverview.filter((s) => s.available).length;

  const timelineRows = [];
  for (let min = BUSINESS_START_MIN; min < BUSINESS_END_MIN; min += SLOT_STEP_MIN) {
    const slotTime = minutesToTime(min);
    const startingHere = dayAppointments.filter((a) => timeToMinutes(a.startTime) === min);
    const activeOccupant = state.appointments.find(
      (a) =>
        a.date === dateKey &&
        a.status !== 'cancelled' &&
        timeToMinutes(a.startTime) <= min &&
        timeToMinutes(a.endTime) > min
    );

    const isFullHour = min % 60 === 0;

    timelineRows.push(`
      <div class="day-slot-row ${isFullHour ? 'is-hour' : 'is-half'}">
        <div class="day-slot-time tabular-nums">${isFullHour ? escapeHtml(formatTimeCompact(slotTime)) : escapeHtml(slotTime)}</div>
        <div class="day-slot-lane">
          ${
            startingHere.length > 0
              ? startingHere
                  .map(
                    (appt) => `
                  <button
                    type="button"
                    class="agenda-item status-surface-${escapeHtml(appt.status)}"
                    data-open-booking="${escapeHtml(appt.id)}"
                  >
                    <div class="agenda-item-main">
                      <span class="agenda-time tabular-nums">${escapeHtml(formatTimeCompact(appt.startTime))} – ${escapeHtml(formatTimeCompact(appt.endTime))}</span>
                      <span class="agenda-client">${escapeHtml(appt.clientName)}</span>
                      <span class="agenda-meta">${escapeHtml(appt.serviceName)} · ${escapeHtml(appt.specialist)}</span>
                    </div>
                    <div class="agenda-item-right">
                      ${renderStatusLabel(appt.status)}
                    </div>
                  </button>
                `
                  )
                  .join('')
              : activeOccupant
              ? `<div class="slot-occupied-note">Occupied by ${escapeHtml(activeOccupant.clientName)} (${escapeHtml(formatTimeCompact(activeOccupant.startTime))}–${escapeHtml(formatTimeCompact(activeOccupant.endTime))})</div>`
              : `
                <button
                  type="button"
                  class="slot-open-trigger"
                  data-book-slot-date="${escapeHtml(dateKey)}"
                  data-book-slot-time="${escapeHtml(slotTime)}"
                >
                  <span>Available · Book ${escapeHtml(formatTimeCompact(slotTime))}</span>
                  <span class="slot-open-action">+ Schedule</span>
                </button>
              `
          }
        </div>
      </div>
    `);
  }

  return `
    <div class="daily-workspace-grid">
      <div class="surface-card daily-timeline-card">
        <div class="card-header-bar">
          <div>
            <h3 class="card-title">Day Schedule · ${escapeHtml(formatDateReadable(dateKey, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}</h3>
            <p class="card-subtitle">${dayAppointments.length} matching appointment${dayAppointments.length === 1 ? '' : 's'} · Click any open 30-minute slot to book</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-book-slot-date="${escapeHtml(dateKey)}">
            + Add on This Day
          </button>
        </div>
        <div class="daily-timeline-list">
          ${timelineRows.join('')}
        </div>
      </div>

      <aside class="surface-card daily-availability-panel" aria-label="Conflict-free slot availability">
        <div class="card-header-bar">
          <div>
            <h3 class="card-title">Time Slot Matrix</h3>
            <p class="card-subtitle tabular-nums">${availableCount} of ${slotOverview.length} slots open</p>
          </div>
        </div>
        <div class="slot-matrix-list">
          ${slotOverview
            .map((slot) =>
              slot.available
                ? `
              <button
                type="button"
                class="matrix-slot is-available"
                data-book-slot-date="${escapeHtml(dateKey)}"
                data-book-slot-time="${escapeHtml(slot.startTime)}"
              >
                <span class="tabular-nums">${escapeHtml(formatTimeCompact(slot.startTime))}</span>
                <span class="matrix-slot-state">Open</span>
              </button>
            `
                : `
              <button
                type="button"
                class="matrix-slot is-booked"
                ${slot.conflictBooking ? `data-open-booking="${escapeHtml(slot.conflictBooking.id)}"` : 'disabled'}
                title="${escapeHtml(slot.reason || slot.label)}"
              >
                <span class="tabular-nums">${escapeHtml(formatTimeCompact(slot.startTime))}</span>
                <span class="matrix-slot-state">${escapeHtml(slot.conflictBooking ? slot.conflictBooking.clientName.split(' ')[0] : slot.label)}</span>
              </button>
            `
            )
            .join('')}
        </div>
      </aside>
    </div>
  `;
}

function renderWeeklyView(state, filteredAppointments) {
  const weekKeys = getWeekDateKeys(state.selectedDate);
  const today = toDateKey(new Date());

  // Hourly rows from 08:00 to 18:00 (each covers XX:00 and XX:30)
  const hours = [];
  for (let h = 8; h <= 18; h++) {
    hours.push(h);
  }

  return `
    <div class="surface-card calendar-grid-card">
      <div class="week-grid-scroll">
        <div class="week-grid" role="grid" aria-label="Weekly appointment calendar">
          <div class="week-corner-cell">Time</div>
          ${weekKeys
            .map((key) => {
              const d = parseDateKey(key);
              const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
              const dayNum = d.getDate();
              const isToday = key === today;
              const isSelected = key === state.selectedDate;
              return `
                <button
                  type="button"
                  class="week-day-header ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}"
                  data-focus-day="${escapeHtml(key)}"
                  title="Switch to Daily View for ${escapeHtml(key)}"
                >
                  <span class="week-day-name">${escapeHtml(weekday)}</span>
                  <span class="week-day-num tabular-nums">${dayNum}</span>
                </button>
              `;
            })
            .join('')}

          ${hours
            .map((hour) => {
              const hourStartMin = hour * 60;
              const hourEndMin = hourStartMin + 60;
              const hourStr = minutesToTime(hourStartMin);

              return `
                <div class="week-time-cell tabular-nums">${escapeHtml(formatTimeCompact(hourStr))}</div>
                ${weekKeys
                  .map((dayKey) => {
                    // Appointments starting in this hour [hourStartMin, hourEndMin)
                    const startingInHour = filteredAppointments
                      .filter(
                        (a) =>
                          a.date === dayKey &&
                          timeToMinutes(a.startTime) >= hourStartMin &&
                          timeToMinutes(a.startTime) < hourEndMin
                      )
                      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

                    // Check if the :00 slot itself is free (unfiltered appointments determine real studio occupancy)
                    const blockingAtHourStart = state.appointments.some(
                      (a) =>
                        a.date === dayKey &&
                        a.status !== 'cancelled' &&
                        timeToMinutes(a.startTime) <= hourStartMin &&
                        timeToMinutes(a.endTime) > hourStartMin
                    );

                    const blockingAtHalfHour = state.appointments.some(
                      (a) =>
                        a.date === dayKey &&
                        a.status !== 'cancelled' &&
                        timeToMinutes(a.startTime) <= hourStartMin + 30 &&
                        timeToMinutes(a.endTime) > hourStartMin + 30
                    );

                    const quickBookTime = !blockingAtHourStart
                      ? minutesToTime(hourStartMin)
                      : !blockingAtHalfHour
                      ? minutesToTime(hourStartMin + 30)
                      : null;

                    return `
                      <div class="week-cell ${dayKey === today ? 'is-today-col' : ''}">
                        ${startingInHour
                          .map(
                            (appt) => `
                          <button
                            type="button"
                            class="cal-event-block status-surface-${escapeHtml(appt.status)}"
                            data-open-booking="${escapeHtml(appt.id)}"
                            title="${escapeHtml(appt.clientName)} — ${escapeHtml(appt.serviceName)} (${escapeHtml(formatTimeCompact(appt.startTime))}–${escapeHtml(formatTimeCompact(appt.endTime))})"
                          >
                            <div class="cal-event-top">
                              <span class="cal-event-time tabular-nums">${escapeHtml(formatTimeCompact(appt.startTime))}</span>
                              <span class="cal-event-dur tabular-nums">${appt.durationMinutes}m</span>
                            </div>
                            <div class="cal-event-client">${escapeHtml(appt.clientName)}</div>
                            <div class="cal-event-service">${escapeHtml(appt.serviceName)}</div>
                          </button>
                        `
                          )
                          .join('')}
                        ${
                          quickBookTime
                            ? `
                          <button
                            type="button"
                            class="week-cell-book-btn"
                            data-book-slot-date="${escapeHtml(dayKey)}"
                            data-book-slot-time="${escapeHtml(quickBookTime)}"
                            aria-label="Book slot on ${escapeHtml(dayKey)} at ${escapeHtml(formatTimeCompact(quickBookTime))}"
                          >
                            + ${escapeHtml(formatTimeCompact(quickBookTime))}
                          </button>
                        `
                            : ''
                        }
                      </div>
                    `;
                  })
                  .join('')}
              `;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;
}

function renderMonthlyView(state, filteredAppointments) {
  const cells = getMonthGridKeys(state.selectedDate);
  const today = toDateKey(new Date());
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const selectedDayAppts = filteredAppointments
    .filter((a) => a.date === state.selectedDate)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const selectedDaySlots = getSlotsForDate(state.appointments, state.selectedDate, 30);
  const openSlotCount = selectedDaySlots.filter((s) => s.available).length;

  return `
    <div class="monthly-layout">
      <div class="surface-card month-grid-card">
        <div class="month-weekdays">
          ${weekdays.map((w) => `<div class="month-weekday-cell">${w}</div>`).join('')}
        </div>
        <div class="month-grid">
          ${cells
            .map((cell) => {
              const dayAppts = filteredAppointments
                .filter((a) => a.date === cell.dateKey)
                .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
              const isToday = cell.dateKey === today;
              const isSelected = cell.dateKey === state.selectedDate;
              const visibleAppts = dayAppts.slice(0, 3);
              const overflowCount = dayAppts.length - visibleAppts.length;

              return `
                <div
                  class="month-day-cell ${cell.inCurrentMonth ? '' : 'is-outside'} ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}"
                  data-select-month-day="${escapeHtml(cell.dateKey)}"
                >
                  <div class="month-day-head">
                    <button
                      type="button"
                      class="month-day-number tabular-nums"
                      data-select-month-day="${escapeHtml(cell.dateKey)}"
                    >${cell.dayNumber}</button>
                    <button
                      type="button"
                      class="month-day-add"
                      data-book-slot-date="${escapeHtml(cell.dateKey)}"
                      title="Schedule on ${escapeHtml(cell.dateKey)}"
                      aria-label="Book on ${escapeHtml(cell.dateKey)}"
                    >+</button>
                  </div>
                  <div class="month-day-events">
                    ${visibleAppts
                      .map(
                        (appt) => `
                      <button
                        type="button"
                        class="month-event-row status-surface-${escapeHtml(appt.status)}"
                        data-open-booking="${escapeHtml(appt.id)}"
                      >
                        <span class="tabular-nums month-event-time">${escapeHtml(appt.startTime)}</span>
                        <span class="month-event-name">${escapeHtml(appt.clientName)}</span>
                      </button>
                    `
                      )
                      .join('')}
                    ${
                      overflowCount > 0
                        ? `<button type="button" class="month-more-btn" data-focus-day="${escapeHtml(cell.dateKey)}">+${overflowCount} more</button>`
                        : ''
                    }
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>

      <aside class="surface-card month-side-panel" aria-label="Selected day agenda">
        <div class="card-header-bar">
          <div>
            <h3 class="card-title">${escapeHtml(formatDateReadable(state.selectedDate, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }))}</h3>
            <p class="card-subtitle tabular-nums">${selectedDayAppts.length} bookings · ${openSlotCount} open 30m slots</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-focus-day="${escapeHtml(state.selectedDate)}">Day View</button>
        </div>

        <div class="month-side-body">
          ${
            selectedDayAppts.length === 0
              ? `
            <div class="empty-inline">
              <p>No matching appointments scheduled for this date.</p>
              <button type="button" class="btn btn-primary btn-sm" data-book-slot-date="${escapeHtml(state.selectedDate)}">Schedule Appointment</button>
            </div>
          `
              : `
            <div class="side-agenda-list">
              ${selectedDayAppts
                .map(
                  (appt) => `
                <button type="button" class="side-agenda-item status-surface-${escapeHtml(appt.status)}" data-open-booking="${escapeHtml(appt.id)}">
                  <div class="side-agenda-top">
                    <span class="tabular-nums side-agenda-time">${escapeHtml(formatTimeCompact(appt.startTime))} – ${escapeHtml(formatTimeCompact(appt.endTime))}</span>
                    ${renderStatusLabel(appt.status)}
                  </div>
                  <div class="side-agenda-client">${escapeHtml(appt.clientName)}</div>
                  <div class="side-agenda-meta">${escapeHtml(appt.serviceName)} · ${escapeHtml(appt.specialist)}</div>
                </button>
              `
                )
                .join('')}
            </div>
          `
          }

          <div class="side-open-slots-section">
            <div class="side-section-label">Quick Book Open Slots</div>
            <div class="side-slot-grid">
              ${selectedDaySlots
                .filter((s) => s.available)
                .slice(0, 8)
                .map(
                  (s) => `
                <button
                  type="button"
                  class="quick-slot-btn tabular-nums"
                  data-book-slot-date="${escapeHtml(state.selectedDate)}"
                  data-book-slot-time="${escapeHtml(s.startTime)}"
                >${escapeHtml(formatTimeCompact(s.startTime))}</button>
              `
                )
                .join('') || '<span class="muted-note">No open 30m slots remaining on this day.</span>'}
            </div>
          </div>
        </div>
      </aside>
    </div>
  `;
}

export function renderCalendarView(container, callbacks) {
  const state = getState();
  const metrics = getDashboardMetrics(state.appointments);
  const filteredAppointments = getFilteredAppointments({ applyDateRange: false });

  let calendarBody = '';
  if (state.calendarMode === 'day') {
    calendarBody = renderDailyView(state, filteredAppointments);
  } else if (state.calendarMode === 'week') {
    calendarBody = renderWeeklyView(state, filteredAppointments);
  } else {
    calendarBody = renderMonthlyView(state, filteredAppointments);
  }

  container.innerHTML = `
    <div class="view-stack">
      ${renderWorkspaceBanner(state)}
      ${renderDashboardKpis(metrics)}
      ${renderCalendarToolbar(state)}
      ${calendarBody}
    </div>
  `;

  // Wire calendar toolbar & view interactions
  container.querySelectorAll('[data-cal-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dir = Number(btn.getAttribute('data-cal-nav'));
      setState({ selectedDate: shiftPeriod(state.calendarMode, state.selectedDate, dir) });
    });
  });

  const todayBtn = container.querySelector('[data-cal-today]');
  if (todayBtn) {
    todayBtn.addEventListener('click', () => {
      setState({ selectedDate: toDateKey(new Date()) });
    });
  }

  const jumpInput = container.querySelector('#calendar-date-jump');
  if (jumpInput) {
    jumpInput.addEventListener('change', () => {
      if (jumpInput.value) {
        setState({ selectedDate: jumpInput.value });
      }
    });
  }

  container.querySelectorAll('[data-cal-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setState({ calendarMode: btn.getAttribute('data-cal-mode') });
    });
  });

  container.querySelectorAll('[data-filter-status]').forEach((btn) => {
    btn.addEventListener('click', () => {
      updateFilters({ status: btn.getAttribute('data-filter-status') });
    });
  });

  const srvSelect = container.querySelector('#cal-filter-service');
  if (srvSelect) {
    srvSelect.addEventListener('change', () => {
      updateFilters({ serviceId: srvSelect.value });
    });
  }

  const spSelect = container.querySelector('#cal-filter-specialist');
  if (spSelect) {
    spSelect.addEventListener('change', () => {
      updateFilters({ specialist: spSelect.value });
    });
  }

  const clearBtn = container.querySelector('#cal-clear-filters');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      setState({ searchQuery: '' });
      const searchInput = document.getElementById('global-search-input');
      if (searchInput) searchInput.value = '';
      updateFilters({ status: 'all', serviceId: 'all', specialist: 'all' });
    });
  }

  // Focus day -> switches to Daily View for that day
  container.querySelectorAll('[data-focus-day]').forEach((el) => {
    el.addEventListener('click', () => {
      setState({
        selectedDate: el.getAttribute('data-focus-day'),
        calendarMode: 'day',
      });
    });
  });

  // Select month day without leaving Monthly View
  container.querySelectorAll('[data-select-month-day]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-open-booking]') || e.target.closest('[data-book-slot-date]')) {
        return;
      }
      const key = el.getAttribute('data-select-month-day');
      if (key && key !== state.selectedDate) {
        setState({ selectedDate: key });
      }
    });
  });

  // Open existing appointment detail drawer
  container.querySelectorAll('[data-open-booking]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.openDetailDrawer(el.getAttribute('data-open-booking'));
    });
  });

  // Open booking modal prefilled with slot date/time
  container.querySelectorAll('[data-book-slot-date]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.openBookingModal({
        date: el.getAttribute('data-book-slot-date'),
        startTime: el.getAttribute('data-book-slot-time') || undefined,
      });
    });
  });
}
