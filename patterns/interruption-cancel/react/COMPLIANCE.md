# Interruption / Cancel — React compliance

Traces `InterruptionCancel.tsx` against `../pattern.contract.json`.

## Constraint → test mapping

Every MUST/MUST_NOT maps to at least one assertion in
`InterruptionCancel.test.tsx`. Run with `npm test`.

| Constraint | Level | How satisfied | Test(s) |
| --- | --- | --- | --- |
| `immediate-acknowledgment` | MUST | `handleCancel` sets `cancel-requested` and the announcement synchronously in the click handler; the host's `running` prop is untouched. | "immediate-acknowledgment: cancel moves to cancel-requested synchronously, before the host settles" |
| `no-silent-continuation` | MUST_NOT | The effect re-enters `running` only on a rising edge of the `running` prop (`wasRunning` ref); progress prop updates re-render content without touching phase. | "no-silent-continuation: progress arriving while cancellation is pending never re-enters running" |
| `partial-work-honesty` | MUST | The settled summary renders `completedWork` ("Already done:") and `stoppedWork` ("Stopped before:") lists supplied by the host. | "partial-work-honesty: the cancelled summary lists completed and stopped work", "partial-work-honesty: a cancel that stopped everything does not claim completed work" |
| `completion-race-honest` | MUST | On the falling edge, `outcome="completed"` while in `cancel-requested` settles to `completed`; `cancelWasRequested` ref triggers the `RACE_DISCLOSURE` note. The same disclosure is appended to the polite live region, so the race is announced as well as shown. | "completion-race-honest: work finishing despite a pending cancel settles to completed with disclosure", "completion-race-honest: an ordinary completion carries no race disclosure" |
| `cancel-not-gated` | MUST_NOT | `handleCancel` invokes `onCancel` directly — no dialog; the phase guard makes repeats no-ops. | "cancel-not-gated: one activation, one callback, no dialog; repeat activations are no-ops" |
| `cancel-control-accessible` | MUST | Native button with `aria-label` of `` `Cancel: ${workLabel}` ``. | "cancel-control-accessible: the cancel control is a native, focusable button named for the work", axe tests |
| `cancellation-announced` | MUST | The polite live region renders `WORK_ANNOUNCEMENTS[phase]` declaratively; text changes at acknowledgment and settle. | "cancellation-announced: live region announces the acknowledgment and the settled outcome" |
| `focus-not-lost` | MUST | `reclaimFocusFromCancel` runs in `handleCancel` and on the falling edge, before the re-render removes the control; the work region carries `tabIndex={-1}`. | "focus-not-lost: cancelling while the control has focus moves focus to the work region", "focus-not-lost: natural completion while the control has focus also recovers focus", "focus-not-lost: focus outside the component is never moved" |
| `escape-cancels` | SHOULD | Wrapper `onKeyDown` maps Escape to `handleCancel` while running, unless the key came from the shared surface. | "escape-cancels: Escape inside the component requests cancellation", "escape-cancels: Escape on the shared surface takes control instead of cancelling" |
| `input-preempts` | MUST | `handleSurfaceInput` runs in the capture phase on the surface wrapper (`onPointerDownCapture`, `onKeyDownCapture`, `onWheelCapture`, `onTouchStartCapture`) and calls `yieldToUser`, which writes `phaseRef` synchronously so `dispatchAgentAction` refuses the very next action. | "input-preempts: each discrete input on the surface yields before the next agent action" |
| `no-actions-while-yielded` | MUST_NOT | `dispatchAgentAction` on the imperative handle returns false and skips the action unless `phaseRef.current` is `running`. | "no-actions-while-yielded: actions submitted while yielded never run" |
| `explicit-handback` | MUST_NOT | Only `handBack`, reached from the toggle button, moves `yielded` to `running`. The component owns no timers. | "explicit-handback: idle time never resumes; only Hand back does" |
| `agent-input-ignored` | MUST_NOT | Every surface handler returns early when `isAgentEvent(event.nativeEvent)` is true; the default `defaultIsAgentEvent` treats untrusted events as the agent's. | "agent-input-ignored: with the default predicate, untrusted (agent) events do not yield", "agent-input-ignored: events the host marks as the agent's do not yield" |
| `in-flight-disclosed` | MUST | `yieldToUser` snapshots `inFlightAction`; the work region renders it with `TAKEOVER_TEXT.inFlight[inFlightOutcome ?? 'pending']`. | "in-flight-disclosed: the action in progress at the yield is named with how it ended", "in-flight-disclosed: no note when nothing was in flight" |
| `control-indicator-updates` | MUST | `.interruption-cancel__control` renders `TAKEOVER_TEXT.agentHasControl` or `userHasControl` from the phase. | "control-indicator-updates: the indicator names who has control across yield and handback" |
| `yield-announced` | MUST | `yieldToUser` and `handBack` set the takeover announcement in the same polite live region. | "yield-announced: the live region announces the yield and the handback" |
| `take-control-reachable` | MUST | `.interruption-cancel__control-toggle` is a native button rendered after the surface, outside it, named `Take control: ${workLabel}` or `Hand back: ${workLabel}`. One element serves both anatomy parts, so focus survives the toggle. | "take-control-reachable: a native button outside the surface, named for the work, yields", axe test with a surface |
| `pointer-move-threshold` | SHOULD | `handleSurfaceMove` records an origin on the first move and yields only past `moveThreshold` (default `DEFAULT_MOVE_THRESHOLD`, 16px). | "pointer-move-threshold: a small movement stays running; a real one yields" |
| `resume-rereads-surface` | SHOULD | `handBack` calls `onHandBack({ resync: true })`; re-reading the surface is the host's job. | "resume-rereads-surface: handback tells the host to resync" |
| `undo-pairing` | MAY | Not implemented — reversal mechanics belong to the host; the summary's `completedWork` list is the scope an undo would need. | — |

