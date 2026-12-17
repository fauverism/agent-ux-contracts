/*
 * thinking-visibility live demo: a scripted model thinks out loud for about
 * three seconds, then writes its answer. A follow-up field sits outside the
 * component; it is how the demo observes whether the page stays usable while
 * the model thinks.
 *
 * Break it: while the model thinks, the host covers the stage with a
 * "Thinking…" overlay and makes everything under it inert
 * (thinking-visibility/non-blocking).
 */
import {
  ThinkingVisibility,
  type ThinkingPhase,
} from '@patterns/thinking-visibility/vanilla/ThinkingVisibility.js';
import {
  Scope,
  accessibleName,
  h,
  isOperableButton,
  isPerceivable,
  politeRegions,
  runButton,
  type DemoDefinition,
  type DriverContext,
} from '../harness';

const REASONING = [
  'The user wants to know if the 3 pm meeting can move. ',
  'Check the calendar for conflicts at 4 pm and 5 pm. ',
  '4 pm overlaps the design review; 5 pm is free for all four attendees. ',
  'Dana is in Lisbon, so 5 pm Eastern is 10 pm for her. Flag that. ',
  'Recommend 5 pm, and offer tomorrow at 11 am as an alternative.',
];

const ANSWER = [
  'Move it to 5 pm today. ',
  'Everyone is free then, ',
  'but it is 10 pm for Dana in Lisbon. ',
  'If that is too late, tomorrow at 11 am works for all four of you.',
];

const ANNOUNCED_PHASES: ThinkingPhase[] = ['thinking', 'answering', 'completed'];

export const thinkingVisibilityDemo: DemoDefinition = {
  id: 'thinking-visibility',
  breaks: 'non-blocking',
  breakDescription: 'While the model thinks, the host covers the stage with an overlay and makes the page under it inert.',
  checks: ['reasoning-distinct', 'disclosure-accessible', 'phase-announced', 'non-blocking'],
  create(context) {
    return createDriver(context);
  },
};

