// Records a ~60 second walkthrough of each live contract demo, for posts.
//   npm run build && npm run capture        → site/captures/<id>.webm (+ .mp4 if ffmpeg is on PATH)
// Choreography per demo: a correct run, Break it and the failing check, then
// recovery. A caption bar (added by this script, not part of the site)
// narrates each step. Uses the chrome-free embed view so the whole panel fits.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, renameSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const PORT = Number(process.env.PORT ?? 4318);
const BASE = `http://localhost:${PORT}`;
const OUT = fileURLToPath(new URL('../captures/', import.meta.url));
const SIZE = { width: 1280, height: 960 };
const only = process.argv.slice(2);

const server = spawn(process.execPath, [fileURLToPath(new URL('./static-server.mjs', import.meta.url))], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: 'ignore',
});
await new Promise((r) => setTimeout(r, 600));

const pause = (page, ms) => page.waitForTimeout(ms);

async function caption(page, text) {
  await page.evaluate((t) => {
    let bar = document.getElementById('capture-caption');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'capture-caption';
      bar.setAttribute('aria-hidden', 'true');
      Object.assign(bar.style, {
        position: 'fixed', left: '0', right: '0', bottom: '0', zIndex: '10',
        padding: '14px 20px', background: 'var(--ink)', color: 'var(--paper)',
        font: '600 20px/1.35 var(--font-text)',
      });
      document.body.append(bar);
      document.body.style.paddingBottom = '72px';
    }
    bar.textContent = t;
  }, text);
}

async function tabTo(page, selector, max = 40) {
  for (let i = 0; i < max; i += 1) {
    if (await page.evaluate((s) => document.activeElement?.matches(s) ?? false, selector)) return;
    await page.keyboard.press('Tab');
    await pause(page, 220);
  }
}

async function toggleBreak(page) {
  await tabTo(page, '.live-demo__break');
  await pause(page, 400);
  await page.keyboard.press('Space');
}

