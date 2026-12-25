# MCP Server — Design

Two tools, stdio transport, TypeScript, `@modelcontextprotocol/sdk`. The
server is a read-only view over `/patterns/` — it owns no pattern data.
(Note: the catalog is 10 patterns, not 8 — v1 scope was explicitly expanded.)

## 1. Tool contracts

Both tools declare an MCP `outputSchema` and return `structuredContent`
(machine-consumable JSON), plus a text block mirroring it for clients that
don't render structured output. **Alternative considered:** prose/markdown
responses. Rejected — the consumer is an agent that must branch on fields,
not parse paragraphs.

### `search_patterns`

```ts
input: {
  query: string;                       // free text
  category?: 'input'|'output'|'control'|'feedback'|'transparency';
  framework?: 'react'|'vanilla';       // hard filter on contract.implementations
}
output: {
  results: Array<{
    id: string;
    name: string;
    intent: string;                    // contract.summary verbatim
    category: string;
    version: string;                   // contract.version
    contract_hash: string;             // see §5
    score: number;                     // 0–1, normalized
    rationale: string;                 // one sentence: WHY it matched (see §3)
    caution?: string;                  // set when the query matched dontUseWhen/guidance.dont
    constraints: {
      counts: { must: number; must_not: number; should: number; may: number };
      musts: Array<{ id: string; statement: string }>;  // MUST + MUST_NOT only
    };
  }>;                                  // ranked, max 5
  nearest?: { categories: Array<{ category: string; pattern_ids: string[] }>;
              suggestions: string[] }; // only when results is empty (§6)
}
```

### `scaffold_pattern`

```ts
input: {
  pattern_id: string;
  framework: 'react'|'vanilla';
  options?: Record<string, unknown>;   // validated against the pattern's option schema (§4)
}
output: {
  pattern_id: string;
  version: string;
  contract_hash: string;
  framework: string;
  options_applied: Record<string, unknown>;  // defaults filled in — echo what was generated
  files: Array<{ path: string; role: 'component'|'test'|'compliance'; content: string }>;
  constraints: Constraint[];           // the contract's constraints array, verbatim
  compliance_notes: Array<{
    constraint_id: string;
    level: string;
    satisfied_by: { file: string; anchor: string; note: string };
    // anchor = exported symbol / function / element class, never a line number
  }>;
}
```

`constraints` + `compliance_notes` exist so the receiving agent can
**verify** the scaffold against the contract (run the included tests, check
each anchor) rather than trust it.

## 2. Source of truth

