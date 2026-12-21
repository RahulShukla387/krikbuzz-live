import React, { useState, useEffect, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity,
  Bell,
  BellRing,
  ChartNoAxesColumn,
  LogOut,
  Radio,
  Trophy,
  UserRound,
} from 'lucide-react';
import { useMatch, api, path, saved } from './match';
import { Hero, Feed, Scorecard, Leaders, clock } from './Score';
import { Fans, Predict, Login } from './Fans';
import '@fontsource-variable/manrope';
import '@fontsource/barlow-condensed/latin-700.css';
import './style.css';

const nav = [
  ['Live match', Activity],
  ['Scorecard', ChartNoAxesColumn],
  ['Leaderboard', Trophy],
];
function App() {
  const { data, status, error, retry } = useMatch(),
    [page, go] = useState(0),
    [modal, show] = useState(false);
  const [auth, setAuth] = useState(() => saved('kb-session', sessionStorage)),
    [picks, setPicks] = useState([]);
  const [notice, tell] = useState(''),
    [alerts, enabled] = useState(false);
  const token = auth?.token,
    login = () => show(true),
    offline = status !== 'Live';
  function sign(value) {
    setAuth(value);
    setPicks([]);
    show(false);
    if (!value) sessionStorage.removeItem('kb-session');
    else sessionStorage.setItem('kb-session', JSON.stringify(value));
  }
  const reload = useCallback(async () => {
    if (!token) return;
    try {
      setPicks((await api(path + '/predictions', undefined, token)).predictions);
    } catch (e) {
      tell(e.message);
    }
  }, [token]);
  useEffect(() => {
    reload();
  }, [reload, data?.window?.over, data?.state?.frame.completed.length, status]);
  useEffect(() => {
    const logout = () => {
      sign(null);
      tell('Session expired. Sign in again.');
    };
    window.addEventListener('signedout', logout);
    if ('serviceWorker' in navigator)
      navigator.serviceWorker.ready
        .then((r) => r.pushManager?.getSubscription())
        .then((x) => enabled(!!x))
        .catch(() => {});
    return () => window.removeEventListener('signedout', logout);
  }, []);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => tell(''), 5000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  async function notify() {
    if (!auth) return login();
    if (
      !data?.pushKey ||
      !('PushManager' in window) ||
      !('serviceWorker' in navigator) ||
      !('Notification' in window)
    )
      return tell('Push notifications are unavailable here.');
    try {
      if ((await Notification.requestPermission()) !== 'granted')
        return tell('Allow notifications in browser settings to receive wickets.');
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (alerts && sub) {
        await api(path + '/notifications', { endpoint: sub.endpoint }, token, 'DELETE');
        await sub.unsubscribe();
        enabled(false);
        tell('Wicket alerts off.');
      } else {
        sub =
          sub ||
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: data.pushKey,
          }));
        await api(path + '/notifications', sub.toJSON(), token);
        enabled(true);
        tell('Wicket alerts on.');
      }
    } catch {
      tell('Could not change notifications. Check browser support and permissions.');
    }
  }
  const w = data?.window;
  return (
    <>
      <a className="skip" href="#main">
        Skip to match
      </a>
      <div className="top">
        <div className="wrap bar">
          <button className="brand" onClick={() => go(0)}>
            <img src="/ball.svg" alt="" />
            Krikbuzz<span>LIVE</span>
          </button>
          <nav aria-label="Match sections">
            {nav.map(([text, Icon], i) => (
              <button key={text} aria-current={page === i ? 'page' : undefined} onClick={() => go(i)}>
                <Icon />
                {text}
              </button>
            ))}
          </nav>
          <div className="account">
            <button
              className="icon"
              onClick={notify}
              aria-label="Wicket notifications"
              title="Wicket alerts"
              aria-pressed={alerts}
            >
              {alerts ? <BellRing /> : <Bell />}
            </button>
            <button
              className="signin"
              title={auth ? 'Sign out' : 'Sign in'}
              onClick={() => (auth ? sign(null) : login())}
            >
              {auth ? (
                <>
                  <span>{auth.user.name}</span>
                  <LogOut />
                </>
              ) : (
                <>
                  <UserRound /> Sign in
                </>
              )}
            </button>
          </div>
        </div>
      </div>
      <main id="main" className="wrap">
        <h1 className="sr">Krikbuzz Live • Match centre</h1>
        {data ? (
          <>
            {offline && (
              <div className="warning" role="status">
                {status} · Last saved score at {clock(data.seen)} <button onClick={retry}>Retry</button>
              </div>
            )}
            <Hero data={data} status={status} />
            <div className="shortcuts" aria-label="Fan actions">
              <button
                onClick={() => document.querySelector('.prediction').scrollIntoView({ block: 'center' })}
              >
                Predict
              </button>
              <button
                onClick={() => {
                  const x = document.querySelector('.fans .tabs button');
                  x.click();
                  x.scrollIntoView({ block: 'center' });
                }}
              >
                Chat
              </button>
              <button
                onClick={() => {
                  const x = document.querySelector('.fans .tabs button:last-child');
                  x.click();
                  x.scrollIntoView({ block: 'center' });
                }}
                aria-label="Jump to match questions"
              >
                Ask the match
              </button>
            </div>
            <div className="grid">
              <div className="primarycol">
                {page === 0 ? (
                  <Feed data={data} />
                ) : page === 1 ? (
                  <Scorecard data={data} />
                ) : (
                  <Leaders data={data} user={auth?.user} picks={picks} />
                )}
              </div>
              <aside>
                <Predict
                  key={[w.cycleId, w.innings, w.over].join('-')}
                  {...{ data, w, token, login, offline, picks, reload }}
                />
                <Fans key={data.state.cycleId} {...{ data, token, login, offline }} />
                {auth?.user.role === 'admin' && (
                  <button
                    className="demo"
                    disabled={offline}
                    onClick={() => api(path + '/simulate', {}, token).catch((e) => tell(e.message))}
                  >
                    Admin · Simulate one delivery
                  </button>
                )}
              </aside>
            </div>
            <footer>
              <span>
                <Radio size={15} /> Simulated cricket · No real match data
              </span>
              <span>Krikbuzz Live · v1.0.0</span>
            </footer>
          </>
        ) : (
          <div role="status" className="card empty">
            {error || 'Connecting to the match…'}
            {error && <button onClick={retry}>Try again</button>}
          </div>
        )}
      </main>
      {modal && <Login close={() => show(false)} success={sign} />}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </>
  );
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
createRoot(document.getElementById('root')).render(<App />);
