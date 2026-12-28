/**
 * InterruptionCancel — vanilla JavaScript implementation.
 * Contract compliance: see COMPLIANCE.md.
 *
 * Build-once DOM, mutated in place (see patterns/TEMPLATE.md conventions).
 */

/** Polite announcements per phase (constraint: cancellation-announced). */
export const WORK_ANNOUNCEMENTS = {
  running: '',
  'cancel-requested': 'Cancellation requested — stopping.',
  cancelled: 'Work cancelled.',
  completed: 'Work completed.',
};

export const RACE_DISCLOSURE =
  'This work finished before the cancellation took effect.';

/**
 * Shared vocabulary for the takeover half of the pattern (constraints:
 * control-indicator-updates, yield-announced, in-flight-disclosed,
 * take-control-reachable). The tests import this map.
 */
export const TAKEOVER_TEXT = {
  agentHasControl: 'Agent has control',
  userHasControl: 'You have control',
  takeControl: 'Take control',
  handBack: 'Hand back',
  yielded: (workLabel) => `You have control. Paused: ${workLabel}.`,
  resumed: (workLabel) => `Resumed: ${workLabel}.`,
  inFlight: {
    pending: 'In progress when you took control',
    finished: 'Finished after you took control',
    stopped: 'Stopped when you took control',
    partial: 'Partially done when you took control',
  },
};

/** Default dead zone for pointer movement, in CSS pixels (constraint: pointer-move-threshold). */
export const DEFAULT_MOVE_THRESHOLD = 16;

/**
 * Default test for "the agent made this event": browsers mark script-dispatched
 * events untrusted (constraint: agent-input-ignored).
 * @param {Event} event
 */
export const defaultIsAgentEvent = (event) => !event.isTrusted;

/** Discrete input that preempts the agent at once (constraint: input-preempts). */
const PREEMPTING_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'];

export class InterruptionCancel {
  /**
   * @param {object} options
   * @param {string} options.workLabel Names the work; carried into the cancel
   *   control's accessible name.
   * @param {() => void} options.onCancel Called exactly once when the user
   *   requests cancellation.
   * @param {HTMLElement} [options.surface] The surface the agent drives and
   *   the user can also operate. Providing it turns on takeover: the user's
   *   own input on it yields control.
   * @param {() => void} [options.onYield] Called once each time control
   *   passes to the user. Pause the agent here.
   * @param {(info: {resync: true}) => void} [options.onHandBack] Called when
   *   the user hands control back. Re-read the surface before acting.
   * @param {number} [options.moveThreshold] CSS pixels pointer movement must
   *   travel before it yields.
   * @param {(event: Event) => boolean} [options.isAgentEvent] Tells
   *   agent-generated events apart from the user's.
   */
  constructor({
    workLabel,
    onCancel,
    surface = null,
    onYield,
    onHandBack,
    moveThreshold = DEFAULT_MOVE_THRESHOLD,
    isAgentEvent = defaultIsAgentEvent,
  }) {
    this.workLabel = workLabel;
    this.onCancel = onCancel;
    this.surface = surface;
    this.onYield = onYield;
    this.onHandBack = onHandBack;
    this.moveThreshold = moveThreshold;
    this.isAgentEvent = isAgentEvent;
    this.phase = 'completed'; // running | yielded | cancel-requested | cancelled | completed
    this.cancelWasRequested = false;
    this.inFlight = null;
    this.moveOrigin = null;

    this.root = null;
    this.wrapper = null;
    this.liveRegion = null;
    this.region = null;
    this.progressEl = null;
    this.pendingEl = null;
    this.summaryEl = null;
    this.outcomeEl = null;
    this.raceEl = null;
    this.doneLabel = null;
    this.doneList = null;
    this.stoppedLabel = null;
    this.stoppedList = null;
    this.cancelBtn = null;
    this.controlEl = null;
    this.inFlightEl = null;
    this.toggleBtn = null;

    this.handleKeydown = (event) => {
      // Escape requests cancellation while focus is inside the component,
      // but not on the shared surface: there it belongs to the user's app
      // (constraint: escape-cancels).
      if (event.key !== 'Escape' || this.phase !== 'running') return;
      if (this.surface?.contains(event.target)) return;
      this.requestCancel();
    };

    // Capture phase, so the host app's own handlers cannot swallow the input
    // before it preempts the agent (constraints: input-preempts,
    // agent-input-ignored).
    this.handleSurfaceInput = (event) => {
      if (this.phase !== 'running' || this.isAgentEvent(event)) return;
      this.takeControl();
    };

    // Continuous movement needs a dead zone; discrete input does not
    // (constraint: pointer-move-threshold).
    this.handleSurfaceMove = (event) => {
      if (this.phase !== 'running' || this.isAgentEvent(event)) return;
      const { clientX: x, clientY: y } = event;
      if (!this.moveOrigin) {
        this.moveOrigin = { x, y };
        return;
      }
      if (Math.hypot(x - this.moveOrigin.x, y - this.moveOrigin.y) > this.moveThreshold) {
        this.takeControl();
      }
    };
  }

