import type { Metadata } from 'next';
import { PageShell } from '@/components/PageShell';
import { PatternID } from '@/components/PatternID';
import { LiveDemo } from '@/components/live-demo/LiveDemo';
import { getPattern } from '@/lib/patterns';
import { LIVE_DEMO_IDS, getMustRules } from '@/lib/live-demos';

export const dynamicParams = false;

export function generateStaticParams() {
  return LIVE_DEMO_IDS.map((id) => ({ id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const { contract } = getPattern(id);
  return {
    title: `${contract.name}: live contract demo`,
    description: `Try the ${contract.name} reference implementation against a scripted agent and watch each MUST rule of its contract pass or fail.`,
  };
}

export default async function LiveDemoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const pattern = getPattern(id);
  const { contract } = pattern;

  return (
    <PageShell>
      <article className="live-demo-page">
        <p className="mb-2">
          <PatternID id={contract.id} /> <span className="font-mono text-[11px] text-ink-70">v{contract.version}</span>
        </p>
        <h1 className="font-text text-[length:var(--step-4)] font-semibold leading-[var(--leading-4)]">
          {contract.name}: live contract demo
        </h1>
        <p className="mt-3 max-w-[var(--measure)] text-ink-70">
          The vanilla reference implementation, unmodified, driven by a scripted agent. No API key and
          no network. Each MUST rule in the contract panel is judged live from what the page shows, where focus
          goes, and what screen readers hear. Turn on <strong>Break it</strong> to make the host break
          one rule, and watch its check fail.
        </p>
        <p className="mt-2 text-[length:var(--step--1)] text-ink-70">
          <a href={`/patterns/${contract.id}/`}>Read the {contract.name} pattern</a>
          {' · '}
          <a href="/demos/">All live demos</a>
        </p>
        <div className="mt-8">
          <LiveDemo id={contract.id} rules={getMustRules(pattern)} />
        </div>
      </article>
    </PageShell>
  );
}
