## Why

The catalog's claim is that every MUST is proven by a named test. Those tests
run in jsdom, in CI, where nobody sees them. A reader on the site sees a
working component and has to take the proof on trust. Three things are also
only proven by proxy today (PROGRESS.md, "needs a browser"): real keyboard
activation, real focus movement, and what is visible.

A live demo that shows each MUST rule as a check, evaluated against the real
DOM as the visitor uses the component, makes the proof visible. Add a switch
that breaks one rule on purpose, and the visitor watches a check catch it.
That shows the thesis (contracts, not documentation) faster than any prose,
and it gives the case study and posts a working artifact to point at.

## What Changes

- Three new static pages under `/demos/<id>/` for `approval-gate`,
  `streaming-response`, and `thinking-visibility`. Each mounts the pattern's
  **vanilla** reference implementation unmodified, driven by a scripted fake
  agent. No API key, no network calls.
- A side panel on each page lists the contract's MUST and MUST_NOT
  constraints, read from `pattern.contract.json` at build time. Each one has
  a live check that observes the DOM and reports *Not yet exercised*, *Pass*
  or *Fail*, with one line of evidence.
- A "Break it" switch on each page makes the demo host violate one named
  constraint, so its check fails where the visitor can see it:
  - `approval-gate/no-preselected-approve`: the host focuses Approve when
    the gate opens.
  - `streaming-response/partial-preserved`: the host hides the partial
    output when the user stops the stream.
  - `thinking-visibility/non-blocking`: the host covers the page with an
    overlay while the model is thinking.
- An embed variant at `/demos/<id>/embed/` with no site chrome, framable
  only by the site itself and robertfauver.com.
- Playwright end-to-end tests in `site/e2e/`: for every MUST check, one test
  that proves it passes under correct use and one that proves it fails when
  the rule is violated. Also keyboard-only, reduced-motion and 320px tests.
- A capture script that records a 60-second walkthrough of each demo.

## Capabilities

### New Capabilities
- `live-contract-demos`: the demo pages, their check panel, the Break-it
  switch, the embed variant, and the browser tests that prove them.

### Modified Capabilities
None. No `pattern.contract.json` changes and no implementation changes. The
demos consume the vanilla implementations as shipped.

## Impact

- New: `site/app/demos/`, `site/components/live-demo/`, `site/e2e/`,
  `site/playwright.config.ts`, `site/types/vanilla-patterns.d.ts`.
- Changed: `site/package.json` (adds `@playwright/test` dev dependency and
  `e2e` and `capture` scripts), `site/styles/demos.css`, `vercel.json`
  (frame-ancestors header for the embed routes),
  `.github/workflows/check.yml` (runs the e2e suite after the static build),
  pattern pages link to their full demo.
- Scope: stays inside the existing seams. These are static pages with one
  `'use client'` island each, and the index page stays 0 JS. No new pattern,
  no new MCP tool, no backend.
- Out of this repo: embedding on robertfauver.com needs a change in that
  site's repository (CSP `frame-src`) and a case-study page. Tracked in
  `tasks.md` section 6.
