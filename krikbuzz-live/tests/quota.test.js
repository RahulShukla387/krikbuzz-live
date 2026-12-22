import { test } from 'node:test';
import assert from 'node:assert/strict';
import { provider, providers, safeReason } from '../server/src/ai/provider.js';
import { ask } from '../server/src/ai/match.js';
import { fresh, advance } from '../server/src/engine.js';
import { simulatorInterval } from '../server/src/app.js';

const env = { AI_PROVIDER: 'gemini', AI_API_KEY: 'fixture' };
const q = 'Who is the top scorer?';
const { state } = advance(fresh(), 4);
const reply = (content) => Response.json({ choices: [{ message: { content } }] });
for (const id of Object.keys(providers)) {
  test(id + ' fenced intent and custom model', async () => {
    const ai = provider({ ...env, AI_PROVIDER: id, AI_MODEL: ' custom-model ' }, async (_, opts) => {
      const body = JSON.parse(opts.body);
      assert.equal(body.model, 'custom-model');
      const data = JSON.parse(body.messages[1].content);
      assert.ok(data.ids.includes('top'));
      assert.equal(data.facts, undefined);
      return reply(' \n``` JSON\n{"intent":" TOP ","answer":"999"}\n``` ');
    });
    const result = await ask(state, q, ai, { strict: true });
    assert.equal(result.source, 'ai+scorecard');
    assert.match(result.answer, /Aarav Rao.*4 runs/);
    assert.doesNotMatch(result.answer, /999/);
  });
}
test('split text blocks', async () => {
  const ai = provider(env, async () =>
    reply([
      { type: 'text', text: '{"intent":' },
      { type: 'text', text: '"top"}' },
    ])
  );
  assert.equal((await ask(state, q, ai)).source, 'ai+scorecard');
});
for (const bad of [
  '{"intent":"Aarav Rao is the top scorer with 4 runs from 1 ball."}',
  '{"intent":"score"}',
  '{"intent":"constructor"}',
  '{}{}',
  'prefix {"intent":"top"}',
  '[{"intent":"top"}]',
  'null',
]) {
  test('reject ' + bad, async () => {
    const ai = provider(env, async () => reply(bad));
    await assert.rejects(ask(state, q, ai, { strict: true }));
    assert.equal((await ask(state, q, ai)).source, 'scorecard');
  });
}
for (const status of [429, 503]) {
  test(status + ' respects retry-after and exponential cooldown', async () => {
    let n = 0,
      clock = 0;
    const ai = provider(
      env,
      async () =>
        ++n <= 2
          ? new Response(null, { status, headers: { 'Retry-After': '45' } })
          : reply('{"intent":"top"}'),
      () => clock
    );
    const request = () => ask(state, q, ai, { strict: true });
    await assert.rejects(request(), new RegExp('HTTP ' + status));
    clock = 44999;
    await assert.rejects(request(), /cooldown/);
    assert.equal(n, 1);
    clock = 45000;
    await assert.rejects(request(), new RegExp('Provider HTTP ' + status));
    clock += 59999;
    await assert.rejects(request(), /cooldown/);
    clock++;
    assert.equal((await request()).source, 'ai+scorecard');
    assert.equal(n, 3);
  });
}
test('untrusted exception messages are redacted', () => {
  assert.equal(safeReason(Error('Provider HTTP 503 secret')), 'Provider or network error');
  assert.equal(safeReason(Error('Provider HTTP 503')), 'Provider HTTP 503');
});
test('simulator default and overrides', () => {
  assert.equal(simulatorInterval(), 4500);
  assert.equal(simulatorInterval('2500'), 2500);
  for (const invalid of ['', '0', '-1', '1.5', 'NaN', '2147483648'])
    assert.throws(() => simulatorInterval(invalid));
});