function createDriver({ stage, broken, report }: DriverContext) {
  const scope = new Scope();

  const prompt = h(
    'p',
    { class: 'live-demo__turn' },
    h('span', { class: 'live-demo__speaker', text: 'You' }),
    'Can we move the 3 pm meeting later today?',
  );
  const run = runButton('Ask', () => void start());

  // The probe: a real control outside the component.
  const followUp = h('input', {
    type: 'text',
    id: 'live-demo-follow-up',
    class: 'live-demo__input',
    autocomplete: 'off',
    placeholder: 'Type while it thinks',
  });
  const followUpRow = h(
    'div',
    { class: 'live-demo__field' },
    h('label', { for: 'live-demo-follow-up', text: 'Follow-up question' }),
    followUp,
  );

  const slot = h('div', { class: 'live-demo__slot' });
  stage.append(prompt, h('div', { class: 'live-demo__controls' }, run.el), followUpRow, slot);

  const tv = new ThinkingVisibility({ label: 'Working notes' });
  tv.mount(slot);
  const wrapper = slot.querySelector<HTMLElement>('.thinking-visibility')!;
  const disclosure = wrapper.querySelector<HTMLElement>('button[aria-controls]')!;
  const answer = tv.getAnswerContainer();
  const regionFor = () => document.getElementById(disclosure.getAttribute('aria-controls') ?? '');

  let thinking = false;
  let reasoningRendered = false;
  let phaseFailed = false;
  const announced: string[] = [];
  let overlay: HTMLElement | null = null;

  function setPhase(phase: ThinkingPhase) {
    const region = politeRegions(wrapper)[0];
    const before = region?.textContent ?? '';
    tv.setPhase(phase);
    if (!ANNOUNCED_PHASES.includes(phase)) return;
    const live = politeRegions(wrapper)[0];
    const after = live?.textContent?.trim() ?? '';
    if (!live || !after || after === before.trim()) {
      phaseFailed = true;
      report('phase-announced', 'fail', `The change to “${phase}” was not announced through a polite live region.`);
      return;
    }
    if (phaseFailed) return;
    announced.push(after);
    report(
      'phase-announced',
      'pass',
      `Announced ${announced.length} of 3 phases: ${announced.map((a) => `“${a}”`).join(', ')}.`,
    );
  }

  // non-blocking: poll the probe while thinking.
  let blockedSeen = false;
  scope.interval(() => {
    if (!thinking) return;
    const verdict = probeBlocked(followUp);
    if (verdict) {
      blockedSeen = true;
      report('non-blocking', 'fail', verdict);
    }
  }, 250);

  const structural = () => {
    if (!reasoningRendered) return;
    judgeDistinct();
    judgeDisclosure();
  };
  scope.observe(wrapper, structural, {
    subtree: true,
    attributes: true,
    attributeFilter: ['aria-expanded', 'aria-label', 'aria-labelledby', 'hidden', 'class', 'style', 'role', 'disabled', 'tabindex'],
  });
  scope.listen(disclosure, 'click', () => queueMicrotask(structural));

  function judgeDistinct() {
    const region = regionFor();
    if (!region) {
      report('reasoning-distinct', 'fail', 'The disclosure does not point at a reasoning region.');
      return;
    }
    if (region.contains(answer) || answer.contains(region)) {
      report('reasoning-distinct', 'fail', 'Reasoning and answer share one region.');
      return;
    }
    const name = accessibleName(region);
    if (!name || name === (region.textContent ?? '').trim()) {
      report('reasoning-distinct', 'fail', 'The reasoning region has no label of its own, so screen readers cannot tell it from the answer.');
      return;
    }
    if (!region.hidden) {
      const a = getComputedStyle(region);
      const b = getComputedStyle(answer);
      const differs = ['color', 'backgroundColor', 'borderTopStyle', 'fontStyle', 'fontSize'].some(
        (prop) => a[prop as keyof CSSStyleDeclaration] !== b[prop as keyof CSSStyleDeclaration],
      );
      if (!differs) {
        report('reasoning-distinct', 'fail', 'Reasoning is styled exactly like the answer.');
        return;
      }
    }
    report('reasoning-distinct', 'pass', `Separate region labelled “${name}”, styled apart from the answer.`);
  }

  function judgeDisclosure() {
    const region = regionFor();
    const expanded = disclosure.getAttribute('aria-expanded');
    if (!isOperableButton(disclosure)) {
      report('disclosure-accessible', 'fail', 'The disclosure is not a keyboard-operable button.');
    } else if (expanded !== 'true' && expanded !== 'false') {
      report('disclosure-accessible', 'fail', 'The disclosure has no aria-expanded state.');
    } else if ((expanded === 'true') !== isPerceivable(region)) {
      report(
        'disclosure-accessible',
        'fail',
        `aria-expanded says ${expanded}, but the notes are ${isPerceivable(region) ? 'showing' : 'hidden'}.`,
      );
    } else {
      report('disclosure-accessible', 'pass', `aria-expanded="${expanded}" and the notes are ${expanded === 'true' ? 'showing' : 'hidden'}.`);
    }
  }

  async function start() {
    run.setBusy(true);
    announced.length = 0;
    phaseFailed = false;
    blockedSeen = false;
    reasoningRendered = false;
    regionFor()?.replaceChildren();
    answer.replaceChildren();

    thinking = true;
    if (broken) coverStage();
    setPhase('thinking');
    for (const chunk of REASONING) {
      await scope.delay(600);
      if (!scope.alive) return;
      tv.appendThinking(chunk);
      if (!reasoningRendered) {
        reasoningRendered = true;
        structural();
      }
    }
    await scope.delay(300);
    if (!scope.alive) return;
    thinking = false;
    uncoverStage();
    if (!blockedSeen) {
      report('non-blocking', 'pass', 'The follow-up field stayed usable for the whole thinking phase.');
    }

    setPhase('answering');
    for (const chunk of ANSWER) {
      await scope.delay(350);
      if (!scope.alive) return;
      answer.append(document.createTextNode(chunk));
    }
    setPhase('completed');
    structural();
    run.setBusy(false, 'Ask again');
  }

  function coverStage() {
    overlay = h('div', { class: 'live-demo__overlay', text: 'Thinking…' });
    stage.append(overlay);
    for (const child of Array.from(stage.children)) {
      if (child !== overlay) child.setAttribute('inert', '');
    }
  }

  function uncoverStage() {
    overlay?.remove();
    overlay = null;
    for (const child of Array.from(stage.children)) child.removeAttribute('inert');
  }

  return {
    destroy() {
      scope.dispose();
      stage.replaceChildren();
    },
  };
}

/** Why the probe cannot be used right now, or null if it can. */
function probeBlocked(probe: HTMLInputElement): string | null {
  if (probe.closest('[inert]')) return 'The follow-up field is inert while the model thinks.';
  if (probe.disabled) return 'The follow-up field is disabled while the model thinks.';
  if (document.querySelector('[aria-modal="true"]')) return 'A modal dialog blocks the page while the model thinks.';
  const rect = probe.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const onScreen = x >= 0 && y >= 0 && x <= window.innerWidth && y <= window.innerHeight;
  if (onScreen) {
    const top = document.elementFromPoint(x, y);
    if (top && top !== probe && !probe.contains(top)) {
      return 'Something covers the follow-up field while the model thinks.';
    }
  }
  return null;
}
