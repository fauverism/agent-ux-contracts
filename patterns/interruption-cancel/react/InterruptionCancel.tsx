import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
  type SyntheticEvent,
} from 'react';

export type WorkPhase = 'running' | 'yielded' | 'cancel-requested' | 'cancelled' | 'completed';

/** How an agent action that was in flight at the moment of yielding ended. */
export type InFlightOutcome = 'finished' | 'stopped' | 'partial';

/** Polite announcements per phase (constraint: cancellation-announced). */
export const WORK_ANNOUNCEMENTS: Record<Exclude<WorkPhase, 'yielded'>, string> = {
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
  yielded: (workLabel: string) => `You have control. Paused: ${workLabel}.`,
  resumed: (workLabel: string) => `Resumed: ${workLabel}.`,
  inFlight: {
    pending: 'In progress when you took control',
    finished: 'Finished after you took control',
    stopped: 'Stopped when you took control',
    partial: 'Partially done when you took control',
  } satisfies Record<InFlightOutcome | 'pending', string>,
} as const;

/** Default dead zone for pointer movement, in CSS pixels (constraint: pointer-move-threshold). */
export const DEFAULT_MOVE_THRESHOLD = 16;

/**
 * Default test for "the agent made this event": browsers mark script-dispatched
 * events untrusted, so anything the page itself synthesized is not user input
 * (constraint: agent-input-ignored).
 */
export const defaultIsAgentEvent = (event: Event) => !event.isTrusted;

export interface InterruptionCancelHandle {
  /**
   * The agent's only door to the shared surface. Runs `action` and returns
   * true while running; returns false and does not run it otherwise
   * (constraints: input-preempts, no-actions-while-yielded).
   */
  dispatchAgentAction: (action: () => void) => boolean;
  getPhase: () => WorkPhase;
}

export interface InterruptionCancelProps {
  /** Names the work; carried into the controls' accessible names. */
  workLabel: string;
  /** True while the host's work is executing. */
  running: boolean;
  /**
   * How the work ended, reported on the falling edge of `running`. Omit to
   * infer: cancelled if cancellation was requested, completed otherwise.
   * Pass 'completed' explicitly when the work finished despite a pending
   * cancel (constraint: completion-race-honest).
   */
  outcome?: 'completed' | 'cancelled';
  /** Progress display while running (and while cancellation is pending). */
  progress?: string;
  /** Side effects that completed before the stop (constraint: partial-work-honesty). */
  completedWork?: string[];
  /** Work that was stopped before it ran. */
  stoppedWork?: string[];
  /** Called exactly once when the user requests cancellation. */
  onCancel: () => void;

  /**
   * The surface the agent drives and the user can also operate (a screen
   * view, a browser tab, a document). Providing it turns on takeover: the
   * user's own input on it yields control.
   */
  surface?: ReactNode;
  /** Called once each time control passes to the user. Pause the agent here. */
  onYield?: () => void;
  /** Called when the user hands control back. Re-read the surface before acting. */
  onHandBack?: (info: { resync: true }) => void;
  /** Label of the agent action in flight right now, if any. */
  inFlightAction?: string;
  /** How that action ended, once the host knows (constraint: in-flight-disclosed). */
  inFlightOutcome?: InFlightOutcome;
  /** Distance in CSS pixels pointer movement must travel before it yields. */
  moveThreshold?: number;
  /** Tells agent-generated events apart from the user's. */
  isAgentEvent?: (event: Event) => boolean;
  /** Imperative handle; the agent's actions go through `dispatchAgentAction`. */
  ref?: Ref<InterruptionCancelHandle>;
}

