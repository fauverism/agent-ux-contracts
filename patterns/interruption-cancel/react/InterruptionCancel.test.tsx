import { test, afterEach, mock } from 'node:test';
import { createRef } from 'react';
import assert from 'node:assert/strict';
import { render, cleanup, fireEvent } from '@testing-library/react';
import axe from 'axe-core';
import {
  InterruptionCancel,
  RACE_DISCLOSURE,
  TAKEOVER_TEXT,
  WORK_ANNOUNCEMENTS,
  type InterruptionCancelHandle,
} from './InterruptionCancel';

afterEach(() => cleanup());

const phase = (c: HTMLElement) =>
  c.querySelector<HTMLElement>('.interruption-cancel')!.dataset.phase;
const liveRegion = (c: HTMLElement) => c.querySelector<HTMLElement>('[role="status"]')!;
const cancelButton = (c: HTMLElement) =>
  c.querySelector<HTMLButtonElement>('.interruption-cancel__cancel');
const region = (c: HTMLElement) =>
  c.querySelector<HTMLElement>('.interruption-cancel__region')!;

const q = (c: HTMLElement, selector: string) => c.querySelector<HTMLElement>(selector);
const items = (c: HTMLElement, selector: string) =>
  [...c.querySelectorAll(`${selector} li`)].map((li) => li.textContent);

const baseProps = { workLabel: 'drafting 7 emails', running: true, onCancel: () => {} };

test('immediate-acknowledgment: cancel moves to cancel-requested synchronously, before the host settles', () => {
  let cancels = 0;
  const { container } = render(
    <InterruptionCancel {...baseProps} onCancel={() => (cancels += 1)} />,
  );
  fireEvent.click(cancelButton(container)!);

  // Host still reports running: true — the UI must already acknowledge.
  assert.equal(phase(container), 'cancel-requested');
  assert.equal(liveRegion(container).textContent, 'Cancellation requested — stopping.');
  assert.equal(cancels, 1);
  // The acknowledgment is visible too, and distinct from running: the
  // pending indicator replaces the cancel control.
  assert.ok(q(container, '.interruption-cancel__pending'), 'pending indicator shown');
  assert.equal(cancelButton(container), null, 'cancel control gone');
});

test('no-silent-continuation: progress arriving while cancellation is pending never re-enters running', () => {
  const { container, rerender } = render(
    <InterruptionCancel {...baseProps} progress="Step 2 of 7" />,
  );
  fireEvent.click(cancelButton(container)!);
  assert.equal(phase(container), 'cancel-requested');

  // A late tool result lands: progress updates, phase must not reset.
  rerender(<InterruptionCancel {...baseProps} progress="Step 3 of 7" />);
  assert.equal(phase(container), 'cancel-requested');
  assert.equal(q(container, '.interruption-cancel__progress')!.textContent, 'Step 3 of 7');
  assert.equal(cancelButton(container), null, 'the cancel control does not come back');
  assert.ok(q(container, '.interruption-cancel__pending'), 'still shown as cancelling');
});

test('partial-work-honesty: the cancelled summary lists completed and stopped work', () => {
  const { container, rerender } = render(<InterruptionCancel {...baseProps} />);
  fireEvent.click(cancelButton(container)!);
  rerender(
    <InterruptionCancel
      {...baseProps}
      running={false}
      completedWork={['Email to Ana sent', 'Email to Ben sent']}
      stoppedWork={['Email to Cara', 'Email to Dev']}
    />,
  );

  assert.equal(phase(container), 'cancelled');
  // Every item, in the right list: what ran is not reported as stopped, and
  // what was stopped is not reported as done.
  assert.deepEqual(items(container, '.interruption-cancel__done'), [
    'Email to Ana sent',
    'Email to Ben sent',
  ]);
  assert.deepEqual(items(container, '.interruption-cancel__stopped'), [
    'Email to Cara',
    'Email to Dev',
  ]);
  const labels = [...container.querySelectorAll('.interruption-cancel__list-label')].map(
    (el) => el.textContent,
  );
  assert.deepEqual(labels, ['Already done:', 'Stopped before:']);
  const summary = q(container, '.interruption-cancel__summary')!;
  assert.ok(!summary.closest('[hidden]') && !summary.closest('[aria-hidden="true"]'));
});

