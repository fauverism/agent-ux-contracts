## ADDED Requirements

### Requirement: Demo pages mount the vanilla reference implementation
The site SHALL publish a static demo page at `/demos/<id>/` for each of
`approval-gate`, `streaming-response`, and `thinking-visibility`. Each page
SHALL mount the pattern's vanilla implementation from
`patterns/<id>/vanilla/` without modifying it.

#### Scenario: Visitor opens a demo page
- **WHEN** a visitor opens `/demos/approval-gate/`
- **THEN** the page renders the `ApprovalGate` class from
  `patterns/approval-gate/vanilla/ApprovalGate.js`, styled by the site's
  demo CSS, after the visitor starts the scripted agent

#### Scenario: Pattern page links to its live demo
- **WHEN** a visitor reads the pattern page of one of the three patterns
- **THEN** the page links to that pattern's `/demos/<id>/` page

### Requirement: Scripted fake agent
Each demo SHALL be driven by a scripted fake agent that runs entirely in the
browser. A demo SHALL NOT make network requests or require an API key.

#### Scenario: No network during a run
- **WHEN** a visitor runs any demo from start to a settled state
- **THEN** the page makes no network request after the initial page load,
  other than for web fonts the stylesheet loads lazily

### Requirement: Contract check panel
Each demo page SHALL show a panel that lists every MUST and MUST_NOT
constraint of the pattern's contract, read from `pattern.contract.json` at
build time, in contract order, with the constraint id, level and statement.
Each listed constraint SHALL show a live check status of "Not yet
exercised", "Pass" or "Fail", stated in text, with one line of evidence once
exercised.

#### Scenario: Panel matches the contract
- **WHEN** the demo page for a pattern renders
- **THEN** the panel's rows are exactly that contract's MUST and MUST_NOT
  constraint ids, in order

#### Scenario: Checks start unexercised
- **WHEN** the demo page first renders, before the agent runs
- **THEN** every check reads "Not yet exercised"

#### Scenario: Status is not conveyed by color alone
- **WHEN** a check changes to Pass or Fail
- **THEN** the row's text says "Pass" or "Fail"

#### Scenario: Failures are announced
- **WHEN** a check changes to Fail
- **THEN** a polite live region announces the constraint id and that it failed

### Requirement: Checks judge observable behavior
Each check SHALL decide from what a user or assistive technology can
observe, such as focus, computed visibility, accessible names, ARIA state,
live-region text, and the payload the fake tool received. A check SHALL NOT
read the component's internal state.

#### Scenario: Check reports the latest observation
- **WHEN** the visitor interacts so that a check's observed condition changes
- **THEN** the check's status changes to reflect the latest observation

### Requirement: Every MUST check passes under correct use and fails under violation
For every MUST and MUST_NOT constraint of the three patterns, the end-to-end
suite SHALL include a test, named with the constraint id, that drives the
demo with real input and expects Pass. It SHALL also include a test that
makes a host-level violation of that constraint and expects Fail.

#### Scenario: approval-gate checks
- **WHEN** the e2e suite runs
- **THEN** `explicit-consent`, `accurate-preview`, `no-preselected-approve`,
  `irreversible-labeled`, `controls-accessible`, and `gate-announced` each
  have a passing-direction and a failing-direction test

#### Scenario: streaming-response checks
- **WHEN** the e2e suite runs
- **THEN** `no-focus-steal`, `focus-not-lost`, `completion-announced`,
  `interruptible`, and `partial-preserved` each have a passing-direction and
  a failing-direction test

#### Scenario: thinking-visibility checks
- **WHEN** the e2e suite runs
- **THEN** `reasoning-distinct`, `disclosure-accessible`, `phase-announced`,
  and `non-blocking` each have a passing-direction and a failing-direction
  test

### Requirement: Break it switch
Each demo page SHALL offer a "Break it" switch that names the one constraint
it violates. Turning it on SHALL make the demo host, not the vanilla
component, violate that constraint on the next run. Changing the switch SHALL
restart the demo and reset every check to "Not yet exercised".

#### Scenario: approval-gate broken
- **WHEN** Break it is on and the gate opens
- **THEN** the host focuses Approve and the `no-preselected-approve` check
  reads Fail

#### Scenario: streaming-response broken
- **WHEN** Break it is on and the visitor stops a stream
- **THEN** the host hides the partial output and the `partial-preserved`
  check reads Fail

#### Scenario: thinking-visibility broken
- **WHEN** Break it is on and the model is thinking
- **THEN** the host covers the demo stage with an overlay and the
  `non-blocking` check reads Fail

#### Scenario: Turning Break it off restores compliance
- **WHEN** the visitor turns Break it off and runs the demo correctly
- **THEN** the previously failing check reads Pass

### Requirement: Keyboard-only operation
Every control on a demo page, including the agent start control, the
component's own controls, the Break it switch and the reset control, SHALL be
reachable and operable with the keyboard alone, with a visible focus
indicator.

#### Scenario: Full run by keyboard
- **WHEN** a visitor uses only Tab, Shift+Tab, Enter, Space and Escape
- **THEN** they can start the agent, reach every state of the component,
  toggle Break it, and reset

### Requirement: Reduced motion
Demo pages SHALL honor `prefers-reduced-motion: reduce`. They SHALL run no CSS
animation or transition when it is set.

#### Scenario: Reduced motion set
- **WHEN** the browser reports `prefers-reduced-motion: reduce` and a stream
  is running
- **THEN** no element on the page has a running CSS animation or a non-zero
  transition duration

### Requirement: Small viewport
Demo pages SHALL remain usable at a 320 CSS px wide viewport, with no
horizontal scrolling of the page.

#### Scenario: 320px wide
- **WHEN** a demo page is rendered at 320 px wide in each component state
- **THEN** the document does not scroll horizontally and every control is
  visible and operable

### Requirement: Embeddable variant
Each demo SHALL also be published at `/demos/<id>/embed/` without the site
header and footer. Those routes SHALL be framable only by the site itself
and by `https://robertfauver.com` and `https://www.robertfauver.com`.

#### Scenario: Embed renders without chrome
- **WHEN** `/demos/approval-gate/embed/` is loaded
- **THEN** the demo, panel and Break it switch render, and the site header
  and footer do not

### Requirement: Recorded walkthroughs
The repository SHALL include a script that records a walkthrough of about 60
seconds for each demo from the built site, covering a correct run, the Break
it failure, and recovery.

#### Scenario: Capture
- **WHEN** the capture script runs against a static build
- **THEN** it writes one video per demo