export function InterruptionCancel({
  workLabel,
  running,
  outcome,
  progress,
  completedWork = [],
  stoppedWork = [],
  onCancel,
  surface,
  onYield,
  onHandBack,
  inFlightAction,
  inFlightOutcome,
  moveThreshold = DEFAULT_MOVE_THRESHOLD,
  isAgentEvent = defaultIsAgentEvent,
  ref,
}: InterruptionCancelProps) {
  const initial: WorkPhase = running ? 'running' : 'completed';
  const [phase, setPhaseState] = useState<WorkPhase>(initial);
  // The action gate reads this, not React state: a yield must close the gate
  // in the same tick as the input, before any re-render
  // (constraint: input-preempts).
  const phaseRef = useRef<WorkPhase>(initial);
  // Takeover announcements; null falls back to the per-phase vocabulary.
  const [takeoverAnnouncement, setTakeoverAnnouncement] = useState<string | null>(null);
  const [yieldedDuring, setYieldedDuring] = useState<string | null>(null);
  const wasRunning = useRef(running);
  const cancelWasRequested = useRef(false);
  const moveOrigin = useRef<{ x: number; y: number } | null>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const hasSurface = surface !== undefined;

  const setPhase = (next: WorkPhase) => {
    phaseRef.current = next;
    setPhaseState(next);
  };

  useImperativeHandle(
    ref,
    () => ({
      dispatchAgentAction: (action) => {
        if (phaseRef.current !== 'running') return false;
        action();
        return true;
      },
      getPhase: () => phaseRef.current,
    }),
    [],
  );

  // If the focused cancel control is about to be removed, keep focus on the
  // work region instead of letting it drop to <body>
  // (constraint: focus-not-lost).
  const reclaimFocusFromCancel = () => {
    if (cancelRef.current && document.activeElement === cancelRef.current) {
      regionRef.current?.focus();
    }
  };

  useEffect(() => {
    const was = wasRunning.current;
    wasRunning.current = running;

    if (running && !was) {
      // Rising edge only — once cancellation is requested, nothing short of a
      // fresh run re-enters running (constraint: no-silent-continuation).
      cancelWasRequested.current = false;
      moveOrigin.current = null;
      setYieldedDuring(null);
      setTakeoverAnnouncement(null);
      setPhase('running');
    } else if (!running && was) {
      reclaimFocusFromCancel();
      const current = phaseRef.current;
      if (current === 'cancel-requested') {
        setPhase(outcome === 'completed' ? 'completed' : 'cancelled');
      } else if (current === 'running' || current === 'yielded') {
        setPhase(outcome === 'cancelled' ? 'cancelled' : 'completed');
      }
      setTakeoverAnnouncement(null);
    }
  }, [running, outcome]);

  // Synchronous acknowledgment, no confirmation dialog
  // (constraints: immediate-acknowledgment, cancel-not-gated).
  const handleCancel = () => {
    if (phaseRef.current !== 'running' && phaseRef.current !== 'yielded') return;
    cancelWasRequested.current = true;
    reclaimFocusFromCancel();
    setTakeoverAnnouncement(null);
    setPhase('cancel-requested');
    onCancel();
  };

  // Control passes to the user. Focus is never moved here: the user's own
  // input already put it where they want it.
  const yieldToUser = () => {
    if (phaseRef.current !== 'running') return;
    setPhase('yielded');
    setYieldedDuring(inFlightAction ?? null);
    setTakeoverAnnouncement(TAKEOVER_TEXT.yielded(workLabel));
    onYield?.();
  };

  // Only an explicit press resumes; no timer anywhere in this component can
  // (constraint: explicit-handback).
  const handBack = () => {
    if (phaseRef.current !== 'yielded') return;
    moveOrigin.current = null;
    setYieldedDuring(null);
    setPhase('running');
    setTakeoverAnnouncement(TAKEOVER_TEXT.resumed(workLabel));
    onHandBack?.({ resync: true });
  };

  const toggleControl = () => {
    if (phaseRef.current === 'running') yieldToUser();
    else if (phaseRef.current === 'yielded') handBack();
  };

  // Capture phase, so the host app's own handlers cannot swallow the input
  // before it preempts the agent (constraints: input-preempts,
  // agent-input-ignored).
  const handleSurfaceInput = (event: SyntheticEvent) => {
    if (phaseRef.current !== 'running') return;
    if (isAgentEvent(event.nativeEvent)) return;
    yieldToUser();
  };

  // Continuous movement needs a dead zone; discrete input does not
  // (constraint: pointer-move-threshold).
  const handleSurfaceMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (phaseRef.current !== 'running') return;
    if (isAgentEvent(event.nativeEvent)) return;
    const { clientX: x, clientY: y } = event;
    if (!moveOrigin.current) {
      moveOrigin.current = { x, y };
      return;
    }
    const distance = Math.hypot(x - moveOrigin.current.x, y - moveOrigin.current.y);
    if (distance > moveThreshold) yieldToUser();
  };

  // Escape requests cancellation while focus is inside the component, but
  // not on the shared surface: there it belongs to the user's app
  // (constraint: escape-cancels).
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || phaseRef.current !== 'running') return;
    if (surfaceRef.current?.contains(event.target as Node)) return;
    event.stopPropagation();
    handleCancel();
  };

  const settled = phase === 'cancelled' || phase === 'completed';
  const raced = phase === 'completed' && cancelWasRequested.current;
  const active = phase === 'running' || phase === 'yielded';

  const liveText =
    takeoverAnnouncement ??
    (raced
      ? `${WORK_ANNOUNCEMENTS.completed} ${RACE_DISCLOSURE}`
      : phase === 'yielded'
        ? ''
        : WORK_ANNOUNCEMENTS[phase]);

  return (
    <div className="interruption-cancel" data-phase={phase} onKeyDown={handleKeyDown}>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {/* A raced completion says so to assistive technology too, not only
            visually (constraint: completion-race-honest). */}
        {liveText}
      </div>

      {/* Who has control, in words (constraint: control-indicator-updates). */}
      {hasSurface && active && (
        <p
          className="interruption-cancel__control"
          data-controller={phase === 'yielded' ? 'user' : 'agent'}
        >
          {phase === 'yielded' ? TAKEOVER_TEXT.userHasControl : TAKEOVER_TEXT.agentHasControl}
        </p>
      )}

      {hasSurface && (
        <div
          ref={surfaceRef}
          role="group"
          aria-label={`Workspace: ${workLabel}`}
          className="interruption-cancel__surface"
          onPointerDownCapture={handleSurfaceInput}
          onKeyDownCapture={handleSurfaceInput}
          onWheelCapture={handleSurfaceInput}
          onTouchStartCapture={handleSurfaceInput}
          onPointerMoveCapture={handleSurfaceMove}
        >
          {surface}
        </div>
      )}

      {/* tabIndex -1: focus recovery target when the cancel control goes away. */}
      <div ref={regionRef} tabIndex={-1} className="interruption-cancel__region">
        {!settled && progress && (
          <p className="interruption-cancel__progress">{progress}</p>
        )}

        {/* constraint: in-flight-disclosed */}
        {phase === 'yielded' && yieldedDuring && (
          <p
            className="interruption-cancel__in-flight"
            data-in-flight={inFlightOutcome ?? 'pending'}
          >
            {`${TAKEOVER_TEXT.inFlight[inFlightOutcome ?? 'pending']}: ${yieldedDuring}.`}
          </p>
        )}

        {phase === 'cancel-requested' && (
          <p className="interruption-cancel__pending">Cancelling…</p>
        )}

        {settled && (
          <div className="interruption-cancel__summary">
            <p className="interruption-cancel__outcome">
              {phase === 'cancelled' ? `Cancelled: ${workLabel}.` : `Completed: ${workLabel}.`}
            </p>
            {raced && <p className="interruption-cancel__race-note">{RACE_DISCLOSURE}</p>}
            {completedWork.length > 0 && (
              <>
                <p className="interruption-cancel__list-label">Already done:</p>
                <ul className="interruption-cancel__done">
                  {completedWork.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </>
            )}
            {phase === 'cancelled' && stoppedWork.length > 0 && (
              <>
                <p className="interruption-cancel__list-label">Stopped before:</p>
                <ul className="interruption-cancel__stopped">
                  {stoppedWork.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </div>

      {/* One button for take-control and handback-control: its label changes,
          the element does not, so activating it never strands focus. It sits
          outside the surface (constraint: take-control-reachable). */}
      {hasSurface && active && (
        <button
          type="button"
          className="interruption-cancel__control-toggle"
          aria-label={`${phase === 'yielded' ? TAKEOVER_TEXT.handBack : TAKEOVER_TEXT.takeControl}: ${workLabel}`}
          onClick={toggleControl}
        >
          {phase === 'yielded' ? TAKEOVER_TEXT.handBack : TAKEOVER_TEXT.takeControl}
        </button>
      )}

      {active && (
        <button
          ref={cancelRef}
          type="button"
          className="interruption-cancel__cancel"
          aria-label={`Cancel: ${workLabel}`}
          onClick={handleCancel}
        >
          Cancel
        </button>
      )}
    </div>
  );
}