test('partial-work-honesty: a cancel that stopped everything does not claim completed work', () => {
  const { container, rerender } = render(<InterruptionCancel {...baseProps} />);
  fireEvent.click(cancelButton(container)!);
  rerender(
    <InterruptionCancel {...baseProps} running={false} stoppedWork={['Email to Ana']} />,
  );
  assert.equal(q(container, '.interruption-cancel__done'), null, 'no "already done" list');
  assert.deepEqual(items(container, '.interruption-cancel__stopped'), ['Email to Ana']);
});

test('completion-race-honest: work finishing despite a pending cancel settles to completed with disclosure', () => {
  const { container, rerender } = render(<InterruptionCancel {...baseProps} />);
  fireEvent.click(cancelButton(container)!);
  rerender(<InterruptionCancel {...baseProps} running={false} outcome="completed" />);

  assert.equal(phase(container), 'completed');
  assert.equal(q(container, '.interruption-cancel__race-note')!.textContent, RACE_DISCLOSURE);
  assert.match(
    q(container, '.interruption-cancel__outcome')!.textContent!,
    /^Completed:/,
    'not reported as cancelled',
  );
  // The disclosure reaches assistive technology, not only sighted users.
  assert.equal(
    liveRegion(container).textContent,
    `${WORK_ANNOUNCEMENTS.completed} ${RACE_DISCLOSURE}`,
  );
});

test('completion-race-honest: an ordinary completion carries no race disclosure', () => {
  const { container, rerender } = render(<InterruptionCancel {...baseProps} />);
  rerender(<InterruptionCancel {...baseProps} running={false} />);

  assert.equal(phase(container), 'completed');
  assert.equal(q(container, '.interruption-cancel__race-note'), null);
  assert.equal(liveRegion(container).textContent, WORK_ANNOUNCEMENTS.completed);
});

test('cancel-not-gated: one activation, one callback, no dialog; repeat activations are no-ops', () => {
  let cancels = 0;
  const { container } = render(
    <InterruptionCancel {...baseProps} onCancel={() => (cancels += 1)} />,
  );
  const btn = cancelButton(container)!;
  fireEvent.click(btn);
  assert.equal(cancels, 1, 'the first activation cancels; nothing asks "are you sure?"');
  assert.equal(document.querySelector('dialog, [role="dialog"], [role="alertdialog"]'), null);
  fireEvent.click(btn);
  assert.equal(cancels, 1);
});

test('cancel-control-accessible: the cancel control is a native, focusable button named for the work', () => {
  const { container } = render(<InterruptionCancel {...baseProps} />);
  const btn = cancelButton(container)!;
  // Native <button type="button">: Enter/Space activation and Tab reach come
  // from the platform, not from handlers that could be removed.
  assert.equal(btn.tagName, 'BUTTON');
  assert.equal(btn.type, 'button');
  assert.equal(btn.disabled, false);
  assert.equal(btn.getAttribute('aria-disabled'), null);
  assert.ok(btn.tabIndex >= 0, 'in the tab order');
  assert.ok(!btn.closest('[hidden]') && !btn.closest('[aria-hidden="true"]'));
  btn.focus();
  assert.ok(document.activeElement === btn, 'focusable');
  assert.equal(btn.getAttribute('aria-label'), 'Cancel: drafting 7 emails');
});

test('cancellation-announced: live region announces the acknowledgment and the settled outcome', () => {
  const { container, rerender } = render(<InterruptionCancel {...baseProps} />);
  const lr = liveRegion(container);
  assert.equal(lr.getAttribute('aria-live'), 'polite');
  assert.equal(lr.textContent, '', 'silent while running');

  fireEvent.click(cancelButton(container)!);
  assert.equal(lr.textContent, 'Cancellation requested — stopping.');

  rerender(<InterruptionCancel {...baseProps} running={false} />);
  assert.equal(lr.textContent, 'Work cancelled.');
});

