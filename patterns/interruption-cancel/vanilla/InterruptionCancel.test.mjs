import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import axe from 'axe-core';
import {
  InterruptionCancel,
  RACE_DISCLOSURE,
  TAKEOVER_TEXT,
  WORK_ANNOUNCEMENTS,
} from './InterruptionCancel.js';

let host;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
});

afterEach(() => {
  host.remove();
});

const mounted = (options = {}) => {
  const ic = new InterruptionCancel({
    workLabel: 'drafting 7 emails',
    onCancel: () => {},
    ...options,
  });
  ic.mount(host);
  return ic;
};

const cancelBtn = () => host.querySelector('.interruption-cancel__cancel');
const liveRegion = () => host.querySelector('[role="status"]');
const wrapper = () => host.querySelector('.interruption-cancel');
const q = (selector) => host.querySelector(selector);
const items = (selector) => [...q(selector).children].map((li) => li.textContent);

const AXE_OPTIONS = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] },
  rules: { 'color-contrast': { enabled: false } },
};

test('immediate-acknowledgment: requestCancel acknowledges synchronously before the host settles', () => {
  let cancels = 0;
  const ic = mounted({ onCancel: () => (cancels += 1) });
  ic.start();
  cancelBtn().click();

  assert.equal(ic.getPhase(), 'cancel-requested');
  assert.equal(liveRegion().textContent, 'Cancellation requested — stopping.');
  assert.equal(cancels, 1);
  // The acknowledgment is visible too, and distinct from running: the
  // pending indicator replaces the cancel control.
  assert.equal(wrapper().dataset.phase, 'cancel-requested');
  assert.equal(q('.interruption-cancel__pending').hidden, false, 'pending indicator shown');
  assert.equal(cancelBtn().hidden, true, 'cancel control hidden');
});

test('no-silent-continuation: progress during pending cancellation renders without resetting the phase', () => {
  const ic = mounted();
  ic.start();
  ic.setProgress('Step 2 of 7');
  cancelBtn().click();

  ic.setProgress('Step 3 of 7');
  assert.equal(ic.getPhase(), 'cancel-requested');
  assert.equal(wrapper().dataset.phase, 'cancel-requested');
  assert.equal(q('.interruption-cancel__progress').textContent, 'Step 3 of 7');
  assert.equal(q('.interruption-cancel__progress').hidden, false, 'progress is actually shown');
  assert.equal(cancelBtn().hidden, true, 'the cancel control does not come back');
  assert.equal(q('.interruption-cancel__pending').hidden, false, 'still shown as cancelling');
});

test('no-silent-continuation: start() while cancellation is pending does not flip back to running', () => {
  let cancels = 0;
  const ic = mounted({ onCancel: () => (cancels += 1) });
  ic.start();
  cancelBtn().click();

  // A host that calls start() per step (e.g. per tool call) must not undo
  // the acknowledgment.
  ic.start();
  assert.equal(ic.getPhase(), 'cancel-requested');
  assert.equal(wrapper().dataset.phase, 'cancel-requested');
  assert.equal(cancelBtn().hidden, true);
  assert.equal(q('.interruption-cancel__pending').hidden, false);
  assert.equal(liveRegion().textContent, WORK_ANNOUNCEMENTS['cancel-requested']);

  // The pending cancel still settles as a cancel.
  ic.finish();
  assert.equal(ic.getPhase(), 'cancelled');
  assert.equal(cancels, 1);
});

test('partial-work-honesty: the cancelled summary lists completed and stopped work', () => {
  const ic = mounted();
  ic.start();
  ic.requestCancel();
  ic.finish({
    completedWork: ['Email to Ana sent', 'Email to Ben sent'],
    stoppedWork: ['Email to Cara'],
  });

  assert.equal(ic.getPhase(), 'cancelled');
  // Rendered, not merely present in the DOM.
  for (const selector of [
    '.interruption-cancel__summary',
    '.interruption-cancel__done',
    '.interruption-cancel__stopped',
  ]) {
    assert.equal(q(selector).hidden, false, `${selector} is shown`);
  }
  // Every item, in the right list: what ran is not reported as stopped, and
  // what was stopped is not reported as done.
  assert.deepEqual(items('.interruption-cancel__done'), [
    'Email to Ana sent',
    'Email to Ben sent',
  ]);
  assert.deepEqual(items('.interruption-cancel__stopped'), ['Email to Cara']);
  const labels = [...host.querySelectorAll('.interruption-cancel__list-label')];
  assert.deepEqual(labels.map((el) => el.textContent), ['Already done:', 'Stopped before:']);
  assert.ok(labels.every((el) => el.hidden === false), 'both list labels shown');
});

