import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advance,
  fresh,
  rate,
  overs,
  pointsFor,
  bucketFor,
  buckets,
  nextWindow,
  permits,
  outcomes,
  draw,
} from '../server/src/engine.js';
import { sequence } from '../server/src/hub.js';

// 120 legal-ball positions. Check the cricket notation, over number, crossing
// six-ball boundaries, and rate against an independent quotient calculation.
for (let n = 1; n <= 120; n++)
  test('scorecard at legal delivery ' + n, () => {
    let state = fresh(),
      runs = 0;
    for (let i = 1; i <= n; i++) {
      const x = [0, 1, 2, 3, 4, 6][i % 6];
      runs += x;
      if (i % 7 === 0) {
        state = advance(state, 'Wd').state;
        runs++;
      }
      const { state: s, event: e } = advance(state, x);
      state = s;
      assert.equal(e.seq, i + Math.floor(i / 7));
    }
    const f = state.frame;
    assert.equal(f.legalBalls, n);
    assert.equal(f.overs, Math.trunc(n / 6) + '.' + (n % 6));
    assert.equal(f.runs, runs);
    assert.ok(Math.abs(f.runRate - runs / (n / 6)) <= 0.005001);
    assert.equal(f.completed.length, Math.floor(n / 6));
    assert.equal(f.ended, n === 120);
  });
for (const b of buckets)
  for (let n = 0; n <= 40; n++)
    test('pick ' + b + ' when over makes ' + n, () => {
      const rubric = { '0-5': [10, 3, 0], '6-10': [3, 10, 3], '11+': [0, 3, 10] };
      assert.equal(pointsFor(b, n), rubric[b][n < 6 ? 0 : n < 11 ? 1 : 2]);
    });
// All ordered pairs, including two extras, a wide following a free hit,
// back-to-back wickets and odd runs on the last delivery of an over.
for (const prior of [0, 4, 5])
  for (const a of outcomes)
    for (const b of outcomes)
      test('pair after ' + prior + ' dots — ' + a + ' then ' + b, () => {
        let s = fresh();
        for (let i = 0; i < prior; i++) s = advance(s, 0).state;
        const start = structuredClone(s);
        const mid = advance(s, a).state;
        assert.deepEqual(s, start);
        const { state, event } = advance(mid, b);
        const f = state.frame;
        const v = (x) => (typeof x === 'number' ? x : x === 'W' ? 0 : 1);
        const extras = [a, b].filter((x) => ['Wd', 'Nb'].includes(x)).length;
        const wickets = Number(a === 'W') + Number(b === 'W' && a !== 'Nb');
        assert.equal(f.wickets, wickets);
        assert.equal(f.runs, v(a) + v(b));
        assert.equal(f.extras, extras);
        assert.equal(f.legalBalls, prior + 2 - extras);
        assert.equal(f.batters.filter((p) => p.out).length, wickets);
        assert.equal(
          f.batters.reduce((n, p) => n + p.runs, 0),
          f.runs - extras
        );
        assert.equal(
          f.bowlers.reduce((n, p) => n + p.balls, 0),
          f.legalBalls
        );
        assert.equal(
          f.bowlers.reduce((n, p) => n + p.runs, 0),
          f.runs
        );
        assert.equal(f.completed.reduce((n, p) => n + p.runs, 0) + f.overRuns, f.runs);
        assert.equal(f.freeHit, b === 'Nb' || (b === 'Wd' && a === 'Nb'));
        assert.equal(event.seq, prior + 2);
        assert.equal(event.ball, 1 + ((prior + Number(!['Wd', 'Nb'].includes(a))) % 6));
        assert.notEqual(f.striker, f.partner);
        assert.equal(f.batters[f.striker].out, false);
      });
for (let over = 1; over <= 20; over++)
  for (const first of [0, 'Wd', 'Nb', 'W', 6])
    test('lock over ' + over + ' on ' + first, () => {
      let s = fresh();
      for (let i = 0; i < (over - 1) * 6; i++) s = advance(s, 0).state;
      const open = { cycleId: 1, innings: 1, over };
      assert.ok(permits(s, open));
      const after = advance(s, first).state;
      assert.ok(!permits(after, open));
      assert.deepEqual(
        nextWindow(after),
        over === 20 ? { cycleId: 1, innings: 2, over: 1 } : { ...open, over: over + 1 }
      );
    });
for (let seed = 1; seed <= 40; seed++)
  test('seeded T20 simulation ' + seed + ' survives a complete cycle', () => {
    let s = fresh(),
      x = seed,
      firstTotal;
    const rng = () => (x = (x * 16807) % 2147483647) / 2147483647;
    while (!s.finished) {
      const { state, event: e } = advance(s, draw(rng));
      s = state;
      assert.equal(e.score.runs, s.frame.runs);
      if (e.inningsEnded && e.innings === 1) firstTotal = e.score.runs;
      assert.ok(s.seq < 450);
      assert.ok(s.frame.legalBalls <= 120);
      assert.ok(s.frame.wickets <= 10);
      assert.equal(
        s.frame.batters.reduce((n, p) => n + p.balls, 0),
        s.frame.legalBalls
      );
      assert.equal(
        s.frame.wickets,
        s.frame.bowlers.reduce((n, p) => n + p.wickets, 0)
      );
    }
    assert.equal(s.first.runs, firstTotal);
    assert.ok(s.frame.runs > firstTotal || s.frame.wickets === 10 || s.frame.legalBalls === 120);
    assert.match(
      s.result,
      s.frame.runs > firstTotal ? /^Australia/ : s.frame.runs === firstTotal ? /tied/ : /^India/
    );
    const next = advance(s, 1).state;
    assert.equal(next.cycleId, 2);
    assert.equal(next.seq, s.seq + 1);
    assert.equal(next.innings, 1);
    assert.equal(next.frame.runs, 1);
    assert.equal(next.first, null);
  });
for (const raw of [
  '-1',
  '+2',
  '1.3',
  '123abc',
  'e3',
  ' 1',
  '1e3',
  'Infinity',
  '',
  '9007199254740992',
  ['1'],
  {},
])
  test('bad cursor ' + JSON.stringify(raw), () => assert.equal(sequence(raw), null));
for (const x of [-1, NaN, 1.2, Infinity, '5', null])
  test('invalid runs ' + String(x), () => assert.throws(() => bucketFor(x)));
test('zero-ball rate and notation', () => {
  assert.equal(rate(2, 0), 0);
  assert.equal(overs(0), '0.0');
});
test('two innings ending in a tie', () => {
  let s = fresh();
  for (let i = 0; i < 20; i++) s = advance(s, 'W').state;
  assert.equal(s.result, 'Match tied');
});
test('winning extra ends the chase without a legal ball', () => {
  let s = fresh();
  for (let i = 0; i < 10; i++) s = advance(s, 'W').state;
  const { event, state } = advance(s, 'Wd');
  assert.equal(event.score.legalBalls, 0);
  assert.equal(event.overEnded, true);
  assert.equal(state.result, 'Australia win by 10 wickets');
});
test('odd final run and change of ends cancel', () => {
  let s = fresh();
  for (let i = 0; i < 5; i++) s = advance(s, 0).state;
  assert.equal(advance(s, 1).state.frame.striker, 0);
});