## Accessibility fields

- axe (WCAG A/AA tags; `color-contrast` excluded — jsdom has no layout engine) runs in all four contract states: "axe: no WCAG A/AA violations while running, pending, and cancelled" and "axe: no WCAG A/AA violations when completed, with and without the race disclosure".
- Keyboard table: Escape is asserted (`escape-cancels`); Tab/Enter/Space rely on the native button.

## Limits of the proof

- Keyboard operability (`cancel-control-accessible`) is proven by proxy: jsdom does not synthesize `click` from Enter/Space, so the test asserts native `<button type="button">`, enabled, in the tab order, and focusable.
- `cancel-not-gated`: "no confirmation dialog" is proven as one activation → one callback with no dialog element in the document.
- `partial-work-honesty`: tests prove the lists the host supplies are rendered completely and in the right list. Whether the host's lists are *true* is the host's responsibility.

## Deviations and notes

- Host contract: flip `running` to `false` when the abort lands; pass `outcome="completed"` if the work finished despite the pending cancel. The component infers `cancelled` otherwise.
- Mounting with `running={false}` renders a settled summary — the component models work, not its absence; mount it when a run starts.
- Break-it coverage beyond the constraints: restart clearing the race flag, unmount mid-run.
- Changed (2026-11-11 proof audit): a raced completion now announces "Work completed. This work finished before the cancellation took effect." in the live region; previously the disclosure was visual only, contradicting the contract's screen-reader table.

## State coverage (contract 0.2.0)

- `yielded` is a real phase (`data-phase="yielded"`). It is reachable only when a surface is supplied; without one the component behaves exactly as 0.1.x.
- From `yielded`: Hand back → `running`; Cancel → `cancel-requested`; the host settling → `completed` (or `cancelled` if it reports that outcome).

## Takeover notes

- jsdom cannot create trusted events, so the takeover tests pass an `isAgentEvent` predicate that marks only `__agent` events as the agent's. The default predicate is proven separately: untrusted events never yield. Whether a real browser marks the user's events trusted is the platform's guarantee, not this test's.
- A native host (desktop computer use) has no `isTrusted`; it must supply its own `isAgentEvent` from an origin tag on its synthetic events.
- `escape-cancels` is scoped off the surface: Escape there is the user's, so it yields instead of cancelling.
- Open owner questions recorded in the research doc and not decided by this change: an exact movement threshold, whether taking control should count as neither approve nor deny on an open approval-gate (a candidate MUST NOT), and rollback of partial typing.
