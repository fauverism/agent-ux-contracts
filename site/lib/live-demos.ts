/*
 * Build-time data for the live contract demos (/demos/<id>/). The rules in
 * each demo's check panel come straight from the contract, so the panel
 * cannot drift from it (openspec: add-live-contract-demos, design §6).
 */
import { getPattern, type Pattern } from './patterns';
import type { MustRule } from '@/components/live-demo/LiveDemo';

/** Patterns with a live contract demo, in the order the index lists them. */
export const LIVE_DEMO_IDS = ['approval-gate', 'streaming-response', 'thinking-visibility'] as const;

export function hasLiveDemo(id: string): boolean {
  return (LIVE_DEMO_IDS as readonly string[]).includes(id);
}

export function getMustRules(pattern: Pattern): MustRule[] {
  return pattern.contract.constraints
    .filter((c) => c.level === 'MUST' || c.level === 'MUST_NOT')
    .map(({ id, level, statement }) => ({ id, level, statement }));
}
