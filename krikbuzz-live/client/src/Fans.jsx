import React, { useState, useEffect, useRef } from 'react';
import {
  Target,
  LockKeyhole,
  CheckCircle,
  Send,
  Mic,
  Sparkles,
  MessageSquare,
  X,
  ArrowRight,
} from 'lucide-react';
import { passwordProblem } from './password';
import { api, path } from './match';
import { clock, ordinal } from './Score';

export function Login({ close, success, demo, minimum = 15 }) {
  const [password, setPassword] = useState('');
  const problem = passwordProblem(password, minimum);
  const [signup, setSignup] = useState(false),
    [error, err] = useState(''),
    [busy, setBusy] = useState(false);
  const ref = useRef();

  useEffect(() => {
    ref.current.showModal();
  }, []);

  async function send(body) {
    setBusy(true);
    err('');
    try {
      success(await api('/api/auth/' + (signup ? 'signup' : 'login'), body));
    } catch (e) {
      err(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} onCancel={close} aria-labelledby="title">
      <button className="close icon" aria-label="Close" onClick={close}>
        <X />
      </button>
      <img width="40" height="40" alt="" src="/ball.svg" />
      <h2 id="title">{signup ? 'Create an account' : 'Sign in to Krikbuzz'}</h2>
      <p>Predict the next over, chat with fans and ask about the match.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const body = Object.fromEntries(new FormData(e.target));
          if (signup) {
            if (!body.name.trim() || /[<>\p{Cc}\p{Cf}]/u.test(body.name))
              return err('Enter a valid display name.');
            const issue = passwordProblem(body.password, minimum);
            if (issue) return err(issue);
            if (body.confirm !== body.password) return err('Passwords must match.');
            delete body.confirm;
          }
          send(body);
        }}
      >
        {signup && (
          <label>
            Display name
            <input name="name" required maxLength={40} autoComplete="nickname" />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" maxLength={254} required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength={signup ? minimum : 8}
            onChange={(e) => setPassword(e.target.value)}
            maxLength={72}
            placeholder={signup ? 'At least ' + minimum + ' characters' : 'Enter your password'}
            autoComplete={signup ? 'new-password' : 'current-password'}
          />
        </label>
        {signup && (
          <>
            <small aria-live="polite">
              {problem || (password.length >= 20 ? 'Long passphrase' : 'Meets password requirements')}
            </small>
            <label>
              Confirm password
              <input
                type="password"
                autoComplete="new-password"
                name="confirm"
                required
                maxLength={72}
              />
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary">
          {busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}
          <ArrowRight size={17} />
        </button>
      </form>
      {!signup && demo && (
        <button
          className="demo"
          disabled={busy}
          onClick={() => send({ email: 'fan@example.com', password: 'DemoFan!2026' })}
        >
          Try shared demo fan
        </button>
      )}
      <button
        className="link"
        onClick={() => {
          setSignup(!signup);
          err('');
        }}
      >
        {signup ? 'Already a fan? Sign in' : 'New here? Create an account'}
      </button>
    </dialog>
  );
}

export function Predict({ data, w, token, login, offline, picks, reload }) {
  const [choice, pick] = useState(''),
    [error, err] = useState(''),
    [busy, setBusy] = useState(false);

  const locked = picks.find(
    (p) => p.innings === w.innings && p.over === w.over && p.cycleId === w.cycleId
  );
  const latest = picks.find((p) => p.points != null);

  async function submit() {
    if (!token) return login();
    setBusy(true);
    try {
      await api(path + '/predictions', { ...w, bucket: choice }, token);
      await reload();
    } catch (e) {
      err(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card prediction">
      <h2>
        <Target /> Predict the next over
      </h2>
      <p>
        How many runs in <b>over {w.over}</b> of the {ordinal(w.innings)} innings
        {w.cycleId > data.state.cycleId ? ' next match' : ''}?
      </p>
      <div className="buckets">
        {['0-5', '6-10', '11+'].map((b) => (
          <button
            key={b}
            aria-pressed={(locked?.bucket || choice) === b}
            disabled={!!locked || offline}
            onClick={() => {
              pick(b);
              err('');
            }}
          >
            {b.replace('-', '–')}
            <small>runs</small>
          </button>
        ))}
      </div>
      <button
        className="primary"
        disabled={busy || offline || !!locked || (!choice && !!token)}
        onClick={submit}
      >
        {locked ? (
          <>
            <CheckCircle />
            Prediction locked
          </>
        ) : !token ? (
          <>
            <LockKeyhole />
            Sign in to predict
          </>
        ) : busy ? (
          'Saving…'
        ) : (
          <>
            <LockKeyhole />
            Lock prediction
          </>
        )}
      </button>
      {error && <div role="alert">{error}</div>}
      {token && <FanStats picks={picks} cycleId={data.state.cycleId} />}
      <div className="hint">
        {latest?.status === 'void'
          ? 'Over ' + latest.over + ' · Voided because the innings ended'
          : latest
            ? 'Over ' + latest.over + ' • ' + latest.runs + ' runs • +' + latest.points + ' points'
            : locked
              ? 'Pending · Waiting for the over to finish'
              : 'Open · Exact pick +10 pts  ·  Adjacent pick +3 pts'}
      </div>
    </section>
  );
}

const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;

export function Fans({ data, token, login, offline }) {
  const [ask, setAsk] = useState(false),
    [busy, setBusy] = useState(false),
    [error, err] = useState(''),
    [input, edit] = useState(''),
    [reply, setReply] = useState(null),
    [listening, listen] = useState(false);

  const bottom = useRef(),
    mic = useRef();

  useEffect(() => {
    if (bottom.current) bottom.current.scrollTop = bottom.current.scrollHeight;
  }, [data.messages, ask, reply]);

  useEffect(() => () => mic.current?.abort(), []);

  async function send(value) {
    if (!token) return login();
    if (!value.trim() || busy) return;
    err('');
    setBusy(true);
    try {
      const r = await api(
        path + (ask ? '/ask' : '/chat'),
        ask ? { question: value } : { text: value },
        token
      );
      if (ask) setReply({ ...r, question: value });
      edit('');
    } catch (e) {
      err(e.message);
    } finally {
      setBusy(false);
    }
  }

  function voice() {
    if (listening) return mic.current.stop();
    try {
      const m = (mic.current = new Speech());
      m.lang = 'en-IN';
      m.onresult = (e) => edit(e.results[0][0].transcript.slice(0, 280));
      m.onerror = () => err('Speech unavailable. Type your question instead.');
      m.onend = () => listen(false);
      listen(true);
      m.start();
    } catch {
      listen(false);
      err('Microphone unavailable.');
    }
  }

  return (
    <section className="card fans">
      <div className="tabs">
        {['Fan chat', 'Ask the match'].map((x, i) => (
          <button
            key={x}
            aria-pressed={ask === !!i}
            disabled={busy}
            onClick={() => {
              setAsk(!!i);
              err('');
              edit('');
              mic.current?.abort();
            }}
          >
            {i ? <Sparkles /> : <MessageSquare />}
            {x}
          </button>
        ))}
      </div>

      <div ref={bottom} className="conversation" aria-live="polite">
        {ask ? (
          <>
            {reply ? (
              <>
                <b>{reply.question}</b>
                <p>{reply.answer}</p>
                <small>
                  Delivery #{reply.seq} · {reply.source}
                </small>
              </>
            ) : (
              <>
                <h3>Explore the scorecard</h3>
                <p>
                  {data.provider
                    ? 'AI routes questions to verified match facts.'
                    : 'Local mode uses scorecard rules. AI is off.'}
                </p>
              </>
            )}
            <div className="suggest">
              {['Top scorer?', 'Last over?', 'Run rate?'].map((q) => (
                <button
                  key={q}
                  disabled={busy || offline}
                  onClick={() => {
                    edit(q);
                    if (token) send(q);
                    else login();
                  }}
                >
                  {q}
                </button>
              ))}
            </div>
          </>
        ) : data.messages.length ? (
          data.messages.map((m) => (
            <div key={m.id} className="message">
              <b>{m.name}</b>
              <time>{clock(m.at)}</time>
              <p>{m.text}</p>
            </div>
          ))
        ) : (
          <div className="empty">
            <MessageSquare />
            <b>Start the conversation</b>
            Share your take on the match.
          </div>
        )}
      </div>

      {error && <div role="alert">{error}</div>}

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          aria-label={ask ? 'Ask the match' : 'Chat message'}
          value={input}
          disabled={offline || busy}
          maxLength={ask ? 280 : 300}
          onChange={(e) => edit(e.target.value)}
          placeholder={
            listening
              ? 'Listening…'
              : busy
                ? 'Please wait…'
                : ask
                  ? 'Ask about this match…'
                  : 'Write a message…'
          }
        />
        {ask && Speech && (
          <button
            type="button"
            className="icon"
            aria-label="Voice input"
            aria-pressed={listening}
            onClick={voice}
          >
            <Mic />
          </button>
        )}
        <button
          disabled={busy || offline || listening || !input.trim()}
          aria-label="Send"
          type="submit"
          className="send"
        >
          <Send />
        </button>
      </form>

      <div className="hint">
        {data.provider ? 'AI enabled · ' + data.provider : 'Local rules · AI off'}
        {!ask
          ? ' · Moderated chat'
          : !Speech
            ? ' · Voice unavailable. Type instead.'
            : listening
              ? ' · Listening…'
              : ' · Review before sending'}
      </div>
    </section>
  );
}

export function FanStats({ picks, cycleId }) {
  const settled = picks
    .filter(
      (p) =>
        p.cycleId === cycleId &&
        p.status !== 'void' &&
        p.points != null
    )
    .sort(
      (a, b) =>
        b.innings - a.innings || b.over - a.over
    );

  const exact = settled.filter((p) => p.points === 10).length;

  let streak = 0;

  for (const p of settled) {
    if (p.points !== 10) break;
    streak++;
  }

  return (
    <div className="fan-stats">
      <h3>Your match performance</h3>

      <div className="stat-grid">
        <div>
          <strong>
            {settled.reduce((n, p) => n + p.points, 0)}
          </strong>
          <small>Points</small>
        </div>

        <div>
          <strong>
            {settled.length
              ? Math.round((exact * 100) / settled.length) + '%'
              : '–'}
          </strong>
          <small>Exact accuracy</small>
        </div>

        <div>
          <strong>{streak}</strong>
          <small>Exact streak</small>
        </div>

        <div>
          <strong>{settled.length}</strong>
          <small>Settled picks</small>
        </div>
      </div>
    </div>
  );
}