**Decision:** read `patterns/*/pattern.contract.json` from disk at startup,
validate each against `schema/pattern-contract.schema.json` with ajv (same
strict config as `scripts/validate-contracts.mjs` — reuse, don't fork).
Invalid contracts are excluded from serving and logged to stderr with their
ajv errors. In dev (`MCP_DEV=1`), each tool call re-checks contract file
mtimes and lazily reloads changed ones.

**Alternative considered:** an fs watcher (chokidar / `fs.watch`).
Rejected — `fs.watch` is flaky cross-platform, chokidar is a dependency
serving only dev, and a watcher adds lifecycle state to an otherwise
stateless server. Mtime-check-per-call gives the same freshness with zero
deps and no teardown bugs. Prod mode caches at startup; restarts are cheap.

No pattern data is duplicated inside the server. Scaffold templates (§4)
reference the reference implementations; constraint data always comes from
the contract on disk.

## 3. Search strategy

**Decision:** lexical hybrid — exact-keyword boost over `id`, `name`,
`aliases`, `tags`, then fuse.js fuzzy scoring over weighted fields:

| Field | Weight | Maps to the brief's… |
| --- | --- | --- |
| `id`, `name`, `aliases` | 1.0 | — |
| `summary`, `problem`, `useWhen` | 0.8 | "intent" |
| `anatomy[].description` | 0.5 | "anatomy" |
| `tags` | 0.5 | — |
| `dontUseWhen`, `guidance.dont` | 0.3 | "antipatterns" |

A match landing primarily in `dontUseWhen`/`guidance.dont` still returns
the pattern but sets `caution` ("your query matches this pattern's
don't-use-when: …") — an agent searching "validate full output before
showing" should learn that streaming-response explicitly excludes that
case. `category` and `framework` are hard filters applied before scoring,
never score inputs.

`rationale` is generated deterministically from the top-scoring field:
template per field kind ("matched use-when: '<excerpt>'", "alias match:
'<alias>'"). No LLM in the loop.

**Alternative considered:** embeddings. Rejected for v1 — 10 patterns is
brute-forceable by eye; lexical is deterministic (same query → same
ranking, testable in CI), zero model deps, no API key. **The seam:** ranking
lives behind a `SearchProvider` interface (`rank(query, corpus) →
ScoredResult[]`). An `EmbeddingProvider` slots in later without touching
tool schemas or the corpus builder.

## 4. Scaffolding strategy

**Decision:** scaffolds are the reference implementations, copied and
transformed by a deterministic template step — never synthesized freehand.
Same input → byte-identical output (snapshot-tested). Parameterization is
limited to options that map to a documented constructor option, prop
default, or MAY-level constraint. Each pattern declares its options as a
Zod schema; unknown options are a validation error, not a silent ignore.

Common options (all patterns): `componentName?` (rename the export),
`includeTests` (default true), `includeCompliance` (default true).

Per-pattern structural options:

| Pattern | Options |
| --- | --- |
| streaming-response | `tokenBatching` (implements the MAY constraint via rAF batcher), `stopLabel` |
| prompt-composer | `maxLength?` (emits counter wiring), `label`, `hint` |
| confidence-indicator | `withDetail` (include the Why? disclosure) |
| source-attribution | `parts` (subset of kit: `anchors`/`list`/`uncited`; default all) |
| thinking-visibility | `label` (default "Working notes") |
| approval-gate | `withDetailDisclosure` (default true) |
| error-recovery | `withPartialOutput` (default true) |
| generation-control | `withRefine` (maps to the existing constructor option) |
| interruption-cancel | `workLabelDefault` |
| refusal-messaging | `withPolicyDetail` (default true) |

**Alternative considered:** LLM-side generation guided by the contract
(ship constraints, let the agent write code). Rejected as the *only* path —
it's what the constraints array already enables; the scaffold's value is a
known-compliant starting point whose tests pass on arrival.
`compliance_notes` anchors are maintained alongside the templates and
verified by a CI check that every anchor symbol exists in the template
output.

## 5. Versioning

Every response (both tools) carries `version` (contract semver) and
`contract_hash` — SHA-256 over the canonicalized contract JSON (sorted
keys, no whitespace). Teams pin the pair; a hash change with an unchanged
version is drift and should fail their check. **Alternative considered:**
version only. Rejected — semver is hand-maintained and will lag edits;
the hash is mechanical truth.

## 6. Failure modes

Errors return as structured tool results (`isError: true` with a JSON
body), not MCP protocol errors — agents recover better from in-band errors
they can read. Shape: `{ error: { code, message, ...context } }`.

| Condition | Behavior |
| --- | --- |
| Unknown `pattern_id` | `PATTERN_NOT_FOUND` + `did_you_mean`: top-3 fuzzy id matches |
| Framework not in contract's `implementations` | `FRAMEWORK_UNSUPPORTED` + `supported`: the contract's list |
| Malformed contract on disk | Excluded at load, ajv errors logged to stderr; direct requests for that id return `CONTRACT_INVALID` with a one-line ajv summary |
| Empty search results | Not an error: `results: []` + `nearest` — every category with its pattern ids, plus top near-miss suggestions. Never an empty void. |
| Invalid scaffold `options` | `OPTIONS_INVALID` + the Zod issue list and the pattern's option schema |

---

## Amendments (implementation findings)

Approved design, adjusted where implementation proved a decision wrong:

1. **Dropped options `withDetail` (confidence-indicator),
   `withDetailDisclosure` (approval-gate), `parts` (source-attribution).**
   Each would strip MUST-implementing code (`keyboard-expandable`,
   `accurate-preview`, `citation-clickable`/`source-verifiable`), producing
   a contract-violating scaffold. A scaffold option must never be able to
   emit non-compliant code. All three toggles already exist as runtime
   props in the reference implementations. Also dropped `workLabelDefault`
   (interruption-cancel): workLabel is data, not structure — a baked-in
   default invites unlabeled cancel controls.
2. **`tokenBatching` is vanilla-only.** The React reference takes `content`
   as a prop, so append frequency belongs to the host (as its COMPLIANCE
   already documents); requesting it for React is `OPTIONS_INVALID`.
3. **`framework` is a free string on input, not an enum.** An unknown value
   ("vue") produces the structured `FRAMEWORK_UNSUPPORTED` error with the
   supported list — actionable — instead of an opaque input-validation
   failure.
4. **Search runs two passes.** Pass 1: exact-substring keyword match over
   the weighted fields. Pass 2, only when pass 1 finds nothing: fuzzy
   (fuse.js) with a strict 0.2 threshold for typo recovery. A single
   lenient fuzzy pass let a junk token ride 3-character coincidences
   ("zebra" → gen*era*tion) into confident-looking scores.

### Eval-driven tuning (the `evals/` scorecard exposed these)

5. **Pass-1 scoring is computed directly, not taken from fuse.** With the
   include operator, fuse scores every exact match 0.0 — all field weights
   collapse and every match ties at perfect, so breadth of incidental
   matches outranked precision ("effect" grazing five interruption-cancel
   fields beat "typewriter" hitting streaming-response's alias). Pass 1
   now scores Σ(best-field-weight × 1/df) per matched token, normalized by
   the query's total achievable mass: covering more of the query in
   better fields wins. fuse remains the engine for the fuzzy pass, where
   its edit-distance scoring is genuinely the right tool.
6. **IDF gate and weighting.** Tokens matching more than 60% of the corpus
   are dropped ("user" matches 10/10 contracts, "one" 7/10 — zero signal);
   surviving tokens count 1/df, so rare terms decide rankings. Measured
   per catalog load — the thresholds scale as patterns are added.
7. **Stopwords extended with agent-query filler** (show, want/s, need/s,
   let, make, about): words agents put in every query regardless of which
   pattern they mean.
8. **Retrieval vocabulary added to five contracts** — product language the
   contracts never used: streaming-response +"AI loading state"/+`loading`
   (→0.2.1), confidence-indicator +"how sure is the model" (→0.1.1),
   approval-gate +"delete confirmation"/+`destructive` (→0.1.1),
   error-recovery +"retry failed request" (→0.1.1), refusal-messaging
   +"the model refused" (→0.1.1). `aliases`/`tags` are the schema's
   documented retrieval surface, so this is contract work, not a search
   hack — and per §5 (our own drift rule) every touched contract got a
   patch bump alongside its new hash.

### UX-review findings (agent-persona audit of the tool flow)

9. **Scaffolds ship their own verify loop.** The generated tests import
   `@testing-library/react` and need a DOM registered before the runner
   loads them — previously the receiver had to go find the repo's
   `scripts/setup-dom.mjs` to run them at all, which broke "verify, don't
   trust" at its proof moment. `scaffold_pattern` now emits `setup-dom.mjs`
   (role `support`, the same file the catalog's own suite uses) plus a
   `verify` object: the exact run command and the dependency list. The
   tokenBatching behavior test runs against the *shipped* setup file, not
   the repo's, so the out-of-box loop is what CI exercises.
10. **Hash pinning is taught in-band, not by convention.** `contract_hash`
    used to arrive as a bare field whose purpose lived only in the site's
    Getting Started prose. Both tools now carry a `pin_note` explaining the
    convention (record version + hash; a changed hash means re-verify), and
    the generated COMPLIANCE.md is stamped with the version and hash it was
    generated from — the natural place a later reader looks first.
11. **Scores are coverage, not coincidence.** Tokens that match nothing in
    the corpus now stay in the score's denominator at full mass. Before,
    they were silently dropped, so "kubernetes ingress timeout" scored 0.8
    on the one word that grazed error-recovery — higher than a correct
    on-topic query. Alongside: when the top score falls below
    `LOW_CONFIDENCE` (0.35), the response carries an `advisory` and the
    category map, because a weak graze presented as an answer is the
    dangerous failure — the empty state was already honest.
12. **Cautions earn their provenance.** A caution now fires only when a
    query token's *best* hit is the exclusion text and that text is a
    genuine `dontUseWhen` entry. Previously any token overlap qualified —
    "cancel" grazing "a cancel control could never be reached in time"
    drew a caution on a perfectly in-scope cancel query, and `guidance.dont`
    lines were quoted as don't-use-when (wrong provenance). False-positive
    cautions train agents to skip the field — approval fatigue, the exact
    failure mode approval-gate's own contract warns about. "actually",
    "really", "just" joined the filler stopwords (per §7's pattern) after
    "actually" grazed an exclusion. interruption-cancel gained paraphrase
    aliases ("bail out", "stop the agent", "halt agent work", tag `stop`)
    →0.1.1 per the §8 convention: search misses are vocabulary bugs.
    Regression cases: bail-out, cancel-in-flight, off-topic-graze,
    no-false-caution (scorecard now 23 cases).
13. **Content written for agents now reaches agents.** Every doc.mdx has an
    "Agent notes" section (most-violated constraints, written *to* the
    consuming agent) and a host-wiring snippet — both previously published
    only on the human docs site. `scaffold_pattern` now returns
    `agent_notes` and a framework-matched `usage` snippet (paths rewritten
    to the flat scaffold layout, componentName rename applied), sourced
    from the same doc.mdx the site renders. Search stays lean — the wiring
    matters at scaffold time, not while ranking candidates.

14. **Vanilla scaffolds now depend on `axe-core` (2026-11-11 proof audit).**
    The vanilla reference tests run axe in every implemented state, as the
    React ones always did, so `verify.dependencies` for vanilla is
    `axe-core`, `jsdom`, `global-jsdom`. *Alternative:* keep axe out of the
    vanilla suites to preserve the two-dependency footprint. *Why not:* the
    contracts' accessibility verification says "axe", and a scaffold whose
    shipped tests skip it proves less than the catalog claims. The same
    audit moved the `accurate-preview` vanilla anchor to
    `onApprove(this.previewedPayload)` (the payload is now captured at
    mount).

15. **React scaffolds pin their JSX runtime per file (2026-11-12, NORTH-STAR
    gap 7).** The verify command runs through tsx, which takes its JSX mode
    from the `tsconfig.json` in the receiver's working directory. With
    `"jsx": "preserve"` (what Next.js-style projects set), `"jsx": "react"`,
    or no tsconfig at all, JSX compiled to `React.createElement` and every
    scaffolded test failed with "React is not defined" — at the moment the
    receiver was told to verify. `scaffold_pattern` now prepends
    `/** @jsxRuntime automatic */` and `/** @jsxImportSource react */` to the
    generated component and test files. They are comments: no code changes,
    no compliance anchor moves, output stays byte-deterministic, and the
    verify command is unchanged. Measured over stdio in fresh projects:
    react-jsx, preserve, no tsconfig, classic `react`, and
    `jsxImportSource: "preact"` all pass; before, only react-jsx did.
    *Alternatives:* (a) emit a `tsconfig.json` with the files — overwrites or
    collides with the receiver's own; (b) point tsx at a shipped config with
    `TSX_TSCONFIG_PATH` in the verify command — the `VAR=value cmd` form is
    not portable to Windows shells, and the command stops being
    copy-pasteable; (c) state the requirement in `verify` — keeps the failure
    and moves the work to the receiver; (d) `import React` in every file —
    edits code rather than comments and trips `noUnusedLocals` under the
    automatic runtime. *Why this:* it is the only option that makes the
    result independent of the receiver's config without touching their
    project or the command. *Not covered:* the reference files under
    `patterns/<id>/react` are unchanged, so a hand-vendored copy (the site's
    adoption section) still needs `"jsx": "react-jsx"`.
16. **Executed-suite tests strip `NODE_TEST_CONTEXT` (2026-11-12).** Writing
    the regression test for 15 showed that a nested `node --test` started
    from inside node:test inherits `NODE_TEST_CONTEXT`, reports to a parent
    that is not listening, and exits 0 even when every test fails. The
    existing "generated tests pass for the tokenBatching variant" test had
    therefore never been able to fail. Both executed-suite tests now run the
    child with that variable removed; the tokenBatching suite passes when
    actually run, and the new test fails when the pragmas are removed.
    *Alternative:* parse the child's output for `# fail 0`. *Why not:* the
    exit code is the contract a receiver's CI relies on, so the test should
    rely on it too.

17. **Cautions need evidence for one exclusion, and exclusion vocabulary
    lives in the exclusion text (2026-11-12, NORTH-STAR gap 8).** Supersedes
    the firing rule in amendment 12. *Measured first:* 100 queries over
    stdio, five describing an excluded case and five in scope for each
    pattern. The old rule (any one query token whose best substring hit was
    a `dontUseWhen` entry) drew the right caution on 31 of 50 excluded-case
    queries, quoted the wrong exclusion on 2, missed 17, and put a caution on
    a pattern the query was not about in 46 of the 100.
    *Vocabulary first.* The misses were wording gaps, but `aliases` and
    `tags` cannot hold exclusion wording: they name the pattern, so a word
    placed there raises the pattern's rank and stops counting as a warning.
    The paraphrase vocabulary went into the `dontUseWhen` entries themselves
    as clarifying clauses (nine contracts, patch bumps). That alone cut
    misses to 2 and raised stray cautions to 67 of 100 — more words, same
    one-word trigger.
    *Then the rule.* A caution now needs, for a single exclusion entry, at
    least two query words that appear in that entry and do not name the
    pattern, with combined rarity (Σ 1/df) of at least `CAUTION_EVIDENCE`.
    Function words are ignored. The entry with the most evidence is quoted.
    Matching is at word starts, not anywhere in a word ("ask" ≠ "task",
    "reversible" ≠ "irreversible"); for caution evidence the word may run at
    most three letters past the token ("sign" ≠ "significant"). Ranking uses
    the same word-start rule without the length bound, which also fixes
    `ask permission before a read-only operation` ranking interruption-cancel
    first. streaming-response gained the alias "typewriter effect" when the
    stricter matching changed one ranking case.
    *Result on the same 100:* 49 right, 0 wrong exclusion, 1 miss, 0 false
    alarms, 2 queries with a caution on another pattern (one of them
    defensible: a failed-request query cautions refusal-messaging with "the
    failure is technical, not policy").
    *Holdout, written after tuning and not tuned against:* 60 fresh queries.
    Before: 7 of 30 right, 3 wrong exclusion, 20 missed, 2 false alarms, a
    stray caution on 26 of 60. After: 3 of 30 right, 27 missed, no false
    alarm, a stray caution on 1 of 60. So the change buys precision, not
    recall: a caution that fires can now be believed, and a paraphrase that
    shares no words with the contract still draws nothing.
    *Alternatives:* (a) a schema field for exclusion aliases — new contract
    surface for what clearer exclusion prose already does; (b) keep the
    one-word trigger and extend stopwords — the false cautions come from
    ordinary content words, not filler; (c) a stemmer — still deferred, and
    it would not reach paraphrase; (d) embeddings — the real fix for recall,
    deferred to v1.1 behind `SearchProvider`. *Why this:* false cautions
    train agents to skip the field (amendment 12), so precision comes first;
    recall then grows by harvesting real misses into contract wording, which
    doubles as documentation. The fuzzy (typo) pass keeps its own rule.
    Gate: 56 cases added to `evals/cases.ts` with two new expectation kinds,
    `caution_only` and `no_cautions`.

18. **Bad input gets enough in-band content to recover in one step
    (2026-11-12).** 53 bad calls were sent over stdio: ids near and far from
    real ones, unsupported frameworks, invalid options, empty and off-topic
    queries, wrong shapes. For 16 of them an agent could not recover from
    the response alone, in four ways. *Unrelated guesses:* `did_you_mean`
    and `nearest.suggestions` came from a 0.7-threshold fuzzy match that
    offered three ids for almost any string ("voice-input" → confidence-
    indicator; a blank id → the first three alphabetically), and listed the
    wrong pattern first for an alias ("citations" → generation-control).
    *Dead ends:* an id close to nothing returned an empty `did_you_mean` and
    told the agent to pick from it. *Unexplained empties:* a query of
    blanks or filler words, an unsupported `framework`, and a `category`
    that excluded the match all returned the same shape as "not in the
    catalog". *Silent drops:* an argument neither tool has (`outputDir`,
    `limit`) was ignored and the call succeeded.
    *Decisions.* `did_you_mean` is built best-first from the id with its
    spelling normalized, then patterns the string names (through the
    ranker, so aliases resolve), then near-typos at a 0.4 threshold; it is
    empty when nothing is close. `PATTERN_NOT_FOUND` always carries
    `available_patterns`, and its `next_action` says not to substitute an
    unrelated pattern. `FRAMEWORK_UNSUPPORTED` carries `did_you_mean` for a
    recognizable misspelling ("React", "vanilla-js", "javascript") and
    otherwise names the porting route (scaffold vanilla; the constraints
    array is the specification). `OPTIONS_INVALID` adds
    `available_with_framework` when the option exists for the pattern under
    another framework. An empty search always carries an `advisory` that
    says which of four things happened: no searchable words, nothing
    matched, a filter excluded the match (with what matches without it), or
    the framework is not one the catalog has. Both tools' input objects are
    strict, matching the `additionalProperties: false` they already
    advertised.
    *Alternatives:* (a) normalize silently (accept "React", "approval_gate")
    — hides the exact spelling the agent will need again; the error teaches
    it once; (b) turn an unsupported framework on search into an error —
    amendment 3 chose a result shape for search and tests rely on it;
    (c) convert the SDK's input-validation errors into the structured
    `{ code, message, next_action }` shape — they are raised before the
    handler runs, so it would mean loosening the input schema; left as is,
    since each already names the argument and the expectation.
    *Not changed:* no field was removed or renamed, and no output schema
    changed; `advisory` already existed and error context is free-form.

19. **The low-confidence advisory accounts for a cautioned top result
    (proposed 2026-12-18, approved and implemented 2026-12-21).** Found by
    the `know-when-not-to` re-run
    (`docs/journeys/runs/2026-12-15-know-when-not-to.md`, finding 1).
    `ask permission before a read-only operation` returns approval-gate
    first with the correct read-only caution, but its score (0.25) is under
    `LOW_CONFIDENCE`, so the same response says *"The need may be outside
    this catalog — check the category map in nearest before adopting a
    result."* One message says "this is the pattern, and it excludes your
    case"; the other says "this may not be the pattern at all". The second
    also reads as permission to adopt after a look at the map.
    *Measured first,* in-process against `main` at `4bc02b6`, over the 75
    distinct queries in `evals/cases.ts` plus the journey's five. The
    weak-results advisory fires on 20. On 11 of them the top result carries
    a caution, and all 11 are on-catalog queries describing that pattern's
    own exclusion: 10 `excl-*` cases (of 34) and the journey query. No
    response had a caution only on a lower-ranked result. The other 9 have
    no caution and are left alone by this amendment: true off-catalog
    grazes such as `kubernetes ingress timeout misconfiguration` and
    `voice input waveform`, and weak on-topic matches.
    *Then the counter-case.* 15 off-catalog queries were written to reuse
    exclusion vocabulary, before their results were looked at (Kubernetes
    retries, a Postgres read-only replica, a CI build cache, a cron job, a
    signup-form library, and so on). On 10 of them the top result is both
    below `LOW_CONFIDENCE` and cautioned, scoring 0.15 to 0.34. On-catalog
    exclusion queries score 0.13 to 0.32. So a cautioned weak top result is
    sometimes "the pattern exists and excludes you" and sometimes "the
    need is outside the catalog", and neither the score nor the caution can
    tell them apart. In both cases the agent should not adopt the top
    result as it stands.
    *Decision.* When `results[0]` carries a caution and its score
    is under `LOW_CONFIDENCE`, the advisory says so instead of the generic
    text: *"Low confidence (score 0.25), and the top
    result's own don't-use-when matches your query — see its caution.
    Either that pattern excludes your case or the need is outside this
    catalog; the score cannot tell which. In both cases do not adopt it as
    it stands. If you still need a pattern, check the category map in
    nearest."* `nearest` still rides along. Nothing else changes: same
    fields, same scores, same ranking, same caution rule, and the generic
    advisory is unchanged when the top result has no caution.
    *Alternatives:* (a) drop the advisory when the top result is cautioned —
    the fix the journey report proposed first. Rejected on the counter-case:
    10 of 15 off-catalog probes would lose their only off-catalog signal.
    (b) Lower `LOW_CONFIDENCE` or boost cautioned scores — the two
    populations overlap (0.13–0.32 against 0.15–0.34), so no threshold
    separates them, and a boost is a ranking hack. (c) Leave it — the agent
    reconciles two messages on its own, and the current text implies
    adopting is fine after a look at the map; the journey recorded this as
    friction. (d) Suppress the caution on weak results — the caution is
    correct in both populations, and it carries the reason not to build.
    *Why this:* the change is wording only. It keeps both true signals and
    states the one action they share.
    *Gate:* the `advisory` eval kind takes an optional `mentions` string
    (as `caution_only` has `quotes`). Two cases expect the cautioned
    wording: `advisory-cautioned-on-catalog` (`ask permission before a
    read-only operation`) and `advisory-cautioned-off-catalog`
    (`kubernetes jobs retried automatically in the background with no user
    decision`). `off-topic-graze` now pins the generic wording. Both new
    cases failed before the change. `test/search.test.ts` covers the three
    branches: weak and cautioned, weak and uncautioned, and strong and
    cautioned (no advisory). No contract changes, and no change to the
    output schema.
    *Result,* re-measured on the same queries: every weak, cautioned top
    result gets the cautioned wording (12 of the 76 eval and journey
    queries, 10 of the 15 off-catalog probes). None still gets the generic
    text, and every advisory keeps the off-catalog reading.

20. **A rationale points at a caution only when there is one (proposed
    and approved 2026-12-21, implemented the same day).** Found by the
    `know-when-not-to` re-run
    (`docs/journeys/runs/2026-12-15-know-when-not-to.md`, finding 2).
    `rationaleFor` turns a result whose best-ranked field is exclusion text
    into *"Query matches this pattern's don't-use-when — see caution."*
    `dontText` has the lowest weight, so that field is chosen only when
    every query word that matched the pattern landed in its don't text. The
    template predates amendment 17: then, an exclusion hit nearly always
    drew a caution. Since 17, a caution needs at least two pointing words
    of enough rarity, so the template now mostly points at nothing.
    `dontText` also merges two sources: `dontUseWhen` entries and
    `guidance.dont` lines. The second never produces a caution (amendment
    12), and is not a don't-use-when.
    *Measured first,* in-process on this branch (amendment 19 applied), over
    91 distinct queries: the eval cases, eight journey and ad-hoc queries,
    and amendment 19's 15 off-catalog probes. They returned 407 results.
    52 rationales say "see caution". 5 of those carry a caution. 47 do not,
    spread over 34 of the 91 queries. None of the 47 ranks first; all are
    tail results scoring 0.016 to 0.116. 39 come from a `dontUseWhen`
    entry that fell below the caution rule, and 8 from `guidance.dont`
    lines. (The proposal said 44 and 3, from an approximate word match. The
    implementation knows each result's source exactly, and gives 39 and
    8.) The journey's `gate a trivially reversible low-stakes action` is
    typical: prompt-composer, confidence-indicator, error-recovery and
    interruption-cancel each say "see caution", and none has one.
    *Decision.* The `dontText` rationale depends on the result,
    not just the field:
    - a caution fired: unchanged, *"Query matches this pattern's
      don't-use-when — see caution."*;
    - the text is a `dontUseWhen` entry and no caution fired: *"Weak match:
      the query's words appear only in this pattern's don't-use-when, not
      enough to raise a caution."*;
    - the text is a `guidance.dont` line: *"Weak match: the query's words
      appear only in this pattern's implementation advice."*
    The same rule applies in the fuzzy pass, which uses the same template.
    Nothing else changes: same results, same order, same scores, same
    caution rule, same fields. §3's rule that the rationale comes from the
    top-scoring field still holds; only that field's sentence changes.
    *Alternatives:* (a) quote the exclusion in the rationale ("Matched
    don't-use-when: '…'"), as other fields quote their text. Rejected: an
    exclusion quoted outside `caution` reads as a caution, which is the
    provenance confusion amendment 12 removed. (b) Drop results whose only
    hits are exclusion text and draw no caution. It would remove all 47,
    none of them a top result, but it changes the result set: that is a
    ranking decision, larger than this finding, and it changes which
    advisory branch some queries reach. It can be proposed on its own with
    these numbers. (c) Fall back to the next-best field: by construction
    there is none. (d) Leave it: 47 false pointers teach agents that "see
    caution" means nothing, which also weakens it on the 5 results where it
    is true.
    *Why this:* the wording change is small, and the field never claims
    what the response does not contain. The new sentences also say what
    the match is: weak, and from text that is not about what the pattern
    is for.
    *Gate:* a unit test in `test/search.test.ts` runs every query in
    `evals/cases.ts` and fails on any result whose rationale says "see
    caution" without a `caution`. Three more pin one result per branch, all
    from the measured set: error-recovery for `requests are retried
    automatically in the background and the user never has to decide
    anything` (cautioned), prompt-composer for `gate a trivially reversible
    low-stakes action` (weak `dontUseWhen`), and interruption-cancel for
    `reversible action` (`guidance.dont`: "cancel is the safe action").
    Three of the four failed before the change; the cautioned one is the
    regression guard. No eval kind, contract, or schema changes.
    *Result,* comparing old and new code over the same 91 queries: no
    response differs in anything but rationale text (results, order,
    scores, cautions, advisories, `nearest` are identical). Exactly the 47
    dangling rationales changed. "See caution" now appears on 5 results,
    all of which carry a caution.

21. **The npm package carries its own copy of the catalog (2026-12-25).** The
    root lookup is `AGENT_UX_CONTRACTS_ROOT`, then `catalog/` beside `dist/`,
    then the repo root. `scripts/bundle-catalog.mjs` copies only the files the
    server reads: contracts, `doc.mdx`, the schema, `setup-dom.mjs`, and each
    reference implementation with its test and COMPLIANCE.md, because
    `scaffold_pattern` returns all three. `postpack` deletes the copy, so a
    checkout never serves a stale catalog over `patterns/`.
    *Alternatives:* (a) copy during `build` — every local build would then
    shadow live contract edits, including under `MCP_DEV=1`; (b) commit the
    copy — a second source of truth for contracts. `prepack` repeats
    `prepublishOnly` because `npm pack` does not run the latter.

The 19-case scorecard (`npm run eval`, wired into `npm run check`) is the
regression harness for all of the above: 100% at ship.

Out of scope for v1 (per CLAUDE.md): HTTP transport, embeddings, a third
tool, any pattern authoring/write path.
