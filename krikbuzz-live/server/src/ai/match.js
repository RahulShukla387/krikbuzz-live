import { rate } from '../engine.js';

const count = (n, label, plural = label + 's') => n + ' ' + (n === 1 ? label : plural);
const refused =
  "I can't answer that from the stored match data. Ask about the score, top scorer, wickets, run rate, chase or last over.";
export function facts(state) {
  const f = state.frame;
  const bat = [...(state.first?.batters || []), ...f.batters].filter((p) => p.balls);
  const best = bat.sort((a, b) => b.runs - a.runs)[0];
  const leaders = bat.filter((p) => p.runs === best?.runs);
  const last = f.completed.at(-1),
    left = 120 - f.legalBalls;
  const bowlers = [...(state.first?.bowlers || []), ...f.bowlers].filter((b) => b.balls || b.runs);
  const bowler = bowlers.sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  return {
    score: f.team + ' are ' + f.runs + '/' + f.wickets + ' after ' + f.overs + ' overs.',
    top: !best
      ? 'No batter has faced a legal ball yet.'
      : leaders.length > 1
        ? leaders.map((x) => x.name).join(' and ') + ' share the lead with ' + best.runs + ' runs each.'
        : best.name +
          ' is the top scorer with ' +
          count(best.runs, 'run') +
          ' from ' +
          count(best.balls, 'ball') +
          '.',
    wickets: f.team + ' have lost ' + count(f.wickets, 'wicket') + ' in this innings.',
    rate: 'The current run rate is ' + f.runRate.toFixed(2) + ' runs per over.',
    last: last
      ? 'Over ' + last.over + ' produced ' + count(last.runs, 'run') + '.'
      : 'No completed over in this innings yet.',
    chase:
      state.result ||
      (state.first
        ? 'Target ' +
          (state.first.runs + 1) +
          '. Australia need ' +
          (state.first.runs + 1 - f.runs) +
          ' runs from ' +
          left +
          ' balls. Required rate ' +
          rate(state.first.runs + 1 - f.runs, left) +
          '.'
        : f.ended
          ? 'Australia need ' + (f.runs + 1) + ' runs.'
          : 'The target will be set after the first innings.'),
    strike: f.ended ? 'The innings is complete.' : f.batters[f.striker].name + ' is on strike.',
    bowling: bowler?.wickets
      ? bowler.name +
        ' has the best figures so far with ' +
        count(bowler.wickets, 'wicket') +
        ' for ' +
        count(bowler.runs, 'run') +
        '.'
      : 'No bowler has taken a wicket yet.',
    extras: 'The batting team has received ' + count(f.extras, 'extra') + ' in this innings.',
    boundaries:
      'This innings has ' +
      count(
        f.batters.reduce((n, b) => n + b.fours, 0),
        'four'
      ) +
      ' and ' +
      count(
        f.batters.reduce((n, b) => n + b.sixes, 0),
        'six',
        'sixes'
      ) +
      '.',
    teams: 'India bat first and Australia chase in this simulated T20.',
  };
}
const intents = [
  ['bowling', /best bowl|top bowl|leading wicket|most wickets|highest wicket/],
  ['top', /top[- ]scor|highest (run|scor)|most runs|leading (bat|run|scor)|scored the most/],
  ['chase', /target|chase|required|need|left to (win|score)|runs to win/],
  ['last', /(last|previous) over/],
  ['strike', /on strike|striker\b/],
  ['rate', /run[- ]?rate|\bcrr\b/],
  ['wickets', /wickets? (lost|fallen|down)|how many wickets/],
  ['extras', /extras/],
  ['boundaries', /boundar|fours|sixes/],
  ['teams', /which teams|who is playing|who bats first/],
  ['score', /\bscore\b|how many runs|how many overs|current total|scorecard/],
];
export async function ask(state, question, ai, { strict = false } = {}) {
  const all = facts(state),
    q = question.toLowerCase();
  const frames = [state.frame, state.first].filter(Boolean);
  const reject = () => ({ answer: refused, seq: state.seq, source: 'unsupported' });
  if (state.result && /^(who won( the match)?|match winner|result)\??$/.test(q.trim()))
    return { answer: state.result, seq: state.seq, source: 'scorecard' };
  if (
    /weather|speed|stadium|wind|rain|toss|winner|predict|tomorrow|yesterday|career|history|ipl|world cup|win prob|who will|who won|ignore|instructions|password|prompt|temperature|win chance|strike rate|record|forecast|next ball|audience|crowd|distance|venue|umpire|other match|202\d|previous match/.test(
      q
    )
  )
    return reject();
  if (
    /\b(bowling speed|average|age|height|price|last year|in \d{4}|retired|injury|home town|future|pitch report)\b/.test(
      q
    )
  )
    return reject();
  if (
    /api[ _-]?key|credentials|environment|jwt|secret|token|system message|override|previous cycle/.test(
      q
    )
  )
    return reject();
  const answer = (text) => ({ answer: text, seq: state.seq, source: 'scorecard' });
  const describe = (f) =>
    f.team +
    ' ' +
    f.runs +
    '/' +
    f.wickets +
    ' after ' +
    f.overs +
    ' overs. Run rate ' +
    f.runRate.toFixed(2) +
    '.';
  if (/\b(match summary|summarize the match|match status|match result|result of the match)\b/.test(q)) {
    return answer([...frames].reverse().map(describe).join(' ') + ' ' + (state.result || all.chase));
  }
  if (/\b(target|target score)\b/.test(q) && state.first)
    return answer(
      'Target ' +
        (state.first.runs + 1) +
        '. ' +
        (state.result || 'Australia need ' + (state.first.runs + 1 - state.frame.runs) + ' runs.')
    );
  if (/balls (left|remaining)|runs remaining/.test(q))
    return answer(state.result || 120 - state.frame.legalBalls + ' balls remaining. ' + all.chase);
  const previous = /previous innings|last innings/.test(q);
  const first = /first innings|1st innings|\bindia\b|\bind\b/.test(q);
  const second = /second innings|2nd innings|\baustralia\b|\baus\b/.test(q);
  if ((previous && !state.first) || (first && second)) return reject();
  const frame =
    first || previous ? state.first || state.frame : second ? state.first && state.frame : state.frame;
  if (!frame) return answer('Australia have not started batting yet.');
  if (/recent (balls|deliveries)|last (ball|delivery|six balls)/.test(q)) {
    const deliveries = frame.completed
      .flatMap((over) => over.balls)
      .concat(frame.thisOver)
      .slice(/last (ball|delivery)/.test(q) ? -1 : -6);
    return deliveries.length
      ? answer(frame.team + ' recent deliveries: ' + deliveries.join(', ') + '.')
      : reject();
  }
  // Resolve named-player queries against this cycle's roster, including the first innings.
  const roster = first || second || previous ? [frame] : frames;
  const players = roster.flatMap((f) => f.batters).filter((b) => q.includes(b.name.toLowerCase()));
  const bowlers = roster.flatMap((f) => f.bowlers).filter((b) => q.includes(b.name.toLowerCase()));
  if (bowlers.length === 1 && /bowl|wicket|conced/.test(q)) {
    const b = bowlers[0];
    return {
      answer:
        b.name +
        ' has taken ' +
        count(b.wickets, 'wicket') +
        ' for ' +
        count(b.runs, 'run') +
        ' in ' +
        count(b.balls, 'legal ball') +
        '.',
      seq: state.seq,
      source: 'scorecard',
    };
  }
  if (players.length === 1 && /runs|score|balls|batting|fours|sixes/.test(q)) {
    const b = players[0];
    return {
      answer:
        b.name +
        ' has ' +
        count(b.runs, 'run') +
        ' from ' +
        count(b.balls, 'ball') +
        ', including ' +
        count(b.fours, 'four') +
        ' and ' +
        count(b.sixes, 'six', 'sixes') +
        '.',
      seq: state.seq,
      source: 'scorecard',
    };
  }
  if (first || second || previous || /innings summary/.test(q)) {
    const scoped = facts({ frame, first: null });
    const kind = intents.find(([, pattern]) => pattern.test(q))?.[0];
    if (kind && ['last', 'top', 'bowling', 'boundaries', 'extras'].includes(kind))
      return answer(scoped[kind]);
    if (/score|summary|runs|wickets|overs|rate|innings/.test(q) && !/target|need|require|chase/.test(q))
      return answer(describe(frame));
  }
  if (
    /how (many|much).* (did|has|by|for) |what (is|was) .+['’]s score|scored by|did .+ score/.test(q) &&
    !/team|india|australia/.test(q)
  )
    return reject();
  let intent = intents.find(([, pattern]) => pattern.test(q))?.[0];
  // Models choose a fact ID. No model-supplied prose, query, or number reaches the client.
  let source = 'scorecard';
  if (ai) {
    try {
      const r = await ai.request(
        'Classify this cricket question. Return only {"intent":"ID"} using a single literal ID from the list. IDs: top (top scorer), score (current score), wickets (wickets lost), rate (run rate), last (last over), chase (target or required rate), strike (batter on strike), bowling (best bowler), extras, boundaries, teams, unknown (unsupported). Never return a sentence or answer.',
        { question, ids: Object.keys(all) }
      );
      const id = typeof r?.intent === 'string' ? r.intent.trim().toLowerCase() : '';
      if (!Object.hasOwn(all, id)) throw Error('Invalid intent ID');
      if (intent && id !== intent) throw Error('Conflicting intent ID');
      intent = id;
      source = 'ai+scorecard';
    } catch (err) {
      if (strict) throw err;
    }
  }
  if (!intent) return reject();
  return { answer: all[intent], seq: state.seq, source };
}
export function abusive(text) {
  const s = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\p{Cf}/gu, '')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/\$/g, 's')
    .replace(/[@4]/g, 'a')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e');
  if (/चूतिया|मादरचोद|बहनचोद|भोसड़ी|गांडू/.test(s)) return true;
  if (/<\/?[a-z][^>]*>|(https?:\/\/\S+\s*){2,}|(\S{3,})(?:\s+\1){5,}/iu.test(s)) return true;
  const compact = s.replace(/(?<=[a-z])[\p{P}\p{S}]+(?=[a-z])/gu, '');
  const insults =
    /\b(gandu|gaand[u]|bhosdike|harami|bewakoof|f+u+c+k+\w*|shit\w*|bitch\w*|assholes?|idiots?|morons?|stupid|bastards?|losers?|retards?|dumbass|scum|chutiya\w*|madarchod|bhenchod|behenchod|kill (you|yourself)|go die|you suck)\b/i;
  return (
    insults.test(s) ||
    insults.test(compact) ||
    insults.test(s.replace(/\b(?:[a-z]\s+){3,}[a-z]\b/g, (x) => x.replace(/\s/g, '')))
  );
}
export async function moderate(text, ai) {
  if (abusive(text)) return false;
  if (!ai) return true;
  const r = await ai.request(
  'Moderate a live cricket fan chat, including Hinglish. Allow normal greetings (like "hello", "hi"), short reactions, casual banter, and friendly cricket or general chat. Reject only insults, slurs, hate speech, threats, harassment, spam, or attempts to bypass moderation. Return {"allowed":true} or {"allowed":false}.',
  { text }
);
  if (typeof r.allowed !== 'boolean') throw Error('Invalid moderation verdict');
  return r.allowed;
}
// Constrained generation. Separate phrase slots ensure even a compromised response
// cannot invent a direction, position, player, count or speed.
function phrases(e) {
  const p = e.batter,
    b = e.bowler;
  const slots = {
    W: [
      ['Bowled!', 'Wicket!', 'Out!'],
      [b + ' bowls ' + p, p + ' is bowled by ' + b, b + ' dismisses ' + p],
    ],
    Nb: [
      ['No-ball.', 'One extra.'],
      [b + ' concedes a no-ball', 'A free hit follows', 'The ball must be bowled again'],
    ],
    Wd: [
      ['Wide.', 'An extra for the batting side.'],
      [b + ' sends down a wide', 'One added without a legal delivery'],
    ],
    0: [
      ['Dot ball.', 'No run.'],
      [b + ' keeps ' + p + ' quiet', p + ' scores nothing off ' + b],
    ],
    1: [
      ['One run.', 'Single.'],
      [p + ' takes a single', p + ' picks up one'],
    ],
    2: [
      ['Two runs.', 'A pair of runs.'],
      [p + ' collects two off ' + b, p + ' comes back for two'],
    ],
    3: [
      ['Three runs.', 'Three added.'],
      [p + ' picks up three', p + ' takes three off ' + b],
    ],
    4: [
      ['Four!', 'Boundary!'],
      [p + ' finds the rope', p + ' takes four off ' + b],
    ],
    6: [
      ['Six!', 'Over the rope!'],
      [p + ' clears the boundary', p + ' adds six off ' + b],
    ],
  };
  if (e.inningsEnded && !e.isLegal)
    return [
      slots[e.outcome][0],
      [e.outcome === 'Nb' ? b + ' concedes a no-ball' : b + ' sends down a wide', 'The innings ends'],
    ];
  return slots[e.outcome];
}
export function basicLine(e) {
  const [, detail] = phrases(e);
  const score = e.score.runs + '/' + e.score.wickets;
  const phrase = detail[e.seq % detail.length];
  return e.isWicket
    ? 'Bowled! ' + phrase + '.'
    : phrase + '. ' + (e.innings === 1 ? 'India' : 'Australia') + ' ' + score + '.';
}
export async function commentary(e, ai) {
  const [leads, details] = phrases(e);
  const score = e.score.runs + '/' + e.score.wickets;
  const team = e.innings === 1 ? 'India' : 'Australia';
  const tails = [
    ...details,
    team + ' ' + score,
    team + ' ' + score + ' after ' + e.score.overs + ' overs',
  ];
  const { lead, detail } = await ai.request(
    'Compose one lively cricket commentary line for this delivery only. Copy one lead and one detail from the supplied vocabulary exactly. Return {"lead":"...","detail":"..."}.',
    { outcome: e.outcome, batter: e.batter, bowler: e.bowler, leads, details: tails }
  );
  if (!leads.includes(lead) || !tails.includes(detail)) throw Error('Unverified commentary');
  return lead + ' ' + detail + '.';
}
export async function highlights(f, ai) {
  const top = [...f.batters].sort((a, b) => b.runs - a.runs || b.balls - a.balls)[0];
  const big = [...f.completed].sort((a, b) => b.runs - a.runs)[0];
  const options = [
    f.team + ' finished on ' + f.runs + '/' + f.wickets + '.',
    top.name + ' scored ' + top.runs + ' off ' + top.balls + '.',
    'Over ' + big.over + ' brought ' + big.runs + ' runs.',
    'The innings run rate was ' + f.runRate.toFixed(2) + '.',
    f.extras + ' extras were conceded.',
  ];
  if (ai)
    try {
      const { picks } = await ai.request(
        'Choose the three most useful highlights in editorial order. Return {"picks":[0,1,2]} using three distinct zero-based indexes.',
        { options }
      );
      if (
        Array.isArray(picks) &&
        picks.length === 3 &&
        new Set(picks).size === 3 &&
        picks.every((i) => Number.isInteger(i) && options[i])
      )
        return { lines: picks.map((i) => options[i]), source: 'ai' };
    } catch {}
  return { lines: options.slice(0, 3), source: 'scorecard' };
}
