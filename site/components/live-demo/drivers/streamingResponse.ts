/*
 * streaming-response live demo: a scripted agent streams an answer token by
 * token into the vanilla StreamingResponse. Like a real backend, it does not
 * stop the instant the user does: tokens keep arriving for 1.2 s after Stop,
 * until the host "acknowledges" the cancellation.
 *
 * Break it: on Stop, the host hides the partial output to "clean up" a
 * half-finished answer (streaming-response/partial-preserved).
 */
import { StreamingResponse } from '@patterns/streaming-response/vanilla/StreamingResponse.js';
import {
  Scope,
  describeFocus,
  h,
  isOperableButton,
  isPerceivable,
  nextFrame,
  politeRegions,
  runButton,
  trackUserInput,
  type DemoDefinition,
  type DriverContext,
} from '../harness';

const ANSWER =
  'Backpressure is what happens when a producer sends data faster than a consumer can handle it. ' +
  'In a streaming chat interface the producer is the model and the consumer is the page: every token ' +
  'triggers layout, paint and, for screen reader users, potential speech. A well-behaved client batches ' +
  'tokens per animation frame, keeps the stop control reachable the whole time, and treats a stop as ' +
  'final the moment the user asks for it, even though the server will keep sending for a while. ' +
  'The partial answer stays on screen, because a half answer the user chose to stop is still theirs.';

const TOKENS = ANSWER.match(/\S+\s*/g) ?? [];
const TOKEN_MS = 60;
const ACK_MS = 1200;

export const streamingResponseDemo: DemoDefinition = {
  id: 'streaming-response',
  breaks: 'partial-preserved',
  breakDescription: 'On Stop, the host hides the half-finished answer.',
  checks: ['no-focus-steal', 'focus-not-lost', 'completion-announced', 'interruptible', 'partial-preserved'],
  create(context) {
    return createDriver(context);
  },
};

