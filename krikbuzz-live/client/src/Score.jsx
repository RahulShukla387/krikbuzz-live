import React, { useState } from 'react';
import {
  Activity,
  ArrowDown,
  ChartNoAxesColumn,
  Radio,
  Sparkles,
  Trophy,
  UsersRound,
} from 'lucide-react';

import Stadium from './Stadium';

export const teamName = {
  IND: 'India',
  AUS: 'Australia',
};

export const ordinal = (i) => (i === 1 ? '1st' : '2nd');

export const clock = (at) =>
  new Date(at).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

function Flag({ team }) {
  return team === 'IND' ? (
    <svg viewBox="0 0 36 24" aria-hidden="true">
      <rect width="36" height="24" fill="#fff" />
      <path fill="#ff9933" d="M0 0H36V8H0Z" />
      <path fill="#168436" d="M0 16H36V24H0Z" />
      <circle
        cx="18"
        cy="12"
        r="3.3"
        fill="none"
        stroke="#243782"
        strokeWidth=".8"
      />
      {Array.from({ length: 12 }, (_, n) => (
        <path
          key={n}
          d="M18 12V9"
          stroke="#243782"
          strokeWidth=".4"
          transform={'rotate(' + n * 30 + ' 18 12)'}
        />
      ))}
    </svg>
  ) : (
    <svg viewBox="0 0 36 24" aria-hidden="true">
      <rect width="36" height="24" fill="#183984" />
      <path
        d="M0 0L18 12M0 12L18 0M9 0V12M0 6H18"
        stroke="white"
        strokeWidth="3"
      />
      <path
        d="M0 0L18 12M0 12L18 0"
        stroke="#de3b48"
        strokeWidth=".9"
      />
      <path
        d="M9 0V12M0 6H18"
        stroke="#de3b48"
        strokeWidth="2"
      />
      {[
        [9, 18, 2.6],
        [27, 5, 1.6],
        [23, 10, 1.5],
        [31, 9, 1.5],
        [29, 13, 0.85],
        [27, 18, 1.7],
      ].map(([x, y, r]) => (
        <path
          key={y}
          transform={
            'translate(' + x + ' ' + y + ') scale(' + r + ')'
          }
          fill="#fff"
          d="M0 -1L.3 -.35L1 -.3L.5 .2L.6 .9L0 .5L-.6 .9L-.5 .2L-1 -.3L-.3 -.35Z"
        />
      ))}
    </svg>
  );
}

function Side({ team, card, active }) {
  return (
    <div className={'side ' + (active ? 'active' : '')}>
      <div>
        <Flag team={team} />
        {teamName[team]}
        {active && <span className="bat" aria-label="batting" />}
      </div>

      {card ? (
        <div className="score">
          {card.runs}
          <i>/</i>
          {card.wickets}
          <small>{card.overs} ov</small>
        </div>
      ) : (
        <span className="waiting">Yet to bat</span>
      )}
    </div>
  );
}

export function Chip({ value }) {
  return (
    <span className={'chip c' + (value ?? 'dash')}>
      {value ?? '·'}
    </span>
  );
}

export function Hero({ data, status }) {
  const { state: s } = data;
  const f = s.frame;

  const over = f.thisOver.length
    ? f.thisOver
    : f.completed.at(-1)?.balls || [];

  const left = Math.max(
    0,
    6 - over.filter((x) => x !== 'Wd' && x !== 'Nb').length
  );

  return (
    <section aria-label="Match scoreboard" className="board">
      <Stadium />
      <div className="shade" />

      <div className="summary">
        <div className="line">
          <span className={'live ' + (status === 'Live' ? '' : 'off')}>
            <i />
            {status}
          </span>
          <span>T20</span>
          <b>·</b>
          Match {String(s.cycleId).padStart(2, '0')}
          <b>·</b>
          {ordinal(s.innings)} innings
        </div>

        <div className="teams" aria-live="off">
          <Side
            team="IND"
            card={s.first || f}
            active={s.innings === 1 && !f.ended}
          />
          <Side
            team="AUS"
            card={s.first ? f : null}
            active={s.innings === 2 && !f.ended}
          />
        </div>

        <span className="sr" role="status">
          {teamName[f.team]} {f.runs} for {f.wickets} at {f.overs} overs.
        </span>

        <div className="situation">
          {s.result ||
            (s.first
              ? 'Australia need ' +
                (s.first.runs - f.runs + 1) +
                ' runs from ' +
                (120 - f.legalBalls) +
                ' balls'
              : f.ended
                ? 'Australia need ' + (f.runs + 1) + ' to win'
                : 'India are batting first')}

          {f.freeHit && !f.ended ? ' • Free hit' : ''}
        </div>
      </div>

      <div className="bottom">
        <span className="metric">
          Run rate <strong>{f.runRate.toFixed(2)}</strong>
        </span>

        <span className="metric">
          Extras <strong>{f.extras}</strong>
        </span>

        <div className="this">
          <span>
            {over.length && !f.thisOver.length ? 'Last over' : 'This over'}
          </span>

          <div>
            {[...over, ...Array(left).fill(null)].map((x, i) => (
              <Chip value={x} key={i} />
            ))}
          </div>
        </div>

        <span className="simulation">
          <Radio size={16} /> Simulated match
        </span>
      </div>
    </section>
  );
}

