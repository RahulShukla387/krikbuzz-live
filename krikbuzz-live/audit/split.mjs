// The server runs separately so a burst of client connects cannot block accept().
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { localMongo, openDatabase } from '../server/src/database.js';
import { start } from '../server/src/app.js';
if (process.send) {
  const db = await localMongo(true);
  const store = await openDatabase(db.uri);
  const app = await start({ store, secret: randomUUID(), auto: true, intervalMs: 2500 });
  const usage = process.cpuUsage(),
    startTime = performance.now();
  process.send(app.url);
  await once(process, 'disconnect');
  const cpu = process.cpuUsage(usage);
  console.error(
    JSON.stringify({
      serverCpuPct: (cpu.user + cpu.system) / (performance.now() - startTime) / 10,
      serverRssMiB: process.memoryUsage().rss / 1048576,
    })
  );
  await app.close();
  await store.close();
  await db.stop();
} else {
  const child = fork(new URL(import.meta.url), [], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  try {
    const [url] = await once(child, 'message');
    const load = fork('scripts/load.js', [url, '500', '10']);
    const [code] = await once(load, 'exit');
    process.exitCode = code;
  } finally {
    child.disconnect();
  }
}
