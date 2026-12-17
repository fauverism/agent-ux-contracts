## Context

The site already has a React demo on each pattern page (`site/components/demos/`).
Those demos show the component working. They do not show the contract.
This change adds a second kind of demo: the **vanilla** implementation,
mounted by a scripted host, watched by checks that judge it against its
contract as it runs.

The request named "Streaming Response with Interruption/Cancel". The catalog
has two patterns with those names. This change reads it as the
`streaming-response` pattern, whose `interruptible` constraint is the Stop
control, because the request counted three patterns. A fourth demo for
`interruption-cancel` reuses the same harness. See Open Questions.

## Goals / Non-Goals

**Goals**
- A visitor can see each MUST of three contracts evaluated live, and can see a
  check fail when the host breaks the rule.
- The checks are detectors, not decoration. Each one is proven, in a real
  browser, to pass under correct use and to fail under a violation.
- Close the "needs a browser" proof gap for the rules these demos cover:
  real keyboard activation, real focus, real visibility.

**Non-Goals**
- No change to any contract or implementation. If a check exposes a defect,
  that is a separate change, made to the contract first.
- Not a general contract probe for arbitrary UIs. That is the
  `probe-a-running-ui` journey; the checks here know the demo's DOM.
- No real model calls, no API keys, no telemetry.

## Decisions

### 1. Checks observe the DOM, never the component's internal state

A check reads what a user or assistive technology could observe: focus,
computed visibility, accessible names, live-region text, `aria-*` state, and
the payload the fake tool actually received. It never reads
`gate.status` or `stream.state`. If a check read the component's own fields,
it would agree with the component by construction and prove nothing.

*Alternative:* expose a test hook on `window`. Rejected: it couples the
checks to internals and leaves a debug surface on a public page.

### 2. Three-valued status: Not yet exercised, Pass, Fail

Most rules only mean something at a moment, such as when the gate opens or
when the stream settles. Until that moment, a check reports *Not yet
exercised* rather than a vacuous Pass. Each check keeps the result of its most
recent observation, so it flips back and forth as the visitor interacts. Every
result carries one line of evidence, for example "Focus stayed on Run agent
when the gate opened."

### 3. Each check is defined against the constraint id it judges

| Pattern | Constraint | Moment | Pass when |
| --- | --- | --- | --- |
| approval-gate | `explicit-consent` | the fake tool executes, or the gate settles | the tool ran only after a trusted (`isTrusted`) activation of the Approve button, or it never ran |
| approval-gate | `accurate-preview` | the fake tool executes | the executed payload is byte-identical to the text of the preview `<pre>` at that moment |
| approval-gate | `no-preselected-approve` | gate opens; any later focus on Approve | Approve is not focused when the gate opens, and only receives focus after the user presses a key or a pointer |
| approval-gate | `irreversible-labeled` | gate opens; DOM mutation | the scripted action is irreversible and the summary visibly contains an irreversible label |
| approval-gate | `controls-accessible` | gate opens; DOM mutation | Approve and Reject are enabled native buttons, their accessible names differ, and Approve's name contains the action summary |
| approval-gate | `gate-announced` | gate opens | a polite live region inside the gate holds an announcement of the pending approval |
| streaming-response | `no-focus-steal` | focus enters the component; stream settles | focus never entered the component from outside without a user key or pointer press |
| streaming-response | `focus-not-lost` | stream settles while Stop holds focus | focus is inside the component, not on `body` |
| streaming-response | `completion-announced` | stream completes | the polite live region holds a completion announcement |
| streaming-response | `interruptible` | while streaming; on Stop | a visible, enabled Stop button exists throughout streaming; after Stop, no further text renders, though the fake agent keeps sending tokens for 1.2 s |
| streaming-response | `partial-preserved` | after interrupt or failure | the partial text is still in the output, not `hidden`, `aria-hidden`, zero-size, transparent, or `visibility: hidden` |
| thinking-visibility | `reasoning-distinct` | reasoning first renders; DOM mutation | the reasoning region and the answer do not contain each other, the region has an accessible name, and their computed styles differ |
| thinking-visibility | `disclosure-accessible` | disclosure exists; DOM mutation | the disclosure is an enabled button and its `aria-expanded` matches whether the region is shown |
| thinking-visibility | `phase-announced` | each phase change | the polite live region's text changed to a non-empty message for thinking, answering, and completed |
| thinking-visibility | `non-blocking` | every 250 ms while thinking | the follow-up field outside the component is not inert, not disabled, and is the topmost element at its own center |

### 4. Break it changes the host, never the component

Each switch makes the scripted host misuse the component in one specific,
realistic way, as a careless integrator would. The vanilla class is never
patched. That keeps "the component is compliant" and "a host can still
break the rule" as separate, true statements, which is the lesson the switch
teaches. Turning the switch on or off restarts the demo, so every run is in one
mode throughout.

### 5. Tests prove both directions

For every MUST check there is a Playwright test that it passes under correct
use, driven by real keyboard or pointer input, and one that it fails when the
rule is violated. The failing direction uses the Break-it switch for the one
broken rule per demo. For the others it uses a `page.evaluate` that makes the
same violation a buggy host would, such as removing an `aria-live` or a
`tabindex`, or calling `.click()` from script. A check that cannot be made to
fail in a test is not a check.

### 6. Rule text comes from the contract at build time

The server page reads `pattern.contract.json` through `site/lib/patterns.ts`
and passes MUST and MUST_NOT constraints to the client island. The panel can't
drift from the contract, and a new MUST with no check renders as "No live check
yet" instead of disappearing. A Playwright test pins the panel's rows to the
contract's MUST ids.

### 7. Hosting and embedding

The demos are static pages in the existing Next.js export. The embed variant
drops `PageShell`. `vercel.json` sends `Content-Security-Policy:
frame-ancestors 'self' https://robertfauver.com https://www.robertfauver.com`
for `/demos/*`, so only the site itself and the portfolio can frame them.

### 8. Motion and small screens

The demos inherit the site's reduced-motion handling. The new CSS adds no
motion outside `prefers-reduced-motion: no-preference`. Streaming text still
appears progressively under reduced motion, because that is content arriving,
not animation; the blinking cursor stops. The layout is one column below
48rem; the payload `<pre>` wraps; nothing sets a minimum width.

## Risks / Trade-offs

- **Timing-based checks can flake.** Checks run on events and mutation
  observers, not timers, except `non-blocking`, which polls every 250 ms
  during a 3-second window. Tests wait on check status, not on sleeps.
- **The page is no longer 0 JS.** Only `/demos/*` pages ship JS. The index
  page is untouched and stays 0 JS.
- **A visible failure can be misread as a bug in the component.** The panel
  says in words that Break it changes the host, and names the rule it breaks.
- **The repo's process says a feature should be a journey first.** This change
  is specified here at the owner's request. The closest journey is
  `probe-a-running-ui`. A dedicated journey is not added in this change.

## Open Questions

- Should `interruption-cancel` get its own demo? The harness supports it with
  one more driver file.
- The approval-gate vanilla `approve()` is public (a recorded deviation). The
  `explicit-consent` check still catches a host that calls it directly: the
  fake tool executes with no trusted activation of Approve before it, so the
  check fails. Should the demo show that as a second break? Not in this change.
