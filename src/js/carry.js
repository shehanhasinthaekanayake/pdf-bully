// Carries one PDF from one page of this website to another, inside the browser. The editor itself cannot send anything
// anywhere (see the rules in pages.mjs), so it hands a PDF to the Account page, which saves it after logging in.
const HOUR = 3600e3;
const store = (mode, work) => new Promise((resolve, reject) => {
  const no = () => reject(new Error('Your browser does not let us hand over the PDF. Check that this is not a private window, or save it to your computer.'));
  let ask;
  try { ask = indexedDB.open('carry', 1); } catch { no(); return; }
  ask.onupgradeneeded = () => ask.result.createObjectStore('one');
  ask.onerror = no;
  ask.onsuccess = () => {
    const db = ask.result, t = db.transaction('one', mode), got = work(t.objectStore('one'));
    t.oncomplete = () => { db.close(); resolve(got.result); };
    t.onerror = t.onabort = () => { db.close(); no(); };
  };
});
/** what: 'save' (to the account) or 'open' (in the editor). it: { name, blob, id, ticket } */
export const hand = (what, it) => store('readwrite', (s) => s.put({ ...it, at: Date.now() }, what));
export const drop = (what) => store('readwrite', (s) => s.delete(what)).catch(() => {});
export async function waiting(what) {
  const it = await store('readonly', (s) => s.get(what)).catch(() => null);
  if (it && Date.now() - it.at > HOUR) { await drop(what); return null; }
  return it ?? null;
}
/** Tells the other page how it went. */
export const line = () => new BroadcastChannel('carry');
