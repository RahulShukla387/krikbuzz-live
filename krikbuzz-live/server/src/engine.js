// Pure T20 simulation. Overs exposed to the prediction API are 1 through 20.
export const players = {
  IND: [
    'Aarav Rao',
    'Dev Shah',
    'Ishan Sen',
    'Karan Gill',
    'Arjun Roy',
    'Manav Das',
    'Amit Jain',
    'Ravi Paul',
    'Vikram Iyer',
    'Neel Khan',
    'Sam Dutt',
  ],
  AUS: [
    'Max Bell',
    'Josh Cole',
    'Jack Lewis',
    'Sam Hall',
    'Finn King',
    'Luke Stone',
    'Will Ward',
    'Jay West',
    'Tom Green',
    'Dan Marsh',
    'Ben Ross',
  ],
};
export const buckets = ['0-5', '6-10', '11+'];
export const outcomes = [0, 1, 2, 3, 4, 6, 'W', 'Wd', 'Nb'];
const weighted = [
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  3,
  4,
  4,
  4,
  4,
  6,
  6,
  'W',
  'Wd',
  'Nb',
];
export function draw(random = Math.random) {
  return weighted[Math.floor(random() * weighted.length)];
}
export const overs = (n) => Math.floor(n / 6) + '.' + (n % 6);
export const rate = (runs, balls) => (balls ? Number(((6 * runs) / balls).toFixed(2)) : 0);
export function bucketFor(n) {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('Invalid runs');
  return n <= 5 ? buckets[0] : n <= 10 ? buckets[1] : buckets[2];
}
export function pointsFor(bucket, runs) {
  if (!buckets.includes(bucket)) throw new RangeError('Invalid bucket');
  return [10, 3, 0][Math.abs(buckets.indexOf(bucket) - buckets.indexOf(bucketFor(runs)))];
}
export function frame(innings = 1) {
  const team = innings === 1 ? 'IND' : 'AUS';
  const opponent = innings === 1 ? 'AUS' : 'IND';
  return {
    team,
    opponent,
    runs: 0,
    wickets: 0,
    extras: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    batters: players[team].map((name) => ({ name, runs: 0, balls: 0, fours: 0, sixes: 0, out: false })),
    bowlers: players[opponent].slice(-5).map((name) => ({ name, runs: 0, balls: 0, wickets: 0 })),
    striker: 0,
    partner: 1,
    overRuns: 0,
    thisOver: [],
    completed: [],
    ended: false,
    freeHit: false,
  };
}
export function fresh(seq = 0, cycleId = 1) {
  return {
    id: 'demo',
    seq,
    cycleId,
    innings: 1,
    first: null,
    frame: frame(),
    finished: false,
    result: null,
  };
}
export function nextWindow(state) {
  const { cycleId, innings, frame: f } = state;
  if (f.ended) return { cycleId: cycleId + Number(innings === 2), innings: 3 - innings, over: 1 };
  const n = f.completed.length + 1 + Number(f.thisOver.length > 0);
  if (n === 21) return { cycleId: cycleId + Number(innings === 2), innings: 3 - innings, over: 1 };
  return { cycleId, innings, over: n };
}
export function permits(state, prediction) {
  const w = nextWindow(state);
  return ['cycleId', 'innings', 'over'].every((k) => w[k] === prediction[k]);
}
export function advance(previous, outcome, at = Date.now()) {
  if (!outcomes.includes(outcome)) throw new RangeError('Unknown delivery');
  const state = previous.finished
    ? fresh(previous.seq, previous.cycleId + 1)
    : structuredClone(previous);
  if (state.frame.ended) {
    state.first = state.frame;
    state.innings = 2;
    state.frame = frame(2);
  }
  const f = state.frame;
  const over = f.completed.length + 1,
    ball = (f.legalBalls % 6) + 1;
  const striker = f.batters[f.striker],
    bowler = f.bowlers[(over - 1) % 5];
  // Only bowled dismissals are simulated. A free hit cannot knock the batter out.
  if (f.freeHit && outcome === 'W') outcome = 0;
  const isWicket = outcome === 'W',
    isLegal = outcome !== 'Wd' && outcome !== 'Nb';
  const runs = isWicket ? 0 : isLegal ? outcome : 1;
  if (isLegal) {
    f.legalBalls++;
    striker.balls++;
    bowler.balls++;
    f.freeHit = false;
  } else {
    f.extras++;
    if (outcome === 'Nb') f.freeHit = true;
  }
  if (isWicket) {
    f.wickets++;
    bowler.wickets++;
    striker.out = true;
    if (f.wickets < 10) f.striker = f.wickets + 1;
  } else if (isLegal) {
    striker.runs += runs;
    if (runs === 4) striker.fours++;
    if (runs === 6) striker.sixes++;
    if (runs % 2) [f.striker, f.partner] = [f.partner, f.striker];
  }
  f.runs += runs;
  f.overRuns += runs;
  bowler.runs += runs;
  f.thisOver.push(outcome);
  f.overs = overs(f.legalBalls);
  f.runRate = rate(f.runs, f.legalBalls);
  const chased = state.innings === 2 && f.runs > state.first.runs;
  f.ended = chased || f.wickets === 10 || f.legalBalls === 120;
  const overEnded = f.ended || (isLegal && ball === 6);
  const overRuns = f.overRuns;
  if (overEnded) {
    f.completed.push({ over, runs: overRuns, balls: f.thisOver });
    f.overRuns = 0;
    f.thisOver = [];
    if (!f.ended) [f.striker, f.partner] = [f.partner, f.striker];
  }
  if (state.innings === 2 && f.ended) {
    state.finished = true;
    const margin = state.first.runs - f.runs;
    state.result = chased
      ? 'Australia win by ' + (10 - f.wickets) + ' wicket' + (f.wickets === 9 ? '' : 's')
      : margin === 0
        ? 'Match tied'
        : 'India win by ' + margin + ' run' + (margin === 1 ? '' : 's');
  }
  const event = {
    type: 'ball',
    matchId: 'demo',
    cycleId: state.cycleId,
    seq: ++state.seq,
    at,
    innings: state.innings,
    over,
    ball,
    batter: striker.name,
    bowler: bowler.name,
    outcome,
    runs,
    isWicket,
    isLegal,
    overRuns,
    overEnded,
    inningsEnded: f.ended,
    score: {
      runs: f.runs,
      wickets: f.wickets,
      legalBalls: f.legalBalls,
      overs: f.overs,
      runRate: f.runRate,
    },
  };
  return { state, event };
}