test('focus-not-lost: cancelling while the control has focus moves focus to the work region', () => {
  const { container } = render(<InterruptionCancel {...baseProps} />);
  const btn = cancelButton(container)!;
  btn.focus();
  fireEvent.click(btn);

  assert.equal(cancelButton(container), null, 'control removed at acknowledgment');
  // assert.ok(a === b): assert.equal on DOM nodes builds an enormous diff on failure.
  assert.ok(document.activeElement === region(container));
  assert.ok(document.activeElement !== document.body);
});

test('focus-not-lost: natural completion while the control has focus also recovers focus', () => {
  const { container, rerender } = render(<InterruptionCancel {...baseProps} />);
  cancelButton(container)!.focus();
  rerender(<InterruptionCancel {...baseProps} running={false} />);

  assert.ok(document.activeElement === region(container));
});

test('focus-not-lost: focus outside the component is never moved', () => {
  const outside = document.createElement('button');
  document.body.append(outside);
  try {
    const { container, rerender } = render(<InterruptionCancel {...baseProps} />);
    outside.focus();
    fireEvent.click(cancelButton(container)!);
    assert.ok(document.activeElement === outside, 'unchanged at acknowledgment');
    rerender(<InterruptionCancel {...baseProps} running={false} />);
    assert.equal(phase(container), 'cancelled');
    assert.ok(document.activeElement === outside, 'unchanged at settle');
  } finally {
    outside.remove();
  }
});

test('escape-cancels: Escape inside the component requests cancellation', () => {
  let cancels = 0;
  const { container } = render(
    <InterruptionCancel {...baseProps} onCancel={() => (cancels += 1)} />,
  );
  const btn = cancelButton(container)!;
  btn.focus();
  fireEvent.keyDown(btn, { key: 'Escape' });

  assert.equal(cancels, 1);
  assert.equal(phase(container), 'cancel-requested');
});

test('restart: a new run after settle clears the summary and the race flag', () => {
  const { container, rerender } = render(<InterruptionCancel {...baseProps} />);
  fireEvent.click(cancelButton(container)!);
  rerender(<InterruptionCancel {...baseProps} running={false} outcome="completed" />);
  assert.match(container.textContent!, new RegExp(RACE_DISCLOSURE));

  rerender(<InterruptionCancel {...baseProps} running />);
  assert.equal(phase(container), 'running');
  assert.ok(cancelButton(container), 'cancel control back for the new run');
  assert.doesNotMatch(container.textContent!, new RegExp(RACE_DISCLOSURE));

  // The new run completing normally must not inherit the old race disclosure.
  rerender(<InterruptionCancel {...baseProps} running={false} />);
  assert.equal(phase(container), 'completed');
  assert.doesNotMatch(container.textContent!, new RegExp(RACE_DISCLOSURE));
});

test('unmount mid-run does not throw', () => {
  const { unmount } = render(<InterruptionCancel {...baseProps} />);
  assert.doesNotThrow(() => unmount());
});

const AXE_OPTIONS = {
  runOnly: { type: 'tag' as const, values: ['wcag2a', 'wcag2aa'] },
  rules: { 'color-contrast': { enabled: false } },
};

test('axe: no WCAG A/AA violations while running, pending, and cancelled', async () => {
  const { container, rerender } = render(
    <InterruptionCancel {...baseProps} progress="Step 2 of 7" />,
  );
  let results = await axe.run(container, AXE_OPTIONS);
  assert.deepEqual(results.violations, [], results.violations.map((v) => v.id).join(', '));

  fireEvent.click(cancelButton(container)!);
  results = await axe.run(container, AXE_OPTIONS);
  assert.deepEqual(results.violations, [], results.violations.map((v) => v.id).join(', '));

  rerender(
    <InterruptionCancel {...baseProps} running={false} completedWork={['Email sent']} />,
  );
  results = await axe.run(container, AXE_OPTIONS);
  assert.deepEqual(results.violations, [], results.violations.map((v) => v.id).join(', '));
});

