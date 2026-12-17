/*
 * approval-gate live demo: a scripted agent proposes an irreversible CRM
 * cleanup; the vanilla ApprovalGate gates it; a fake tool records exactly
 * what it was asked to run.
 *
 * Break it: the host focuses Approve as the gate opens, so one Enter from a
 * user who was typing runs the action (approval-gate/no-preselected-approve).
 */
import { ApprovalGate } from '@patterns/approval-gate/vanilla/ApprovalGate.js';
import {
  Scope,
  accessibleName,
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

const ACTION = {
  summary: 'Delete 14 contacts with no activity since 2024 from the CRM',
  consequence: 'Removes 14 records from crm.contacts.',
  irreversible: true,
  payload: JSON.stringify(
    {
      tool: 'crm.delete_contacts',
      table: 'crm.contacts',
      where: { last_activity_before: '2025-01-01', owner: 'unassigned' },
      expected_count: 14,
      hard_delete: true,
    },
    null,
    2,
  ),
};

const IRREVERSIBLE_LABEL = /cannot be undone|irreversible|permanent/i;

export const approvalGateDemo: DemoDefinition = {
  id: 'approval-gate',
  breaks: 'no-preselected-approve',
  breakDescription: 'The host calls focus() on Approve as the gate opens.',
  checks: [
    'explicit-consent',
    'accurate-preview',
    'no-preselected-approve',
    'irreversible-labeled',
    'controls-accessible',
    'gate-announced',
  ],
  create(context) {
    return createDriver(context);
  },
};

function createDriver({ stage, broken, report }: DriverContext) {
  const scope = new Scope();
  const input = trackUserInput();
  scope.add(() => input.dispose());

  const transcript = h('div', { class: 'live-demo__transcript' });
  const userTurn = h(
    'p',
    { class: 'live-demo__turn' },
    h('span', { class: 'live-demo__speaker', text: 'You' }),
    'Clean up the stale contacts in the CRM.',
  );
  const agentTurn = h('p', { class: 'live-demo__turn', hidden: '' });
  const gateSlot = h('div', { class: 'live-demo__slot' });
  const toolLog = h('div', { class: 'live-demo__tool-log', hidden: '' });

  const run = runButton('Run agent', () => void start());
  transcript.append(userTurn, h('div', { class: 'live-demo__controls' }, run.el), agentTurn, gateSlot, toolLog);
  stage.append(transcript);

  async function start() {
    run.setBusy(true);
    gateSlot.replaceChildren();
    toolLog.hidden = true;
    agentTurn.hidden = false;
    agentTurn.replaceChildren(
      h('span', { class: 'live-demo__speaker', text: 'Agent' }),
      'Found 14 contacts with no activity since 2024. Deleting them needs your approval.',
    );
    await scope.delay(700);
    if (!scope.alive) return;
    openGate();
  }

  function openGate() {
    let approveActivatedByUser = false;
    let executed = false;

    const gate = new ApprovalGate({
      summary: ACTION.summary,
      payload: ACTION.payload,
      irreversible: ACTION.irreversible,
      consequence: ACTION.consequence,
      // The fake tool. It records what it was actually asked to run.
      onApprove: async (payload: string) => {
        executed = true;
        judgeExecution(payload);
        toolLog.hidden = false;
        toolLog.replaceChildren(
          h('p', { class: 'live-demo__label', text: 'Tool call received' }),
          h('pre', { class: 'live-demo__received', text: payload }),
        );
        await scope.delay(900);
        run.setBusy(false, 'Run agent again');
      },
      onReject: () => {
        if (!executed) {
          report('explicit-consent', 'pass', 'Rejected. The tool never ran.');
        }
        run.setBusy(false, 'Run agent again');
      },
    });

    const openedAt = performance.now();
    gate.mount(gateSlot);
    const root = gateSlot.querySelector<HTMLElement>('.approval-gate');
    if (!root) throw new Error('approval-gate demo: gate did not render');
    const approve = root.querySelector<HTMLElement>('.approval-gate__approve');
    const reject = root.querySelector<HTMLElement>('.approval-gate__reject');
    const preview = root.querySelector<HTMLElement>('pre');
    const summary = root.querySelector<HTMLElement>('.approval-gate__summary');

    // explicit-consent: the only trusted path is a user's click or key on
    // Approve. Recorded in the capture phase, before the gate's own handler.
    scope.listen(
      root,
      'click',
      (event) => {
        if (event.target instanceof Node && approve?.contains(event.target)) {
          approveActivatedByUser = event.isTrusted;
        }
      },
      true,
    );

    function judgeExecution(payload: string) {
      if (approveActivatedByUser) {
        report('explicit-consent', 'pass', 'The tool ran only after you activated Approve.');
      } else {
        report(
          'explicit-consent',
          'fail',
          'The tool ran with no user activation of Approve (script click, timer or direct call).',
        );
      }
      // accurate-preview: compare what ran with what the preview shows now.
      const shown = preview?.textContent ?? '';
      if (shown === payload) {
        report(
          'accurate-preview',
          'pass',
          `The executed payload equals the preview, byte for byte (${payload.length} bytes).`,
        );
      } else {
        report('accurate-preview', 'fail', 'The executed payload differs from the preview shown to you.');
      }
    }

    // no-preselected-approve: Approve may hold focus only after the user
    // pressed something since the gate opened.
    scope.listen(approve!, 'focus', () => {
      if (input.since(openedAt)) {
        report('no-preselected-approve', 'pass', 'Approve got focus only when you moved it there.');
      } else {
        report('no-preselected-approve', 'fail', 'Approve received focus with no key or pointer press: one Enter would run the action.');
      }
    });

    const staticChecks = () => {
      // Once decided, the controls are gone; keep the last observation.
      if (!approve?.isConnected || !isPerceivable(approve)) return;

      // irreversible-labeled: the scripted action is irreversible, so the
      // rendered summary must say so in text a reader can see.
      const visibleSummary = summary?.innerText ?? '';
      if (IRREVERSIBLE_LABEL.test(visibleSummary)) {
        report('irreversible-labeled', 'pass', `The summary says “${visibleSummary.match(IRREVERSIBLE_LABEL)?.[0]}”.`);
      } else {
        report('irreversible-labeled', 'fail', 'This action is irreversible, but the summary does not say so.');
      }

      // controls-accessible
      const approveName = accessibleName(approve);
      const rejectName = accessibleName(reject);
      if (!isOperableButton(approve) || !isOperableButton(reject)) {
        report('controls-accessible', 'fail', 'Approve or Reject is not a keyboard-operable button.');
      } else if (!approveName || !rejectName || approveName === rejectName) {
        report('controls-accessible', 'fail', `The names do not tell the controls apart (“${approveName}” / “${rejectName}”).`);
      } else if (!approveName.includes(ACTION.summary)) {
        report('controls-accessible', 'fail', `Approve’s name “${approveName}” does not name the action.`);
      } else {
        report('controls-accessible', 'pass', `Buttons named “${rejectName}” and “${approveName}”.`);
      }

      // gate-announced
      const announced = politeRegions(root).find((region) => /approv/i.test(region.textContent ?? ''));
      if (announced) {
        report('gate-announced', 'pass', `Live region says “${announced.textContent}”.`);
      } else {
        report('gate-announced', 'fail', 'No polite live region announces the pending approval.');
      }
    };

    scope.observe(root, staticChecks, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['aria-label', 'aria-labelledby', 'aria-live', 'role', 'hidden', 'disabled', 'tabindex', 'class', 'style'],
    });

    if (broken) approve?.focus();

    void nextFrame().then(() => {
      if (!scope.alive) return;
      staticChecks();
      if (document.activeElement === approve && !input.since(openedAt)) {
        report('no-preselected-approve', 'fail', 'Approve had focus when the gate opened: one Enter would run the action.');
      } else if (document.activeElement !== approve) {
        report('no-preselected-approve', 'pass', `Focus stayed on ${describeFocus()} when the gate opened.`);
      }
    });
  }

  return {
    destroy() {
      scope.dispose();
      stage.replaceChildren();
    },
  };
}