test('partial-work-honesty: a cancel that stopped everything does not claim completed work', () => {
  const ic = mounted();
  ic.start();
  ic.requestCancel();
  ic.finish({ stoppedWork: ['Email to Ana'] });
  assert.equal(q('.interruption-cancel__done').hidden, true, 'no "already done" list');
  assert.deepEqual(items('.interruption-cancel__done'), []);
  assert.deepEqual(items('.interruption-cancel__stopped'), ['Email to Ana']);
});

test('completion-race-honest: finishing as completed despite a pending cancel discloses the race', () => {
  const ic = mounted();
  ic.start();
  ic.requestCancel();
  ic.finish({ outcome: 'completed' });

  assert.equal(ic.getPhase(), 'completed');
  // The note is built at mount, so its text is always in the DOM; what
  // matters is that it is unhidden, inside a shown summary.
  assert.equal(q('.interruption-cancel__race-note').hidden, false);
  assert.equal(q('.interruption-cancel__race-note').textContent, RACE_DISCLOSURE);
  assert.equal(q('.interruption-cancel__summary').hidden, false);
  assert.match(q('.interruption-cancel__outcome').textContent, /^Completed:/, 'not reported as cancelled');
  // The disclosure reaches assistive technology, not only sighted users.
  assert.equal(liveRegion().textContent, `${WORK_ANNOUNCEMENTS.completed} ${RACE_DISCLOSURE}`);
});

test('completion-race-honest: an ordinary completion carries no race disclosure', () => {
  const ic = mounted();
  ic.start();
  ic.finish();

  assert.equal(ic.getPhase(), 'completed');
  assert.equal(q('.interruption-cancel__race-note').hidden, true);
  assert.equal(liveRegion().textContent, WORK_ANNOUNCEMENTS.completed);
});

test('cancel-not-gated: one activation, one callback; repeats and post-settle calls are no-ops', () => {
  let cancels = 0;
  const ic = mounted({ onCancel: () => (cancels += 1) });
  ic.start();
  cancelBtn().click();
  assert.equal(cancels, 1, 'the first activation cancels; nothing asks "are you sure?"');
  assert.equal(document.querySelector('dialog, [role="dialog"], [role="alertdialog"]'), null);
  cancelBtn().click();
  ic.requestCancel();
  assert.equal(cancels, 1);
});

test('cancel-control-accessible: the cancel control is a native, focusable button named for the work', () => {
  const ic = mounted();
  ic.start();
  const btn = cancelBtn();
  // Native <button type="button">: Enter/Space activation and Tab reach come
  // from the platform, not from handlers that could be removed.
  assert.equal(btn.tagName, 'BUTTON');
  assert.equal(btn.type, 'button');
  assert.equal(btn.disabled, false);
  assert.equal(btn.getAttribute('aria-disabled'), null);
  assert.equal(btn.hidden, false, 'shown while running');
  assert.ok(btn.tabIndex >= 0, 'in the tab order');
  assert.ok(!btn.closest('[hidden]') && !btn.closest('[aria-hidden="true"]'));
  btn.focus();
  assert.ok(document.activeElement === btn, 'focusable');
  assert.equal(btn.getAttribute('aria-label'), 'Cancel: drafting 7 emails');
});

test('cancellation-announced: live region announces acknowledgment and settled outcome', () => {
  const ic = mounted();
  ic.start();
  assert.equal(liveRegion().getAttribute('aria-live'), 'polite');
  assert.equal(liveRegion().textContent, '', 'silent while running');

  ic.requestCancel();
  assert.equal(liveRegion().textContent, 'Cancellation requested — stopping.');

  ic.finish();
  assert.equal(liveRegion().textContent, 'Work cancelled.');
});

test('focus-not-lost: cancelling while the control has focus moves focus to the work region', () => {
  const ic = mounted();
  ic.start();
  cancelBtn().focus();
  cancelBtn().click();

  // assert.ok(a === b): assert.equal on DOM nodes builds an enormous diff on failure.
  assert.ok(document.activeElement === ic.region);
  assert.ok(document.activeElement !== document.body);
});

