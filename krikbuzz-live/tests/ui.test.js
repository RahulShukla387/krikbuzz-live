import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { localMongo, openDatabase } from '../server/src/database.js';
import { start } from '../server/src/app.js';
import { randomUUID } from 'node:crypto';
let mongo, store, app, browser, page;
const errors = [];
const button = (name) => page.getByRole('button', { name, exact: true });
const field = (name) => page.getByLabel(name, { exact: true });
before(async () => {
  mongo = await localMongo(true);
  store = await openDatabase(mongo.uri);
  app = await start({ store, secret: randomUUID() });
  await app.tick(4);
  browser = await chromium.launch();
  page = await browser.newPage();
  page.setDefaultTimeout(6000);
  page.on('pageerror', (err) => errors.push(err.name));
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        this.onresult({ results: [[{ transcript: 'Top scorer?' }]] });
        this.onend();
      }
      abort() {}
    };
  });
  await page.goto(app.url);
  await page.locator('.live:not(.off)').waitFor();
  await page.evaluate(() => document.fonts.ready.then(() => true));
});
after(async () => {
  await browser?.close();
  await app?.close();
  await store?.close();
  await mongo?.stop();
});
for (const width of [320, 375, 390, 414, 768, 1024, 1440, 1920]) {
  test('M7 keyboard skip ' + width, async () => {
    await page.setViewportSize({ width, height: 844 });
    await page.locator('.skip').focus();
    await page.keyboard.press('Enter');
    assert.equal(new URL(page.url()).hash, '#main');
  });
  test('M7 nav collision ' + width, async () => {
    assert.ok(
      await page
        .locator('nav button')
        .evaluateAll((nodes) =>
          nodes.every(
            (n, i) =>
              !i || n.getBoundingClientRect().left >= nodes[i - 1].getBoundingClientRect().right - 1
          )
        )
    );
  });
  test('M7 modal keyboard escape ' + width, async () => {
    await button('Sign in').click();
    assert.ok(
      await page.evaluate(() => document.querySelector('dialog').contains(document.activeElement))
    );
    await page.keyboard.press('Escape');
    await page.locator('dialog').waitFor({ state: 'detached' });
  });
  test('M7 registration bounds ' + width, async () => {
    await button('Sign in').click();
    await button('New here? Create an account').click();
    assert.equal(await page.locator('dialog input').count(), 4);
    assert.ok(
      await page
        .locator('dialog input')
        .evaluateAll((nodes) =>
          nodes.every((n) => n.labels.length && n.getBoundingClientRect().right <= innerWidth)
        )
    );
    await button('Close').click();
  });
  test('M7 composer accessible ' + width, async () => {
    assert.ok(await field('Chat message').isVisible());
    assert.ok(await button('Send').isDisabled());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  });
}
test('M1 browser registration, mismatched password and profile', async () => {
  await button('Sign in').click();
  await button('New here? Create an account').click();
  await field('Display name').fill('Asha');
  await field('Email').fill('asha@v2.example');
  const password = randomUUID();
  await field('Password').fill(password);
  await field('Confirm password').fill('different');
  await button('Create account').click();
  await page.getByText('Passwords must match.').waitFor();
  await field('Confirm password').fill(password);
  await button('Create account').click();
  await button('Asha').click();
  await page.getByText(/Email unverified/).waitFor();
  await button('Close').click();
});
test('B3 mock speech preview waits for confirmation and submits', async () => {
  const sent = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/ask')) sent.push(r.postDataJSON());
  });
  await button('Ask the match').click();
  await button('Voice input').click();
  assert.equal(await field('Ask the match').inputValue(), 'Top scorer?');
  assert.equal(sent.length, 0);
  await button('Send').click();
  await page.getByText(/top scorer with/).waitFor();
  assert.deepEqual(sent, [{ question: 'Top scorer?' }]);
});
test('B2 cached score, offline status, recovery and fresh score', async () => {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.context().setOffline(true);
  try {
    await page.reload();
    await page.locator('.warning').waitFor();
    assert.match(await page.locator('.score').first().textContent(), /^4\/0/);
    await app.tick(2);
  } finally {
    await page.context().setOffline(false);
  }
  await page.locator('.live:not(.off)').waitFor();
  await page.waitForFunction(() => document.querySelector('.score').textContent.startsWith('6/0'));
});
test('M3 reconnect without reload restores secondary panels', async () => {
  const u = await fetch(app.url + '/api/auth/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Another', email: 'other@ui.example', password: randomUUID() }),
  }).then((r) => r.json());
  await page.context().setOffline(true);
  try {
    await page.locator('.warning').waitFor();
    const res = await fetch(app.url + '/api/matches/demo/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + u.token },
      body: JSON.stringify({ text: 'While away' }),
    });
    assert.equal(res.status, 201);
    await app.tick(1);
  } finally {
    await page.context().setOffline(false);
  }
  await page.locator('.live:not(.off)').waitFor();
  await page.getByText('While away').waitFor();
});
test('M1 profile logout clears stored session', async () => {
  await button('Asha').click();
  await button('Sign out everywhere').click();
  await button('Sign in').waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.getItem('kb-session')), null);
});
test('M7 no page exceptions', () => assert.deepEqual(errors, []));
