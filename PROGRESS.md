# Progress: agent-ux-contracts

**Last updated:** 2026-12-28  
**Status:** v1 is built and the gate is green; it is not launched. 10/10 patterns at production standard, MCP server with 2 tools, static site with live demos. Open launch blockers and owner decisions are tracked in [docs/NORTH-STAR.md](docs/NORTH-STAR.md). For current test and eval counts run `npm run check`; the counts in the dated entries below are historical.

## Log since the 2026-06-12 snapshot

Entries below this section were written on or before 2026-06-12 and are kept as the record of what shipped then.

- **2026-07-01** — Repo-wide docs: `ARCHITECTURE.md`, `AGENTS.md`, ADRs 0001 to 0004. Getting-started page rebuilt, with site tests.
- **2026-07-06** — Review follow-ups: search and scaffold changes in the MCP server (amendments in `mcp-server/DESIGN.md`, four eval cases added), `interruption-cancel` contract revision, live demos on every pattern page, and the adoption section for readers who do not use Claude Code.
- **2026-07-12** — `source-attribution` reworked as a kit pattern with per-export anatomy (ADR-0005, schema and validator changes). Plain-language overviews on the index and pattern pages. `vercel.json` added to fix a deploy 404.
- **2026-11-11** — Re-entry after four months. Gate verified green; site builds. Added `docs/NORTH-STAR.md` (intent, blockers, open decisions) and `docs/CLAUDE-PLAYBOOK.md`; project skills `/catch-up`, `/drift-check`, `/new-pattern`, `/ship`; the `contract-auditor` subagent; a contract-validation hook script; `.mcp.json` so sessions in this repo can call the catalog's own MCP server; and `.github/workflows/check.yml`, the first actual CI for the gate. `CLAUDE.md` now imports `AGENTS.md` (it was not being loaded) and states 10 patterns. Hard-coded test counts removed from standing docs. Found: the published site URL returns `DEPLOYMENT_NOT_FOUND`, and `LICENSE.md` ("All Rights Reserved") conflicts with the clone-and-copy adoption path on the site.
- **2026-11-11 (later)** — Landscape research and use cases. `docs/research/landscape.md` surveys the neighbors (pattern guidance, component kits, context servers, agent-rendered UI protocols, spec tooling) and where this product wins and trails. `docs/journeys/` holds the use cases as journey files an agent can run: a schema, `RUNNER.md` (the portable protocol), the `/run-journey` skill, and `scripts/validate-journeys.mjs`, now part of `npm run validate` (journeys cite real pattern and constraint ids, so a rename fails the gate). Seven journeys were run against the real product; the report is `docs/journeys/runs/2026-11-11-baseline.md`. Found: the scaffold's verify command fails every test in a project whose `tsconfig` sets `jsx` to `preserve`; search cautions miss paraphrases and fire on substrings; the `controls-accessible` test for `approval-gate` proves less than its name says; scaffold cannot serve a private catalog although search can. Shown to work: a browser probe that judges a running UI against a contract with no source access. No product code was changed.
- **2026-11-12** — Brand voice guide: [`docs/research/brand-voice.md`](docs/research/brand-voice.md). Voice attributes with real quotes, vocabulary, positioning, the claims the evidence supports today and the ones to hold until the deferred items below are resolved, ten proposed copy fixes, and open questions. Written from a claim-by-claim check of the outward-facing copy against a run of the gate and the MCP server; that check found stale counts and versions in `mcp-server/README.md`, `mcp-server/DEMO.md` and the Getting started page. Proposals only: no site, README or product copy was changed.
- **2026-11-12 (later)** — Closed NORTH-STAR gap 7. `scaffold_pattern` now prepends per-file JSX pragmas to generated React files, so the returned verify command passes whatever the receiver's `tsconfig` says about JSX (reproduced before and after over stdio in fresh projects: `react-jsx`, `preserve`, no tsconfig). Decision and alternatives: `mcp-server/DESIGN.md` amendment 15. Found while writing the regression test: a nested `node --test` inherits `NODE_TEST_CONTEXT` and exits 0 even when every test fails, so the existing "generated tests pass for the tokenBatching variant" test could never fail. Both executed-suite tests now strip it (amendment 16); the tokenBatching suite does pass when really run. Not changed: reference files copied by hand from `patterns/<id>/react` still need `"jsx": "react-jsx"`, and the adoption section's wording about that is still wrong.
- **2026-11-12 (later still)** — Caution reliability (NORTH-STAR gap 8). Measured 100 queries over stdio, then fixed in two steps: exclusion wording extended in nine contracts' `dontUseWhen` entries (patch bumps; streaming-response also gained the alias "typewriter effect"), then a new firing rule in `mcp-server/src/search.ts`: at least two non-naming words pointing at one exclusion, weighted by rarity, matched at word starts. Before and after numbers, the holdout result, and the alternatives are in `mcp-server/DESIGN.md` amendment 17. Short version: stray and wrong cautions are nearly gone and the measured misses are fixed, but on fresh paraphrases the caution fires less often than before, because it no longer fires on a single coincidental word. Reaching unseen paraphrases needs the deferred embeddings provider. 56 regression cases added to `mcp-server/evals/cases.ts`. The `know-when-not-to` journey's four tool-call checks now pass; the journey has not been re-run end to end. Version literals that follow the bumps were updated in the Getting started page, the styleguide sample and `mcp-server/DEMO.md`.
- **2026-11-12 (bad input)** — Sent 53 kinds of bad input to both MCP tools over stdio and asked of each response whether an agent could recover from it alone. Sixteen could not: unrelated ids offered as `did_you_mean` or `nearest.suggestions`, empty candidate lists with an instruction to pick from them, empty search results that did not say whether the query, a filter, or the catalog was the reason, and unknown arguments dropped silently. Fixed in-band, with a test per fix; decisions and alternatives are in `mcp-server/DESIGN.md` amendment 18. Input-shape errors raised by the SDK (missing or wrongly typed arguments) keep the SDK's own text format; they were already recoverable.
- **2026-12-16** — Drift check (`/drift-check fix`). Gate green. Closed NORTH-STAR gap 2: `LICENSE.md` has been MIT since 2026-11-30. Removed two stale MCP counts from standing text in this file. Reported, not changed: the open license decision in NORTH-STAR, two journeys that still list the license gap, and dated research docs that still describe "All Rights Reserved".
- **2026-12-18** — Proposed `mcp-server/DESIGN.md` amendment 19 (not implemented; awaiting owner review). When the top search result is weak and cautioned, the low-confidence advisory would say so, instead of contradicting the caution. This came from finding 1 of the `know-when-not-to` re-run. Measuring first overturned the report's suggested fix of dropping the advisory, because off-catalog queries also produce cautioned weak top results.
- **2026-12-21** — Implemented amendment 19 after owner approval. When the top search result is weak and cautioned, the low-confidence advisory now says that either the pattern excludes the case or the need is outside the catalog, and that the result should not be adopted as it stands. It no longer contradicts the caution. Other advisories are unchanged. The `advisory` eval kind takes an optional `mentions`, two eval cases and three unit tests were added, and `off-topic-graze` pins the generic wording.
- **2026-12-21 (later)** — Proposed `mcp-server/DESIGN.md` amendment 20 (not implemented; awaiting owner review). A search rationale would say "see caution" only when the result carries one; weak matches on exclusion text or implementation advice would say so instead. This came from finding 2 of the `know-when-not-to` re-run. The pointer was false on 47 of 52 results that showed it.
- **2026-12-21 (later still)** — Implemented amendment 20 after owner approval. A search result's rationale says "see caution" only when the result carries a caution. Weak matches on exclusion text or implementation advice now say which, and nothing but rationale text changed (checked by comparing old and new code over 91 queries). An invariant test runs every eval query, plus one test per branch.
- **2026-12-25** — The MCP server is publishable to npm as `agent-ux-contracts-mcp`. The package carries its own copy of the catalog, and the server looks for its root in `AGENT_UX_CONTRACTS_ROOT`, then the bundled `catalog/`, then the repo (`mcp-server/DESIGN.md` amendment 21). The server moved to zod 4. Not yet published: the registry returns 404 for the name. The subscribe form now points at the monthly email list. Amendments 19 and 20 merged the same day, with a DESIGN.md conflict against amendment 21 resolved by keeping all three in order.
- **2026-12-26** — Drift check (`/drift-check fix`). Gate green. Corrected: a stale scorecard count in DESIGN.md, the gate description in this file, a path in AGENTS.md, `know-when-not-to` filed under the wrong heading in the journeys README, and NORTH-STAR gaps 1, 3 and 4 (site live, package publishable but unpublished, subscribe list claimed). Reported, not changed: the license and distribution decisions in NORTH-STAR, which read as open but were made, and two journeys that still cite the license gap.
- **2026-12-28** — `interruption-cancel` 0.2.0 (owner approved): takeover. When the agent drives a surface the user can also operate, the user's own pointer-down, key-down, wheel or touch on it yields control at once, and only an explicit Hand back resumes. New `yielded` state, three optional anatomy parts (control indicator, Take control and Hand back as one button) and ten constraints: eight MUST or MUST NOT (`input-preempts`, `no-actions-while-yielded`, `explicit-handback`, `agent-input-ignored`, `in-flight-disclosed`, `control-indicator-updates`, `yield-announced`, `take-control-reachable`) and two SHOULD (`pointer-move-threshold`, `resume-rereads-surface`). `escape-cancels` is now scoped off the shared surface. Both implementations, tests, COMPLIANCE traces, doc prose, the site demo, MCP compliance notes and two eval queries updated. Research behind it: OpenAI Skydive, Meta Muse, Gemini, ChatGPT agent, Antigravity and Claude computer use docs, read Dec 25, 2026. Open owner questions: the movement threshold, whether taking control should be neither approve nor deny on an open approval-gate, and rollback of partial typing.

