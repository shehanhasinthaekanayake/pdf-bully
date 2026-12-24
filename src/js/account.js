// The Account page: creating an account, logging in (also with Google) and out, and changing the password.
import { h, field } from './dom.js';
import { attempt, call, date, error, manage, note, planLine } from './talk.js';
import { drop, hand, line, waiting } from './carry.js';

const root = document.querySelector('#account');
const { plan, mail } = root.dataset;
const query = new URLSearchParams(location.search), buying = query.has('buy');
let google = false, carried = null; // carried: a PDF from the editor that is to be saved here

// What the server says in the address after a visit to Google.
const PROBLEMS = {
  stopped: 'You did not finish logging in with Google.',
  email: 'Google has not confirmed the email address of that account. Use an email address and password instead.',
  password: 'There is already an account with this email address. Log in with your password instead.',
  many: 'Too many tries. Wait an hour and try again.',
  google: 'Logging in with Google did not work. Try again.',
};
const LOGO = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
function googleButton() {
  const link = h('a', { className: 'google', href: `/api/account/google${buying ? '?buy' : ''}` });
  link.innerHTML = LOGO;
  link.append('Continue with Google');
  return [link, h('p', { className: 'or' }, 'or use your email address')];
}

const password = (name, autocomplete) => h('input', { name, type: 'password', autocomplete, required: true, maxLength: 200, ...(autocomplete === 'new-password' && { minLength: 8 }) });

function enter(fresh) {
  const email = h('input', { name: 'email', type: 'email', autocomplete: 'username', required: true, maxLength: 254 });
  const secret = password('password', fresh ? 'new-password' : 'current-password');
  const swap = h('button', { type: 'button', onclick: () => { error.textContent = note.textContent = ''; enter(!fresh); } }, fresh ? 'I already have an account' : 'Create an account');
  root.replaceChildren(h('form', { className: 'owned narrow', onsubmit: attempt(async () => {
    await call(fresh ? '/api/account/signup' : '/api/account/login', { email: email.value, password: secret.value });
    if (buying) location.href = '/pricing'; else await draw();
  }) },
  h('h2', {}, fresh ? 'Create an account' : 'Log in'),
  buying && h('p', {}, `You need an account to buy ${plan}.`),
  carried && h('p', {}, fresh ? 'Create a free account to save ' : 'Log in to save ', h('strong', {}, `${carried.name}.pdf`), '. Your PDF is waiting here.'),
  google && googleButton(),
  field('Email address', email), field('Password', secret, fresh && 'At least 8 characters.'), error, note,
  h('div', { className: 'row' }, h('button', { className: 'main' }, fresh ? 'Create account' : 'Log in'), swap),
  !fresh && mail && h('p', { className: 'small' }, 'Forgot your password? Write to ', h('a', { href: `mailto:${mail}` }, mail), ' from the email address of your account.')));
}

const size = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const get = async (f) => { const r = await fetch(`/api/saved/${f.id}`).catch(() => null); if (!r?.ok) throw new Error((await r?.json().catch(() => null))?.error ?? 'We could not get your PDF. Check your internet and try again.'); return r.blob(); };
/** Sends the PDF from the editor to the account. */
async function keep() {
  const it = carried;
  note.textContent = `Saving ${it.name}.pdf\u2026`;
  const { max } = await call('/api/saved');
  if (it.blob.size > max.mb * 1024 * 1024) throw new Error(`${it.name}.pdf is ${size(it.blob.size)}. The most for one PDF in your account is ${max.mb} MB. You can still save it to your computer with Save PDF.`);
  let r;
  try { r = await fetch(`/api/saved?${new URLSearchParams({ name: it.name, ...(it.id && { id: it.id }) })}`, { method: 'POST', headers: { 'Content-Type': 'application/pdf' }, body: it.blob }); } catch { throw new Error('We could not connect. Check your internet and try again.'); }
  const file = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(file.error ?? 'Your PDF could not be saved. Try again.');
  carried = null;
  await drop('save');
  line().postMessage({ ticket: it.ticket, id: file.id });
  return file;
}
async function shelf(el) {
  const { files, max } = await call('/api/saved'), used = files.reduce((n, f) => n + f.bytes, 0);
  const row = (f) => h('li', {}, h('div', {}, h('strong', {}, `${f.name}.pdf`), h('span', { className: 'small' }, `${date(f.saved)}, ${size(f.bytes)}`)), h('div', { className: 'row' },
    h('button', { type: 'button', 'aria-label': `Open ${f.name}`, onclick: attempt(async () => { note.textContent = 'Opening\u2026'; await hand('open', { name: f.name, id: f.id, blob: await get(f) }); location.href = '/edit-pdf?saved'; }) }, 'Open'),
    h('a', { className: 'button', href: `/api/saved/${f.id}`, download: `${f.name}.pdf`, 'aria-label': `Download ${f.name}` }, 'Download'),
    h('button', { type: 'button', 'aria-label': `Delete ${f.name}`, onclick: attempt(async () => { if (!confirm(`Delete ${f.name}.pdf? You cannot undo this.`)) return; await call('/api/saved/delete', { id: f.id }); await shelf(el); }) }, 'Delete')));
  el.replaceChildren(h('h2', {}, 'Your PDFs'), carried && h('div', { className: 'notice' }, h('p', {}, h('strong', {}, `${carried.name}.pdf`), ' is not saved yet.'), h('div', { className: 'row' }, h('button', { type: 'button', className: 'main', onclick: attempt(async () => { const f = await keep(); await shelf(el); note.textContent = `${f.name}.pdf is saved.`; }) }, 'Save it now'), h('button', { type: 'button', onclick: attempt(async () => { carried = null; await drop('save'); await shelf(el); }) }, 'Do not save'))) || '',
    files.length ? h('ul', { className: 'saved' }, files.map(row)) : h('p', {}, 'Nothing saved yet. Make something in ', h('a', { href: '/create-pdf' }, 'Create PDF'), ' or ', h('a', { href: '/edit-pdf' }, 'Edit PDF'), ' and press Save to my account.'),
    h('p', { className: 'small' }, `${files.length} of ${max.files} PDFs, ${size(used)} of ${max.total} MB. Only you can open them. They stay until you delete them.`));
}