const eventName = {
  W: 'Wicket',
  Wd: 'Wide',
  Nb: 'No-ball',
  0: 'Dot ball',
  1: '1 run',
  2: '2 runs',
  3: '3 runs',
  4: 'Four',
  6: 'Six',
};

export function Feed({ data }) {
  const [key, setKey] = useState(false);
  const [limit, setLimit] = useState(12);

  const list = data.recent.filter(
    (b) => !key || b.isWicket || b.outcome === 6 || b.outcome === 4
  );

  return (
    <section className="card feed">
      <header>
        <h2>
          <Activity /> Commentary
        </h2>

        <div className="toggle">
          {['All balls', 'Highlights'].map((v, i) => (
            <button
              key={v}
              aria-pressed={i === Number(key)}
              onClick={() => setKey(!!i)}
            >
              {v}
            </button>
          ))}
        </div>
      </header>

      {!list.length && (
        <div className="empty">
          {key
            ? 'Boundaries and wickets will appear here.'
            : 'Waiting for the first ball…'}
        </div>
      )}

      {list.slice(0, limit).map((e) => (
        <article className="delivery" key={e.seq}>
          <span
            className="ballno"
            title={'Innings ' + e.innings + ' • Delivery ' + e.seq}
          >
            {e.over - 1}.{e.ball}
          </span>

          <Chip value={e.outcome} />

          <div>
            <strong>
              {e.bowler} to {e.batter}
            </strong>

            <span className={'result c' + e.outcome}>
              {eventName[e.outcome]}
            </span>

            <p>
              {e.source === 'ai' && (
                <Sparkles size={13} aria-label="AI commentary" />
              )}
              {e.commentary}
            </p>
          </div>

          <small>
            {e.score.runs}/{e.score.wickets}
          </small>
        </article>
      ))}

      {limit < list.length && (
        <button
          className="more"
          onClick={() => setLimit((n) => n + 12)}
        >
          Earlier deliveries <ArrowDown size={16} />
        </button>
      )}
    </section>
  );
}