## What's Done

### Infrastructure

- **[schema/pattern-contract.schema.json](schema/pattern-contract.schema.json)** — JSON Schema 2020-12 with ajv strict validation. Enforces RFC-2119 keyword/level polarity per constraint, requires ≥1 accessibility MUST, ≥1 MUST-level rule, exactly one initial state, stable contracts must ship both React and vanilla.
- **[scripts/validate-contracts.mjs](scripts/validate-contracts.mjs)** — CI gate. Validates every `patterns/*/pattern.contract.json` against schema, plus cross-file integrity (id↔dirname match, unique ids, state/alternative referential integrity, implementation directories with COMPLIANCE.md).
- **[patterns/TEMPLATE.md](patterns/TEMPLATE.md)** — Mechanical authoring procedure. 6 steps: scaffold, write contract (with testability rules), implement React + vanilla, write tests, fill COMPLIANCE mappings, write docs. Checklist-based; every step has a clear gate.
- **Test infrastructure:** node:test + tsx loader + global-jsdom setup ([scripts/setup-dom.mjs](scripts/setup-dom.mjs)) + @testing-library/react + axe-core. Wired into `npm test` to glob `patterns/**/*.test.{tsx,mjs}`.
- **[npm run new-pattern](scripts/new-pattern.mjs)** — Scaffolds a pattern with skeleton contract, stubs, and COMPLIANCE templates. Skeleton intentionally fails validation until completed (validator-as-checklist).
- **[npm run check](package.json)** — Gate before merge. The stages are listed in [AGENTS.md](AGENTS.md); run it for current counts.

