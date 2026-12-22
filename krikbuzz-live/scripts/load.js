// Run only against your own service. Use synchronized clocks for a remote host.
import WebSocket from 'ws';
const base = new URL(process.argv[2] || 'http://127.0.0.1:3000');
const count = Number(process.argv[3] || 50),
  total = Number(process.argv[4] || 10);
if (![count, total].every(Number.isSafeInteger) || count < 1 || count > 500 || total < 1 || total > 120)
  throw Error('Choose 1–500 clients and 1–120 balls.');
const snap = await fetch(new URL('/api/matches/demo/snapshot', base), {
  signal: AbortSignal.timeout(10000),
});
if (!snap.ok) throw Error('Snapshot failed with ' + snap.status);
const { state } = await snap.json();
const url = new URL('/ws', base);
url.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
url.search = new URLSearchParams({ matchId: 'demo', since: state.seq });
const peers = [],
  latencies = [],
  seen = new Map();
let failures = 0;
async function observe(i) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    peers.push(ws);
    let last = state.seq,
      done = false;
    const fail = (msg) => {
      if (!done) {
        done = true;
        failures++;
        reject(Error('Client ' + i + ': ' + msg));
      }
    };
    ws.on('error', (e) => fail(e.message));
    ws.on('close', () => fail('closed early'));
    ws.on('message', (msg) => {
      if (done) return;
      const ball = JSON.parse(msg);
      if (ball.type !== 'ball') return;
      if (ball.seq !== last + 1 || !Number.isFinite(ball.at))
        return fail('gap, duplicate or missing timestamp');
      last = ball.seq;
      const at = Date.now();
      latencies.push(at - ball.at);
      if (!seen.has(last)) seen.set(last, []);
      seen.get(last).push(at);
      if (last === state.seq + total) {
        done = true;
        resolve();
      }
    });
  });
}
const timeout = setTimeout(
  () => {
    for (const p of peers) p.terminate();
  },
  total * Math.max(5500, Number(process.env.SIM_INTERVAL_MS || 4500) + 1000) + 15000
);
try {
  const results = await Promise.allSettled(Array.from({ length: count }, (_, i) => observe(i)));
  latencies.sort((a, b) => a - b);
  const windows = [...seen.values()].map((a) => Math.max(...a) - Math.min(...a));
  const stats = {
    clients: count,
    balls: total,
    expected: count * total,
    received: latencies.length,
    failedClients: failures,
    missing: count * total - latencies.length,
    minMs: latencies[0],
    avgMs: latencies.reduce((sum, x) => sum + x, 0) / latencies.length,
    medianMs:
      (latencies[Math.floor((latencies.length - 1) / 2)] + latencies[Math.floor(latencies.length / 2)]) /
      2,
    p99ms: latencies[Math.ceil(0.99 * latencies.length) - 1],
    p95ms: latencies[Math.ceil(0.95 * latencies.length) - 1],
    maxMs: latencies.at(-1),
    maxFanoutSpreadMs: Math.max(...windows),
  };
  console.log(JSON.stringify(stats, null, 2));
  if (failures) console.error(results.find((x) => x.status === 'rejected').reason.message);
  if (latencies[0] < 0) console.error('Check clock skew before interpreting remote latency.');
  if (failures || latencies.length !== count * total || latencies[0] < 0 || stats.maxMs >= 1000)
    process.exitCode = 1;
} finally {
  clearTimeout(timeout);
  for (const c of peers) c.terminate();
}
