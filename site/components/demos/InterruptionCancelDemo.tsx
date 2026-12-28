'use client';

import { useEffect, useRef, useState } from 'react';
import {
  InterruptionCancel,
  type InFlightOutcome,
  type InterruptionCancelHandle,
} from '@patterns/interruption-cancel/react/InterruptionCancel';

const STEPS = [
  'Draft summary written',
  'Calendar invite created',
  'Notification email sent',
];

function CancelDemo() {
  const [running, setRunning] = useState(false);
  const [outcome, setOutcome] = useState<'completed' | 'cancelled'>();
  const [done, setDone] = useState<string[]>([]);
  const [stopped, setStopped] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const cancelRequested = useRef(false);

  useEffect(() => () => clearInterval(timer.current), []);

  const start = () => {
    clearInterval(timer.current);
    cancelRequested.current = false;
    setDone([]);
    setStopped([]);
    setOutcome(undefined);
    setRunning(true);
    let i = 0;
    timer.current = setInterval(() => {
      i += 1;
      setDone(STEPS.slice(0, i));
      if (i >= STEPS.length) {
        clearInterval(timer.current);
        setOutcome('completed');
        setRunning(false);
      }
    }, 1400);
  };

  const cancel = () => {
    cancelRequested.current = true;
    // The host's abort is asynchronous — the component acknowledges
    // immediately on its own; the work settles ~a step later.
    setTimeout(() => {
      clearInterval(timer.current);
      setDone((completed) => {
        setStopped(STEPS.slice(completed.length));
        return completed;
      });
      setOutcome('cancelled');
      setRunning(false);
    }, 700);
  };

  return (
    <div>
      <div className="demo-controls">
        <button type="button" className="demo-button" onClick={start} disabled={running}>
          Run a 3-step agent task
        </button>
      </div>
      <InterruptionCancel
        workLabel="the follow-up task"
        running={running}
        outcome={outcome}
        progress={running ? `Step ${Math.min(done.length + 1, STEPS.length)} of ${STEPS.length}` : undefined}
        completedWork={done}
        stoppedWork={stopped}
        onCancel={cancel}
      />
      <p className="demo-note">
        Cancel mid-run: the acknowledgment is immediate, and the settled state
        reports which side effects already happened instead of hiding them.
      </p>
    </div>
  );
}

const DRAFT = 'Hi Ana, following up on Thursday. The summary and the invite are attached.';

/**
 * Takeover: the agent types into a field you can also type into. Click or
 * type in it and you have control at once; the agent waits until you hand
 * it back, then carries on after whatever you wrote.
 */
function TakeoverDemo() {
  const handle = useRef<InterruptionCancelHandle>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const remaining = useRef('');
  const [running, setRunning] = useState(false);
  const [outcome, setOutcome] = useState<'completed' | 'cancelled'>();
  const [inFlightOutcome, setInFlightOutcome] = useState<InFlightOutcome>();

  useEffect(() => () => clearInterval(timer.current), []);

  const stop = (result: 'completed' | 'cancelled') => {
    clearInterval(timer.current);
    setOutcome(result);
    setRunning(false);
  };

  const start = () => {
    clearInterval(timer.current);
    if (field.current) field.current.value = '';
    remaining.current = DRAFT;
    setOutcome(undefined);
    setInFlightOutcome(undefined);
    setRunning(true);
    timer.current = setInterval(() => {
      // Every keystroke goes through the gate; while you have control it
      // refuses, so the agent's hands are off the field.
      handle.current?.dispatchAgentAction(() => {
        const el = field.current;
        if (!el) return;
        // Setting value programmatically fires no input events, so the
        // agent's typing never counts as yours.
        el.value += remaining.current[0];
        remaining.current = remaining.current.slice(1);
        if (remaining.current === '') stop('completed');
      });
    }, 90);
  };

  return (
    <div>
      <div className="demo-controls">
        <button type="button" className="demo-button" onClick={start} disabled={running}>
          Let the agent draft an email
        </button>
      </div>
      <InterruptionCancel
        ref={handle}
        workLabel="the email draft"
        running={running}
        outcome={outcome}
        surface={<textarea ref={field} aria-label="Email draft" rows={3} />}
        inFlightAction={running ? 'Typing the draft' : undefined}
        inFlightOutcome={inFlightOutcome}
        onYield={() => setInFlightOutcome(remaining.current ? 'partial' : 'finished')}
        onHandBack={() => setInFlightOutcome(undefined)}
        onCancel={() => stop('cancelled')}
      />
      <p className="demo-note">
        Click or type in the draft while the agent writes: you have control at
        once, and it stays yours until you press Hand back. Moving the mouse a
        few pixels doesn&apos;t count.
      </p>
    </div>
  );
}

export function InterruptionCancelDemo() {
  return (
    <div>
      <CancelDemo />
      <TakeoverDemo />
    </div>
  );
}