### Patterns at Production Standard (TEMPLATE.md)

**[streaming-response](patterns/streaming-response/)** (v0.2.1; hardened in the v0.2.0 review, retrieval aliases added in 0.2.1)
- Contract: progressive text rendering, interruptible, partial output preserved, immediate stop acknowledgment, never steals focus.
- Tests: 26 React + vanilla. Covers edge cases (zero-token response, rapid re-invocation, unmount mid-stream, focus recovery when the stop button is removed out from under it, state-latching regression from the principal review).
- Implementations: React uses ref-based edge detection + latch updater to prevent a user stop from being silently overwritten while the host still reports streaming. Vanilla uses build-once DOM.
- Key hardening change (v0.2.0): added `focus-not-lost` MUST after discovering the original contract was unimplementable at a focus-on-stop edge.
- COMPLIANCE: constraint↔test mapping table + deviations.

**[interruption-cancel](patterns/interruption-cancel/)** (v0.1.0)
- Contract: cancel side-effectful agent work with synchronous acknowledgment, no confirmation dialog, progress during pending cancel doesn't re-enter running, honest summary of completed and stopped work, completion-race disclosure, focus recovery.
- Tests: 18 React + vanilla. Covers no-silent-continuation, restart clearing the race flag, destroy/unmount, axe in all states.
- Implementations: Synchronous state flip to `cancel-requested` on click; edge-detection re-entry; `cancelWasRequested` flag for race disclosure.