test('focus-not-lost: natural completion while the control has focus also recovers focus', () => {
  const ic = mounted();
  ic.start();
  cancelBtn().focus();
  ic.finish();

  assert.ok(document.activeElement === ic.region);
});

test('focus-not-lost: focus outside the component is never moved', () => {
  const outside = document.createElement('button');
  document.body.append(outside);
  try {
    const ic = mounted();
    ic.start();
    outside.focus();
    cancelBtn().click();
    assert.ok(document.activeElement === outside, 'unchanged at acknowledgment');
    ic.finish();
    assert.equal(ic.getPhase(), 'cancelled');
    assert.ok(document.activeElement === outside, 'unchanged at settle');
  } finally {
    outside.remove();
  }
});

test('escape-cancels: Escape inside the component requests cancellation', () => {
  let cancels = 0;
  const ic = mounted({ onCancel: () => (cancels += 1) });
  ic.start();
  cancelBtn().focus();
  cancelBtn().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  assert.equal(cancels, 1);
  assert.equal(ic.getPhase(), 'cancel-requested');
});

test('restart: start() after settle clears the summary and the race disclosure', () => {
  const ic = mounted();
  ic.start();
  ic.requestCancel();
  ic.finish({ outcome: 'completed' });
  const raceNote = host.querySelector('.interruption-cancel__race-note');
  assert.equal(raceNote.hidden, false, 'race disclosed after the race');

  ic.start();
  assert.equal(ic.getPhase(), 'running');
  assert.equal(cancelBtn().hidden, false);
  assert.equal(raceNote.hidden, true, 'race disclosure cleared by the new run');

  // The new run completing normally must not inherit the old race flag.
  ic.finish();
  assert.equal(ic.getPhase(), 'completed');
  assert.equal(raceNote.hidden, true);
});

test('destroy removes the component without throwing', () => {
  const ic = mounted();
  ic.start();
  assert.doesNotThrow(() => ic.destroy());
  assert.equal(host.querySelector('.interruption-cancel'), null);
});

test('axe: no WCAG A/AA violations while running, pending, cancelled, and completed', async () => {
  const ic = mounted();
  const steps = [
    ['running', () => { ic.start(); ic.setProgress('Step 2 of 7'); }],
    ['cancel-requested', () => cancelBtn().click()],
    ['cancelled', () => ic.finish({ completedWork: ['Email sent'], stoppedWork: ['Email to Ben'] })],
    ['completed', () => { ic.start(); ic.finish({ completedWork: ['Email sent'] }); }],
    // Completed with the race disclosure showing.
    ['completed', () => { ic.start(); ic.requestCancel(); ic.finish({ outcome: 'completed' }); }],
  ];
  for (const [phase, enter] of steps) {
    enter();
    assert.equal(ic.getPhase(), phase);
    const result = await axe.run(host, AXE_OPTIONS);
    assert.deepEqual(result.violations.map((v) => v.id), [], `${phase}: axe violations`);
  }
});

// ---------------------------------------------------------------------------
// Takeover: the user's own input on a shared surface wins (contract 0.2.0).
//
// jsdom cannot create trusted events, so these tests pass an isAgentEvent
// predicate that treats only events marked `__agent` as the agent's. The
// default predicate (untrusted = agent) is exercised by agent-input-ignored.
// ---------------------------------------------------------------------------

const onlyMarkedEventsAreAgent = (event) => event.__agent === true;

const withSurface = (options = {}) => {
  const surface = document.createElement('div');
  surface.setAttribute('role', 'group');
  surface.setAttribute('aria-label', 'Workspace: drafting 7 emails');
  const field = document.createElement('textarea');
  field.setAttribute('aria-label', 'Email draft');
  surface.append(field);
  host.append(surface);
  const ic = mounted({ surface, isAgentEvent: onlyMarkedEventsAreAgent, ...options });
  ic.start();
  return { ic, surface, field };
};

const toggleBtn = () => host.querySelector('.interruption-cancel__control-toggle');
const indicator = () => host.querySelector('.interruption-cancel__control');
const fire = (el, type, init = {}) => {
  // jsdom's own constructors: Node's global Event is not a DOM event.
  const Ctor = type.startsWith('pointer')
    ? window.PointerEvent
    : type.startsWith('key')
      ? window.KeyboardEvent
      : type === 'wheel'
        ? window.WheelEvent
        : window.Event;
  el.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, ...init }));
};

