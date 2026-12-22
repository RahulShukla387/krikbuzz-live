import test from 'node:test';
import assert from 'node:assert/strict';
import { signup, simulatorInterval } from '../server/src/app.js';
import { passwordProblem } from '../client/src/password.js';
import { advance, fresh, buckets, permits, pointsFor } from '../server/src/engine.js';
import { sequence } from '../server/src/hub.js';
import { update } from '../client/src/match.js';
import { ask, abusive, basicLine, commentary, highlights } from '../server/src/ai/match.js';
import { subscription } from '../server/src/push.js';
import { provider } from '../server/src/ai/provider.js';
test('M6 named batter from previous innings', async () => {
  const first = Array(10)
    .fill('W')
    .reduce((s, x) => advance(s, x).state, advance(fresh(), 4).state);
  const s = advance(first, 0).state;
  assert.match((await ask(s, 'Aarav Rao runs in previous innings')).answer, /Aarav Rao has 4 runs/);
  assert.equal((await ask(advance(s, 6).state, 'Who won?')).answer, 'Australia win by 10 wickets');
});
const valid = { name: 'Asha Singh', email: 'asha@example.org', password: 'A unique phrase 2026' };
for (const word of [
  '12345678',
  '123456789',
  'password',
  'password123',
  'qwerty123',
  '11111111',
  'letmein',
  'iloveyou',
  'admin',
  'welcome',
  'qwerty',
  'qwertyuiop',
  'abc123',
  'changeme',
  'football',
  'monkey',
  'dragon',
  'baseball',
  'sunshine',
  'passw0rd',
  'cricket',
  'abcd1234',
  'abcdefgh',
  'trustno1',
  'secret',
]) {
  for (const [kind, x] of Object.entries({
    base: word,
    upper: word.toUpperCase() + '!',
    padded: '  ' + word + '  ',
    suffix: word + '1234567890!',
    full: [...word].map((c) => String.fromCharCode(c.charCodeAt(0) + 65248)).join(''),
  })) {
    test('M1 compromised ' + word + ' ' + kind, () => assert.ok(passwordProblem(x, 8)));
  }
}
for (const [unit, size] of [
  ['a', 1],
  ['é', 2],
  ['界', 3],
  ['🌱', 4],
]) {
  for (const minimum of [8, 15, 18])
    for (const n of new Set([
      minimum - 1,
      minimum,
      minimum + 1,
      Math.floor(72 / size),
      Math.floor(72 / size) + 1,
    ])) {
      const value = 'Z' + unit.repeat(n - 1);
      test('M1 password scalar ' + size + ' bytes min ' + minimum + ' length ' + n, () =>
        assert.equal(!passwordProblem(value, minimum), n >= minimum && Buffer.byteLength(value) <= 72)
      );
    }
}
for (const [key, list] of Object.entries({
  name: [' ', '', '\n', '\t', '<b>', '>', '\u0000', '\u200b', 'A'.repeat(41), 123, null, {}, ['A']],
  email: [
    '@',
    'x@y',
    'user',
    'user@@domain.com',
    'foo@.net',
    'x@domain.',
    'x@localhost',
    'a b@c.org',
    'a..b@c.org',
    null,
    {},
    [],
    1,
  ],
  password: [false, null, {}, [], 0, 'x'.repeat(73), '界'.repeat(25)],
})) {
  for (const value of list)
    test('M1 reject ' + key + ' ' + JSON.stringify(value), () =>
      assert.equal(signup.safeParse({ ...valid, [key]: value }).success, false)
    );
}
for (const domain of ['example.org', 'example.co.in', 'company.dev', 'test.ac.uk', 'university.edu'])
  for (const local of ['Name', 'TEST.Fan', 'Alice+Cricket', 'A_B']) {
    test('M1 normalize ' + local + '@' + domain, () => {
      const email = local + '@' + domain;
      const parsed = signup.parse({ ...valid, email: ' ' + email + ' ', role: 'admin' });
      assert.equal(parsed.email, email.toLowerCase());
      assert.equal(parsed.role, undefined);
    });
  }