**[refusal-messaging](patterns/refusal-messaging/)** (v0.1.0)
- Contract: refusals as responses not errors. Reason required, ≥1 alternative enforced (throw on empty), no verbatim retry, partial refusals deliver the fulfilled half, status semantics.
- Tests: 16 React + vanilla. Covers constructor validation, partial refusals, policy disclosure, axe in both kinds.
- Implementations: Non-empty tuple type for React; constructor throw for vanilla. No built-in retry control exists.
- COMPLIANCE note: `no-moralizing` (SHOULD_NOT) is unautomated — it's a copy review task, not a code assertion. User approved this exception.

### Retrofitted Patterns (2026-06-11 quality pass)

The remaining 7 patterns now have full React + vanilla test suites and
COMPLIANCE.md files with real constraint→test mapping tables (the
"Verification hooks" placeholders are gone):

| Pattern | Category | Tests (React + vanilla) |
| --- | --- | --- |
| [prompt-composer](patterns/prompt-composer/) | input | 25 — IME safety, no native maxLength, aria-disabled submit with reason |
| [confidence-indicator](patterns/confidence-indicator/) | output | 22 — per-level labels, disclosure toggle, expansion survives `update()` |
| [source-attribution](patterns/source-attribution/) | transparency | 21 — kit-style: anchor format, dedup, throws on unknown id |
| [thinking-visibility](patterns/thinking-visibility/) | transparency | 21 — phase announcements, user-toggle precedence, collapse-after-answer |
| [approval-gate](patterns/approval-gate/) | control | 28 — consent paths, DOM order, Escape-rejects, failed-approval announcement |
| [error-recovery](patterns/error-recovery/) | feedback | 22 — input preserved, FAILURE_COPY per kind, single-flight retry |
| [generation-control](patterns/generation-control/) | control | 21 — append-only history, single-flight, failure leaves variant intact |

## Test Coverage

- **369 tests passing:** 18 schema mutation tests + 351 pattern tests (React + vanilla): approval-gate 51, confidence-indicator 32, error-recovery 29, generation-control 33, interruption-cancel 34, prompt-composer 44, refusal-messaging 28, source-attribution 34, streaming-response 36, thinking-visibility 30.
- **axe-core runs in both frameworks** in every implemented contract state (vanilla had none before 2026-11-11).
- **10 patterns with valid contracts:** schema enforces structure; validate-contracts enforces file-level integrity.
- **0 test failures. 0 typecheck errors.**

### MCP Server (shipped 2026-06-11)

[mcp-server/](mcp-server/) — TypeScript, `@modelcontextprotocol/sdk`, stdio transport. Design doc with decision/alternative/why per choice: [mcp-server/DESIGN.md](mcp-server/DESIGN.md) (including post-approval amendments). Setup + example conversations: [mcp-server/README.md](mcp-server/README.md).

- **`search_patterns(query, category?, framework?)`** — two-pass lexical search (exact-substring keyword, fuzzy fallback at strict threshold) over weighted contract fields via fuse.js, behind a `SearchProvider` seam for future embeddings. Every result carries a deterministic relevance rationale, MUST summaries, `version` + `contract_hash` (sha256 of canonicalized contract). Queries matching a pattern's dontUseWhen return the pattern with a `caution` instead of hiding it. Empty results return the category map + suggestions, never a void.
- **`scaffold_pattern(pattern_id, framework, options?)`** — deterministic template transforms over the reference implementations (byte-identical output, snapshot-tested). Returns files + full constraints array + `compliance_notes` anchoring every MUST/MUST_NOT to a code symbol. Options are per-pattern Zod schemas; unknown keys rejected with the option schema. Options that would strip MUST code were cut (DESIGN.md amendment).
- **Failures** are in-band structured errors: `{ code, message, next_action, …context }` — `PATTERN_NOT_FOUND` (+did_you_mean), `FRAMEWORK_UNSUPPORTED` (+supported), `OPTIONS_INVALID` (+option_schema), `CONTRACT_INVALID`.
- **Tests** (`mcp-server/`, wired into root `npm run check`): loader rejects invalid contracts; ranking sanity; scaffold determinism; **generated React typechecked in a temp project, generated vanilla parse-checked, generated tests executed for the tokenBatching variant**; compliance-note coverage for every MUST × pattern × framework; e2e over real stdio.
- **Search evals** (`mcp-server/evals/`, `npm run eval`, in the check gate): 19 realistic agent queries — product phrasings, vague phrasings, misspellings, a dontUseWhen caution case, an off-topic fallback case. **19/19 at ship.** The baseline run (12/19) exposed that fuse scores every exact match 0.0, collapsing field weights; pass-1 ranking was rewritten as token-coverage × field-weight × 1/df, generic tokens are IDF-gated, and five contracts gained retrieval aliases (patch bumps: streaming-response 0.2.1; confidence-indicator, approval-gate, error-recovery, refusal-messaging 0.1.1). Every decision is an amendment in [mcp-server/DESIGN.md](mcp-server/DESIGN.md).
- **[mcp-server/DEMO.md](mcp-server/DEMO.md)** — 90-second screen-recording script (the launch asset): `claude mcp add` → search → scaffold → compliance_notes → Cmd+F to the anchor → tests pass on camera. The "tests pass in a consumer project" claim is verified (12/12 with the documented demo-project setup).

