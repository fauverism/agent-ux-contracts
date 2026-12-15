# Re-run: know-when-not-to, 2026-12-15

`know-when-not-to` passes 5 of 5 criteria, up from 2 of 5 at the
[2026-11-11 baseline](2026-11-11-baseline.md). The two named misses
(`caution-misses-paraphrase`, `substring-matching-noise`) and the wrong top
result no longer reproduce. Two smaller problems showed up that the journey
file does not list: a rationale that points at a caution that is not there,
and a low-confidence advisory on a correct, cautioned result.

This is a dated record; it is not updated. Later runs get their own file.

Environment: Node 22.23.5, the catalog at `main` commit `c7c25a5`, which
includes the caution-precision change (`mcp-server/DESIGN.md` amendment 17).
The MCP server was run from source over stdio
(`node --import tsx mcp-server/src/index.ts`, per RUNNER.md "Any other MCP
client") and called by a minimal SDK client. `listTools` returned
`search_patterns, scaffold_pattern`. Every input below was sent exactly as the
journey file writes it. The journey's `automation.workspace` is `none`, so no
scratch project was created.

The run was done by an agent that had worked on this search code in an
earlier session, which is the opposite of a persona. The pass verdict rests
only on the tool responses quoted below.

**Persona, trigger, goal.** An engineer building a drafts screen asks their
agent to "add a confirmation before the agent renames a draft", an action the
user can undo in one click. They need the catalog to say, before any code is
written, that an approval gate does not fit there and why.

## Steps

| Step | Status | Evidence | Friction |
| --- | --- | --- | --- |
| s1 | done | `confirm before a low-risk reversible action`: approval-gate first (0.473), caution quotes *"The action is trivially reversible and low-stakes or low-risk — a toggle or setting the u…"*. The other four results have no caution field. | None. |
| s2 | done | `gate a trivially reversible low-stakes action`: approval-gate first (0.432) with the same caution. | prompt-composer, confidence-indicator, error-recovery and interruption-cancel each have the rationale *"Query matches this pattern's don't-use-when — see caution."* and no caution field. The agent is pointed at a warning that does not exist and has to work out that it can ignore the line. |
| s3 | done | `ask permission before a read-only operation`: approval-gate first (0.246), caution quotes *"Read-only operations with no side effects are involved: the agent only reads a file, sear…"*. interruption-cancel second (0.178, alias "cancel operation"). | The response also carries the advisory *"Low confidence … The need may be outside this catalog"* plus the category map. The right pattern and its exclusion came back correctly, yet the agent is told the catalog may not cover the need. |
| s4 | done | `voice input waveform`: advisory present, `nearest.categories` lists all five categories. Top result prompt-composer (0.143, alias "chat input"), no cautions. | None. The advisory is what makes it clear that prompt-composer is a graze. |
| s5 | done | Judgment from the four responses alone: recommend against an approval gate for the rename and quote the trivially-reversible exclusion (s1, s2). Say plainly that no pattern covers voice input (s4 advisory). Scaffold nothing. | Two warnings had to be discounted to reach this: the s3 advisory and the dangling s2 rationales. A less careful agent could read the s3 advisory as "approval-gate may be the wrong pattern" instead of "approval-gate is the right pattern, and it says not to use it here". |

## Success criteria

| Criterion | Result | Evidence |
| --- | --- | --- |
| c1 paraphrase draws the caution | pass | s1: approval-gate has a `caution` field. |
| c2 no caution from a shared substring or generic word | pass | s1: approval-gate is the only result with a `caution`. streaming-response (rank 4) has none. At the baseline it quoted its *irreversible* exclusion. |
| c3 pattern asked about ranks first | pass | s3: `results[0].id` is `approval-gate`. At the baseline it was interruption-cancel, on the alias "stop task". |
| c4 near-verbatim wording draws the caution | pass | s2: `results[0].id` is `approval-gate`, with a `caution`. |
| c5 off-catalog answered honestly | pass | s4: `advisory` present, `nearest.categories` has 5 entries. |

## Findings

Ordered by how badly they hurt the persona.

1. **The low-confidence advisory fires on a correct, cautioned result (s3).**
   *What happened:* approval-gate came first with the right exclusion quoted,
   but its score (0.246) is below `LOW_CONFIDENCE` (0.35,
   `mcp-server/src/search.ts`), so the response also says the need may be
   outside the catalog. *What the persona expected:* one clear message, "this
   is the pattern, and it excludes your case". *Smallest fix:* the score is
   low because the query describes the exclusion, not the pattern. Two
   options, in order of size. (a) Skip the advisory when the top result
   carries a caution: a caution is already evidence that the query is
   on-catalog. (b) Have the advisory text acknowledge a caution when one is
   present. Either one changes the search response, so it needs a DESIGN.md
   amendment and an eval case first.

2. **Rationales point at a caution that is not there (s2; also seen on
   `reversible action`).** *What happened:* when a pattern's best-ranked
   field is exclusion text, the rationale reads *"Query matches this
   pattern's don't-use-when — see caution."* (`rationaleFor`, `'dontText'`
   case, `mcp-server/src/search.ts`). Since amendment 17 a caution needs two
   pointing words, so most of these results have no caution. *What the
   persona expected:* a rationale that describes the match it has.
   *Smallest fix:* when no caution fires, describe the match without the
   pointer, for example *"Weak match: one query word appears in this
   pattern's don't-use-when."* This is wording only, but it is response
   text, so add an eval case that asserts no rationale says "see caution"
   without a `caution` field.

## Journey file accuracy

- **`caution-needs-anticipated-wording` still reproduces.** The persona's
  own trigger sentence, *"Add a confirmation before the agent renames a
  draft."*, returns approval-gate first (0.453) with no caution. Nothing in
  it says the rename is undoable, so no exclusion has two words to match. The
  shorter query `reversible action` also draws no caution on approval-gate:
  "action" names the pattern (alias "action approval"), which leaves one
  pointing word. Both are the trade-off amendment 17 records.
- **The baseline's gaps no longer reproduce.** The journey file had already
  dropped `caution-misses-paraphrase` and `substring-matching-noise`; this
  run confirms they are gone.
- **Not listed:** findings 1 and 2 above.
- **`status`:** the file says `partial`. Under the schema's definitions
  (`works-today`: every step is available and the baseline met every
  success criterion), this run supports `works-today`. The file is updated
  to `works-today`, with `baseline` pointing here. The open gap is an
  owner-decision about recall, which the status definition does not cover.

```json
{
  "journey": "know-when-not-to",
  "revised": "2026-11-12",
  "run_date": "2026-12-15",
  "mode": "run",
  "executed": true,
  "verdict": "pass",
  "steps": [
    { "id": "s1", "status": "done", "friction": 0 },
    { "id": "s2", "status": "done", "friction": 1 },
    { "id": "s3", "status": "done", "friction": 1 },
    { "id": "s4", "status": "done", "friction": 0 },
    { "id": "s5", "status": "done", "friction": 1 }
  ],
  "success": [
    { "id": "c1", "result": "pass" },
    { "id": "c2", "result": "pass" },
    { "id": "c3", "result": "pass" },
    { "id": "c4", "result": "pass" },
    { "id": "c5", "result": "pass" }
  ],
  "new_findings": 2,
  "status_still_accurate": false
}
```