const play = (xs, s = fresh()) => xs.reduce((a, x) => advance(a, x).state, s);
for (const n of [8, 16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96, 104, 112, 120]) {
  for (const extra of [0, 1, 2, 3, 5, 7]) {
    test('M2 rate with ' + n + ' singles and ' + extra + ' wides', () => {
      const f = play([...Array(extra).fill('Wd'), ...Array(n).fill(1)]).frame;
      const numerator = (n + extra) * 600;
      const cents = Math.floor(numerator / n) + Number((numerator % n) * 2 >= n);
      assert.equal(f.runRate, cents / 100);
      assert.equal(f.ended, n === 120);
      assert.equal(f.extras, extra);
    });
  }
}
for (const inning of [1, 2])
  for (let over = 1; over <= 20; over++) {
    const s = play([...(inning === 2 ? Array(120).fill(6) : []), ...Array((over - 1) * 6).fill(0)]);
    const target = { innings: inning, over, cycleId: 1 };
    for (const extra of ['Wd', 'Nb'])
      test('M4 window ' + inning + '.' + over + ' first ' + extra, () => {
        assert.ok(permits(s, target));
        assert.equal(permits(s, { ...target, cycleId: 2 }), false);
        const after = advance(s, extra).state;
        assert.equal(permits(after, target), false);
        assert.ok(
          permits(
            after,
            over === 20
              ? { cycleId: inning, innings: 3 - inning, over: 1 }
              : { ...target, over: over + 1 }
          )
        );
      });
  }
for (const b of buckets)
  for (const runs of [0, 1, 5, 6, 10, 11, 36, 37, 48])
    test('M4 terminal over ' + runs + ' ' + b, () => {
      const s = play([...Array(runs).fill('Wd'), ...Array(6).fill(0)]);
      assert.equal(
        pointsFor(b, s.frame.completed[0].runs),
        { '0-5': [10, 3, 0], '6-10': [3, 10, 3], '11+': [0, 3, 10] }[b][
          runs <= 5 ? 0 : runs <= 10 ? 1 : 2
        ]
      );
    });
for (const n of [0, 1, 5, 6, 40, 99, 100, 101, 250, 999, 100000, Number.MAX_SAFE_INTEGER - 1]) {
  for (const [kind, value] of Object.entries({
    decimal: n + '.0',
    space: ' ' + n,
    exponent: n + 'e1',
    signed: '+' + n,
    negative: '-' + n,
    valid: String(n),
    padded: '00' + n,
  })) {
    test('M3 cursor ' + kind + ' ' + n, () =>
      assert.equal(sequence(value), ['valid', 'padded'].includes(kind) ? n : null)
    );
  }
}
for (const n of [1, 2, 6, 10, 20, 50, 99, 100, 101, 110, 160, 200]) {
  test('M3 replay duplicate and delayed commentary ' + n, () => {
    let d = { recent: [] };
    for (let seq = 1; seq <= n; seq++) d = update(d, { type: 'ball', seq, cycleId: 2 });
    d = update(d, { type: 'ball', seq: n, cycleId: 2 });
    d = update(d, { type: 'commentary', seq: 1, commentary: 'first' });
    assert.equal(d.recent.length, Math.min(n, 100));
    assert.equal(d.recent.filter((b) => b.commentary).length, Number(n <= 100));
  });
}
for (const word of [
  'idiot',
  'moron',
  'stupid',
  'scum',
  'bastard',
  'loser',
  'dumbass',
  'asshole',
  'chutiya',
  'shit',
  'bhenchod',
  'harami',
  'madarchod',
]) {
  for (const sep of ['.', '_', '-', '*', '\u200d', '\u2060', ' ']) {
    test('M5 ' + word + ' separator ' + sep.codePointAt(0), () =>
      assert.ok(abusive('You ' + [...word].join(sep)))
    );
  }
}
for (const phrase of [
  'killer yorker',
  'dropped catch',
  'what a shot',
  'he is out',
  'attack the stumps',
  'shot selection',
  'a cracking six',
  'Go India',
  'great strike',
  'bouncer',
  'hit wicket',
  'beautiful delivery',
  'kya shot hai',
  'शानदार छक्का',
])
  test('M5 allow ' + phrase, () => assert.equal(abusive(phrase), false));