test('input-preempts: each discrete input on the surface yields before the next agent action', () => {
  for (const [type, init] of [
    ['pointerdown', {}],
    ['keydown', { key: 'a' }],
    ['wheel', {}],
    ['touchstart', {}],
  ]) {
    let yields = 0;
    const { ic, field, surface } = withSurface({ onYield: () => (yields += 1) });
    assert.equal(ic.dispatchAgentAction(() => {}), true, 'gate open while running');

    fire(field, type, init);

    let ran = false;
    assert.equal(ic.dispatchAgentAction(() => (ran = true)), false, type);
    assert.equal(ran, false, 'the next agent action does not run');
    assert.equal(ic.getPhase(), 'yielded');
    assert.equal(yields, 1);
    ic.destroy();
    surface.remove();
  }
});

test('no-actions-while-yielded: actions submitted while yielded never run', () => {
  const { ic } = withSurface();
  toggleBtn().click();
  assert.equal(ic.getPhase(), 'yielded');
  let ran = 0;
  const results = [1, 2, 3].map(() => ic.dispatchAgentAction(() => (ran += 1)));
  assert.deepEqual(results, [false, false, false]);
  assert.equal(ran, 0);
});

test('explicit-handback: idle time never resumes; only Hand back does', () => {
  const handbacks = [];
  const { ic, field } = withSurface({ onHandBack: (info) => handbacks.push(info) });
  fire(field, 'pointerdown');
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  try {
    mock.timers.tick(10 * 60 * 1000);
  } finally {
    mock.timers.reset();
  }
  assert.equal(ic.getPhase(), 'yielded', 'ten idle minutes leave the user in control');
  assert.equal(handbacks.length, 0);
  toggleBtn().click();
  assert.equal(ic.getPhase(), 'running');
  assert.equal(handbacks.length, 1);
});

test('agent-input-ignored: with the default predicate, untrusted (agent) events do not yield', () => {
  const { ic, field } = withSurface({ isAgentEvent: undefined });
  fire(field, 'pointerdown');
  fire(field, 'keydown', { key: 'a' });
  fire(field, 'wheel');
  fire(field, 'touchstart');
  fire(field, 'pointermove', { clientX: 0, clientY: 0 });
  fire(field, 'pointermove', { clientX: 400, clientY: 400 });
  assert.equal(ic.getPhase(), 'running');
  assert.equal(ic.dispatchAgentAction(() => {}), true);
});

test("agent-input-ignored: events the host marks as the agent's do not yield", () => {
  const { ic, field } = withSurface();
  const agentClick = new window.Event('pointerdown', { bubbles: true });
  agentClick.__agent = true;
  field.dispatchEvent(agentClick);
  assert.equal(ic.getPhase(), 'running');
});

test('in-flight-disclosed: the action in progress at the yield is named with how it ended', () => {
  const { ic, field } = withSurface();
  ic.setInFlight('Typing the subject line');
  fire(field, 'pointerdown');
  const note = () => q('.interruption-cancel__in-flight');
  assert.equal(note().hidden, false);
  assert.equal(note().textContent, `${TAKEOVER_TEXT.inFlight.pending}: Typing the subject line.`);
  ic.settleInFlight('partial');
  assert.match(note().textContent, /Typing the subject line/);
  assert.match(note().textContent, /partial/i);
  assert.equal(note().dataset.inFlight, 'partial');
});

test('in-flight-disclosed: an action that settled before the yield is not reported', () => {
  const { ic, field } = withSurface();
  ic.setInFlight('Typing the subject line');
  ic.settleInFlight('finished');
  fire(field, 'pointerdown');
  assert.equal(q('.interruption-cancel__in-flight').hidden, true);
});

test('control-indicator-updates: the indicator names who has control across yield and handback', () => {
  const { field } = withSurface();
  assert.equal(indicator().textContent, TAKEOVER_TEXT.agentHasControl);
  fire(field, 'pointerdown');
  assert.equal(indicator().textContent, TAKEOVER_TEXT.userHasControl);
  toggleBtn().click();
  assert.equal(indicator().textContent, TAKEOVER_TEXT.agentHasControl);
});