export function Scorecard({ data }) {
  const s = data.state;
  const [player, selectPlayer] = useState(null);

  return (
    <section className="card scorecard">
      <header>
        <h2>
          <ChartNoAxesColumn /> Scorecard
        </h2>
      </header>

      {[s.frame, s.first].filter(Boolean).map((f) => {
        const report = data.reports.find(
          (h) => h.innings === (f.team === 'IND' ? 1 : 2)
        );

        return (
          <div className="inning" key={f.team}>
            <h3>
              {teamName[f.team]}
              <span>
                {f.runs}/{f.wickets} · {f.overs} ov
              </span>
            </h3>

            {report && (
              <div className="report">
                <b>
                  {report.source === 'ai'
                    ? 'AI highlights'
                    : 'Innings highlights'}
                </b>

                <ul>
                  {report.lines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            )}

            <table>
              <thead>
                <tr>
                  {['Batting', 'R', 'B', '4s', '6s', 'SR'].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {f.batters.map((b, i) =>
                  b.balls || [f.striker, f.partner].includes(i) ? (
                    <tr key={b.name}>
                      <td>
                        <button
                          className="player-link"
                          onClick={() =>
                            selectPlayer({
                              name: b.name,
                              team: f.team,
                            })
                          }
                        >
                          {b.name}
                        </button>

                        {i === f.striker && !f.ended ? ' *' : ''}
                        {b.out && <small> out</small>}
                      </td>

                      <td>{b.runs}</td>
                      <td>{b.balls}</td>
                      <td>{b.fours}</td>
                      <td>{b.sixes}</td>
                      <td>
                        {b.balls
                          ? ((100 * b.runs) / b.balls).toFixed(1)
                          : '–'}
                      </td>
                    </tr>
                  ) : null
                )}
              </tbody>
            </table>

            <p>
              {!f.ended ? '* On strike   ·   ' : ''}
              {f.extras} extras
            </p>

            <table>
              <thead>
                <tr>
                  {['Bowling', 'O', 'R', 'W', 'Econ'].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {f.bowlers.map((b, i) =>
                  b.balls || b.runs || i === f.completed.length % 5 ? (
                    <tr key={b.name}>
                      <td>
                        <button
                          className="player-link"
                          onClick={() =>
                            selectPlayer({
                              name: b.name,
                              team: f.team === 'IND' ? 'AUS' : 'IND',
                            })
                          }
                        >
                          {b.name}
                        </button>
                      </td>

                      <td>
                        {Math.floor(b.balls / 6)}.{b.balls % 6}
                      </td>
                      <td>{b.runs}</td>
                      <td>{b.wickets}</td>
                      <td>
                        {b.balls
                          ? (
                              Math.round((600 * b.runs) / b.balls) / 100
                            ).toFixed(2)
                          : '–'}
                      </td>
                    </tr>
                  ) : null
                )}
              </tbody>
            </table>
          </div>
        );
      })}

      {player && (
        <PlayerProfile
          data={data}
          player={player}
          close={() => selectPlayer(null)}
        />
      )}
    </section>
  );
}

export function Leaders({ data, user, picks = [] }) {
  const leaders = data.leaderboard || [];

  const rank = user
    ? leaders.findIndex(
        (p) => (p.userId ?? p.id ?? p._id) === user.id
      )
    : -1;

  return (
    <section className="card leaders">
      <header>
        <h2>
          <Trophy /> Leaderboard
        </h2>
        <small>Match {data.state.cycleId}</small>
      </header>

      {leaders.length > 0 && (
        <div className="podium">
          {leaders.slice(0, 3).map((p, i) => (
            <div key={p.userId ?? p.id ?? p._id ?? i}>
              <Trophy
                size={24}
                color={['#c49b32', '#85939e', '#a86e42'][i]}
              />
              <small>Rank #{i + 1}</small>
              <strong>{p.name}</strong>
              <strong>{p.points} pts</strong>
            </div>
          ))}
        </div>
      )}

      {user && (
        <div className="rules">
          <b>
            Your rank: {rank >= 0 ? '#' + (rank + 1) : 'Not ranked'}
          </b>
        </div>
      )}

      {leaders.length ? (
        <table>
          <thead>
            <tr>
              <th>Rank</th>
              <th>Fan</th>
              <th>Played</th>
              <th>Points</th>
            </tr>
          </thead>
          <tbody>
            {leaders.map((p, i) => (
              <tr key={p.userId ?? p.id ?? p._id ?? i}>
                <td>{i + 1}</td>
                <td>{p.name}</td>
                <td>{p.played}</td>
                <td>
                  <strong>{p.points}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="empty">
          <Trophy />
          <b>No settled predictions yet</b>
          Points will appear when predicted overs finish.
        </div>
      )}

      <div className="rules">
        Exact prediction +10 points · Adjacent prediction +3 points
        · Incorrect prediction 0 points.
      </div>

      {user && picks.length > 0 && (
        <>
          <header>
            <h2>Your predictions</h2>
          </header>

          <table>
            <thead>
              <tr>
                <th>Match · Innings · Over</th>
                <th>Pick</th>
                <th>Runs</th>
                <th>Result</th>
              </tr>
            </thead>

            <tbody>
              {picks.map((p) => (
                <tr key={`${p.cycleId}-${p.innings}-${p.over}`}>
                  <td>
                    {p.cycleId} · {ordinal(p.innings)} · {p.over}
                  </td>
                  <td>{p.bucket}</td>
                  <td>{p.runs ?? '–'}</td>
                  <td>
                    {p.status === 'void'
                      ? 'Voided'
                      : p.points == null
                        ? 'Pending'
                        : (p.points === 10
                            ? 'Correct'
                            : p.points === 3
                              ? 'Adjacent'
                              : 'Incorrect') +
                          ' +' +
                          p.points}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

function frames(data) {
  return [data.state.first, data.state.frame].filter(Boolean);
}

function PlayerProfile({ data, player, close }) {
  const ref = React.useRef();

  React.useEffect(() => {
    ref.current.showModal();
  }, []);

  const bat = frames(data)
    .find((f) => f.team === player.team)
    ?.batters.find((b) => b.name === player.name);

  const bowl = frames(data)
    .find((f) => f.team !== player.team)
    ?.bowlers.find((b) => b.name === player.name);

  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-labelledby="player-title"
    >
      <button
        className="close icon"
        onClick={close}
        aria-label="Close player profile"
      >
        ×
      </button>

      <h2 id="player-title">{player.name}</h2>

      <p>{teamName[player.team]} · Simulated match profile</p>

      {bat && (
        <>
          <h3>Batting</h3>

          <div className="stat-grid">
            {[
              ['Runs', bat.runs],
              ['Balls', bat.balls],
              ['Fours', bat.fours],
              ['Sixes', bat.sixes],
              [
                'Strike rate',
                bat.balls
                  ? ((100 * bat.runs) / bat.balls).toFixed(1)
                  : '–',
              ],
            ].map(([k, v]) => (
              <div key={k}>
                <strong>{v}</strong>
                <small>{k}</small>
              </div>
            ))}
          </div>
        </>
      )}

      {bowl && (
        <>
          <h3>Bowling</h3>

          <div className="stat-grid">
            {[
              [
                'Overs',
                Math.floor(bowl.balls / 6) + '.' + (bowl.balls % 6),
              ],
              ['Runs', bowl.runs],
              ['Wickets', bowl.wickets],
              [
                'Economy',
                bowl.balls
                  ? ((6 * bowl.runs) / bowl.balls).toFixed(2)
                  : '–',
              ],
            ].map(([k, v]) => (
              <div key={k}>
                <strong>{v}</strong>
                <small>{k}</small>
              </div>
            ))}
          </div>
        </>
      )}

      <p>Statistics cover this simulated match only.</p>
    </dialog>
  );
}

export function Squads({ data }) {
  const [player, select] = useState(null);

  return (
    <section className="card">
      <header>
        <h2>
          <UsersRound /> Squad explorer
        </h2>
      </header>

      {['IND', 'AUS'].map((team) => {
        const names = [
          ...new Set(
            frames(data).flatMap((f) =>
              (f.team === team ? f.batters : f.bowlers).map(
                (b) => b.name
              )
            )
          ),
        ];

        return (
          <div className="inning" key={team}>
            <h3>{teamName[team]}</h3>

            <div className="squad-grid">
              {names.map((name) => (
                <button
                  key={name}
                  onClick={() => select({ name, team })}
                >
                  <span className="avatar">
                    {name
                      .split(' ')
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join('')}
                  </span>

                  {name}
                </button>
              ))}
            </div>
          </div>
        );
      })}

      <p className="rules">
        Players available in the current scorecard; full squads may
        appear as innings progress.
      </p>

      {player && (
        <PlayerProfile
          data={data}
          player={player}
          close={() => select(null)}
        />
      )}
    </section>
  );
}

export function Analytics({ data }) {
  const fs = frames(data);

  const max = Math.max(
    1,
    ...fs.flatMap((f) => f.completed.map((o) => o.runs || 0))
  );

  return (
    <section className="card analytics">
      <header>
        <h2>
          <Activity /> Match analytics
        </h2>
      </header>

      {fs.map((f) => (
        <div className="inning" key={f.team}>
          <h3>
            {teamName[f.team]} · {f.runs}/{f.wickets}
          </h3>

          <div className="stat-grid">
            {[
              ['Run rate', f.runRate.toFixed(2)],
              ['Fours', f.batters.reduce((n, b) => n + b.fours, 0)],
              ['Sixes', f.batters.reduce((n, b) => n + b.sixes, 0)],
              ['Extras', f.extras],
            ].map(([k, v]) => (
              <div key={k}>
                <strong>{v}</strong>
                <small>{k}</small>
              </div>
            ))}
          </div>

          <h3>Runs per completed over</h3>

          {f.completed.length ? (
            <div className="over-chart">
              {f.completed.map((o, i) => (
                <div key={i} className="over-column">
                  <small>{o.runs}</small>

                  <div
                    className="over-bar"
                    style={{
                      height:
                        Math.max(2, (100 * (o.runs || 0)) / max) + 'px',
                    }}
                    title={`Over ${i + 1}: ${o.runs} runs`}
                  />

                  <small>{i + 1}</small>
                </div>
              ))}
            </div>
          ) : (
            <p>Waiting for a completed over.</p>
          )}
        </div>
      ))}

      <div className="rules">
        Innings comparison · completed overs only in the chart.
        Both innings use the same scale.
      </div>
    </section>
  );
}