for (const runs of [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 15, 18, 24, 30, 36]) {
  const first = play([...Array(runs).fill(1), ...Array(10).fill('W')]);
  const s = advance(first, 0).state;
  for (const [question, expected] of Object.entries({
    'previous innings score': 'IND ' + runs + '/10',
    'first innings score': 'IND ' + runs + '/10',
    'second innings score': 'AUS 0/0',
    'match summary': 'IND ' + runs + '/10',
    'target score': 'Target ' + (runs + 1) + '.',
    'runs remaining': runs + 1 + ' runs',
    'balls left': '119 balls',
    'last delivery': 'recent deliveries: 0',
    'required rate': 'Required rate',
    'match status': 'AUS 0/0',
  })) {
    test('M6 ' + question + ' after ' + runs, async () =>
      assert.ok((await ask(s, question)).answer.includes(expected))
    );
  }
  for (const extra of ['Wd', 'Nb'])
    test('M6 terminal ' + extra + ' after ' + runs, async () => {
      let tie = play(Array(runs).fill(1), first);
      if (!runs) tie = first;
      const e = advance(tie, extra).event;
      assert.ok(e.inningsEnded);
      assert.doesNotMatch(basicLine(e), /follows|again/);
      await assert.rejects(
        commentary(e, { request: async () => ({ lead: 'No-ball.', detail: 'A free hit follows' }) })
      );
    });
  for (const picks of [
    [0, 1, 2],
    [4, 3, 0],
    [0, 0, 0],
  ])
    test('G2 factual ' + runs + ' ' + picks, async () => {
      const r = await highlights(first.frame, { request: async () => ({ picks }) });
      assert.equal(new Set(r.lines).size, 3);
      assert.ok(r.lines.includes('IND finished on ' + runs + '/10.'));
      assert.equal(r.source, picks[1] ? 'ai' : 'scorecard');
    });
}
for (const host of [
  'fcm.googleapis.com',
  'push.services.mozilla.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com',
  'wns.notify.windows.com',
]) {
  for (const [variant, endpoint] of Object.entries({
    official: 'https://' + host + '/id',
    http: 'http://' + host,
    port: 'https://' + host + ':3000',
    suffix: 'https://' + host + '.example.com',
    credentials: 'https://user@' + host,
  })) {
    test('B1 ' + host + ' ' + variant, () =>
      assert.equal(
        subscription.safeParse({ endpoint, keys: { auth: 'x'.repeat(22), p256dh: 'x'.repeat(87) } })
          .success,
        variant === 'official'
      )
    );
  }
}
for (const ms of [1, 100, 2500, 3000, 4500, 4999, 5000, 60000, 2147483647])
  test('M7 tick ' + ms, () => assert.equal(simulatorInterval(String(ms)), ms));
for (const ms of [null, '', ' ', 'NaN', -1, -99, '150.5', Infinity, '4s', 2147483648])
  test('M7 bad tick ' + ms, () => assert.throws(() => simulatorInterval(ms)));
for (const id of ['gemini', 'groq', 'openrouter'])
  for (const reason of ['length', 'content_filter', 'tool_calls', 'error'])
    test('M6 reject incomplete ' + id + ' ' + reason, async () => {
      const ai = provider({ AI_PROVIDER: id, AI_API_KEY: 'mock' }, async () =>
        Response.json({ choices: [{ finish_reason: reason, message: { content: '{"allowed":true}' } }] })
      );
      await assert.rejects(ai.request('', {}), /Incomplete/);
    });