function createDriver({ stage, broken, report }: DriverContext) {
  const scope = new Scope();
  const input = trackUserInput();
  scope.add(() => input.dispose());

  const prompt = h(
    'p',
    { class: 'live-demo__turn' },
    h('span', { class: 'live-demo__speaker', text: 'You' }),
    'Explain backpressure in streaming UIs.',
  );
  const run = runButton('Ask', () => start());
  const slot = h('div', { class: 'live-demo__slot' });
  stage.append(prompt, h('div', { class: 'live-demo__controls' }, run.el), slot);

  let stopRequested = false;
  let textAtStop = '';
  let lateTokens = 0;
  let stopHadFocus = false;
  let streaming = false;
  let interruptedRun = false;
  let stopAlwaysVisible = true;

  const stream = new StreamingResponse({
    onStop: () => {
      stopRequested = true;
      // Stop is gone once the user stops; the visibility poll must not
      // count that as a missing control.
      streaming = false;
      textAtStop = content.textContent ?? '';
      if (broken) {
        // The violation: treat a stopped answer as garbage and hide it.
        content.hidden = true;
        content.setAttribute('aria-hidden', 'true');
      }
    },
  });
  stream.mount(slot);
  scope.add(() => stream.destroy());

  const wrapper = slot.querySelector<HTMLElement>('.streaming-response')!;
  const output = wrapper.querySelector<HTMLElement>('.streaming-response__output')!;
  const content = wrapper.querySelector<HTMLElement>('.streaming-response__content')!;
  const stopBtn = wrapper.querySelector<HTMLElement>('.streaming-response__stop')!;

  // focus-not-lost: was Stop focused at the moment a settle began? Sampled in
  // the capture phase, before the component's own click/Escape handlers, and
  // by the host right before it completes the stream.
  const sampleStopFocus = () => {
    stopHadFocus = document.activeElement === stopBtn;
  };
  scope.listen(wrapper, 'click', sampleStopFocus, true);
  scope.listen(
    wrapper,
    'keydown',
    (event) => {
      if (event.key === 'Escape') sampleStopFocus();
    },
    true,
  );

  // no-focus-steal: focus entering the component from outside is a steal
  // unless the user just pressed a key or pointer.
  let stolenFrom = '';
  scope.listen(
    wrapper,
    'focusin',
    (event) => {
      const from = event.relatedTarget;
      const fromOutside = !(from instanceof Node) || !wrapper.contains(from);
      // A user's Tab or click moves focus within a few ms of the press.
      if (fromOutside && !input.within(50)) {
        stolenFrom = from instanceof Element ? describeElement(from) : 'outside the component';
        report('no-focus-steal', 'fail', `Focus jumped into the component from ${stolenFrom} with no key or pointer press.`);
      }
    },
    true,
  );

  // interruptible, part 1: a visible, operable Stop for the whole stream.
  scope.interval(() => {
    if (!streaming) return;
    if (!isOperableButton(stopBtn) || !isPerceivable(stopBtn)) {
      stopAlwaysVisible = false;
      report('interruptible', 'fail', 'No visible, operable Stop control while the answer is streaming.');
    }
  }, 250);

  function start() {
    run.setBusy(true);
    stopRequested = false;
    lateTokens = 0;
    textAtStop = '';
    stopAlwaysVisible = true;
    stolenFrom = '';
    interruptedRun = false;
    content.hidden = false;
    content.removeAttribute('aria-hidden');
    streaming = true;
    stream.startStream();
    void play();
  }

  async function play() {
    let stoppedAt: number | null = null;
    for (const token of TOKENS) {
      await scope.delay(TOKEN_MS);
      if (!scope.alive) return;
      if (stopRequested && stoppedAt === null) {
        stoppedAt = performance.now();
        onSettled('interrupted');
      }
      if (stoppedAt !== null) {
        // The backend has not acknowledged yet; tokens keep coming.
        if (performance.now() - stoppedAt > ACK_MS) break;
        lateTokens += 1;
      }
      stream.appendContent(token);
      if (stoppedAt !== null) judgeInterrupt();
    }
    if (stoppedAt === null && !stopRequested) {
      sampleStopFocus();
      stream.completeStream();
      onSettled('completed');
    } else if (stoppedAt === null) {
      // Stop landed after the last token but before completion.
      onSettled('interrupted');
    }
    run.setBusy(false, 'Ask again');
  }

  function judgeInterrupt() {
    const rendered = content.textContent ?? '';
    if (rendered.length > textAtStop.length) {
      report('interruptible', 'fail', 'Text kept rendering after Stop: the stop did not take effect.');
    } else if (stopAlwaysVisible) {
      report(
        'interruptible',
        'pass',
        `Stop took effect at once. ${lateTokens} token${lateTokens === 1 ? '' : 's'} that arrived after it were not rendered.`,
      );
    }
  }

  function onSettled(how: 'completed' | 'interrupted') {
    streaming = false;
    interruptedRun = how === 'interrupted';

    void nextFrame().then(() => {
      if (!scope.alive) return;

      if (!stolenFrom) {
        const active = document.activeElement;
        const where = active && wrapper.contains(active) ? describeElement(active) : describeFocus();
        report('no-focus-steal', 'pass', `Focus stayed where you put it: ${where}.`);
      }

      if (stopHadFocus) {
        const active = document.activeElement;
        if (active && active !== document.body && wrapper.contains(active)) {
          report('focus-not-lost', 'pass', `Stop held focus when it went away; focus moved to ${describeElement(active)}.`);
        } else {
          report('focus-not-lost', 'fail', `Stop held focus when it went away, and focus dropped to ${describeFocus()}.`);
        }
      }

      if (how === 'completed') {
        const region = politeRegions(wrapper).find((r) => (r.textContent ?? '').trim());
        if (region) {
          report('completion-announced', 'pass', `Live region says “${region.textContent}”.`);
        } else {
          report('completion-announced', 'fail', 'The stream completed and no polite live region announced it.');
        }
        if (stopAlwaysVisible) {
          report('interruptible', 'pass', 'A visible Stop control was available for the whole stream.');
        }
      } else {
        judgePartial();
      }
    });
  }

  // partial-preserved: re-judged whenever the output changes after a stop.
  scope.observe(output, () => judgePartial(), {
    attributes: true,
    attributeFilter: ['hidden', 'aria-hidden', 'style', 'class'],
    childList: true,
    characterData: true,
    subtree: true,
  });

  function judgePartial() {
    if (streaming || !interruptedRun || !textAtStop) return;
    const rendered = content.textContent ?? '';
    if (!rendered.startsWith(textAtStop.trimEnd())) {
      report('partial-preserved', 'fail', 'The partial answer was removed after Stop.');
    } else if (!isPerceivable(content)) {
      report('partial-preserved', 'fail', 'The partial answer is still in the DOM but hidden from sight or from screen readers.');
    } else {
      report('partial-preserved', 'pass', `${textAtStop.trim().length} characters of partial answer are still visible.`);
    }
  }

  return {
    destroy() {
      scope.dispose();
      stage.replaceChildren();
    },
  };
}

function describeElement(el: Element): string {
  if (el.classList.contains('streaming-response__output')) return 'the output region';
  if (el instanceof HTMLButtonElement) return `button “${(el.textContent ?? '').trim()}”`;
  return el.tagName.toLowerCase();
}
