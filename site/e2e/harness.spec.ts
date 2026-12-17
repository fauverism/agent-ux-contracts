/*
 * The demo harness itself: the panel is the contract, Break it is a toggle
 * that resets, and every page works by keyboard alone, under reduced motion,
 * at 320px, embedded, offline, and without axe violations.
 */
import { expect, test, type Page } from '@playwright/test';
import {
  axeViolations,
  check,
  expectStatus,
  focused,
  mustIds,
  openDemo,
  runAgent,
  setBroken,
  tabTo,
} from './helpers';

const DEMOS = ['approval-gate', 'streaming-response', 'thinking-visibility'] as const;

/** Drives a demo to its main settled state, by keyboard. */
async function runToSettled(page: Page, id: (typeof DEMOS)[number]) {
  await runAgent(page);
  if (id === 'approval-gate') {
    await expect(page.locator('.approval-gate__approve')).toBeVisible();
    await tabTo(page, '.approval-gate__approve');
    await page.keyboard.press('Enter');
    await expect(page.locator('.approval-gate__outcome')).toHaveText(/completed/i);
  } else if (id === 'streaming-response') {
    await expect(page.locator('.streaming-response__output')).toHaveAttribute('data-state', 'completed', {
      timeout: 15_000,
    });
  } else {
    await expect(page.locator('.thinking-visibility')).toHaveAttribute('data-phase', 'completed', {
      timeout: 15_000,
    });
  }
}

for (const id of DEMOS) {
  test.describe(`${id} harness`, () => {
    test('panel lists exactly the contract’s MUST rules, in order, all unexercised', async ({ page }) => {
      await openDemo(page, id);
      const rows = page.locator('.live-demo__check');
      await expect(rows).toHaveCount(mustIds(id).length);
      expect(await rows.evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.constraint))).toEqual(
        mustIds(id),
      );
      for (const constraintId of mustIds(id)) {
        await expectStatus(page, constraintId, 'idle');
        await expect(check(page, constraintId).locator('[data-testid="status"]')).toHaveText('Not yet exercised');
      }
    });

    test('a correct run leaves no check failing', async ({ page }) => {
      await openDemo(page, id);
      await runToSettled(page, id);
      await expect(page.locator('.live-demo__check[data-status="fail"]')).toHaveCount(0);
      await expect(page.locator('.live-demo__check[data-status="pass"]').first()).toBeVisible();
    });

    test('makes no network request while it runs', async ({ page }) => {
      await openDemo(page, id);
      const requests: string[] = [];
      page.on('request', (request) => {
        if (!/fonts\.(googleapis|gstatic)\.com/.test(request.url())) requests.push(request.url());
      });
      await runToSettled(page, id);
      expect(requests).toEqual([]);
    });

    test('keyboard alone: Break it and Reset are operable and reset every check', async ({ page }) => {
      await openDemo(page, id);
      await runToSettled(page, id);
      await tabTo(page, '.live-demo__break', { reverse: true, max: 60 });
      await page.keyboard.press('Space');
      await expect(page.locator('.live-demo__break')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.live-demo__check[data-status="idle"]')).toHaveCount(mustIds(id).length);
      await page.keyboard.press('Tab');
      expect(await focused(page, '.live-demo__reset')).toBe(true);
      await page.keyboard.press('Space');
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Enter');
      await expect(page.locator('.live-demo__break')).toHaveAttribute('aria-pressed', 'false');
    });

    test('Break it fails its rule, and turning it off restores Pass', async ({ page }) => {
      await openDemo(page, id);
      const broken = await page.locator('.live-demo__check[data-broken-rule="true"]').getAttribute('data-constraint');
      expect(broken).toBeTruthy();
      await setBroken(page, true);
      await breakRun(page, id);
      await expectStatus(page, broken!, 'fail');
      await expect(page.locator('.live-demo__panel [role="status"]')).toContainText(`Check failed: ${broken}`);
      await setBroken(page, false);
      await expectStatus(page, broken!, 'idle');
      await breakRun(page, id);
      await expectStatus(page, broken!, 'pass');
    });

    test('320px: no horizontal scroll, every control inside the viewport', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 720 });
      await openDemo(page, id);
      await assertFits(page);
      await runAgent(page);
      await page.waitForTimeout(1500);
      await assertFits(page);
      await runToSettledAfterStart(page, id);
      await assertFits(page);
    });

    test('reduced motion: nothing animates or transitions', async ({ browser }) => {
      for (const reducedMotion of ['no-preference', 'reduce'] as const) {
        const context = await browser.newContext({ reducedMotion });
        const page = await context.newPage();
        await openDemo(page, id);
        await runAgent(page);
        await page.waitForTimeout(900);
        const motion = await page.evaluate(() => {
          const running = document.getAnimations().filter((a) => a.playState === 'running').length;
          const transitions = Array.from(document.querySelectorAll('*')).filter((el) =>
            getComputedStyle(el)
              .transitionDuration.split(',')
              .some((d) => parseFloat(d) > 0),
          ).length;
          return { running, transitions };
        });
        if (reducedMotion === 'reduce') {
          expect(motion.transitions).toBe(0);
          expect(motion.running).toBe(0);
        } else if (id === 'streaming-response') {
          // Proves the probe can see motion: the cursor blinks without the preference.
          expect(motion.running).toBeGreaterThan(0);
        }
        await context.close();
      }
    });

    test('embed variant renders the demo without site chrome', async ({ page }) => {
      await openDemo(page, id, 'embed/');
      await expect(page.locator('.shell-header')).toHaveCount(0);
      await expect(page.locator('.shell-footer')).toHaveCount(0);
      await expect(page.locator('.live-demo__break')).toBeVisible();
      await expect(page.locator('.live-demo__check')).toHaveCount(mustIds(id).length);
    });

    test('axe: no WCAG A/AA violations before, during and after a run, and with a failing check', async ({ page }) => {
      await openDemo(page, id);
      expect(await axeViolations(page)).toEqual([]);
      await runAgent(page);
      await page.waitForTimeout(1200);
      expect(await axeViolations(page)).toEqual([]);
      await runToSettledAfterStart(page, id);
      expect(await axeViolations(page)).toEqual([]);
      await setBroken(page, true);
      await breakRun(page, id);
      await expect(page.locator('.live-demo__check[data-status="fail"]').first()).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);
    });
  });
}

