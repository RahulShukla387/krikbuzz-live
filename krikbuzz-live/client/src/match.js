import { useEffect, useState } from 'react';
export const path = '/api/matches/demo';
export async function api(route, body, token, method) {
  const r = await fetch(route, {
    method: method || (body ? 'POST' : 'GET'),
    body: body ? JSON.stringify(body) : undefined,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    signal: AbortSignal.timeout(12000),
  });
  const data = await r.json();
  if (!r.ok) {
    if (r.status === 401 && token) window.dispatchEvent(new Event('signedout'));
    throw Error(data.error || 'Request failed.');
  }
  return data;
}
export function saved(key, storage = localStorage) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch {
    return null;
  }
}
export function update(data, e) {
  if (!data) return data;
  if (e.type === 'ball')
    return {
      ...data,
      recent: [e, ...data.recent.filter((b) => b.cycleId === e.cycleId && b.seq !== e.seq)].slice(
        0,
        100
      ),
    };
  if (e.type === 'state') {
    const restart = e.state.cycleId !== data.state.cycleId;
    return {
      ...data,
      state: e.state,
      window: e.window,
      ...(restart ? { leaderboard: [], reports: [] } : {}),
    };
  }
  if (e.type === 'commentary')
    return {
      ...data,
      recent: data.recent.map((b) =>
        b.seq === e.seq ? { ...b, commentary: e.commentary, source: e.source } : b
      ),
    };
  if (e.type === 'chat')
    return {
      ...data,
      messages: [...data.messages.filter((m) => m.id !== e.message.id), e.message].slice(-40),
    };
  if (e.type === 'leaderboard' && e.cycleId === data.state.cycleId)
    return { ...data, leaderboard: e.leaderboard };
  if (e.type === 'highlights' && e.report.cycleId === data.state.cycleId)
    return {
      ...data,
      reports: [...data.reports.filter((r) => r.innings !== e.report.innings), e.report],
    };
  return data;
}
export function useMatch() {
  const [data, setData] = useState(() => saved('kb-score'));
  const [status, setStatus] = useState('Connecting'),
    [attempt, retry] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => {
    let ws,
      timer,
      quit = false,
      last = null,
      delay = 600,
      updating = false;
    function reconnect() {
      if (quit) return;
      setStatus(navigator.onLine ? 'Reconnecting' : 'Offline');
      clearTimeout(timer);
      timer = setTimeout(connect, delay + Math.random() * delay * 0.4);
      delay = Math.min(delay * 1.5, 6000);
    }
    async function connect() {
      if (quit || updating) return;
      updating = true;
      try {
        const snap = await api(path + '/snapshot');
        if (quit) return;
        let pendingRefresh = last !== null;
        if (last === null) {
          last = snap.state.seq;
          setData({ ...snap, seen: Date.now() });
          setError('');
        } else {
          setData((old) => ({
            ...old,
            messages: snap.messages,
            provider: snap.provider,
            pushKey: snap.pushKey,
            demo: snap.demo,
            minimum: snap.minimum,
          }));
        }
        const url = new URL('/ws', location.href);
        url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        url.search = new URLSearchParams({ matchId: 'demo', since: last });
        ws = new WebSocket(url);
        ws.onmessage = (msg) => {
          if (quit) return;
          const e = JSON.parse(msg.data);
          if (e.type === 'ball') {
            if (e.seq <= last) return;
            if (e.seq !== last + 1) {
              ws.close();
              return;
            }
            last = e.seq;
          }
          if (e.type === 'state') {
            if (e.state.seq !== last) {
              ws.close();
              return;
            }
            setStatus('Live');
            setError('');
            delay = 600;
          }
          const refresh =
            pendingRefresh &&
            e.type === 'state' &&
            e.state.seq >= snap.state.seq &&
            e.state.cycleId === snap.state.cycleId;
          if (refresh) pendingRefresh = false;
          setData((d) => {
            const updated = update(d, e);
            if (e.type !== 'state') return updated;
            return {
              ...updated,
              seen: Date.now(),
              ...(refresh ? { reports: snap.reports, leaderboard: snap.leaderboard } : {}),
            };
          });
        };
        ws.onclose = (e) => {
          if (e.code === 1008) last = null;
          reconnect();
        };
        ws.onerror = () => ws.close();
      } catch {
        setError('Match unavailable. Retrying automatically.');
        reconnect();
      } finally {
        updating = false;
      }
    }
    const online = () => {
      if (!ws || ws.readyState === 3) {
        clearTimeout(timer);
        connect();
      }
    };
    const offline = () => {
      setStatus('Offline');
      ws?.close();
    };
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    connect();
    return () => {
      quit = true;
      clearTimeout(timer);
      ws?.close();
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
    };
  }, [attempt]);
  useEffect(() => {
    if (!data || status !== 'Live') return;
    try {
      localStorage.setItem(
        'kb-score',
        JSON.stringify({ ...data, messages: [], leaderboard: [], recent: data.recent.slice(0, 24) })
      );
    } catch {}
  }, [data?.seen, status]);
  return { data, status, error, retry: () => retry((x) => x + 1) };
}