### Deferred to v1.1 (deliberate, not forgotten)

- **Embeddings search provider** — slots in behind the existing `SearchProvider` interface without touching tool schemas; revisit when the catalog or query miss-rate outgrows lexical.
- **`check_consistency` tool** — verify an existing implementation against its contract (anchors + tests) instead of scaffolding fresh; deferred to hold the 2-tool v1 scope cap.
- **HTTP transport** — stdio covers Claude Code; HTTP belongs with the web client story (site phase).
- **Light stemming** — "failed" doesn't substring-match "failure"; v1 closes these gaps with contract aliases (which double as documentation), a stemmer only if alias growth becomes noise.
- **Eval corpus from real traffic** — the cases are authored; once the server sees real agent queries, harvest misses into `evals/cases.ts`.

### Site — pages (shipped 2026-06-12, foundation approved)

All pages are generated at build time from the same `pattern.contract.json` + `doc.mdx` the MCP server reads — no API, no database. Layout: editorial, left-aligned, ruled sections.

- **Home ([site/app/page.tsx](site/app/page.tsx))** — a manual's title page, not a hero: the thesis set large in the text face, one plain paragraph, then the full pattern index as a typographic table (mono ID links, name, category with an extended-palette square mark, constraint count + MUST count, framework marks). A quiet ruled subscribe block sits above the footer (email affordance; list provider can swap in without touching the setting).
- **Pattern pages ([site/app/patterns/\[id\]/page.tsx](site/app/patterns/[id]/page.tsx))** — two-column on desktop: prose left, sticky mono metadata rail right (version, contract hash — same sha256 the MCP tools emit, category, status, frameworks, related, source link). Constraints set as numbered clauses (decimal-leading-zero counters, ConstraintBadge stamps, statement/rationale/verification in descending voices). **Human/Agent toggle**: Human = doc.mdx + structured contract sections; Agent = the raw contract JSON, server-side highlighted with ink steps only — accent marks nothing but RFC-2119 level keywords (added to the accent usage contract in tokens.css). Both panes server-rendered; the toggle only swaps visibility.
- **Getting started ([site/app/getting-started/page.tsx](site/app/getting-started/page.tsx))** — build + `claude mcp add` + `.mcp.json` in copyable mono blocks (CopyButton falls back to execCommand when the Clipboard API is unfocused), the 90-second demo as a ruled timeline matching DEMO.md's beats.
- **About** — thesis, conventions, TEMPLATE.md link, colophon.
- **Navigation/footer ([site/components/PageShell.tsx](site/components/PageShell.tsx))** — slim persistent masthead (mono wordmark, Patterns / Getting started / About / Subscribe, accent on the current page); footer is a full ruled section: catalog/source/contact link columns + colophon naming the typefaces.
- **Quality gates, measured not asserted:** CLS 0 on load (buffered layout-shift observer, fonts loaded); every token pair ≥4.5:1 in both modes (canvas-normalized measurement; light accent deepened `#0daa70→#08784d` 2.69→4.95:1, quiet ink step re-tuned 48%→58% mix for 4.59/4.96:1); keyboard: native links/buttons only, zero positive tabindex, ink focus outline; **index page budget: 0 JS, 7.7 KB gz CSS, 1.8 KB gz HTML** — a post-export step ([site/scripts/static-index.mjs](site/scripts/static-index.mjs)) strips the Next runtime from the script-free homepage (interactive pages keep it; first-load JS there is ~103 kB).
- **Extended palette** integrated into tokens.css as `light-dark()` pairs (deep set on light paper, bright set on dark) and exposed as Tailwind utilities; used for category marks. A palette block that clobbered `--line` (hairline color) with a `2.5ch` length was folded into `:root` during integration.