/** Runs far enough for the demo's Break-it rule to be judged. */
async function breakRun(page: Page, id: (typeof DEMOS)[number]) {
  await runAgent(page);
  if (id === 'approval-gate') {
    await expect(page.locator('.approval-gate__approve')).toBeVisible();
  } else if (id === 'streaming-response') {
    await expect
      .poll(async () => ((await page.locator('.streaming-response__content').textContent()) ?? '').length)
      .toBeGreaterThan(30);
    await page.locator('.streaming-response__stop').click();
  } else {
    await expect(page.locator('.thinking-visibility')).toHaveAttribute('data-phase', 'answering', {
      timeout: 15_000,
    });
  }
}

async function runToSettledAfterStart(page: Page, id: (typeof DEMOS)[number]) {
  if (id === 'approval-gate') {
    await page.locator('.approval-gate__approve').click();
    await expect(page.locator('.approval-gate__outcome')).toHaveText(/completed/i);
  } else if (id === 'streaming-response') {
    await expect(page.locator('.streaming-response__output')).toHaveAttribute('data-state', 'completed', {
      timeout: 15_000,
    });
  } else {
    await expect(page.locator('.thinking-visibility')).toHaveAttribute('data-phase', 'completed', {
      timeout: 15_000,
    });
  }
}

async function assertFits(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const offenders = Array.from(document.querySelectorAll('.live-demo button, .live-demo input'))
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && (rect.left < 0 || rect.right > doc.clientWidth + 0.5);
      })
      .map((el) => el.className || el.tagName);
    return { scroll: doc.scrollWidth - doc.clientWidth, offenders };
  });
  expect(overflow.scroll).toBeLessThanOrEqual(0);
  expect(overflow.offenders).toEqual([]);
}
