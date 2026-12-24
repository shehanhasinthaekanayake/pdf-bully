// Shared by the Pricing and Account pages: talking to our server, and showing what went wrong.
import { h } from './dom.js';

export const note = h('p', { className: 'status', role: 'status' }), error = h('p', { className: 'error', role: 'alert' });
export const date = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

export async function call(path, data) {
  let res;
  try { res = await fetch(path, data && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); } catch { throw new Error('We could not connect. Check your internet and try again.'); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error ?? 'Something went wrong. Try again.'), { status: res.status });
  return json;
}

/** Runs the work of a button or form, which cannot be pressed again until it is done. */
export const attempt = (work) => async (e) => {
  e?.preventDefault();
  const button = e?.submitter ?? e?.currentTarget;
  error.textContent = note.textContent = '';
  if (button) button.disabled = true;
  try { await work(); } catch (err) { note.textContent = ''; error.textContent = err.message; } finally { if (button) button.disabled = false; }
};

export const planLine = ({ until, repeats }) => (repeats ? `It renews by itself. The current period ends around ${date(until)}.` : `It lasts until ${date(until)} and does not renew by itself.`);
export const manage = attempt(async () => { location.href = (await call('/api/paid/manage', {})).url; });