test('axe: no WCAG A/AA violations when completed, with and without the race disclosure', async () => {
  const natural = render(<InterruptionCancel {...baseProps} />);
  natural.rerender(
    <InterruptionCancel {...baseProps} running={false} completedWork={['Email sent']} />,
  );
  assert.equal(phase(natural.container), 'completed');
  let results = await axe.run(natural.container, AXE_OPTIONS);
  assert.deepEqual(results.violations.map((v) => v.id), [], 'completed');
  natural.unmount();

  const raced = render(<InterruptionCancel {...baseProps} />);
  fireEvent.click(cancelButton(raced.container)!);
  raced.rerender(<InterruptionCancel {...baseProps} running={false} outcome="completed" />);
  assert.equal(phase(raced.container), 'completed');
  assert.ok(q(raced.container, '.interruption-cancel__race-note'));
  results = await axe.run(raced.container, AXE_OPTIONS);
  assert.deepEqual(results.violations.map((v) => v.id), [], 'completed (raced)');
});

// ---------------------------------------------------------------------------
// Takeover: the user's own input on a shared surface wins (contract 0.2.0).
//
// jsdom cannot create trusted events, so these tests pass an isAgentEvent
// predicate that treats only events marked `__agent` as the agent's. The
// default predicate (untrusted = agent) is exercised by agent-input-ignored.
// ---------------------------------------------------------------------------

type MaybeAgentEvent = Event & { __agent?: boolean };
const onlyMarkedEventsAreAgent = (event: Event) => (event as MaybeAgentEvent).__agent === true;

const surfaceEl = (c: HTMLElement) =>
  c.querySelector<HTMLElement>('.interruption-cancel__surface')!;
const draftField = (c: HTMLElement) => c.querySelector<HTMLTextAreaElement>('textarea')!;
const toggle = (c: HTMLElement) =>
  c.querySelector<HTMLButtonElement>('.interruption-cancel__control-toggle');
const indicator = (c: HTMLElement) => q(c, '.interruption-cancel__control');

const takeoverProps = {
  ...baseProps,
  surface: <textarea aria-label="Email draft" />,
  isAgentEvent: onlyMarkedEventsAreAgent,
};

test('input-preempts: each discrete input on the surface yields before the next agent action', () => {
  const inputs = [
    (el: HTMLElement) => fireEvent.pointerDown(el),
    (el: HTMLElement) => fireEvent.keyDown(el, { key: 'a' }),
    (el: HTMLElement) => fireEvent.wheel(el),
    (el: HTMLElement) => fireEvent.touchStart(el),
  ];
  for (const send of inputs) {
    const ref = createRef<InterruptionCancelHandle>();
    let yields = 0;
    const { container, unmount } = render(
      <InterruptionCancel {...takeoverProps} ref={ref} onYield={() => (yields += 1)} />,
    );
    assert.equal(ref.current!.dispatchAgentAction(() => {}), true, 'gate open while running');

    send(draftField(container));

    // The gate closes in the same tick as the input, before any re-render.
    let ran = false;
    assert.equal(ref.current!.dispatchAgentAction(() => (ran = true)), false);
    assert.equal(ran, false, 'the next agent action does not run');
    assert.equal(phase(container), 'yielded');
    assert.equal(yields, 1);
    unmount();
  }
});

test('no-actions-while-yielded: actions submitted while yielded never run', () => {
  const ref = createRef<InterruptionCancelHandle>();
  const { container } = render(<InterruptionCancel {...takeoverProps} ref={ref} />);
  fireEvent.click(toggle(container)!);
  assert.equal(phase(container), 'yielded');

  let ran = 0;
  const results = [1, 2, 3].map(() => ref.current!.dispatchAgentAction(() => (ran += 1)));
  assert.deepEqual(results, [false, false, false]);
  assert.equal(ran, 0);
});

