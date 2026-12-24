// Customer accounts: an email address with a password, a Google login, or both. Only people who buy the paid plan
// or save PDFs online need one. They are in the database, see db.mjs.
// Passwords and login cookies are never stored, only fingerprints that cannot be turned back.
import { createHash, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Problem } from './office.mjs';

export const LOGIN_DAYS = 60;
const LETTERS = '23456789abcdefghjkmnpqrstvwxyz';
const derive = promisify(scrypt);
const hash = (password, salt) => derive(password.normalize('NFKC'), Buffer.from(salt, 'hex'), 32, { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
const print = (token) => createHash('sha256').update(token).digest('hex');
const tidy = (email) => String(email ?? '').trim().toLowerCase();
const NOBODY = { salt: '00'.repeat(16), hash: '00'.repeat(32) };

const FIELDS = 'id, email, google, salt, hash, created';

export function createAccounts({ db, now = Date.now }) {
  const one = async (ask, where, value) => (await ask(`select ${FIELDS} from accounts where ${where} = $1`, [value]))[0];
  const byEmail = (email, ask = db.ask) => one(ask, 'email', tidy(email));
  const matches = async (account, password) => { const real = account?.hash ? account : NOBODY; return timingSafeEqual(await hash(password, real.salt), Buffer.from(real.hash, 'hex')) && real !== NOBODY; };
  const taken = () => new Problem(409, 'There is already an account with this email address. Log in instead.');

  function checkPassword(password) {
    if (typeof password !== 'string' || password.length < 8) throw new Problem(400, 'Choose a password with at least 8 characters.');
    if (password.length > 200) throw new Problem(400, 'That password is too long.');
  }
  async function newPassword(password) {
    const salt = randomBytes(16).toString('hex');
    return { salt, hash: (await hash(password, salt)).toString('hex') };
  }
  /** Logs in: at most 20 places at a time, the oldest goes first. */
  async function open(ask, account) {
    const token = randomBytes(32).toString('hex');
    await ask('insert into logins (mark, account, until) values ($1, $2, $3)', [print(token), account.id, new Date(now() + LOGIN_DAYS * 86400e3)]);
    await ask('delete from logins where account = $1 and (until <= $2 or mark not in (select mark from logins where account = $1 order by until desc limit 20))', [account.id, new Date(now())]);
    return { token, account };
  }
  /** Null when someone made an account with this address in the meantime. */
  const add = async (ask, a) => (await ask(`insert into accounts (id, email, google, salt, hash, created) values ($1, $2, $3, $4, $5, $6) on conflict (email) do nothing returning ${FIELDS}`,
    [randomUUID(), a.email, a.google ?? null, a.salt ?? null, a.hash ?? null, new Date(now())]))[0];
  const setPassword = async (ask, id, secret) => {
    await ask('update accounts set salt = $2, hash = $3 where id = $1', [id, secret.salt, secret.hash]);
    await ask('delete from logins where account = $1', [id]);
  };

  return {
    async signUp({ email, password }) {
      const address = tidy(email);
      if (address.length > 254 || !/^[^\s@<>"\0]+@[^\s@<>"\0]+\.[^\s@<>"\0]+$/.test(address)) throw new Problem(400, 'Check your email address.');
      checkPassword(password);
      if (await byEmail(address)) throw taken();
      const secret = await newPassword(password);
      return db.together(async (ask) => {
        const account = await add(ask, { email: address, ...secret });
        if (!account) throw taken(); // two sign-ups can arrive together
        return open(ask, account);
      });
    },

    async logIn({ email, password }) {
      const found = await byEmail(String(email ?? '').replaceAll('\0', ''));
      const text = typeof password === 'string' && password.length <= 200 ? password : '';
      // An unknown email takes as long as a wrong password, so the time taken gives nothing away.
      const right = await matches(found, text);
      return db.together(async (ask) => {
        const [account] = right ? await ask(`select ${FIELDS} from accounts where id = $1 and hash = $2 for update`, [found.id, found.hash]) : [];
        if (!account) throw new Problem(401, 'The email address or password is not right.');
        return open(ask, account);
      });
    },

    /** Logs in someone Google has confirmed. "inside" is the account already logged in here, if any. */
    withGoogle: ({ sub, email, sure }, inside) => db.together(async (ask) => {
      const known = await one(ask, 'google', sub);
      if (known) return open(ask, known);
      const added = await add(ask, { email, google: sub });
      if (added) return open(ask, added);
      const [same] = await ask(`select ${FIELDS} from accounts where email = $1 for update`, [email]);
      const link = () => ask('update accounts set google = $2 where id = $1', [same.id, sub]);
      if (inside?.id === same.id && !same.google) { await link(); return open(ask, { ...same, google: sub }); }
      if (same.google || !sure) throw new Problem(409, 'password');
      // Nobody checked the address when this account was made with a password, so a stranger could have made it.
      // Google confirms the real owner, so the old password and logins stop working.
      await link();
      await setPassword(ask, same.id, { salt: null, hash: null });
      return { ...await open(ask, { ...same, google: sub, salt: null, hash: null }), replaced: true };
    }),

    async current(req) {
      const token = /(?:^|;\s*)login=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
      if (!token) return null; // most visitors, so the database is not asked
      return (await db.ask(`select ${FIELDS} from accounts where id = (select account from logins where mark = $1 and until > $2)`, [print(token), new Date(now())]))[0] ?? null;
    },

    async logOut(req) {
      const token = /(?:^|;\s*)login=([a-f0-9]{64})/.exec(req.headers.cookie ?? '')?.[1];
      if (token) await db.ask('delete from logins where mark = $1', [print(token)]);
    },

    /** Also logs the account out everywhere else. */
    async changePassword(id, { old, password }) {
      checkPassword(password);
      const before = await one(db.ask, 'id', id);
      if (!await matches(before, typeof old === 'string' ? old.slice(0, 200) : '')) throw new Problem(403, 'Your current password is not right.');
      const secret = await newPassword(password);
      return db.together(async (ask) => {
        const [account] = await ask(`select ${FIELDS} from accounts where id = $1 for update`, [id]);
        if (!account) throw new Problem(401, 'Log in first.');
        await setPassword(ask, id, secret);
        return open(ask, { ...account, ...secret });
      });
    },

    find: (email) => byEmail(email),

    /** For the owner: a new password for a customer who forgot theirs. */
    async resetPassword(email) {
      const password = Array.from({ length: 14 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
      const secret = await newPassword(password), account = await byEmail(email);
      if (!account) return null;
      await db.together((ask) => setPassword(ask, account.id, secret));
      return password;
    },

    /** For the owner: deletes the account of a customer who asks for it, with its logins and the list of its PDFs. Payments stay. */
    remove: async (email) => (await db.ask(`delete from accounts where email = $1 returning ${FIELDS}`, [tidy(email)]))[0] ?? null,
  };
}
