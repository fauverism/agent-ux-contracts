import type { Metadata } from 'next';
import { LiveDemo } from '@/components/live-demo/LiveDemo';
import { getPattern } from '@/lib/patterns';
import { LIVE_DEMO_IDS, getMustRules } from '@/lib/live-demos';
import { SITE_URL } from '@/lib/site';

/* Chrome-free variant for iframes. vercel.json limits who may frame it. */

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
    robots: { index: false },
    alternates: { canonical: `${SITE_URL}/demos/${id}/` },
  };
}

export default async function LiveDemoEmbed({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const pattern = getPattern(id);
  const { contract } = pattern;

  return (
    <main className="live-demo-embed">
      <header className="live-demo-embed__header">
        <h1 className="live-demo-embed__title">{contract.name}: live contract demo</h1>
        <a href={`${SITE_URL}/demos/${id}/`} target="_blank" rel="noopener">
          Open full page<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </header>
      <LiveDemo id={contract.id} rules={getMustRules(pattern)} />
    </main>
  );
}
