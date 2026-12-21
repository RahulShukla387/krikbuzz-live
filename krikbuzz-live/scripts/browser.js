// Optional end-to-end test. Uses a private, temporary Mongo and no real API key.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { localMongo, openDatabase } from '../server/src/database.js';
import { start } from '../server/src/app.js';
const db = await localMongo(true);
let store, app, browser;
try {
  store = await openDatabase(db.uri);
  app = await start({ store, secret: 'test-only-'.repeat(4) });
  for (const x of [1, 4, 0, 0, 1, 2, 1, 0, 4, 6, 'W', 1, 4, 0, 1, 6]) await app.tick(x);
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const context = await browser.newContext({ viewport: { width: 1366, height: 940 } });
  const p = await context.newPage(),
    errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(6000);
  const button = (name) => p.getByRole('button', { name, exact: true });
  const snap = async (name) => {
    if (process.env.SCREEN_DIR)
      await p.screenshot({ path: resolve(process.env.SCREEN_DIR, name + '.png') });
  };
  await p.goto(app.url);
  await p.locator('.live:not(.off)').waitFor();
  await p.evaluate(() => document.fonts.ready);
  await snap('desktop');
  for (const width of [1280, 945, 780, 600, 390, 360, 320]) {
    await p.setViewportSize({ width, height: 844 });
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      width,
      'horizontal overflow at ' + width
    );
    if (width === 390) await snap('mobile');
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await button('Sign in').click();
  await button('Try shared demo fan').click();
  await button('Demo Fan').waitFor();
  await p.locator('.buckets button').nth(1).click();
  await button('Lock prediction').click();
  await button('Prediction locked').waitFor();
  await p.getByLabel('Chat message').fill('Nice batting!');
  await button('Send').click();
  await p.getByText('Nice batting!').waitFor();
  await p.getByLabel('Chat message').fill('You idiot');
  await button('Send').click();
  await p.getByText('Keep the conversation respectful.').waitFor();
  await button('Ask the match').click();
  await button('Top scorer?').click();
  await p.getByText(/top scorer with|share the lead/).waitFor();
  await snap('fans');
  await button('Scorecard').click();
  await p.getByRole('columnheader', { name: 'Batting' }).waitFor();
  await snap('scorecard');
  for (const n of [1, 1, 1, 1, 1, 1, 1, 1]) await app.tick(n);
  await button('Leaderboard').click();
  await p.locator('.leaders table').first().getByText('Demo Fan', { exact: false }).waitFor();
  await button('Live match').click();
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await context.setOffline(true);
  await p.reload();
  await p.locator('.warning').waitFor();
  await button('Scorecard').click();
  await p.getByRole('columnheader', { name: 'Batting' }).waitFor();
  await snap('offline');
  await context.setOffline(false);
  await p.locator('.live:not(.off)').waitFor();
  assert.deepEqual(errors, []);
  console.log(
    'Chromium passed • 7 widths, login, prediction, chat, abuse, Q&A, scorecard, live leaderboard, offline reload, return online'
  );
} finally {
  await browser?.close();
  await app?.close();
  await store?.close();
  await db.stop();
}
