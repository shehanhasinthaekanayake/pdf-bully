// "Continue with Google". The customer logs in on Google's own page, and Google tells our server who they are.
import { createHash, randomBytes } from 'node:crypto';
import { Problem } from './office.mjs';

const text = () => randomBytes(24).toString('hex');

export function createGoogle({ env, fetch = globalThis.fetch, now = Date.now }) {
  const id = (env.GOOGLE_CLIENT_ID || '').trim(), secret = (env.GOOGLE_CLIENT_SECRET || '').trim();
  const on = !!(id && secret);
  return {
    on,
    status: () => (on ? 'on' : 'off, because the Google values in .env are not filled in yet'),

    /** Where to send the customer, and what to keep in a cookie until they come back. */
    start(redirect, buying) {
      if (!on) throw new Problem(404, 'Not found.');
      const state = text(), nonce = text(), verifier = text();
      const query = new URLSearchParams({ client_id: id, redirect_uri: redirect, response_type: 'code', scope: 'openid email', state, nonce, prompt: 'select_account',
        code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' });
      return { url: `https://accounts.google.com/o/oauth2/v2/auth?${query}`, keep: [state, nonce, verifier, buying ? 1 : 0].join('.') };
    },

    /** Checks what came back. Gives the customer's Google number and email address. */
    async finish(redirect, query, kept) {
      const [state, nonce, verifier] = (kept ?? '').split('.');
      if (!on || !verifier || query.get('state') !== state || !query.get('code')) throw new Problem(400, 'google');
      const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(15000),
        body: new URLSearchParams({ code: query.get('code'), client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: 'authorization_code', code_verifier: verifier }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`Google answered ${res.status} ${json.error ?? ''}`);
      // This came straight from Google over a secure connection, so its signature needs no second check.
      const who = JSON.parse(Buffer.from(String(json.id_token).split('.')[1] ?? '', 'base64url').toString());
      const good = ['https://accounts.google.com', 'accounts.google.com'].includes(who.iss) && who.aud === id && who.exp * 1000 > now() && who.nonce === nonce && typeof who.sub === 'string' && who.sub;
      if (!good) throw new Error('Google sent a login that does not belong to this website');
      if (!who.email || String(who.email_verified) !== 'true') throw new Problem(403, 'email');
      const email = String(who.email).trim().toLowerCase();
      // Google runs these mailboxes itself, so the customer surely owns the address today.
      return { sub: who.sub, email, sure: email.endsWith('@gmail.com') || !!who.hd };
    },
  };
}