### Site — human layer (shipped 2026-06-12)

The parts that make it feel made by a person. Tone: warm, direct, zero marketing voice. All outward-facing facts live in [site/lib/site.ts](site/lib/site.ts).

- **Subscribe ([site/components/SubscribeBlock.tsx](site/components/SubscribeBlock.tsx))** — plain form POST to Buttondown's embed endpoint (works with zero JS; the homepage stays script-free). Mono email input with a visible label, filled accent button "Get new patterns", microcopy: *"One email when a new pattern ships. No streak emojis."* Placed: home above the footer, end of every pattern page, and [/subscribe](site/app/subscribe/page.tsx) as its own quiet page (which also points at RSS). **⚠ Launch blocker: the `agent-ux-contracts` Buttondown username must be claimed (or swapped in lib/site.ts) before the form goes live.**
- **Contact** — three honest channels as a ruled table on /about ([site/components/ContactTable.tsx](site/components/ContactTable.tsx)) and as questions in the footer: *Found a problem?* → pre-filled GitHub issue (where/what/expected template in the URL); *Want help implementing this at your org?* → mailto with the subject already filled (the consulting door, understated); *Just want to say something?* → plain email.
- **RSS ([site/app/feed.xml/route.ts](site/app/feed.xml/route.ts))** — static route handler generated from the contracts at build: title, link, summary + constraint counts per item, `guid = id@version` so contract revisions surface as new items. Item dates come from git history when available and are omitted rather than fabricated (note: dates appear once the patterns are committed — the repo currently has only the initial commit). Autodiscovery `<link>` in the layout; RSS linked in footer, /about colophon, and /subscribe.
- **404 ([site/app/not-found.tsx](site/app/not-found.tsx))** — in voice: "This pattern doesn't exist. Yet?" with three reads on why you're here (typo → check the index; broken link → pre-filled issue; missing pattern → make the argument) and the full index table as the recovery path. Exports as `404.html`.
- **Signature delight (user picked from three proposals): REV. stamps ([site/components/RevStamp.tsx](site/components/RevStamp.tsx))** — a mono version stamp angled 0.8–2°, the angle a deterministic hash of the pattern id, so the index reads like a hand-stamped ledger and each pattern page carries its stamp top-right. Pure CSS static transform: zero JS, nothing animates, nothing to motion-gate, `aria-label="revision x.y.z"`.
- **Audit:** form input labeled + `autocomplete="email"`, subscribe section is a labeled landmark, accent button is the measured 4.95/4.61:1 pair, stamps use the AA-passing quiet ink, zero animated elements added (the view-toggle fade remains the only animation, already reduced-motion-gated). Index page after additions: **0 JS, 8.0 KB gz CSS, 2.2 KB gz HTML**. DEMO.md unchanged — the site additions don't touch the MCP demo flow.

### Site — design foundation (shipped 2026-06-11, approved 2026-06-12)

[site/](site/) — Next.js 15 App Router, static export (`output: 'export'`), Tailwind v4 (CSS-first), TypeScript strict. Creative direction: field manual, not product page — rules/borders for separation, baseline grid, one accent, restraint. No gradients-as-decoration, no glassmorphism, no shadow cards, no pills, no emoji in UI.

- **[site/styles/tokens.css](site/styles/tokens.css)** — single-definition theming via `light-dark()` (no duplicated dark block; force a mode on any subtree with `data-theme`). Warm paper `#f7f2e8` / warm near-black ink `#211c15`; dark is true near-black `#141210` / warm off-white `#ece4d4`. One accent (editorial red-orange `#bf3b11` light / `#f95f2d` dark) with a written usage contract: MUST badges, active nav, link hover, subscribe affordance — nowhere else. Constraint levels: MUST=accent, SHOULD=ink-70, MAY=ink-45 (ink mixes via `color-mix`, no third palette). Type scale ratio 1.25, line heights snapped to the 4px baseline grid, 68ch measure.
- **Typography:** Stack Sans Notch (text voice, variable weight, geometric business sans) + Google Sans Code (content voice: pattern ids, contract excerpts, constraint rules), self-hosted via Fontsource. Alternative considered and rejected: IBM Plex Mono + JetBrains Mono — sturdier but more anonymous.
- **Primitives** ([site/components/](site/components/)): `PageShell` (64rem shell, 2px masthead rule, ruled footer colophon), `ConstraintBadge` (printed-stamp look: square corners, hairline frame, letterpress inset; MUST_NOT is the filled prohibition form), `PatternID` (mono small-caps feel — DOM text stays the literal lowercase id so copy is exact), `RuleDivider` (hairline/strong/double + labeled section variant), `Prose` (Newsreader at measure, square list markers, mono tables with ruled rows).
- **[/styleguide](site/app/styleguide/page.tsx)** — hidden review route (unlinked, noindex): palette swatches, the accent usage contract rendered as MUST/MUST_NOT rules, type scale specimens, a visible 4px-baseline overlay panel, every primitive, and forced light/dark panels side by side. **Review this route before any pages are built.**
- Root `npm run check` now includes the site typecheck. Build verified: static export, both modes verified in-browser (computed token values checked, not just screenshots).

