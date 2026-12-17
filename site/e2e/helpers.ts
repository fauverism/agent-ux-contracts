import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { expect, type Page } from '@playwright/test';

export type Status = 'idle' | 'pass' | 'fail';

const require = createRequire(import.meta.url);
const AXE_PATH = require.resolve('axe-core/axe.min.js');

/** The contract's MUST and MUST_NOT ids, in contract order. */
export function mustIds(patternId: string): string[] {
  const path = fileURLToPath(new URL(`../../patterns/${patternId}/pattern.contract.json`, import.meta.url));
  const contract = JSON.parse(readFileSync(path, 'utf8')) as {
    constraints: { id: string; level: string }[];
  };
  return contract.constraints
    .filter((c) => c.level === 'MUST' || c.level === 'MUST_NOT')
    .map((c) => c.id);
}

/** Opens a demo with web fonts blocked, so no run depends on a CDN. */
export async function openDemo(page: Page, id: string, variant: '' | 'embed/' = ''): Promise<void> {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  await page.goto(`/demos/${id}/${variant}`);
  await expect(page.locator('.live-demo__stage-inner').locator('button').first()).toBeVisible();
}

export function check(page: Page, constraintId: string) {
  return page.locator(`.live-demo__check[data-constraint="${constraintId}"]`);
}

export async function expectStatus(page: Page, constraintId: string, status: Status): Promise<void> {
  await expect(check(page, constraintId)).toHaveAttribute('data-status', status);
}

/** Moves focus with real Tab presses until `selector` holds it. */
export async function tabTo(page: Page, selector: string, { reverse = false, max = 40 } = {}): Promise<void> {
  for (let i = 0; i < max; i += 1) {
    const there = await page.evaluate((sel) => document.activeElement?.matches(sel) ?? false, selector);
    if (there) return;
    await page.keyboard.press(reverse ? 'Shift+Tab' : 'Tab');
  }
  throw new Error(`tabTo: could not reach ${selector} in ${max} presses`);
}

export async function focused(page: Page, selector: string): Promise<boolean> {
  return page.evaluate((sel) => document.activeElement?.matches(sel) ?? false, selector);
}

/** Starts the scripted agent by keyboard. */
export async function runAgent(page: Page): Promise<void> {
  await tabTo(page, '.live-demo__run');
  await page.keyboard.press('Enter');
}

export async function setBroken(page: Page, on: boolean): Promise<void> {
  const toggle = page.locator('.live-demo__break');
  if ((await toggle.getAttribute('aria-pressed')) !== String(on)) await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', String(on));
}

/** axe-core, WCAG 2 A/AA, scoped to the demo. Returns violation ids. */
export async function axeViolations(page: Page): Promise<string[]> {
  await page.addScriptTag({ path: AXE_PATH });
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (ctx: unknown, opts: unknown) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } }).axe;
    const result = await axe.run(document.querySelector('.live-demo'), {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  });
}
