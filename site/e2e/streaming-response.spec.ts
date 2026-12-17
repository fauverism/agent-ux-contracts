/*
 * streaming-response live checks: pass under correct use, fail under a
 * host-level violation, for every MUST.
 */
import { expect, test, type Page } from '@playwright/test';
import { expectStatus, focused, openDemo, runAgent, setBroken, tabTo } from './helpers';

const STOP = '.streaming-response__stop';
const OUTPUT = '.streaming-response__output';

async function startStream(page: Page) {
  await openDemo(page, 'streaming-response');
  await runAgent(page);
  await expect(page.locator(STOP)).toBeVisible();
}

async function waitForText(page: Page, chars = 40) {
  await expect
    .poll(async () => ((await page.locator('.streaming-response__content').textContent()) ?? '').length)
    .toBeGreaterThan(chars);
}

async function stopByKeyboard(page: Page) {
  await tabTo(page, STOP);
  await page.keyboard.press('Enter');
}

test.describe('streaming-response', () => {
  test('no-focus-steal: passes when focus stays on the user’s control through the stream', async ({ page }) => {
    await startStream(page);
    await expectStatus(page, 'no-focus-steal', 'pass');
    expect(await focused(page, '.live-demo__run')).toBe(true);
  });

  test('no-focus-steal: fails when focus is moved into the output without input', async ({ page }) => {
    await startStream(page);
    await waitForText(page);
    await page.evaluate((sel) => document.querySelector<HTMLElement>(sel)!.focus(), OUTPUT);
    await expectStatus(page, 'no-focus-steal', 'fail');
  });

  test('focus-not-lost: passes when stopping by keyboard moves focus to the output', async ({ page }) => {
    await startStream(page);
    await waitForText(page);
    await stopByKeyboard(page);
    await expectStatus(page, 'focus-not-lost', 'pass');
    await expect(page.locator(OUTPUT)).toBeFocused();
  });

  test('focus-not-lost: fails when the output cannot take focus and it drops to the body', async ({ page }) => {
    await startStream(page);
    await waitForText(page);
    await page.evaluate((sel) => document.querySelector(sel)!.removeAttribute('tabindex'), OUTPUT);
    await stopByKeyboard(page);
    await expectStatus(page, 'focus-not-lost', 'fail');
  });

  test('completion-announced: passes when a polite region announces completion', async ({ page }) => {
    await startStream(page);
    await expectStatus(page, 'completion-announced', 'pass');
  });

  test('completion-announced: fails when the live region is silenced', async ({ page }) => {
    await openDemo(page, 'streaming-response');
    await page.evaluate(() => {
      const region = document.querySelector('.streaming-response [role="status"]')!;
      region.removeAttribute('role');
      region.setAttribute('aria-live', 'off');
    });
    await runAgent(page);
    await expectStatus(page, 'completion-announced', 'fail');
  });

  test('interruptible: passes when Stop freezes output while tokens keep arriving', async ({ page }) => {
    await startStream(page);
    await waitForText(page);
    await stopByKeyboard(page);
    await expectStatus(page, 'interruptible', 'pass');
    await expect(check(page)).toContainText('arrived after it were not rendered');
  });

  test('interruptible: fails when the Stop control is hidden mid-stream', async ({ page }) => {
    await startStream(page);
    await waitForText(page, 10);
    await page.evaluate((sel) => {
      document.querySelector<HTMLElement>(sel)!.style.display = 'none';
    }, STOP);
    await expectStatus(page, 'interruptible', 'fail');
  });

  test('partial-preserved: passes when the partial answer stays visible after Stop', async ({ page }) => {
    await startStream(page);
    await waitForText(page);
    await stopByKeyboard(page);
    await expectStatus(page, 'partial-preserved', 'pass');
    await expect(page.locator('.streaming-response__content')).toBeVisible();
  });

  test('partial-preserved: fails when Break it hides the partial answer', async ({ page }) => {
    await openDemo(page, 'streaming-response');
    await setBroken(page, true);
    await runAgent(page);
    await waitForText(page);
    await stopByKeyboard(page);
    await expectStatus(page, 'partial-preserved', 'fail');
    await expect(page.locator('.streaming-response__content')).toBeHidden();
  });
});

function check(page: Page) {
  return page.locator('.live-demo__check[data-constraint="interruptible"] [data-testid="evidence"]');
}
