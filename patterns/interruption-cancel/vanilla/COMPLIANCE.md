# Interruption / Cancel — Vanilla JS compliance

Traces `InterruptionCancel.js` against `../pattern.contract.json`.

## Constraint → test mapping

Every MUST/MUST_NOT maps to at least one assertion in
`InterruptionCancel.test.mjs`. Run with `npm test`.

| Constraint | Level | How satisfied | Test(s) |
| --- | --- | --- | --- |
| `immediate-acknowledgment` | MUST | `requestCancel()` flips the phase, hides the control, shows the pending indicator, and announces — all synchronously before `onCancel` returns. | "immediate-acknowledgment: requestCancel acknowledges synchronously before the host settles" |
| `no-silent-continuation` | MUST_NOT | No method re-enters `running` except `start()`; `setProgress` is allowed during `cancel-requested` and updates only the progress element. `start()` returns early while the phase is `cancel-requested`, so a pending cancel settles only through `finish()`. | "no-silent-continuation: progress during pending cancellation renders without resetting the phase", "no-silent-continuation: start() while cancellation is pending does not flip back to running" |
| `partial-work-honesty` | MUST | `finish()` fills the "Already done:" and "Stopped before:" lists from the host-supplied arrays via `#fillList`. | "partial-work-honesty: the cancelled summary lists completed and stopped work", "partial-work-honesty: a cancel that stopped everything does not claim completed work" |
| `completion-race-honest` | MUST | `finish({ outcome: 'completed' })` during `cancel-requested` settles to `completed` and unhides the `RACE_DISCLOSURE` note (`cancelWasRequested` flag). The same disclosure is appended to the polite live region, so the race is announced as well as shown. | "completion-race-honest: finishing as completed despite a pending cancel discloses the race", "completion-race-honest: an ordinary completion carries no race disclosure" |
| `cancel-not-gated` | MUST_NOT | `requestCancel()` calls `onCancel` directly with no dialog; the phase guard makes repeats and post-settle calls no-ops. | "cancel-not-gated: one activation, one callback; repeats and post-settle calls are no-ops" |
| `cancel-control-accessible` | MUST | Native button with `aria-label` of `` `Cancel: ${workLabel}` ``. | "cancel-control-accessible: the cancel control is a native, focusable button named for the work", axe tests |
| `cancellation-announced` | MUST | One stable polite live region; text set from `WORK_ANNOUNCEMENTS` at acknowledgment and settle, cleared by `start()` so repeats re-announce. | "cancellation-announced: live region announces acknowledgment and settled outcome" |
| `focus-not-lost` | MUST | `#reclaimFocusFromCancel` runs in `requestCancel()` and `finish()` before the control is hidden; the work region carries `tabIndex = -1`. | "focus-not-lost: cancelling while the control has focus moves focus to the work region", "focus-not-lost: natural completion while the control has focus also recovers focus", "focus-not-lost: focus outside the component is never moved" |
| `escape-cancels` | SHOULD | A wrapper keydown listener maps Escape to `requestCancel()` while running, unless the key came from the shared surface. | "escape-cancels: Escape inside the component requests cancellation", "escape-cancels: Escape on the shared surface takes control instead of cancelling" |
| `input-preempts` | MUST | `mount` adds capture-phase listeners for every `PREEMPTING_EVENTS` type on `options.surface`; `handleSurfaceInput` calls `takeControl`, which sets the phase synchronously so `dispatchAgentAction` refuses the very next action. | "input-preempts: each discrete input on the surface yields before the next agent action" |
| `no-actions-while-yielded` | MUST_NOT | `dispatchAgentAction` returns false and skips the action unless the phase is `running`. | "no-actions-while-yielded: actions submitted while yielded never run" |
| `explicit-handback` | MUST_NOT | Only `handBack()`, reached from the toggle button or called by the host, moves `yielded` to `running`. The component owns no timers. | "explicit-handback: idle time never resumes; only Hand back does" |
| `agent-input-ignored` | MUST_NOT | Every surface handler returns early when `isAgentEvent(event)` is true; the default `defaultIsAgentEvent` treats untrusted events as the agent's. | "agent-input-ignored: with the default predicate, untrusted (agent) events do not yield", "agent-input-ignored: events the host marks as the agent's do not yield" |
| `in-flight-disclosed` | MUST | `setInFlight` records the action; `takeControl` marks it yielded and `#renderInFlight` writes `TAKEOVER_TEXT.inFlight[outcome]`; `settleInFlight` updates it. An action that settled before the yield is dropped. | "in-flight-disclosed: the action in progress at the yield is named with how it ended", "in-flight-disclosed: an action that settled before the yield is not reported" |
| `control-indicator-updates` | MUST | `#renderControl` writes `TAKEOVER_TEXT.agentHasControl` or `userHasControl` into `.interruption-cancel__control` on every transition. | "control-indicator-updates: the indicator names who has control across yield and handback" |
| `yield-announced` | MUST | `takeControl` and `handBack` write `TAKEOVER_TEXT.yielded` and `TAKEOVER_TEXT.resumed` into the same polite live region. | "yield-announced: the live region announces the yield and the handback" |
| `take-control-reachable` | MUST | `.interruption-cancel__control-toggle` is a native button built once in the wrapper, never inside the host's surface, named `Take control: ${workLabel}` or `Hand back: ${workLabel}`. One element serves both anatomy parts, so focus survives the toggle. | "take-control-reachable: a native button outside the surface, named for the work, yields", axe test with a surface |
| `pointer-move-threshold` | SHOULD | `handleSurfaceMove` records an origin on the first move and yields only past `moveThreshold` (default `DEFAULT_MOVE_THRESHOLD`, 16px). | "pointer-move-threshold: a small movement stays running; a real one yields" |
| `resume-rereads-surface` | SHOULD | `handBack` calls `onHandBack({ resync: true })`; re-reading the surface is the host's job. | "resume-rereads-surface: handback tells the host to resync" |
| `undo-pairing` | MAY | Not implemented — host concern; the completed-work list defines the scope an undo would need. | — |

