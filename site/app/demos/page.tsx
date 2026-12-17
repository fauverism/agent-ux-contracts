import type { Metadata } from 'next';
import { PageShell } from '@/components/PageShell';
import { getPattern } from '@/lib/patterns';
import { LIVE_DEMO_IDS, getMustRules } from '@/lib/live-demos';

export const metadata: Metadata = {
  title: 'Live contract demos',
  description: 'Reference implementations judged live against their contracts, with a switch that breaks a rule.',
};

export default function LiveDemoIndex() {
  return (
    <PageShell>
      <h1 className="font-text text-[length:var(--step-4)] font-semibold leading-[var(--leading-4)]">
        Live contract demos
      </h1>
      <p className="mt-3 max-w-[var(--measure)] text-ink-70">
        Each demo runs a pattern&rsquo;s vanilla reference implementation against a scripted agent, and
        judges every MUST rule of its contract as you use it. Each has a switch that makes the host break
        one rule, so you can watch a check catch it.
      </p>
      <ul className="mt-8 border-t border-line">
        {LIVE_DEMO_IDS.map((id) => {
          const pattern = getPattern(id);
          return (
            <li key={id} className="border-b border-line py-4">
              <a href={`/demos/${id}/`} className="font-semibold">
                {pattern.contract.name}
              </a>
              <p className="mt-1 text-ink-70">{pattern.contract.summary}</p>
              <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-ink-70">
                {getMustRules(pattern).length} live checks
              </p>
            </li>
          );
        })}
      </ul>
    </PageShell>
  );
}
