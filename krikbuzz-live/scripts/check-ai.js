import { existsSync } from 'node:fs';
import { provider, safeReason } from '../server/src/ai/provider.js';
import { advance, fresh } from '../server/src/engine.js';
import { commentary, moderate, ask } from '../server/src/ai/match.js';
let ai;
try {
  if (existsSync('.env')) process.loadEnvFile();
  ai = provider();
  if (!ai) throw Error();
} catch {
  console.error('configuration failed — check AI_PROVIDER and AI_API_KEY');
  process.exit(1);
}
const { state, event } = advance(fresh(), 4);
async function check(step, run) {
  try {
    await run();
    console.log(ai.id, step, 'passed');
  } catch (err) {
    console.error(step, 'failed —', safeReason(err));
    process.exitCode = 1;
  }
}
await check('commentary', () => commentary(event, ai));
await check('ask', async () => {
  const result = await ask(state, 'Who is the top scorer?', ai, { strict: true });
  if (result.source !== 'ai+scorecard') throw Error('Unexpected fallback');
});
await check('moderation', async () => {
  if (!(await moderate('Nice boundary!', ai))) throw Error('Message rejected');
});
