'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ConstraintBadge, type ConstraintLevel } from '@/components/ConstraintBadge';
import type { CheckResult, DemoDefinition } from './harness';
import { approvalGateDemo } from './drivers/approvalGate';
import { streamingResponseDemo } from './drivers/streamingResponse';
import { thinkingVisibilityDemo } from './drivers/thinkingVisibility';

/** Demo id → driver. Adding a demo is one driver file and one line here. */
export const LIVE_DEMOS: Record<string, DemoDefinition> = {
  'approval-gate': approvalGateDemo,
  'streaming-response': streamingResponseDemo,
  'thinking-visibility': thinkingVisibilityDemo,
};

export interface MustRule {
  id: string;
  level: ConstraintLevel;
  statement: string;
}

/** User-facing strings for the harness chrome (one vocabulary map). */
export const LIVE_DEMO_TEXT = {
  idle: 'Not yet exercised',
  pass: 'Pass',
  fail: 'Fail',
  noCheck: 'No live check yet',
  panelHeading: 'Contract checks',
  panelNote: 'Each MUST rule of the contract, judged live from what the page shows, focuses and announces.',
  breakLabel: 'Break it',
  breakOn: 'On',
  breakOff: 'Off',
  reset: 'Reset demo',
  stageLabel: 'Demo',
} as const;

const IDLE: CheckResult = { status: 'idle', evidence: '' };

interface LiveDemoProps {
  id: string;
  rules: MustRule[];
}

export function LiveDemo({ id, rules }: LiveDemoProps) {
  const demo = LIVE_DEMOS[id];
  const stageRef = useRef<HTMLDivElement>(null);
  const [broken, setBroken] = useState(false);
  const [run, setRun] = useState(0);
  const [results, setResults] = useState<Record<string, CheckResult>>({});
  const [failAnnouncement, setFailAnnouncement] = useState('');

  const resultsRef = useRef<Record<string, CheckResult>>({});

  const report = useCallback((constraintId: string, status: 'pass' | 'fail', evidence: string) => {
    const current = resultsRef.current[constraintId];
    if (current?.status === status && current.evidence === evidence) return;
    if (status === 'fail' && current?.status !== 'fail') {
      setFailAnnouncement(`Check failed: ${constraintId}. ${evidence}`);
    }
    resultsRef.current = { ...resultsRef.current, [constraintId]: { status, evidence } };
    setResults(resultsRef.current);
  }, []);

  // Mount the driver; a new run (reset, or Break it changed) remounts it.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !demo) return;
    resultsRef.current = {};
    setResults({});
    setFailAnnouncement('');
    const driver = demo.create({ stage, broken, report });
    return () => driver.destroy();
  }, [demo, broken, run, report]);

  if (!demo) return null;

  const breakNoteId = `${id}-break-note`;

  return (
    <div className="live-demo" data-broken={broken ? 'true' : 'false'}>
      <div className="live-demo__toolbar">
        <button
          type="button"
          className="live-demo__break"
          aria-pressed={broken}
          aria-describedby={breakNoteId}
          onClick={() => setBroken((b) => !b)}
        >
          {LIVE_DEMO_TEXT.breakLabel}: {broken ? LIVE_DEMO_TEXT.breakOn : LIVE_DEMO_TEXT.breakOff}
        </button>
        <button type="button" className="live-demo__reset" onClick={() => setRun((n) => n + 1)}>
          {LIVE_DEMO_TEXT.reset}
        </button>
        <p id={breakNoteId} className="live-demo__break-note">
          Breaks <code>{demo.breaks}</code>. {demo.breakDescription} The component itself is unchanged.
        </p>
      </div>

      <div className="live-demo__grid">
        <section className="live-demo__stage" aria-label={LIVE_DEMO_TEXT.stageLabel}>
          <div ref={stageRef} className="live-demo__stage-inner demo-stage" />
        </section>

        <section className="live-demo__panel" aria-labelledby={`${id}-checks-heading`}>
          <h2 id={`${id}-checks-heading`} className="live-demo__panel-heading">
            {LIVE_DEMO_TEXT.panelHeading}
          </h2>
          <p className="live-demo__panel-note">{LIVE_DEMO_TEXT.panelNote}</p>
          <ul className="live-demo__checks">
            {rules.map((rule) => {
              const hasCheck = demo.checks.includes(rule.id);
              const result = results[rule.id] ?? IDLE;
              const statusText = hasCheck ? LIVE_DEMO_TEXT[result.status] : LIVE_DEMO_TEXT.noCheck;
              return (
                <li
                  key={rule.id}
                  className="live-demo__check"
                  data-constraint={rule.id}
                  data-status={hasCheck ? result.status : 'none'}
                  data-broken-rule={rule.id === demo.breaks ? 'true' : undefined}
                >
                  <div className="live-demo__check-head">
                    <ConstraintBadge level={rule.level} />
                    <code className="live-demo__check-id">{rule.id}</code>
                    <span className="live-demo__status" data-testid="status">
                      {statusText}
                    </span>
                  </div>
                  <p className="live-demo__statement">{rule.statement}</p>
                  {result.evidence && (
                    <p className="live-demo__evidence" data-testid="evidence">
                      {result.evidence}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
            {failAnnouncement}
          </div>
        </section>
      </div>
    </div>
  );
}