## Brand voice research rerun (2026-11-19)

Reran the six-prompt brand voice series against `origin/main` at `780306d`. Output: `docs/research/brand-voice-2026-11-19.md`; the earlier `brand-voice.md` is unchanged. The gate was green (`npm run check` exit 0). All 15 attributed quotes in the 2026-11-12 guide are still verbatim. None of its ten copy fixes has been applied. New items: the About page now carries "369 tests run on every change", and `mcp-server/DEMO.md` and `ARCHITECTURE.md` still say "drift fails your build". Proposals only; no site or README copy changed.

## Proof audit (2026-11-11)

A spot check found `approval-gate`'s `controls-accessible` test asserted only the container. All ten patterns were then audited, MUST by MUST, in both frameworks: would the named test fail if the behavior were removed?

**Found:** 36 weak or missing MUST proofs (most of them in both frameworks), no axe-core run in any vanilla test file, React axe covering a subset of states, and three implementation bugs.

**Fixed — tests.** Every weak or missing proof now has a named test (`"<constraint-id>: <behavior>"`) that fails when the behavior is removed; 19 single-behavior mutants across the ten patterns were all caught by the test named for the constraint. axe-core now runs in both frameworks in every implemented contract state. Catalog tests went from 250 to 369. Each `COMPLIANCE.md` names the tests that exist, and gained a "Limits of the proof" section that says what jsdom cannot show.

**Fixed — implementation bugs.**
- `streaming-response` (React): the stop control rendered only when the optional `onStop` prop was passed. It now renders whenever the stream is active (`interruptible`).
- `approval-gate` (vanilla): the payload was re-read from mutable `options` at approve time, so preview and execution could diverge. It is now captured at mount (`accurate-preview`).
- `interruption-cancel` (vanilla): `start()` during `cancel-requested` re-entered `running`. It is now ignored in that phase (`no-silent-continuation`).
- `approval-gate` (React): a `summary` change after a decision re-announced "Approval required". The arrival announcement is now written only while `proposed`.
- `interruption-cancel` (both, owner decision): a raced completion now announces the race disclosure in the live region, not only visually.
- `prompt-composer` doc examples cleared the draft unconditionally after a send, wiping text typed while busy. They now clear only if the draft is unchanged.

**Recorded as deviations (owner decision — not changed).**
- `approval-gate` (vanilla): `approve()` is a public method, so a host can bypass the approve control.
- `refusal-messaging` (React): an empty `reason` is not rejected at runtime (vanilla throws).

**Deferred — contract questions.** No contract was changed. These rules are only partly testable as written; resolving them is a contract decision with a version bump:
- `no-false-confidence` (confidence-indicator): calibration belongs to the data producer; only faithful display is tested.
- `source-verifiable` (source-attribution): "publicly accessible" cannot be checked by a component; only unmasked linking is tested. `url` is required by type only.
- `draft-preserved` (prompt-composer): `onSubmit` returns nothing, so accepted vs rejected is unknowable; only "the component never clears the draft" is tested.
- `interruptible` (streaming-response): bundles two rules (control present; stop latches) under one id.
- `consolidated-numbering` (source-attribution, React): the kit has no index helper, so numbering is the host's job.
- `controls-accessible` (approval-gate): whether "name the action" applies to reject is ambiguous; the implementation follows the verification example.
- `interruption-cancel` anatomy names the summary as the focus target; the constraint and both implementations use the work region.