  mount(container) {
    this.root =
      typeof container === 'string' ? document.querySelector(container) : container;
    if (!this.root) throw new Error('InterruptionCancel: container not found');

    this.wrapper = document.createElement('div');
    this.wrapper.className = 'interruption-cancel';
    this.wrapper.dataset.phase = this.phase;
    this.wrapper.addEventListener('keydown', this.handleKeydown);

    this.liveRegion = document.createElement('div');
    this.liveRegion.className = 'sr-only';
    this.liveRegion.setAttribute('role', 'status');
    this.liveRegion.setAttribute('aria-live', 'polite');
    this.liveRegion.setAttribute('aria-atomic', 'true');

    // tabindex -1: focus recovery target when the cancel control goes away
    // (constraint: focus-not-lost).
    this.region = document.createElement('div');
    this.region.className = 'interruption-cancel__region';
    this.region.tabIndex = -1;

    this.progressEl = document.createElement('p');
    this.progressEl.className = 'interruption-cancel__progress';
    this.progressEl.hidden = true;

    this.pendingEl = document.createElement('p');
    this.pendingEl.className = 'interruption-cancel__pending';
    this.pendingEl.textContent = 'Cancelling…';
    this.pendingEl.hidden = true;

    this.summaryEl = document.createElement('div');
    this.summaryEl.className = 'interruption-cancel__summary';
    this.summaryEl.hidden = true;

    this.outcomeEl = document.createElement('p');
    this.outcomeEl.className = 'interruption-cancel__outcome';

    this.raceEl = document.createElement('p');
    this.raceEl.className = 'interruption-cancel__race-note';
    this.raceEl.textContent = RACE_DISCLOSURE;
    this.raceEl.hidden = true;

    this.doneLabel = document.createElement('p');
    this.doneLabel.className = 'interruption-cancel__list-label';
    this.doneLabel.textContent = 'Already done:';
    this.doneLabel.hidden = true;
    this.doneList = document.createElement('ul');
    this.doneList.className = 'interruption-cancel__done';
    this.doneList.hidden = true;

    this.stoppedLabel = document.createElement('p');
    this.stoppedLabel.className = 'interruption-cancel__list-label';
    this.stoppedLabel.textContent = 'Stopped before:';
    this.stoppedLabel.hidden = true;
    this.stoppedList = document.createElement('ul');
    this.stoppedList.className = 'interruption-cancel__stopped';
    this.stoppedList.hidden = true;

    this.summaryEl.append(
      this.outcomeEl,
      this.raceEl,
      this.doneLabel,
      this.doneList,
      this.stoppedLabel,
      this.stoppedList,
    );
    this.inFlightEl = document.createElement('p');
    this.inFlightEl.className = 'interruption-cancel__in-flight';
    this.inFlightEl.hidden = true;

    this.region.append(this.progressEl, this.inFlightEl, this.pendingEl, this.summaryEl);

    // Who has control, in words (constraint: control-indicator-updates).
    this.controlEl = document.createElement('p');
    this.controlEl.className = 'interruption-cancel__control';
    this.controlEl.hidden = true;

    // One button for take-control and handback-control: its label changes,
    // the element does not, so activating it never strands focus. It sits
    // outside the surface (constraint: take-control-reachable).
    this.toggleBtn = document.createElement('button');
    this.toggleBtn.type = 'button';
    this.toggleBtn.className = 'interruption-cancel__control-toggle';
    this.toggleBtn.hidden = true;
    this.toggleBtn.addEventListener('click', () => {
      if (this.phase === 'running') this.takeControl();
      else if (this.phase === 'yielded') this.handBack();
    });

    if (this.surface) {
      for (const type of PREEMPTING_EVENTS) {
        this.surface.addEventListener(type, this.handleSurfaceInput, true);
      }
      this.surface.addEventListener('pointermove', this.handleSurfaceMove, true);
    }

    this.cancelBtn = document.createElement('button');
    this.cancelBtn.type = 'button';
    this.cancelBtn.className = 'interruption-cancel__cancel';
    this.cancelBtn.textContent = 'Cancel';
    this.cancelBtn.setAttribute('aria-label', `Cancel: ${this.workLabel}`);
    this.cancelBtn.hidden = true;
    this.cancelBtn.addEventListener('click', () => this.requestCancel());

    this.wrapper.append(
      this.liveRegion,
      this.controlEl,
      this.region,
      this.toggleBtn,
      this.cancelBtn,
    );
    this.root.append(this.wrapper);
  }

