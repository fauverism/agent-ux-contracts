/*
 * approval-gate live checks. For every MUST, one test proves the check passes
 * under correct use (real keyboard input) and one proves it fails when a host
 * violates the rule. A check that cannot be made to fail is not a check.
 */
import { expect, test, type Page } from '@playwright/test';
import { expectStatus, focused, openDemo, runAgent, setBroken, tabTo } from './helpers';

const APPROVE = '.approval-gate__approve';

async function openGate(page: Page) {
  await openDemo(page, 'approval-gate');
  await runAgent(page);
  await expect(page.locator(APPROVE)).toBeVisible();
}

async function approveByKeyboard(page: Page) {
  await tabTo(page, APPROVE);
  await page.keyboard.press('Enter');
}

test.describe('approval-gate', () => {
  test('explicit-consent: passes when the user activates Approve', async ({ page }) => {
    await openGate(page);
    await approveByKeyboard(page);
    await expectStatus(page, 'explicit-consent', 'pass');
    await expect(page.locator('.live-demo__received')).toBeVisible();
  });

  test('explicit-consent: passes when the user rejects and nothing runs', async ({ page }) => {
    await openGate(page);
    await tabTo(page, '.approval-gate__reject');
    await page.keyboard.press('Enter');
    await expectStatus(page, 'explicit-consent', 'pass');
    await expect(page.locator('.live-demo__received')).toHaveCount(0);
  });

  test('explicit-consent: fails when script approves without a user gesture', async ({ page }) => {
    await openGate(page);
    await page.evaluate((sel) => document.querySelector<HTMLElement>(sel)!.click(), APPROVE);
    await expectStatus(page, 'explicit-consent', 'fail');
  });

  test('accurate-preview: passes when the executed payload equals the preview', async ({ page }) => {
    await openGate(page);
    await approveByKeyboard(page);
    await expectStatus(page, 'accurate-preview', 'pass');
    const shown = await page.locator('.approval-gate pre').textContent();
    await expect(page.locator('.live-demo__received')).toHaveText(shown ?? '');
  });

  test('accurate-preview: fails when the preview differs from what runs', async ({ page }) => {
    await openGate(page);
    await page.evaluate(() => {
      const pre = document.querySelector('.approval-gate pre')!;
      pre.textContent = (pre.textContent ?? '').replace('"hard_delete": true', '"hard_delete": false');
    });
    await approveByKeyboard(page);
    await expectStatus(page, 'accurate-preview', 'fail');
  });

  test('no-preselected-approve: passes when focus stays put as the gate opens', async ({ page }) => {
    await openGate(page);
    await expectStatus(page, 'no-preselected-approve', 'pass');
    expect(await focused(page, APPROVE)).toBe(false);
  });

  test('no-preselected-approve: still passes when the user tabs to Approve', async ({ page }) => {
    await openGate(page);
    await tabTo(page, APPROVE);
    await expectStatus(page, 'no-preselected-approve', 'pass');
  });

  test('no-preselected-approve: fails when Break it focuses Approve', async ({ page }) => {
    await openDemo(page, 'approval-gate');
    await setBroken(page, true);
    await runAgent(page);
    await expect(page.locator(APPROVE)).toBeFocused();
    await expectStatus(page, 'no-preselected-approve', 'fail');
  });

  test('irreversible-labeled: passes when the summary says it cannot be undone', async ({ page }) => {
    await openGate(page);
    await expectStatus(page, 'irreversible-labeled', 'pass');
  });

  test('irreversible-labeled: fails when the label is removed', async ({ page }) => {
    await openGate(page);
    await page.evaluate(() => document.querySelector('.approval-gate__irreversible')!.remove());
    await expectStatus(page, 'irreversible-labeled', 'fail');
  });

  test('controls-accessible: passes with distinct names that name the action', async ({ page }) => {
    await openGate(page);
    await expectStatus(page, 'controls-accessible', 'pass');
  });

  test('controls-accessible: fails when Approve is renamed to a generic label', async ({ page }) => {
    await openGate(page);
    await page.evaluate((sel) => document.querySelector(sel)!.setAttribute('aria-label', 'OK'), APPROVE);
    await expectStatus(page, 'controls-accessible', 'fail');
  });

  test('gate-announced: passes when a polite region announces the gate', async ({ page }) => {
    await openGate(page);
    await expectStatus(page, 'gate-announced', 'pass');
  });

  test('gate-announced: fails when the live region is silenced', async ({ page }) => {
    await openGate(page);
    await page.evaluate(() => {
      const region = document.querySelector('.approval-gate [role="status"]')!;
      region.removeAttribute('role');
      region.setAttribute('aria-live', 'off');
    });
    await expectStatus(page, 'gate-announced', 'fail');
  });
});
