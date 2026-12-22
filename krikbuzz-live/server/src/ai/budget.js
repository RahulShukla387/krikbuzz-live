import { provider } from './provider.js';
function positive(value, fallback) {
  const n = Number(value || fallback);
  if (!Number.isSafeInteger(n) || n < 1) throw Error('Invalid AI request budget');
  return n;
}
export function configuredAI(env, store, transport) {
  const primary = provider(env, transport);
  if (!primary) return null;
  const backup = provider(
    {
      AI_PROVIDER: env.AI_BACKUP_PROVIDER,
      AI_MODEL: env.AI_BACKUP_MODEL,
      AI_API_KEY: env.AI_BACKUP_KEY,
    },
    transport
  );
  const rpm = positive(env.AI_RPM, 15);
  let rpd = positive(env.AI_RPD, 500);
  if (env.AI_DAILY_CENTS || env.AI_MAX_CALL_CENTS) {
    if (!env.AI_DAILY_CENTS || !env.AI_MAX_CALL_CENTS) throw Error('Set both AI cost settings');
    rpd = Math.min(rpd, Math.floor(positive(env.AI_DAILY_CENTS) / positive(env.AI_MAX_CALL_CENTS)));
  }
  const stats = { attempts: 0, success: 0, errors: 0, limited: 0 };
  return {
    id: primary.id,
    stats,
    async request(task, data) {
      let failure;
      for (const ai of [primary, backup].filter(Boolean)) {
        if (ai.cooling()) {
          failure = Error('Provider cooling down');
          continue;
        }
        try {
          await store.consume('ai:minute', rpm, 60000);
          await store.consume('ai:day', rpd, 86400000);
        } catch {
          stats.limited++;
          throw Error('AI budget unavailable');
        }
        stats.attempts++;
        try {
          const reply = await ai.request(task, data);
          stats.success++;
          return reply;
        } catch (err) {
          failure = err;
          stats.errors++;
        }
      }
      throw failure;
    },
  };
}
