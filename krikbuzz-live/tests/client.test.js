import test from 'node:test';
import assert from 'node:assert/strict';
import { update } from '../client/src/match.js';
const data = {
  state: { cycleId: 1, seq: 2 },
  messages: [],
  leaderboard: [{ name: 'Fan', points: 10 }],
  reports: [],
  recent: [
    { seq: 2, cycleId: 1 },
    { seq: 1, cycleId: 1 },
  ],
};
test('client associates delayed commentary with the original delivery', () => {
  const d = update(data, { type: 'commentary', seq: 1, commentary: 'Boundary.' });
  assert.equal(d.recent[1].commentary, 'Boundary.');
  assert.equal(d.recent[0].commentary, undefined);
});
test('client ignores previous cycle rankings', () => {
  const s = update(data, { type: 'state', state: { cycleId: 2 } });
  const old = update(s, { type: 'leaderboard', cycleId: 1, leaderboard: data.leaderboard });
  assert.deepEqual(old.leaderboard, []);
});
test('client drops old cycle deliveries on the first ball', () => {
  const d = update(data, { type: 'ball', seq: 3, cycleId: 2 });
  assert.equal(d.recent.length, 1);
  assert.equal(d.recent[0].seq, 3);
});
test('repeated chat IDs only appear once', () => {
  const e = { type: 'chat', message: { id: 7, text: 'Hello' } };
  assert.equal(update(update(data, e), e).messages.length, 1);
});
test('delivery feed is bounded in a long-running tab', () => {
  let d = data;
  for (let seq = 3; seq < 360; seq++) d = update(d, { type: 'ball', seq, cycleId: 1 });
  assert.equal(d.recent.length, 100);
  assert.equal(d.recent[0].seq, 359);
});