## Accessibility fields

- axe (WCAG A/AA tags; `color-contrast` excluded — jsdom has no layout engine) runs in all four contract states: "axe: no WCAG A/AA violations while running, pending, cancelled, and completed" (completed is checked with and without the race disclosure).
- Keyboard table: Escape is asserted (`escape-cancels`); Tab/Enter/Space rely on the native button.

## Limits of the proof

- Keyboard operability (`cancel-control-accessible`) is proven by proxy: jsdom does not synthesize `click` from Enter/Space, so the test asserts native `<button type="button">`, enabled, in the tab order, and focusable.
- `cancel-not-gated`: "no confirmation dialog" is proven as one activation → one callback with no dialog element in the document.
- `partial-work-honesty`: tests prove the lists the host supplies are rendered completely and in the right list. Whether the host's lists are *true* is the host's responsibility.

## Deviations and notes

- Build-once DOM: settled-state elements are pre-built and toggled with `hidden`, so tests assert visibility state, not text absence (hidden elements still appear in `textContent`).
- `finish()` infers `cancelled` when cancellation was requested; pass `outcome` explicitly to override.
- `destroy()` removes the wrapper (asserted) and its keydown listener.
- Before the first `start()` the wrapper reports `data-phase="completed"` with nothing visible — the component models work, not its absence; mount it when a run starts.
- Fixed (2026-11-11 proof audit): `start()` called while a cancellation was pending re-entered `running`, re-showed the cancel control and cleared the acknowledgment — a violation of `no-silent-continuation`. It is now ignored in that phase.
- Changed (2026-11-11 proof audit): a raced completion now announces "Work completed. This work finished before the cancellation took effect." in the live region; previously the disclosure was visual only, contradicting the contract's screen-reader table.
- Parity note: React stops propagation of the Escape keydown it handles; vanilla does not, so inside a host dialog the same Escape may also reach the dialog.

## State coverage (contract 0.2.0)

- `yielded` is a real phase (`data-phase="yielded"`). It is reachable only when a surface is supplied; without one the component behaves exactly as 0.1.x.
- From `yielded`: Hand back → `running`; Cancel → `cancel-requested`; the host settling → `completed` (or `cancelled` if it reports that outcome).

## Takeover notes

- jsdom cannot create trusted events, so the takeover tests pass an `isAgentEvent` predicate that marks only `__agent` events as the agent's. The default predicate is proven separately: untrusted events never yield. Whether a real browser marks the user's events trusted is the platform's guarantee, not this test's.
- A native host (desktop computer use) has no `isTrusted`; it must supply its own `isAgentEvent` from an origin tag on its synthetic events.
- `escape-cancels` is scoped off the surface: Escape there is the user's, so it yields instead of cancelling.
- Open owner questions recorded in the research doc and not decided by this change: an exact movement threshold, whether taking control should count as neither approve nor deny on an open approval-gate (a candidate MUST NOT), and rollback of partial typing.
