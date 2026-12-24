// PDFs that customers save to their account. The list is in the database (db.mjs), and the PDFs
// themselves are in data/saved, with a folder for each account.
// Nobody but the logged-in owner gets a file, and deleting one removes it from the disk at once.
import { createWriteStream, mkdirSync, renameSync, rmSync, statfsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { finished } from 'node:stream/promises';
import { saving } from '../src/limits.mjs';
import { Problem } from './office.mjs';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, MB = 1024 * 1024;
const SPARE = 2048 * MB; // always left free on the disk
const tidy = (name) => (String(name ?? '').replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\.pdf$/i, '').replace(/\s+/g, ' ').trim().slice(0, 100).trim() || 'My PDF');

export function createFiles({ db, dataDir, now = Date.now, spare = SPARE }) {
  const root = join(dataDir, 'saved');
  const home = (account) => { if (!ID.test(account)) throw new Problem(404, 'Not found.'); return join(root, account); };
  const read = async (account, ask = db.ask) => (await ask('select id, name, bytes, saved from saved_pdfs where account = $1 order by saved desc', [account])).map((f) => ({ ...f, bytes: Number(f.bytes), saved: f.saved.getTime() }));
  /** Says why a PDF does not fit, if it does not. */
  function check(list, id, bytes, level) {
    const max = saving[level], others = list.filter((f) => f.id !== id), used = others.reduce((n, f) => n + f.bytes, 0);
    if (bytes > max.mb * MB) throw new Problem(413, `This PDF is larger than ${max.mb} MB, the most for one PDF in your account. You can still save it to your computer.`);
    if (others.length >= max.files) throw new Problem(409, `Your account is full. It holds ${max.files} PDFs. Delete one below, then try again.`);
    if (used + bytes > max.total * MB) throw new Problem(409, `Your account is full. It holds ${max.total} MB. Delete a PDF below, then try again.`);
  }

  return {
    list: async (account, level) => ({ files: await read(account), max: saving[level] }),

    /** stream: the PDF as it comes in. id: the saved PDF it replaces, if any. */
    async save(account, stream, { id, name, size, level }) {
      const folder = home(account);
      const first = await read(account), known = first.some((f) => f.id === id) ? id : null;
      check(first, known, size || 0, level);
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      const disk = statfsSync(folder);
      if (disk.bavail * disk.bsize < spare + (size || 0)) { console.error('Saved PDFs: the disk is nearly full.'); throw new Problem(503, 'We cannot save PDFs right now. Save it to your computer instead.'); }
      const temp = join(folder, `${randomUUID()}.new`), out = createWriteStream(temp, { mode: 0o600 });
      try {
        let bytes = 0, start = Buffer.alloc(0);
        for await (const part of stream) {
          if (start.length < 1024) start = Buffer.concat([start, part]).subarray(0, 1024);
          bytes += part.length;
          if (bytes > saving[level].mb * MB) check([], null, bytes, level);
          if (!out.write(part)) await new Promise((go, stop) => { out.once('drain', go); out.once('error', stop); });
        }
        out.end();
        await finished(out);
        if (!start.includes('%PDF-')) throw new Problem(400, 'This is not a PDF.');
        return await db.together(async (ask) => {
          await ask('select id from accounts where id = $1 for update', [account]); // one at a time, so the limits hold
          const list = await read(account, ask); // it may have changed while the PDF came in
          const same = list.some((f) => f.id === known) ? known : null;
          check(list, same, bytes, level);
          const file = { id: same ?? randomUUID(), name: tidy(name), bytes, saved: now() };
          await ask('insert into saved_pdfs (id, account, name, bytes, saved) values ($1, $2, $3, $4, $5) on conflict (id) do update set name = $3, bytes = $4, saved = $5', [file.id, account, file.name, bytes, new Date(file.saved)]);
          renameSync(temp, join(folder, `${file.id}.pdf`));
          return file;
        });
      } catch (e) {
        out.destroy();
        await finished(out).catch(() => {});
        rmSync(temp, { force: true });
        throw e;
      }
    },

    /** The place and the details of one PDF. */
    async find(account, id) {
      const file = (await read(account)).find((f) => f.id === id);
      if (!file) throw new Problem(404, 'This PDF is no longer in your account.');
      return { ...file, path: join(home(account), `${file.id}.pdf`) };
    },

    async remove(account, id) {
      if (!ID.test(id)) return;
      const gone = await db.ask('delete from saved_pdfs where account = $1 and id = $2 returning id', [account, id]);
      if (gone.length) rmSync(join(home(account), `${id}.pdf`), { force: true });
    },

    /** The PDFs of an account that was deleted. Its list went with it. */
    clear: (account) => rmSync(home(account), { recursive: true, force: true }),
  };
}
