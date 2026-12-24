// The Pricing page: buying and cancelling. Buying needs an account.
import { h } from './dom.js';
import { attempt, call, error, manage, note, planLine } from './talk.js';

const root = document.querySelector('#plans');
const { plan } = root.dataset;
const KEY = 'pdf-tools-payment';
const LENGTH = { month: '30 days', year: '12 months' };

function remember(value) { try { if (value) localStorage.setItem(KEY, JSON.stringify(value)); else localStorage.removeItem(KEY); } catch { /* private window */ } }
function remembered() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }

function money({ amount, currency }) {
  const f = new Intl.NumberFormat(undefined, { style: 'currency', currency, trailingZeroDisplay: 'stripIfInteger' });
  return f.format(amount / 10 ** new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits);
}

function loadPaddle(info) {
  return new Promise((resolve, reject) => {
    const s = h('script', { src: 'https://cdn.paddle.com/paddle/v2/paddle.js' });
    s.onload = () => {
      if (info.mode === 'sandbox') window.Paddle.Environment.set('sandbox');
      window.Paddle.Initialize({ token: info.token, eventCallback(e) {
        if (e.name !== 'checkout.completed') return;
        const waiting = { transaction: e.data.transaction_id, account: info.account.id };
        remember(waiting);
        claim(waiting.transaction);
      } });
      resolve(window.Paddle);
    };
    s.onerror = () => reject(new Error('The payment window did not load. Turn off any ad blocker for this page and refresh.'));
    document.head.append(s);
  });
}

/** Asks our server for access. The server checks the payment with Paddle, which can take a few seconds to confirm it. */
let claiming = false, who;
async function claim(transaction) {
  if (claiming) return;
  claiming = true;
  error.textContent = '';
  note.textContent = 'Checking your payment…';
  try {
    for (let i = 0; ; i++) {
      try {
        await call('/api/paid/claim', { transaction });
        break;
      } catch (e) {
        if (e.status === 403) remember(null);
        if (e.status !== 404 || i >= 7) throw e;
        await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
      }
    }
    remember(null);
    window.Paddle?.Checkout.close();
    note.textContent = '';
    await draw();
  } catch (e) { note.textContent = ''; error.textContent = e.message; } finally { claiming = false; }
}

function owned(info) {
  return h('div', { className: 'owned' }, h('h2', {}, `${plan} is on`), h('p', {}, planLine(info.access)),
    h('p', {}, `To use ${plan} on another phone or computer, log in there as ${info.account.email}.`),
    h('div', { className: 'row' }, h('button', { type: 'button', onclick: manage }, info.access.repeats ? 'Cancel or see payments' : 'See payments'), h('a', { className: 'button', href: '/account' }, 'Your account')));
}

function cards(items, action) {
  return h('div', { className: 'prices' }, items.map((i) => h('section', {}, h('h2', {}, LENGTH[i.key]), h('p', { className: 'price' }, i.price), h('p', {}, i.text), action?.(i))));
}

async function draw() {
  const info = await call('/api/plan').catch(() => ({ open: false }));
  who = info.account?.id;
  if (info.access) { root.replaceChildren(owned(info), error, note); return; }
  if (!info.open) {
    const { currency, month, year } = root.dataset;
    root.replaceChildren(cards([{ key: 'year', price: currency + year, text: 'Planned price.' }, { key: 'month', price: currency + month, text: 'Planned price.' }]),
      h('p', { className: 'notice' }, h('strong', {}, 'Payments are not available yet.'), ' The free tools work now.'), error, note);
    return;
  }
  let paddle;
  const buy = (item) => attempt(async () => {
    paddle ??= await loadPaddle(info);
    // The payment is tied to the account, so only that account gets the plan.
    paddle.Checkout.open({ items: [{ priceId: item.id, quantity: 1 }], customer: { email: info.account.email }, customData: { account: info.account.id } });
  });
  const items = info.items.sort((a, b) => (a.key === 'year' ? -1 : 1) - (b.key === 'year' ? -1 : 1));
  root.replaceChildren(
    info.mode === 'sandbox' ? h('p', { className: 'notice' }, h('strong', {}, 'Test mode.'), ' No real money is taken. Pay with a Paddle test card.') : '',
    cards(items.map((i) => ({ ...i, price: money(i), text: i.repeats ? `Renews every ${i.key}. Cancel at any time.` : 'One payment. Does not renew.' })),
      (i) => (info.account ? h('button', { type: 'button', className: 'main', onclick: buy(i) }, `Buy ${LENGTH[i.key]}`) : h('a', { className: 'button main', href: '/account?buy' }, 'Log in to buy'))),
    h('p', { className: 'small' }, info.account ? `You are logged in as ${info.account.email}.` : 'You need an account to buy. It takes an email address and a password.'),
    h('p', { className: 'small' }, 'Tax may be added for your country. Paddle takes the payment. By paying you agree to the ', h('a', { href: '/terms' }, 'terms'), ' and ', h('a', { href: '/refunds' }, 'refund policy'), '.'),
    error, note);
}

draw().then(() => {
  // A payment that finished while the page was closing.
  const waiting = remembered();
  if (waiting?.transaction && waiting.account === who && root.querySelector('.prices button')) claim(waiting.transaction);
});
