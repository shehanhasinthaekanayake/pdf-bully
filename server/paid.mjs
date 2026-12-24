// Paid access through Paddle. Paddle is always asked directly whether a payment is real.
// Each payment belongs to one customer account, so the plan is on wherever that customer is logged in.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Problem } from './office.mjs';

const HOSTS = { sandbox: 'https://sandbox-api.paddle.com', live: 'https://api.paddle.com' };
const DAYS = { month: 30, year: 365 };
const DAY = 86400e3;

export function createPaid({ db, env, fetch = globalThis.fetch, now = Date.now }) {
  const mode = env.PADDLE_ENV === 'live' ? 'live' : 'sandbox';
  const prices = Object.fromEntries(Object.entries({ month: env.PADDLE_PRICE_MONTH, year: env.PADDLE_PRICE_YEAR }).filter(([, v]) => v));
  const token = env.PADDLE_CLIENT_TOKEN || '';
  const problem = !env.PADDLE_API_KEY || !token || !Object.keys(prices).length ? 'off, because the Paddle values in .env are not filled in yet'
    : token.startsWith(mode === 'live' ? 'live_' : 'test_') ? null : `off, because PADDLE_CLIENT_TOKEN does not belong to ${mode} mode`;

  // Payments are in the database, see db.mjs. Times are numbers here and dates there.
  const load = async (where, values) => (await db.ask(`select * from payments where mode = $1 and (${where}) order by until desc`, [mode, ...values])).map((r) => ({ ...r, until: r.until.getTime(), checked: r.checked?.getTime() ?? 0 }));

  async function paddle(path, options = {}) {
    const res = await fetch(HOSTS[mode] + path, { ...options, headers: { Authorization: `Bearer ${env.PADDLE_API_KEY}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(`Paddle answered ${res.status} ${json.error?.code ?? ''} for ${path.split('?')[0]}`), { status: res.status });
    return json.data;
  }

  let shelf = null;
  async function offer() {
    if (problem) return { open: false };
    if (!shelf || now() - shelf.at > 3600e3) {
      try {
        const items = await Promise.all(Object.entries(prices).map(async ([key, id]) => {
          const p = await paddle(`/prices/${encodeURIComponent(id)}`);
          return { key, id, amount: Number(p.unit_price.amount), currency: p.unit_price.currency_code, repeats: !!p.billing_cycle };
        }));
        shelf = { at: now(), items };
      } catch (e) {
        console.error('Payments:', e.message);
        return { open: false };
      }
    }
    return { open: true, mode, token, items: shelf.items };
  }

  /** Asks Paddle about one payment and works out how long access lasts. */
  async function look(id) {
    const t = await paddle(`/transactions/${id}`);
    const item = (t.items ?? []).find((i) => Object.values(prices).includes(i.price?.id));
    if (!item || !['paid', 'completed'].includes(t.status)) return null;
    const plan = Object.keys(prices).find((k) => prices[k] === item.price.id);
    const adjustments = await paddle(`/adjustments?transaction_id=${id}`);
    const given = (a) => a.status === 'approved' && (a.action === 'refund' ? a.type === 'full' : a.action === 'chargeback');
    const undone = adjustments.some((a) => a.status === 'approved' && a.action === 'chargeback_reverse');
    let repeats = false;
    let until = new Date(t.billed_at ?? t.created_at).getTime() + DAYS[plan] * DAY;
    if (t.subscription_id) {
      const s = await paddle(`/subscriptions/${t.subscription_id}`);
      // Cancelled customers keep what they paid for. A day of grace covers slow renewals.
      repeats = !!s.current_billing_period && s.scheduled_change?.action !== 'cancel';
      until = s.current_billing_period ? new Date(s.current_billing_period.ends_at).getTime() + DAY : new Date(s.canceled_at ?? 0).getTime();
    }
    return { transaction: id, subscription: t.subscription_id ?? null, customer: t.customer_id, plan, repeats, account: t.custom_data?.account ?? null, until: adjustments.some(given) && !undone ? 0 : until };
  }

  async function refresh(record) {
    const fresh = await look(record.transaction);
    Object.assign(record, fresh ? { until: fresh.until, repeats: fresh.repeats, customer: fresh.customer, subscription: fresh.subscription } : { until: 0, repeats: false }, { checked: now(), stale: false });
    await db.ask('update payments set until = $3, repeats = $4, customer = $5, subscription = $6, checked = $7, stale = false where mode = $1 and transaction = $2',
      [mode, record.transaction, new Date(record.until), record.repeats, record.customer, record.subscription, new Date(record.checked)]);
  }

  /** A renewal is a new payment of the same subscription, and keeps the row it has. The account of a row never changes. */
  const remember = (info) => db.together(async (ask) => {
    const values = [mode, info.transaction, info.subscription, info.customer, info.plan, info.repeats, new Date(info.until), new Date(now())];
    await ask('select pg_advisory_xact_lock(hashtext($1))', [info.subscription ?? info.transaction]); // the browser and a notice can arrive together
    const known = await ask(`update payments set subscription = $3, customer = $4, plan = $5, repeats = $6, until = $7, checked = $8, stale = false
      where mode = $1 and (transaction = $2 or subscription = $3) returning transaction`, values);
    if (!known.length) await ask('insert into payments (mode, transaction, subscription, customer, plan, repeats, until, checked, account) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [...values, info.account]);
  });

  /** The plan of one account, or null. "ask" checks with Paddle right away. */
  async function current(account, ask = false) {
    if (!account) return null;
    const own = await load('account = $2', [account]);
    for (const record of own) {
      const age = now() - (record.checked ?? 0);
      // Checked with Paddle once a day, at once after a Paddle notice, and when time runs out in case it renewed.
      // A payment that ended long ago is left alone.
      const due = record.stale || (record.until > now() ? age > DAY : age > 300e3 && now() - record.until < 60 * DAY);
      if (!problem && (ask || due)) await refresh(record).catch((e) => { if (ask) throw e; console.error('Payments:', e.message); });
    }
    const best = own.sort((a, b) => b.until - a.until)[0];
    return best && best.until > now() ? { record: best, until: best.until, repeats: !!best.repeats } : null;
  }

  const needOpen = () => { if (problem) throw new Problem(503, 'Payments are not available yet.'); };

  return {
    status: () => problem ?? `on, ${mode === 'live' ? 'LIVE, real money' : 'test mode (sandbox)'}`,
    offer,
    current,

    /** Called by the browser after checkout. A payment only counts for the account it was made from. */
    async claim(account, { transaction }) {
      needOpen();
      if (!/^txn_[a-z0-9]{20,40}$/.test(transaction ?? '')) throw new Problem(400, 'That payment could not be read.');
      const info = await look(transaction).catch((e) => { if (e.status === 404) return null; throw e; });
      if (!info || info.account !== account) throw new Problem(404, 'Paddle has not confirmed this payment yet. Wait a minute and refresh this page.');
      if (info.until <= now()) throw new Problem(403, 'This payment was refunded or has run out.');
      await remember(info);
      return { until: info.until };
    },

    async portal({ record }) {
      needOpen();
      const s = await paddle(`/customers/${record.customer}/portal-sessions`, { method: 'POST', body: JSON.stringify(record.subscription ? { subscription_ids: [record.subscription] } : {}) });
      return s.urls.general.overview;
    },

    /** Paddle's notices only say "look again". The facts are then read from Paddle itself. */
    async webhook(raw, header) {
      if (!env.PADDLE_WEBHOOK_SECRET || !header) return false;
      const parts = header.split(';').map((p) => p.split('='));
      const ts = parts.find(([k]) => k === 'ts')?.[1];
      if (!ts || Math.abs(now() / 1000 - Number(ts)) > 300) return false;
      const want = createHmac('sha256', env.PADDLE_WEBHOOK_SECRET).update(`${ts}:`).update(raw).digest();
      const good = parts.some(([k, v]) => { const got = Buffer.from(v ?? '', 'hex'); return k === 'h1' && got.length === want.length && timingSafeEqual(got, want); });
      if (!good) return false;
      const { event_type: type = '', data = {} } = JSON.parse(raw.toString());
      const text = (v) => (typeof v === 'string' ? v : null);
      // Without the database this fails, and Paddle sends the notice again later.
      const [record] = await load('transaction in ($2, $3) or subscription in ($2, $4)', [data.id, data.transaction_id, data.subscription_id].map(text));
      if (record) {
        await db.ask('update payments set stale = true where mode = $1 and transaction = $2', [mode, record.transaction]);
        refresh(record).catch((e) => console.error('Payments:', e.message)); // tried again on the next visit if this fails
      } else if (type === 'transaction.completed' && !problem) {
        look(data.id).then((info) => info?.account && remember(info)).catch((e) => console.error('Payments:', e.message));
      }
      return true;
    },
  };
}
