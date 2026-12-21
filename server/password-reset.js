import {createHash, randomBytes, scrypt, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {rateLimit} from 'express-rate-limit';

const deriveKey = promisify(scrypt);
const digestCode = code => createHash('sha256').update(code).digest('hex');
const recoveryLimit = () => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  handler: (_req, res) => res.status(429).json({error: 'Too many attempts. Try again in 15 minutes.'})
});

export function installPasswordReset(app, users, cookie, citizen) {
  app.post('/api/recovery-code', citizen, recoveryLimit(), async (req, res) => {
    const password = req.body?.password;
    if (typeof password !== 'string' || password.length > 128) {
      return res.status(400).json({error: 'Enter your current password.'});
    }
    const account = await users.findOne({_id: req.user._id, role: 'citizen'});
    if (!account) return res.status(401).json({error: 'Sign in again to continue.'});
    const candidate = await deriveKey(password, account.salt, 64);
    if (!timingSafeEqual(candidate, Buffer.from(account.password, 'hex'))) {
      return res.status(400).json({error: 'The current password is incorrect.'});
    }

    const code = randomBytes(18).toString('hex');
    const result = await users.updateOne(
      {_id: account._id, role: 'citizen', password: account.password},
      {$set: {recoveryCodeHash: digestCode(code)}}
    );
    if (!result.matchedCount) return res.status(409).json({error: 'Your account changed. Sign in again.'});
    res.json({code: code.match(/.{6}/g).join('-')});
  });

  app.post('/api/reset-password', recoveryLimit(), async (req, res) => {
    const body = req.body || {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const code = typeof body.code === 'string' && body.code.length <= 64
      ? body.code.replace(/[\s-]/g, '').toLowerCase()
      : '';
    const password = body.password;
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !/^[a-f0-9]{36}$/.test(code) || typeof password !== 'string' ||
        password.length < 10 || password.length > 128) {
      return res.status(400).json({error: 'Enter your registered email, the full recovery code, and a password of 10–128 characters.'});
    }

    const salt = randomBytes(16).toString('hex');
    const digest = (await deriveKey(password, salt, 64)).toString('hex');
    const result = await users.updateOne(
      {email, role: 'citizen', recoveryCodeHash: digestCode(code)},
      {$set: {salt, password: digest}, $inc: {sessionVersion: 1}, $unset: {recoveryCodeHash: ''}}
    );
    if (!result.modifiedCount) {
      return res.status(400).json({error: 'The email or recovery code is incorrect, or the code has already been used.'});
    }
    res.clearCookie('civix_session', cookie).json({message: 'Password updated. Sign in with your new password and create a new recovery code.'});
  });
}