import { WebSocketServer, WebSocket } from 'ws';
import { createClient } from 'redis';
import { nextWindow } from './engine.js';

export function sequence(raw) {
  if (raw == null) return 0;
  if (typeof raw !== 'string' || !/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) return null;
  return Number(raw);
}
export function snapshot(state) {
  return { type: 'state', state, window: nextWindow(state) };
}
export async function hub(server, store, redisUrl) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false });
  const peers = new Map();
  const write = (ws, data) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount > 8 * 1024 * 1024) {
      ws.terminate();
      return;
    }
    ws.send(data);
  };
  async function replay(ws, p) {
    if (p.busy) return;
    p.busy = true;
    try {
      // The socket is registered before we read the high water mark.
      // While busy, a newer live sequence raises target. Re-read the missing
      // interval from Mongo instead of retaining an unbounded queue in RAM.
      do {
        const value = await store.current();
        if (p.last > value.seq) {
          ws.close(1008, 'Invalid cursor');
          return;
        }
        if (p.last < value.seq) {
          for await (const ball of store.history(p.last, value.seq)) {
            if (ws.readyState !== WebSocket.OPEN) return;
            if (ball.seq !== p.last + 1) {
              ws.close(1011, 'Gap in storage');
              return;
            }
            if (ws.bufferedAmount > 512 * 1024) {
              await new Promise((resolve, reject) =>
                ws.send(JSON.stringify(ball), (err) => (err ? reject(err) : resolve()))
              );
            } else write(ws, JSON.stringify(ball));
            p.last = ball.seq;
          }
        }
        write(ws, JSON.stringify(snapshot(value)));
      } while (p.last < p.target && ws.readyState === WebSocket.OPEN);
    } catch {
      ws.close(1011, 'Could not recover stream');
    } finally {
      p.busy = false;
    }
  }
  function dispatch(packet) {
    const data = JSON.stringify(packet.event),
      state = packet.value && JSON.stringify(snapshot(packet.value));
    for (const [ws, p] of peers) {
      if (packet.event.type !== 'ball') {
        write(ws, data);
        continue;
      }
      const seq = packet.event.seq;
      if (seq <= p.last) continue;
      p.target = seq;
      if (p.busy) continue;
      if (seq !== p.last + 1) {
        void replay(ws, p);
        continue;
      }
      write(ws, data);
      p.last = seq;
      if (state) write(ws, state);
    }
  }
  let pub, sub;
  const channel = 'krikbuzz:' + store.db.databaseName + ':demo';
  const origin = crypto.randomUUID();
  if (redisUrl) {
    pub = createClient({ url: redisUrl, disableOfflineQueue: true });
    sub = pub.duplicate();
    for (const c of [pub, sub]) c.on('error', () => console.warn('Redis temporarily unavailable'));
    await Promise.all([pub.connect(), sub.connect()]);
    await sub.subscribe(channel, (data) => {
      try {
        const packet = JSON.parse(data);
        if (packet.origin !== origin) dispatch(packet);
      } catch {}
    });
  }
  function emit(event, value) {
    const packet = { event, value, origin };
    dispatch(packet);
    pub?.publish(channel, JSON.stringify(packet)).catch(() => console.warn('Redis publish failed'));
  }
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      socket.destroy();
      return;
    }
    const since = sequence(url.searchParams.get('since'));
    if (url.pathname !== '/ws' || url.searchParams.get('matchId') !== 'demo' || since === null) {
      socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      const p = { last: since, target: since, busy: false, alive: true };
      peers.set(ws, p);
      ws.on('error', () => ws.terminate());
      ws.on('close', () => peers.delete(ws));
      ws.on('pong', () => {
        p.alive = true;
      });
      void replay(ws, p);
    });
  });
  const ping = setInterval(() => {
    for (const [ws, p] of peers) {
      if (!p.alive) ws.terminate();
      else {
        p.alive = false;
        ws.ping();
      }
    }
  }, 20000);
  const catchUp =
    redisUrl &&
    setInterval(async () => {
      if (!peers.size) return;
      try {
        const { seq } = await store.current();
        for (const [ws, p] of peers) if (p.last < seq) void replay(ws, p);
      } catch {}
    }, 2500);
  return {
    emit,
    async close() {
      clearInterval(ping);
      clearInterval(catchUp);
      for (const ws of peers.keys()) ws.terminate();
      wss.close();
      sub?.destroy();
      pub?.destroy();
    },
  };
}