test('yield-announced: the live region announces the yield and the handback', () => {
  const { field } = withSurface();
  assert.equal(liveRegion().textContent, '');
  fire(field, 'pointerdown');
  assert.equal(liveRegion().textContent, TAKEOVER_TEXT.yielded('drafting 7 emails'));
  toggleBtn().click();
  assert.equal(liveRegion().textContent, TAKEOVER_TEXT.resumed('drafting 7 emails'));
});

test('take-control-reachable: a native button outside the surface, named for the work, yields', () => {
  const { ic, surface } = withSurface();
  const btn = toggleBtn();
  assert.equal(btn.tagName, 'BUTTON');
  assert.equal(btn.type, 'button');
  assert.equal(btn.hidden, false);
  assert.equal(surface.contains(btn), false, 'not inside the surface');
  assert.equal(btn.getAttribute('aria-label'), 'Take control: drafting 7 emails');
  btn.focus();
  btn.click();
  assert.equal(ic.getPhase(), 'yielded');
  assert.equal(document.activeElement, btn, 'same element, new name: focus stays');
  assert.equal(btn.getAttribute('aria-label'), 'Hand back: drafting 7 emails');
});

test('pointer-move-threshold: a small movement stays running; a real one yields', () => {
  const { ic, field } = withSurface();
  fire(field, 'pointermove', { clientX: 100, clientY: 100 });
  fire(field, 'pointermove', { clientX: 103, clientY: 100 });
  assert.equal(ic.getPhase(), 'running', '3px is a bump, not intent');
  fire(field, 'pointermove', { clientX: 124, clientY: 100 });
  assert.equal(ic.getPhase(), 'yielded', '24px is intent');
});

test('resume-rereads-surface: handback tells the host to resync', () => {
  const handbacks = [];
  withSurface({ onHandBack: (info) => handbacks.push(info) });
  toggleBtn().click();
  toggleBtn().click();
  assert.deepEqual(handbacks, [{ resync: true }]);
});

test('escape-cancels: Escape on the shared surface takes control instead of cancelling', () => {
  let cancels = 0;
  const surface = document.createElement('div');
  const field = document.createElement('textarea');
  field.setAttribute('aria-label', 'Email draft');
  surface.append(field);
  const ic = mounted({
    surface,
    isAgentEvent: onlyMarkedEventsAreAgent,
    onCancel: () => (cancels += 1),
  });
  // A surface inside the component: its Escape must still not cancel.
  q('.interruption-cancel').append(surface);
  ic.start();
  fire(field, 'keydown', { key: 'Escape' });
  assert.equal(ic.getPhase(), 'yielded');
  assert.equal(cancels, 0);
});

test('takeover: yielding never moves focus away from where the user put it', () => {
  const { ic, field } = withSurface();
  field.focus();
  fire(field, 'keydown', { key: 'a' });
  assert.equal(ic.getPhase(), 'yielded');
  assert.equal(document.activeElement, field);
});

test('takeover: cancel while yielded goes to cancel-requested with one callback', () => {
  let cancels = 0;
  const { ic } = withSurface({ onCancel: () => (cancels += 1) });
  toggleBtn().click();
  cancelBtn().click();
  assert.equal(ic.getPhase(), 'cancel-requested');
  assert.equal(cancels, 1);
  assert.equal(toggleBtn().hidden, true, 'no takeover controls once cancelling');
});

test('takeover: the host finishing while the user has control settles to completed', () => {
  const { ic, field } = withSurface();
  fire(field, 'pointerdown');
  ic.finish();
  assert.equal(ic.getPhase(), 'completed');
  assert.equal(liveRegion().textContent, WORK_ANNOUNCEMENTS.completed);
});

test('takeover: destroy removes the surface listeners', () => {
  const { ic, field } = withSurface();
  ic.destroy();
  fire(field, 'pointerdown');
  assert.equal(ic.getPhase(), 'running');
});

test('axe: no WCAG A/AA violations with a shared surface, running and yielded', async () => {
  const { ic, field } = withSurface();
  ic.setInFlight('Typing');
  let results = await axe.run(host, AXE_OPTIONS);
  assert.deepEqual(results.violations.map((v) => v.id), [], 'running');
  fire(field, 'pointerdown');
  results = await axe.run(host, AXE_OPTIONS);
  assert.deepEqual(results.violations.map((v) => v.id), [], 'yielded');
});