  /**
   * Begins (or restarts) a run. Ignored while a cancellation is pending:
   * cancel-requested settles only through finish(), never back to running
   * (constraint: no-silent-continuation).
   */
  start() {
    if (this.phase === 'cancel-requested') return;
    this.phase = 'running';
    this.cancelWasRequested = false;
    this.progressEl.hidden = true;
    this.progressEl.textContent = '';
    this.pendingEl.hidden = true;
    this.summaryEl.hidden = true;
    this.raceEl.hidden = true;
    this.#fillList(this.doneLabel, this.doneList, []);
    this.#fillList(this.stoppedLabel, this.stoppedList, []);
    this.cancelBtn.hidden = false;
    this.inFlight = null;
    this.moveOrigin = null;
    this.inFlightEl.hidden = true;
    this.inFlightEl.textContent = '';
    this.#renderControl();
    this.wrapper.dataset.phase = this.phase;
    this.liveRegion.textContent = '';
  }

  /**
   * Control passes to the user, by their input on the surface or the Take
   * control button. Focus is never moved: the user's own input already put
   * it where they want it.
   */
  takeControl() {
    if (this.phase !== 'running') return;
    this.phase = 'yielded';
    this.wrapper.dataset.phase = this.phase;
    if (this.inFlight) {
      this.inFlight.yielded = true;
      this.#renderInFlight();
    }
    this.#renderControl();
    this.liveRegion.textContent = TAKEOVER_TEXT.yielded(this.workLabel);
    this.onYield?.();
  }

  /**
   * Only this call resumes; no timer anywhere in this class can
   * (constraint: explicit-handback).
   */
  handBack() {
    if (this.phase !== 'yielded') return;
    this.phase = 'running';
    this.moveOrigin = null;
    this.inFlight = null;
    this.inFlightEl.hidden = true;
    this.wrapper.dataset.phase = this.phase;
    this.#renderControl();
    this.liveRegion.textContent = TAKEOVER_TEXT.resumed(this.workLabel);
    this.onHandBack?.({ resync: true });
  }

  /**
   * The agent's only door to the shared surface. Runs `action` and returns
   * true while running; returns false and does not run it otherwise
   * (constraints: input-preempts, no-actions-while-yielded).
   * @param {() => void} action
   */
  dispatchAgentAction(action) {
    if (this.phase !== 'running') return false;
    action();
    return true;
  }

  /**
   * Host reports the agent action now in flight (null when none).
   * @param {string|null} label
   */
  setInFlight(label) {
    if (this.phase !== 'running') return;
    this.inFlight = label ? { label, outcome: 'pending', yielded: false } : null;
  }

  /**
   * Host reports how the in-flight action ended (constraint:
   * in-flight-disclosed).
   * @param {'finished'|'stopped'|'partial'} outcome
   */
  settleInFlight(outcome) {
    if (!this.inFlight) return;
    this.inFlight.outcome = outcome;
    if (this.inFlight.yielded) this.#renderInFlight();
    else this.inFlight = null;
  }

