## 1. Harness

- [x] 1.1 Type declarations for the three vanilla classes (`site/types/vanilla-patterns.d.ts`)
- [x] 1.2 Check model and panel (`site/components/live-demo/`): three-valued status, evidence line, failure announcements
- [x] 1.3 `LiveDemo` client island: stage, start/reset controls, Break it switch, panel; restart on mode change
- [x] 1.4 Shared observation helpers: accessible name, visibility, trusted input tracking

## 2. Drivers (scripted fake agent + checks)

- [x] 2.1 approval-gate driver and six checks; Break it focuses Approve
- [x] 2.2 streaming-response driver and five checks; fake agent keeps sending for 1.2 s after Stop; Break it hides partial output
- [x] 2.3 thinking-visibility driver and four checks; follow-up field probe; Break it overlays the stage

## 3. Pages

- [x] 3.1 `/demos/` index, `/demos/<id>/`, `/demos/<id>/embed/` (static params for the three ids)
- [x] 3.2 Pattern pages link to their full demo
- [x] 3.3 CSS: two-column at 48rem and above, one column below; no motion outside `no-preference`; fail state without a new palette
- [x] 3.4 `vercel.json`: `frame-ancestors` for `/demos/*`

## 4. Proof

- [x] 4.1 Playwright config against the static export, using the pre-installed Chromium
- [x] 4.2 Pass and fail tests for every MUST check (15 constraints; 32 tests, two rules get a second pass path)
- [x] 4.3 Panel equals contract MUST ids; checks start unexercised; failure announced
- [x] 4.4 Keyboard-only full run per demo; reduced motion; 320 px; embed renders without chrome; no network
- [x] 4.5 axe scan in each demo's key states
- [x] 4.6 CI: run e2e after the static build
- [x] 4.7 `npm run check` green

## 5. Ship

- [x] 5.1 Capture script; record a 60 s walkthrough per demo
- [ ] 5.2 Deploy to the existing Vercel project (`ai-ux-patterns`)
- [x] 5.3 PROGRESS.md and AGENTS.md (commands, check conventions)

## 6. Embed on robertfauver.com (separate repository)

- [ ] 6.1 Confirm the case-study route. `/work/agent-ux-contracts` does not exist in `robertfauver-astro`; `/work` redirects to `/portfolio`
- [ ] 6.2 Allow the demo origin in that site's CSP `frame-src` (currently `default-src 'self'`)
- [ ] 6.3 Add the iframe with a title, a fixed aspect, and a link to the full page as fallback