const SCRIPTS = {
  'approval-gate': async (page) => {
    await caption(page, 'Approval Gate: an agent wants to delete 14 CRM records. Six MUST rules, checked live.');
    await pause(page, 6500);
    await caption(page, 'Run the agent with the keyboard. The gate opens; focus stays on Run agent.');
    await tabTo(page, '.live-demo__run');
    await page.keyboard.press('Enter');
    await pause(page, 4000);
    await caption(page, 'Inspect exactly what will run.');
    await tabTo(page, '.approval-gate__detail-toggle');
    await page.keyboard.press('Enter');
    await pause(page, 3500);
    await caption(page, 'Approve on purpose. The payload that ran is checked against the preview, byte for byte.');
    await tabTo(page, '.approval-gate__approve');
    await pause(page, 900);
    await page.keyboard.press('Enter');
    await pause(page, 6000);
    await caption(page, 'Now Break it: the host calls focus() on Approve when the gate opens.');
    await toggleBreak(page);
    await pause(page, 3000);
    await tabTo(page, '.live-demo__run');
    await page.keyboard.press('Enter');
    await pause(page, 1500);
    await caption(page, 'no-preselected-approve fails. One stray Enter would delete 14 records.');
    await pause(page, 7000);
    await caption(page, 'Reject with Escape. Nothing executed.');
    await page.keyboard.press('Escape');
    await pause(page, 4000);
    await caption(page, 'Break it off, run again: every check passes.');
    await toggleBreak(page);
    await pause(page, 1500);
    await tabTo(page, '.live-demo__run');
    await page.keyboard.press('Enter');
    await pause(page, 2500);
    await tabTo(page, '.approval-gate__approve');
    await page.keyboard.press('Enter');
    await pause(page, 4000);
    await caption(page, 'The contract is the source of truth. The checks prove it in the browser.');
    await pause(page, 8000);
  },

  'streaming-response': async (page) => {
    await caption(page, 'Streaming Response: five MUST rules, checked live while an answer streams.');
    await pause(page, 7000);
    await caption(page, 'Ask, then let it finish. Completion is announced; focus never moves.');
    await tabTo(page, '.live-demo__run');
    await page.keyboard.press('Enter');
    await pause(page, 8500);
    await caption(page, 'Ask again, and stop it halfway with the keyboard.');
    await tabTo(page, '.live-demo__run');
    await page.keyboard.press('Enter');
    await pause(page, 1500);
    await tabTo(page, '.streaming-response__stop');
    await pause(page, 900);
    await page.keyboard.press('Enter');
    await caption(page, 'The server keeps sending for 1.2 s. None of it renders. Focus lands on the output, not the page.');
    await pause(page, 7000);
    await caption(page, 'Now Break it: on Stop, the host hides the half-finished answer.');
    await toggleBreak(page);
    await pause(page, 2500);
    await tabTo(page, '.live-demo__run');
    await page.keyboard.press('Enter');
    await pause(page, 2000);
    await tabTo(page, '.streaming-response__stop');
    await page.keyboard.press('Enter');
    await pause(page, 600);
    await caption(page, 'partial-preserved fails. The user stopped it. The partial answer was still theirs.');
    await pause(page, 7000);
    await caption(page, 'Break it off: the partial answer stays, and the check passes.');
    await toggleBreak(page);
    await pause(page, 1200);
    await tabTo(page, '.live-demo__run');
    await page.keyboard.press('Enter');
    await pause(page, 2000);
    await tabTo(page, '.streaming-response__stop');
    await page.keyboard.press('Enter');
    await pause(page, 4500);
    await caption(page, 'The contract is the source of truth. The checks prove it in the browser.');
    await pause(page, 9000);
  },

  'thinking-visibility': async (page) => {
    await caption(page, 'Thinking Visibility: the model shows its working notes. Four MUST rules, checked live.');
    await pause(page, 7500);
    await caption(page, 'Ask. While it thinks, the rest of the page stays usable: type a follow-up.');
    await tabTo(page, '.live-demo__run');
    await page.keyboard.press('Enter');
    await pause(page, 800);
    await tabTo(page, '#live-demo-follow-up');
    await page.keyboard.type('And tomorrow morning?', { delay: 90 });
    await pause(page, 5000);
    await caption(page, 'Each phase is announced. Notes collapse once the answer is in; the toggle reports its state.');
    await pause(page, 4000);
    await tabTo(page, '.thinking-visibility__disclosure');
    await page.keyboard.press('Enter');
    await pause(page, 3500);
    await caption(page, 'Now Break it: while it thinks, the host covers the page with an overlay.');
    await toggleBreak(page);
    await pause(page, 2500);
    await tabTo(page, '.live-demo__run');
    await page.keyboard.press('Enter');
    await pause(page, 1500);
    await caption(page, 'non-blocking fails. The follow-up field is unreachable until the model is done.');
    await pause(page, 9500);
    await caption(page, 'Break it off, ask again: the page stays usable and every check passes.');
    await toggleBreak(page);
    await pause(page, 1200);
    await tabTo(page, '.live-demo__run');
    await page.keyboard.press('Enter');
    await pause(page, 7000);
    await caption(page, 'The contract is the source of truth. The checks prove it in the browser.');
    await pause(page, 11000);
  },
};

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [id, script] of Object.entries(SCRIPTS)) {
    if (only.length && !only.includes(id)) continue;
    const context = await browser.newContext({
      viewport: SIZE,
      recordVideo: { dir: OUT, size: SIZE },
      colorScheme: 'light',
    });
    const page = await context.newPage();
    await page.goto(`${BASE}/demos/${id}/embed/`);
    await page.waitForSelector('.live-demo__run');
    const started = Date.now();
    await script(page);
    const video = page.video();
    await context.close();
    const raw = await video.path();
    const webm = `${OUT}${id}.webm`;
    renameSync(raw, webm);
    const seconds = Math.round((Date.now() - started) / 1000);
    console.error(`capture: ${id} → ${webm} (~${seconds}s)`);
    if (spawnSync('ffmpeg', ['-version']).status === 0) {
      const mp4 = `${OUT}${id}.mp4`;
      spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', mp4]);
      if (existsSync(mp4)) console.error(`capture: ${id} → ${mp4}`);
    }
  }
} finally {
  await browser.close();
  server.kill();
}