  #renderInFlight() {
    const { label, outcome } = this.inFlight;
    this.inFlightEl.dataset.inFlight = outcome;
    this.inFlightEl.textContent = `${TAKEOVER_TEXT.inFlight[outcome]}: ${label}.`;
    this.inFlightEl.hidden = this.phase !== 'yielded';
  }

  #renderControl() {
    const active = this.phase === 'running' || this.phase === 'yielded';
    const shown = Boolean(this.surface) && active;
    const user = this.phase === 'yielded';
    this.controlEl.hidden = !shown;
    this.toggleBtn.hidden = !shown;
    this.controlEl.dataset.controller = user ? 'user' : 'agent';
    this.controlEl.textContent = user ? TAKEOVER_TEXT.userHasControl : TAKEOVER_TEXT.agentHasControl;
    const verb = user ? TAKEOVER_TEXT.handBack : TAKEOVER_TEXT.takeControl;
    this.toggleBtn.textContent = verb;
    this.toggleBtn.setAttribute('aria-label', `${verb}: ${this.workLabel}`);
  }

  /**
   * Progress may keep arriving while cancellation is pending; it renders
   * without resetting the phase (constraint: no-silent-continuation).
   */
  setProgress(text) {
    if (this.phase === 'cancelled' || this.phase === 'completed') return;
    this.progressEl.textContent = text;
    this.progressEl.hidden = text === '';
  }

  /**
   * Synchronous acknowledgment, no confirmation dialog
   * (constraints: immediate-acknowledgment, cancel-not-gated).
   */
  requestCancel() {
    if (this.phase !== 'running' && this.phase !== 'yielded') return;
    this.cancelWasRequested = true;
    this.#reclaimFocusFromCancel();
    this.phase = 'cancel-requested';
    this.cancelBtn.hidden = true;
    this.inFlightEl.hidden = true;
    this.#renderControl();
    this.pendingEl.hidden = false;
    this.wrapper.dataset.phase = this.phase;
    this.liveRegion.textContent = WORK_ANNOUNCEMENTS[this.phase];
    this.onCancel();
  }

  /**
   * Host reports the work settled.
   * @param {object} [result]
   * @param {'completed'|'cancelled'} [result.outcome] Omit to infer:
   *   cancelled if cancellation was requested, completed otherwise. Pass
   *   'completed' explicitly when the work finished despite a pending cancel
   *   (constraint: completion-race-honest).
   * @param {string[]} [result.completedWork] Side effects that happened
   *   (constraint: partial-work-honesty).
   * @param {string[]} [result.stoppedWork] Work stopped before it ran.
   */
  finish({ outcome, completedWork = [], stoppedWork = [] } = {}) {
    if (this.phase === 'cancelled' || this.phase === 'completed') return;

    const inferred = this.phase === 'cancel-requested' ? 'cancelled' : 'completed';
    const settled = outcome ?? inferred;
    const raced = settled === 'completed' && this.cancelWasRequested;

    this.#reclaimFocusFromCancel();
    this.phase = settled;
    this.cancelBtn.hidden = true;
    this.pendingEl.hidden = true;
    this.progressEl.hidden = true;
    this.inFlightEl.hidden = true;
    this.#renderControl();
    this.wrapper.dataset.phase = this.phase;

    this.outcomeEl.textContent =
      settled === 'cancelled'
        ? `Cancelled: ${this.workLabel}.`
        : `Completed: ${this.workLabel}.`;
    this.raceEl.hidden = !raced;
    this.#fillList(this.doneLabel, this.doneList, completedWork);
    this.#fillList(
      this.stoppedLabel,
      this.stoppedList,
      settled === 'cancelled' ? stoppedWork : [],
    );
    this.summaryEl.hidden = false;

    // A raced completion says so to assistive technology too, not only
    // visually (constraint: completion-race-honest).
    this.liveRegion.textContent = raced
      ? `${WORK_ANNOUNCEMENTS.completed} ${RACE_DISCLOSURE}`
      : WORK_ANNOUNCEMENTS[this.phase];
  }

  #fillList(labelEl, listEl, items) {
    listEl.textContent = '';
    for (const item of items) {
      const li = document.createElement('li');
      li.textContent = item;
      listEl.append(li);
    }
    labelEl.hidden = items.length === 0;
    listEl.hidden = items.length === 0;
  }

  #reclaimFocusFromCancel() {
    if (document.activeElement === this.cancelBtn) this.region.focus();
  }

  getPhase() {
    return this.phase;
  }

  destroy() {
    this.wrapper?.removeEventListener('keydown', this.handleKeydown);
    if (this.surface) {
      for (const type of PREEMPTING_EVENTS) {
        this.surface.removeEventListener(type, this.handleSurfaceInput, true);
      }
      this.surface.removeEventListener('pointermove', this.handleSurfaceMove, true);
    }
    this.wrapper?.remove();
    this.wrapper = null;
    this.root = null;
  }
}