**Deferred — needs a browser.** Keyboard activation, "visible", and "inserts a newline" are proven by proxy in jsdom. `no-layout-shift` and `grow-with-content` (SHOULD) are untested; the "e2e pass" earlier docs referred to does not exist. Safari's IME confirm-Enter (keyCode 229) is unverified for `ime-safe`.

**Deferred — smaller items seen in passing.** `doc.mdx` in approval-gate, prompt-composer and streaming-response states a few requirements that are guidance, not constraints. `confidence-indicator` vanilla rebuilds its DOM on `update()` (drops focus). `streaming-response` React treats an `error` that arrives after the falling edge as success; vanilla `reset()` mid-stream drops focus. React stops Escape propagation where vanilla does not (streaming-response, interruption-cancel). Vanilla scaffolds now list `axe-core` as a test dependency (DESIGN.md amendment 14).

## What's Next

### Phase 4: Launch

The live list is the gaps table in [docs/NORTH-STAR.md](docs/NORTH-STAR.md). As of 2026-11-11:

1. ~~**Get the site live.**~~ Done 2026-12-17: production at `https://ai-ux-patterns-tan.vercel.app` (Vercel project `ai-ux-patterns`, deploys from `main`); `SITE_URL` updated. An owned domain is still an open decision.
2. **License: MIT** (decided 2026-11-26; LICENSE.md and package.json fields updated).
3. ~~**Claim the Buttondown username.**~~ Done 2026-12-25: the subscribe form posts to the `fauver` list (`BUTTONDOWN_USERNAME` in [site/lib/site.ts](site/lib/site.ts)).
4. **Publish the MCP server to npm.** The package is publishable since 2026-12-25 (`agent-ux-contracts-mcp`, amendment 21 in [mcp-server/DESIGN.md](mcp-server/DESIGN.md)) but not yet on the registry, and the READMEs already show the `npx` install line.
5. **Record the 90-second demo** — script is final in [mcp-server/DEMO.md](mcp-server/DEMO.md).
6. **Index filters/search** — only if the catalog grows past comfortable scanning.

## Known Constraints

- **Hard scope (do not expand):** 10 patterns (user expanded from 8), MCP 2 tools, no CLI, no database, no auth, no SaaS.
- **TypeScript everywhere.** Zod for schema parsing if needed; ajv for validation (already in use).
- **Every implementation must satisfy its own contract's MUST rules.** COMPLIANCE.md is the audit trail.
- **Accessibility is a contract field, not an afterthought.** Every pattern has WCAG criteria and tests run axe-core.
- **Prose tone:** direct, practitioner-to-practitioner, no marketing fluff.

## Files Worth Reading

- **[ARCHITECTURE.md](ARCHITECTURE.md)** — The system map: the four subsystems on the schema spine, build-time and runtime data flows, the contract-hash linchpin, cross-cutting invariants, testing/CI, deployment, extension seams.
- **[AGENTS.md](AGENTS.md)** — How to work in this repo: the check gate, contract drift rules, implementation/MCP/site conventions, and the gotchas that have bitten us.
- **[docs/adr/](docs/adr/)** — Architecture decision records (contract-as-truth, two-pass search, static site, deterministic scaffolding).
- **[CLAUDE.md](CLAUDE.md)** — Project thesis and scope limits (brief, 1 page).
- **[patterns/TEMPLATE.md](patterns/TEMPLATE.md)** — Step-by-step authoring procedure (6 steps, checklist gates, 5 pages).
- **[patterns/streaming-response/](patterns/streaming-response/)** — Gold standard. Read the contract, the React/vanilla impls, the COMPLIANCE docs, the tests. Then use as a template for retrofitting the 7 patterns.
- **[package.json](package.json)** — Scripts (`npm test`, `npm run validate`, `npm run check`, `npm run new-pattern`).

## Commands

```bash
npm test                    # Catalog tests (node:test glob patterns/**/*.test.{tsx,mjs})
npm run validate           # Validate 10 contracts against schema + cross-file checks
npm run typecheck          # tsc -p tsconfig.json (strict)
npm run check              # test + validate + typecheck + mcp-server check (all-or-nothing gate)
npm run new-pattern -- <id> [Display Name]  # Scaffold a pattern skeleton
npm --prefix mcp-server test   # MCP server tests (incl. generated-code compile gate)
npm --prefix site run build && npm --prefix site run e2e   # live demo browser suite (Playwright)
```
