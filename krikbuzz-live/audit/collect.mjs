import fs from 'node:fs';
const dir = 'audit/results/';
const raw = fs.readFileSync('audit/release.log');
const tap = raw.toString(raw[0] === 255 ? 'utf16le' : 'utf8');
const audit = fs
  .readFileSync(dir + 'TEST_RESULTS.csv', 'utf8')
  .trim()
  .split(/\r?\n/);
const rows = ['id,category,case,expected,actual,status,ms,requirement'];
function requirement(name) {
  const tag = name.match(/^(M[1-7]|G[12]|B[123]) /)?.[1];
  if (tag) return tag;
  if (/push|notification/i.test(name)) return 'B1';
  if (/auth|login|password|email|signup|bearer|sign in|role|JWT|admin|simulate|profile/i.test(name))
    return 'M1';
  if (/chat|moder|abuse|insult|filter|rolling|message|spam/i.test(name)) return 'M5';
  if (/highlight|summary/i.test(name)) return 'G2';
  if (/points|prediction|lock over|pick|settle|race|leaderboard|window|over start|void/i.test(name))
    return 'M4';
  if (/Redis/i.test(name)) return 'G1';
  if (/WS|socket|replay|cursor|history|client|load |reconnect|buffer/i.test(name)) return 'M3';
  if (
    /engine|match|rate|wicket|T20|over|innings|property|restart|Mongo|transition|scheduler|runs|delivery|pair after|simulation/i.test(
      name
    )
  )
    return 'M2';
  if (
    /ask|AI|refuse|intent|stored facts|provider|commentary|adapter|config|key|scorer|player|batter|bowler|unknown named|Australia|India score|chase/i.test(
      name
    )
  )
    return 'M6';
  return 'M7';
}
for (const line of audit.slice(1)) {
  const name = line.split('","').slice(1, 3).join(' ');
  rows.push(line + ',' + requirement(name));
}
let count = 0;
for (const [, ok, id, name, ms] of tap.matchAll(
  /^(ok|not ok) (\d+) - (.+)\r?\n  ---\r?\n  duration_ms: ([\d.]+)/gm
)) {
  count++;
  const area = requirement(name);
  const group = /^(M[1-7]|G[12]|B[123]) /.test(name) ? 'V2' : 'Node';
  rows.push(
    '"E' +
      id +
      '","' +
      group +
      '","' +
      name.replaceAll('"', '""') +
      '","test assertions hold","' +
      ok +
      '","' +
      (ok === 'ok' ? 'PASS' : 'FAIL') +
      '","' +
      ms +
      '",' +
      area
  );
}
if (count !== Number(tap.match(/^# tests (\d+)/m)?.[1])) throw Error('Incomplete TAP');
let index = 0;
for (const [area, name, expected, reason] of [
  ['M7', 'Atlas failover', 'transactions resume', 'no isolated Atlas'],
  ['M3', 'public WSS', '50 clients under 1s', 'no authorized deployment'],
  ['B3', 'voice hardware', 'transcript from microphone', 'no device session'],
  ['B1', 'wicket delivery', 'browser receives push', 'no external subscription'],
  ['M6', 'Groq live', 'verified output', 'no configured key'],
  ['M6', 'OpenRouter live', 'verified output', 'no configured key'],
  ['M1', 'Email delivery', 'send through configured provider', 'no email service configuration'],
  ['M7', 'Configure-AI.cmd', 'editor launch', 'private file GUI intentionally skipped'],
  ['M3', 'slow consumer soak', 'bounded memory', 'extended soak skipped'],
])
  rows.push(
    '"B' +
      ++index +
      '","coverage","' +
      name +
      '","' +
      expected +
      '","' +
      reason +
      '","' +
      (index > 7 ? 'SKIPPED' : 'BLOCKED') +
      '","",' +
      area
  );
fs.writeFileSync(dir + 'ALL_RESULTS.csv', rows.join('\n') + '\n');
console.log('cases', count, 'audit', audit.length - 1, 'records', rows.length - 1);
