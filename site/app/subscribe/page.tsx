import type { Metadata } from 'next';
import { PageShell } from '@/components/PageShell';
import { Prose } from '@/components/Prose';
import { SubscribeBlock } from '@/components/SubscribeBlock';

export const metadata: Metadata = {
  title: 'Subscribe',
  description:
    'One email a month from Robert Fauver: new patterns and everything else he makes. Or take the RSS feed.',
};

export default function Subscribe() {
  return (
    <PageShell current="subscribe">
      <Prose>
        <h1>Subscribe</h1>
        <p>
          This is Robert Fauver&rsquo;s monthly email. It covers new patterns here
          and everything else he makes: essays, tools and side projects. One
          email a month.
        </p>
      </Prose>
      <SubscribeBlock id="subscribe-page" />
      <Prose>
        <p style={{ marginTop: '1.75rem' }}>
          Prefer a feed reader? There&rsquo;s <a href="/feed.xml">RSS</a> —
          same announcements, your software.
        </p>
      </Prose>
    </PageShell>
  );
}
