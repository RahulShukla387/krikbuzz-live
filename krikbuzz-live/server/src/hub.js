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
  // Coalesce simultaneous snapshot reads without retaining a stale cursor between bursts.
  let reading,
    readingCount = 0;
  const waiting = [];
  function highWater() {
    return (reading ??= store.current().finally(() => {
      reading = null;
    }));
  }
  async function historySlot() {
    if (readingCount < 24) {
      readingCount++;
      return;
    }
    await new Promise((resolve) => waiting.push(resolve));
  }
  function releaseSlot() {
    if (waiting.length) waiting.shift()();
    else readingCount--;
  }
  async function replay(ws, p) {
    if (p.busy) return;
    p.busy = true;
    try {
      // The socket is registered before we read the high water mark.
      // While busy, a newer live sequence raises target. Re-read the missing
      // interval from Mongo instead of retaining an unbounded queue in RAM.
      do {
        const value = await highWater();
        if (p.last > value.seq) {
          ws.close(1008, 'Invalid cursor');
          return;
        }
        if (p.last < value.seq) {
          await historySlot();
          try {
            if (ws.readyState !== WebSocket.OPEN) return;
            for await (const ball of store.history(p.last, value.seq)) {
              if (ws.readyState !== WebSocket.OPEN) return;
              if (ball.seq !== p.last + 1) {
                ws.close(1011, 'Gap in storage');
                return;
              }
              if (ws.bufferedAmount > 8 * 1024 * 1024) {
                ws.terminate();
                return;
              }
              if (ws.bufferedAmount > 512 * 1024) {
                await new Promise((resolve, reject) =>
                  ws.send(JSON.stringify(ball), (err) => (err ? reject(err) : resolve()))
                );
              } else write(ws, JSON.stringify(ball));
              p.last = ball.seq;
            }
          } finally {
            releaseSlot();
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
  const presence = channel + ':viewers';
  const remote = new Map();
  function announce(online) {
    pub?.publish(presence, JSON.stringify({ origin, online })).catch(() => {});
  }
  if (redisUrl) {
    const retry = (attempt) => Math.min(250 * 2 ** Math.min(attempt, 5), 5000);
    pub = createClient({
      url: redisUrl,
      disableOfflineQueue: true,
      socket: { connectTimeout: 5000, reconnectStrategy: retry },
    });
    sub = pub.duplicate();
    for (const c of [pub, sub]) c.on('error', () => console.warn('Redis temporarily unavailable'));
    let timeout;
    try {
      await Promise.race([
        Promise.all([pub.connect(), sub.connect()]),
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(Error('Redis startup timeout')), 12000);
        }),
      ]);
    } catch (err) {
      for (const client of [pub, sub]) if (client.isOpen) client.destroy();
      throw err;
    } finally {
      clearTimeout(timeout);
    }
    await sub.subscribe(presence, (data) => {
      try {
        const p = JSON.parse(data);
        if (p.origin === origin || typeof p.origin !== 'string') return;
        if (p.online === true) remote.set(p.origin, Date.now() + 7500);
        else remote.delete(p.origin);
      } catch {}
    });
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
    if (req.headers.origin) {
      try {
        const site = new URL(req.headers.origin);
        if (!['http:', 'https:'].includes(site.protocol) || site.host !== req.headers.host)
          throw Error();
      } catch {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        return;
      }
    }
    if (peers.size >= 2048 || waiting.length >= 256) {
      socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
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
      if (peers.size === 1) announce(true);
      ws.on('error', () => ws.terminate());
      ws.on('close', () => {
        peers.delete(ws);
        if (!peers.size) announce(false);
      });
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
      for (const [id, expiry] of remote) if (expiry <= Date.now()) remote.delete(id);
      if (!peers.size) return;
      announce(true);
      try {
        const { seq } = await store.current();
        for (const [ws, p] of peers) if (p.last < seq) void replay(ws, p);
      } catch {}
    }, 2500);
  return {
    emit,
    async chatLimit(id) {
      if (!pub?.isReady) return true;
      try {
        const result = await pub.eval(
          `
        local t=redis.call('TIME')
        local now=t[1]*1000+math.floor(t[2]/1000)
        redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now-10000)
        if redis.call('ZCARD',KEYS[1])>=5 then return 0 end
        redis.call('ZADD',KEYS[1],now,ARGV[1])
        redis.call('PEXPIRE',KEYS[1],10000)
        return 1`,
          { keys: [channel + ':chat:' + id], arguments: [crypto.randomUUID()] }
        );
        return result === 1;
      } catch {
        return true;
      } // Mongo's atomic window is also applied on every instance.
    },
    hasViewers() {
      for (const ws of peers.keys()) if (ws.readyState === WebSocket.OPEN) return true;
      for (const expiry of remote.values()) if (expiry > Date.now()) return true;
      return false;
    },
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