test('explicit-handback: idle time never resumes; only Hand back does', () => {
  const handbacks: Array<{ resync: true }> = [];
  const { container } = render(
    <InterruptionCancel {...takeoverProps} onHandBack={(info) => handbacks.push(info)} />,
  );
  fireEvent.pointerDown(draftField(container));
  assert.equal(phase(container), 'yielded');

  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  try {
    mock.timers.tick(10 * 60 * 1000);
  } finally {
    mock.timers.reset();
  }
  assert.equal(phase(container), 'yielded', 'ten idle minutes leave the user in control');
  assert.equal(handbacks.length, 0);

  fireEvent.click(toggle(container)!);
  assert.equal(phase(container), 'running');
  assert.equal(handbacks.length, 1);
});

test('agent-input-ignored: with the default predicate, untrusted (agent) events do not yield', () => {
  const ref = createRef<InterruptionCancelHandle>();
  const { container } = render(
    <InterruptionCancel {...baseProps} surface={<textarea aria-label="Email draft" />} ref={ref} />,
  );
  const field = draftField(container);
  fireEvent.pointerDown(field);
  fireEvent.keyDown(field, { key: 'a' });
  fireEvent.wheel(field);
  fireEvent.touchStart(field);
  fireEvent.pointerMove(field, { clientX: 0, clientY: 0 });
  fireEvent.pointerMove(field, { clientX: 400, clientY: 400 });
  assert.equal(phase(container), 'running');
  assert.equal(ref.current!.dispatchAgentAction(() => {}), true);
});

test('agent-input-ignored: events the host marks as the agent\'s do not yield', () => {
  const { container } = render(<InterruptionCancel {...takeoverProps} />);
  const agentClick = new window.Event('pointerdown', { bubbles: true }) as MaybeAgentEvent;
  agentClick.__agent = true;
  fireEvent(draftField(container), agentClick);
  assert.equal(phase(container), 'running');
});

test('in-flight-disclosed: the action in progress at the yield is named with how it ended', () => {
  const { container, rerender } = render(
    <InterruptionCancel {...takeoverProps} inFlightAction="Typing the subject line" />,
  );
  fireEvent.pointerDown(draftField(container));
  const note = () => q(container, '.interruption-cancel__in-flight');
  assert.equal(
    note()!.textContent,
    `${TAKEOVER_TEXT.inFlight.pending}: Typing the subject line.`,
  );

  rerender(
    <InterruptionCancel
      {...takeoverProps}
      inFlightAction="Typing the subject line"
      inFlightOutcome="partial"
    />,
  );
  assert.match(note()!.textContent!, /Typing the subject line/);
  assert.match(note()!.textContent!, /partial/i);
  assert.equal(note()!.dataset.inFlight, 'partial');
});

test('in-flight-disclosed: no note when nothing was in flight', () => {
  const { container } = render(<InterruptionCancel {...takeoverProps} />);
  fireEvent.pointerDown(draftField(container));
  assert.equal(q(container, '.interruption-cancel__in-flight'), null);
});

test('control-indicator-updates: the indicator names who has control across yield and handback', () => {
  const { container } = render(<InterruptionCancel {...takeoverProps} />);
  assert.equal(indicator(container)!.textContent, TAKEOVER_TEXT.agentHasControl);
  fireEvent.pointerDown(draftField(container));
  assert.equal(indicator(container)!.textContent, TAKEOVER_TEXT.userHasControl);
  fireEvent.click(toggle(container)!);
  assert.equal(indicator(container)!.textContent, TAKEOVER_TEXT.agentHasControl);
});

test('yield-announced: the live region announces the yield and the handback', () => {
  const { container } = render(<InterruptionCancel {...takeoverProps} />);
  assert.equal(liveRegion(container).textContent, '');
  fireEvent.pointerDown(draftField(container));
  assert.equal(liveRegion(container).textContent, TAKEOVER_TEXT.yielded('drafting 7 emails'));
  fireEvent.click(toggle(container)!);
  assert.equal(liveRegion(container).textContent, TAKEOVER_TEXT.resumed('drafting 7 emails'));
});

