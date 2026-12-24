// Helps a customer with their account. The website can keep running.
//   npm run account -- password customer@example.com   gives them a new password
//   npm run account -- remove customer@example.com     deletes the account and its saved PDFs
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAccounts } from './accounts.mjs';
import { createPaid } from './paid.mjs';
import { createFiles } from './files.mjs';
import { databaseFrom } from './db.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));
const dataDir = process.env.DATA_DIR || join(root, 'data');
const [what, email] = process.argv.slice(2);
const stop = (text) => { console.log(text); process.exit(1); };
if (!['password', 'remove'].includes(what) || !email) stop('Use: npm run account -- password customer@example.com\nOr:  npm run account -- remove customer@example.com');
const db = databaseFrom(process.env, dataDir);
try {
  const accounts = createAccounts({ db });
  const account = await accounts.find(email);
  if (!account) stop('There is no account with that email address.');
  if (what === 'password') {
    console.log(`New password: ${await accounts.resetPassword(email)}\nSend it to the customer, and ask them to change it on the Account page.`);
  } else {
    // A deleted account must not go on being charged.
    const pass = await createPaid({ db, env: process.env }).current(account.id, true);
    if (pass?.repeats) stop('This customer has a plan that renews. Cancel it in Paddle first, then run this again.');
    await accounts.remove(email);
    createFiles({ db, dataDir }).clear(account.id);
    console.log('The account and its saved PDFs are deleted.');
  }
  await db.close();
  process.exit(0);
} catch (e) { stop(e.message); }
