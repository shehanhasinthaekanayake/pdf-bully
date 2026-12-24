/** An error whose message is written for the visitor. */
export class UserError extends Error {
  // Checked instead of instanceof, because separately loaded parts of the site each have their own copy.
  friendly = true;
}
