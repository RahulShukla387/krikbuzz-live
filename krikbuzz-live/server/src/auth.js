import { randomInt, createHmac } from 'node:crypto';
import { Fault } from './database.js';
import { passwordProblem } from '../../client/src/password.js';
export function validatePassword(password, minimum) {
  const problem = passwordProblem(password, minimum);
  if (problem) throw new Fault(400, problem);
}
export function mailer(env) {
  if (!env.RESEND_API_KEY && !env.EMAIL_FROM) return null;
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw Error('Set both email settings');
  return async (email, code) => {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [email],
        subject: 'Verify your Krikbuzz Live email',
        text: 'Your verification code is ' + code + '. It expires in 10 minutes.',
      }),
    });
    if (!response.ok) throw Error('Delivery unavailable');
  };
}
export function verification(app, store, auth, secret, send) {
  const digest = (id, code) =>
    createHmac('sha256', secret)
      .update('email:' + id + ':' + code)
      .digest('hex');
  app.get('/api/auth/profile', auth, async (req, res) => {
    const user = await store.users.findOne({ _id: req.user.id });
    res.json({
      user: req.user,
      verified: !!user.verifiedAt,
      available: !!send && user.email !== 'fan@example.com',
    });
  });
  app.post('/api/auth/logout', auth, async (req, res) => {
    await store.users.updateOne({ _id: req.user.id }, { $inc: { version: 1 } });
    res.json({ ok: true });
  });
  app.post('/api/auth/resend', auth, async (req, res) => {
    const id = req.user.id;
    const u = await store.users.findOne({ _id: id });
    if (!send || u.email === 'fan@example.com') throw new Fault(503, 'Email verification disabled.');
    if (u.verifiedAt) throw new Fault(409, 'Already verified.');
    await store.consume('mailip:' + req.ip, 10, 3600000);
    await store.consume('mail:' + id, 1, 60000);
    await store.consume('mailday:' + id, 6, 86400000);
    const code = String(randomInt(100000, 1000000));
    const hash = digest(id, code);
    await store.users.updateOne(
      { _id: id, verifiedAt: null },
      { $set: { verification: { hash, expires: new Date(Date.now() + 600000) } } }
    );
    try {
      await send(u.email, code);
    } catch {
      await store.users.updateOne(
        { _id: id, 'verification.hash': hash },
        { $unset: { verification: '' } }
      );
      throw new Fault(503, 'Delivery unavailable. Try again later.');
    }
    res.json({ ok: true });
  });
  app.post('/api/auth/verify', auth, async (req, res) => {
    const id = req.user.id,
      code = req.body?.code;
    await store.consume('verify:' + id, 5, 600000);
    if (typeof code !== 'string' || !/^\d{6}$/.test(code))
      throw new Fault(400, 'Enter a six-digit code.');
    const r = await store.users.updateOne(
      {
        _id: id,
        verifiedAt: null,
        'verification.hash': digest(id, code),
        'verification.expires': { $gt: new Date() },
      },
      { $set: { verifiedAt: new Date() }, $unset: { verification: '' } }
    );
    if (!r.modifiedCount) throw new Fault(400, 'Invalid or expired code.');
    res.json({ verified: true });
  });
}
