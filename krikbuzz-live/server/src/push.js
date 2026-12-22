import { sendNotification } from 'web-push';
import { z } from 'zod';

export const subscription = z.object({
  endpoint: z
    .string()
    .max(1024)
    .refine((raw) => {
      try {
        const u = new URL(raw);
        return (
          !u.username &&
          !u.password &&
          !u.port &&
          u.protocol === 'https:' &&
          /^(fcm\.googleapis\.com|(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)$/.test(
            u.hostname
          )
        );
      } catch {
        return false;
      }
    }),
  keys: z.object({
    p256dh: z.string().regex(/^[a-zA-Z0-9_-]{87}=?$/),
    auth: z.string().regex(/^[a-zA-Z0-9_-]{22}={0,2}$/),
  }),
});

export async function notify(store, event, vapidDetails, send = sendNotification) {
  if (!vapidDetails || !event.isWicket) return;
  const payload = JSON.stringify({
    seq: event.seq,
    body: event.bowler + ' bowls ' + event.batter + ' • ' + event.score.runs + '/' + event.score.wickets,
  });
  const pending = new Set();
  for await (const row of store.subscriptions.find({})) {
    const claimed = await store.subscriptions.updateOne(
      { _id: row._id, $or: [{ lastWicket: { $lt: event.seq } }, { lastWicket: { $exists: false } }] },
      { $set: { lastWicket: event.seq } }
    );
    if (!claimed.modifiedCount) continue;
    const task = send({ endpoint: row.endpoint, keys: row.keys }, payload, {
      vapidDetails,
      TTL: 45,
      timeout: 6000,
    })
      .catch(async (e) => {
        if ([404, 410].includes(e.statusCode)) await store.subscriptions.deleteOne({ _id: row._id });
      })
      .finally(() => pending.delete(task));
    pending.add(task);
    if (pending.size >= 8) await Promise.race(pending);
  }
  await Promise.allSettled(pending);
}