function inside({ account, access }) {
  const mine = h('section', {}, h('h2', {}, 'Your PDFs'), h('p', {}, 'Loading\u2026'));
  attempt(async () => { let f = null; try { if (carried) f = await keep(); } finally { await shelf(mine); } if (f) note.textContent = `${f.name}.pdf is saved. You can close this page and go on editing.`; })();
  const old = password('old', 'current-password'), next = password('password', 'new-password');
  const form = h('form', { onsubmit: attempt(async () => {
    await call('/api/account/password', { old: old.value, password: next.value });
    form.reset();
    note.textContent = 'Your password is changed.';
  }) }, h('input', { type: 'text', name: 'username', autocomplete: 'username', value: account.email, hidden: true, readOnly: true }),
  field('Current password', old), field('New password', next, 'At least 8 characters.'), h('button', {}, 'Change password'));
  root.replaceChildren(h('div', { className: 'owned' }, h('p', {}, 'You are logged in as ', h('strong', {}, account.email), '.'), error, note, mine,
    access ? [h('h2', {}, `${plan} is on`), h('p', {}, planLine(access))] : h('p', {}, `You do not have ${plan}. The free tools and your saved PDFs work without it.`),
    h('div', { className: 'row' },
      access ? h('button', { type: 'button', onclick: manage }, access.repeats ? 'Cancel or see payments' : 'See payments') : h('a', { className: 'button', href: '/pricing' }, `See ${plan}`),
      h('button', { type: 'button', onclick: attempt(async () => { await call('/api/account/logout', {}); await drop('save'); await drop('open'); carried = null; enter(false); }) }, 'Log out')),
    account.password !== false ? h('details', { className: 'restore' }, h('summary', {}, 'Change password'), form) : h('p', { className: 'small' }, 'You log in with Google.')));
}

/** Waits for the PDF that the editor is making. After logging in with Google it is there already. */
async function arriving() {
  const ticket = query.get('save');
  let it = await waiting('save');
  if (!ticket || it?.ticket === ticket) return it;
  root.replaceChildren(h('p', { role: 'status' }, 'Getting your PDF ready\u2026'), error);
  const from = line();
  let stopped = null;
  from.onmessage = (e) => { if (e.data.ticket === ticket && e.data.stopped) stopped = e.data.stopped; };
  for (let i = 0; i < 600 && !stopped; i++) {
    await new Promise((r) => setTimeout(r, 400));
    it = await waiting('save');
    if (it?.ticket === ticket) { from.close(); return it; }
  }
  from.close();
  error.textContent = stopped ?? 'Your PDF did not arrive. Go back to the editor and press Save to my account again.';
  return null;
}

async function draw() {
  carried ??= await arriving();
  const info = await call('/api/plan');
  google = info.google;
  if (info.account) inside(info); else enter(buying || (!!carried && !carried.id));
}
draw().then(() => {
  const problem = query.get('problem');
  if (Object.hasOwn(PROBLEMS, problem ?? '')) error.textContent = PROBLEMS[problem];
  if (query.has('linked')) note.textContent = 'From now on, log in with Google. The old password for this account no longer works.';
  if (query.has('save')) history.replaceState(null, '', '/account');
  if (problem || query.has('linked')) history.replaceState(null, '', buying ? '/account?buy' : '/account');
}).catch((e) => { error.textContent = e.message; root.replaceChildren(error); });
