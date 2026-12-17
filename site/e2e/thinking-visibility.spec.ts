/*
 * thinking-visibility live checks: pass under correct use, fail under a
 * host-level violation, for every MUST.
 */
import { expect, test, type Page } from '@playwright/test';
import { expectStatus, openDemo, runAgent, setBroken, tabTo } from './helpers';

const DISCLOSURE = '.thinking-visibility__disclosure';
const REGION = '.thinking-visibility__region';

async function startThinking(page: Page) {
  await openDemo(page, 'thinking-visibility');
  await runAgent(page);
  await expect(page.locator(REGION)).toContainText('calendar');
}

async function waitForCompleted(page: Page) {
  await expect(page.locator('.thinking-visibility')).toHaveAttribute('data-phase', 'completed', { timeout: 15_000 });
}

test.describe('thinking-visibility', () => {
  test('reasoning-distinct: passes for a labelled region styled apart from the answer', async ({ page }) => {
    await startThinking(page);
    await expectStatus(page, 'reasoning-distinct', 'pass');
  });

  test('reasoning-distinct: fails when the reasoning region loses its label', async ({ page }) => {
    await startThinking(page);
    await page.evaluate((sel) => document.querySelector(sel)!.removeAttribute('aria-label'), REGION);
    await expectStatus(page, 'reasoning-distinct', 'fail');
  });

  test('disclosure-accessible: passes while thinking and after a keyboard toggle', async ({ page }) => {
    await startThinking(page);
    await expectStatus(page, 'disclosure-accessible', 'pass');
    await waitForCompleted(page);
    await expect(page.locator(DISCLOSURE)).toHaveAttribute('aria-expanded', 'false');
    await tabTo(page, DISCLOSURE);
    await page.keyboard.press('Enter');
    await expect(page.locator(DISCLOSURE)).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator(REGION)).toBeVisible();
    await expectStatus(page, 'disclosure-accessible', 'pass');
  });

  test('disclosure-accessible: fails when aria-expanded contradicts the region', async ({ page }) => {
    await startThinking(page);
    await page.evaluate((sel) => document.querySelector(sel)!.setAttribute('aria-expanded', 'false'), DISCLOSURE);
    await expectStatus(page, 'disclosure-accessible', 'fail');
  });

  test('phase-announced: passes when all three phases are announced', async ({ page }) => {
    await startThinking(page);
    await waitForCompleted(page);
    await expectStatus(page, 'phase-announced', 'pass');
    await expect(page.locator('.live-demo__check[data-constraint="phase-announced"]')).toContainText('3 of 3');
  });

  test('phase-announced: fails when the live region is silenced', async ({ page }) => {
    await openDemo(page, 'thinking-visibility');
    await page.evaluate(() => {
      const region = document.querySelector('.thinking-visibility [role="status"]')!;
      region.removeAttribute('role');
      region.setAttribute('aria-live', 'off');
    });
    await runAgent(page);
    await expectStatus(page, 'phase-announced', 'fail');
  });

  test('non-blocking: passes when the user can type a follow-up while it thinks', async ({ page }) => {
    await startThinking(page);
    await tabTo(page, '#live-demo-follow-up');
    await page.keyboard.type('And tomorrow?');
    await expect(page.locator('#live-demo-follow-up')).toHaveValue('And tomorrow?');
    await expectStatus(page, 'non-blocking', 'pass');
  });

  test('non-blocking: fails when Break it covers the page while thinking', async ({ page }) => {
    await openDemo(page, 'thinking-visibility');
    await setBroken(page, true);
    await runAgent(page);
    await expect(page.locator('.live-demo__overlay')).toBeVisible();
    await expectStatus(page, 'non-blocking', 'fail');
  });
});
