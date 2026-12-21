import { existsSync } from 'node:fs';
import { provider } from '../server/src/ai/provider.js';
import { advance, fresh } from '../server/src/engine.js';
import { commentary, moderate, ask } from '../server/src/ai/match.js';
if (existsSync('.env')) process.loadEnvFile();
const ai = provider();
if (!ai) throw Error('Fill AI_PROVIDER and AI_API_KEY in .env first.');
const { state, event } = advance(fresh(), 4);
try {
  console.log(ai.id, ai.model, await commentary(event, ai));
  const answer = await ask(state, 'Who is the top scorer?', ai);
  if (answer.source !== 'ai+scorecard' || !(await moderate('Nice boundary!', ai))) throw Error();
  console.log(answer.answer, 'Moderation and routing passed.');
} catch {
  console.error(
    'AI check failed. Verify the model, provider key, account quota and network. No secrets printed.'
  );
  process.exitCode = 1;
}