test('take-control-reachable: a native button outside the surface, named for the work, yields', () => {
  const { container } = render(<InterruptionCancel {...takeoverProps} />);
  const btn = toggle(container)!;
  assert.equal(btn.tagName, 'BUTTON');
  assert.equal(btn.type, 'button');
  assert.equal(btn.disabled, false);
  assert.equal(surfaceEl(container).contains(btn), false, 'not inside the surface');
  assert.equal(btn.getAttribute('aria-label'), 'Take control: drafting 7 emails');

  btn.focus();
  fireEvent.click(btn);
  assert.equal(phase(container), 'yielded');
  // Same element, new name: focus stays on it.
  assert.equal(document.activeElement, toggle(container));
  assert.equal(toggle(container)!.getAttribute('aria-label'), 'Hand back: drafting 7 emails');
});

test('pointer-move-threshold: a small movement stays running; a real one yields', () => {
  const { container } = render(<InterruptionCancel {...takeoverProps} />);
  const field = draftField(container);
  fireEvent.pointerMove(field, { clientX: 100, clientY: 100 });
  fireEvent.pointerMove(field, { clientX: 103, clientY: 100 });
  assert.equal(phase(container), 'running', '3px is a bump, not intent');
  fireEvent.pointerMove(field, { clientX: 124, clientY: 100 });
  assert.equal(phase(container), 'yielded', '24px is intent');
});

test('resume-rereads-surface: handback tells the host to resync', () => {
  const handbacks: Array<{ resync: true }> = [];
  const { container } = render(
    <InterruptionCancel {...takeoverProps} onHandBack={(info) => handbacks.push(info)} />,
  );
  fireEvent.click(toggle(container)!);
  fireEvent.click(toggle(container)!);
  assert.deepEqual(handbacks, [{ resync: true }]);
});

test('escape-cancels: Escape on the shared surface takes control instead of cancelling', () => {
  let cancels = 0;
  const { container } = render(
    <InterruptionCancel {...takeoverProps} onCancel={() => (cancels += 1)} />,
  );
  fireEvent.keyDown(draftField(container), { key: 'Escape' });
  assert.equal(phase(container), 'yielded');
  assert.equal(cancels, 0);
});

test('takeover: yielding never moves focus away from where the user put it', () => {
  const { container } = render(<InterruptionCancel {...takeoverProps} />);
  const field = draftField(container);
  field.focus();
  fireEvent.keyDown(field, { key: 'a' });
  assert.equal(phase(container), 'yielded');
  assert.equal(document.activeElement, field);
});

test('takeover: cancel while yielded goes to cancel-requested with one callback', () => {
  let cancels = 0;
  const { container } = render(
    <InterruptionCancel {...takeoverProps} onCancel={() => (cancels += 1)} />,
  );
  fireEvent.click(toggle(container)!);
  fireEvent.click(cancelButton(container)!);
  assert.equal(phase(container), 'cancel-requested');
  assert.equal(cancels, 1);
  assert.equal(toggle(container), null, 'no takeover controls once cancelling');
});

test('takeover: the host finishing while the user has control settles to completed', () => {
  const { container, rerender } = render(<InterruptionCancel {...takeoverProps} />);
  fireEvent.pointerDown(draftField(container));
  rerender(<InterruptionCancel {...takeoverProps} running={false} />);
  assert.equal(phase(container), 'completed');
  assert.equal(liveRegion(container).textContent, WORK_ANNOUNCEMENTS.completed);
});

test('takeover: without a surface, no takeover controls render', () => {
  const { container } = render(<InterruptionCancel {...baseProps} />);
  assert.equal(toggle(container), null);
  assert.equal(indicator(container), null);
});

test('axe: no WCAG A/AA violations with a shared surface, running and yielded', async () => {
  const { container } = render(<InterruptionCancel {...takeoverProps} inFlightAction="Typing" />);
  let results = await axe.run(container, AXE_OPTIONS);
  assert.deepEqual(results.violations.map((v) => v.id), [], 'running');

  fireEvent.pointerDown(draftField(container));
  results = await axe.run(container, AXE_OPTIONS);
  assert.deepEqual(results.violations.map((v) => v.id), [], 'yielded');
});
