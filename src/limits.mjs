// Free and paid limits, and the planned price. This is the only place to change them.
// After a change run "npm run build", and restart the server if it is running.
//
// pages: most pages in one job.  mb: most megabytes in one job.  files: most files in one job.

// Only shown while payments are off. Once Paddle is connected, the website shows the prices set in Paddle.
export const price = {
  currency: '$',
  month: 3, // one payment, 30 days
  year: 19, // one payment, 12 months
};

const PAGE_WORK = { free: { pages: 200, mb: 100 }, paid: { pages: 2000, mb: 500 } };
const COMPARING = { free: { pages: 100, mb: 50 }, paid: { pages: 1000, mb: 500 } };
const EDITING = { free: { pages: 50, mb: 50 }, paid: { pages: 1000, mb: 500 } };
// The same for everyone, so these tools never ask anyone to pay.
const FREE_FOR_ALL = { free: { pages: 1000, mb: 500 }, paid: { pages: 1000, mb: 500 } };
const TO_OFFICE = { free: { pages: 30, mb: 15 }, paid: { pages: 300, mb: 200 } };
const READING = { free: { pages: 10, mb: 15 }, paid: { pages: 100, mb: 200 } };
const ON_SERVER = { free: { mb: 10, perHour: 10 }, paid: { mb: 40, perHour: 60 } };

// PDFs saved to an account. files: how many, mb: the biggest one, total: MB for all of them together.
// They are on the disk of the server, so look at its size before raising these. The proxy in front should let in 40 MB at a time.
export const saving = { free: { files: 10, mb: 25, total: 100 }, paid: { files: 200, mb: 39, total: 1000 } };

export const limits = {
  'merge-pdf': { free: { files: 20, pages: 300, mb: 100 }, paid: { files: 200, pages: 3000, mb: 500 } },
  'split-pdf': PAGE_WORK,
  'extract-pdf-pages': PAGE_WORK,
  'delete-pdf-pages': PAGE_WORK,
  'reorder-pdf-pages': PAGE_WORK,
  'rotate-pdf': PAGE_WORK,
  'crop-pdf': PAGE_WORK,
  'compress-pdf': PAGE_WORK,
  'add-page-numbers': PAGE_WORK,
  'watermark-pdf': PAGE_WORK,
  'protect-pdf': PAGE_WORK,
  'unlock-pdf': PAGE_WORK,
  'flatten-pdf': PAGE_WORK,
  'extract-images': PAGE_WORK,
  'pdf-to-text': PAGE_WORK,
  'pages-per-sheet': PAGE_WORK,
  'change-page-size': PAGE_WORK,
  'split-pages-in-half': PAGE_WORK,
  'mix-pdf': PAGE_WORK,
  'header-and-footer': PAGE_WORK,
  'edit-pdf-details': PAGE_WORK,
  'compare-pdf': COMPARING,
  'black-and-white-pdf': COMPARING,
  'pdf-safety-check': COMPARING,
  'scan-checker': COMPARING,
  'split-and-name-pdf': PAGE_WORK,
  'fix-sinhala-tamil-fonts': PAGE_WORK,
  'find-colour-pages': COMPARING,
  'check-invoice-totals': COMPARING,
  'find-missing-pages': { free: { pages: 50, mb: 50 }, paid: { pages: 500, mb: 500 } },
  'edit-pdf': FREE_FOR_ALL,
  'create-pdf': FREE_FOR_ALL,
  'sign-pdf': EDITING,
  'redact-pdf': EDITING,
  'fill-pdf-form': EDITING,
  'jpg-to-pdf': { free: { files: 20, mb: 50 }, paid: { files: 300, mb: 500 } },
  'pdf-to-jpg': { free: { pages: 50, mb: 50 }, paid: { pages: 500, mb: 500 } },
  'pdf-to-word': TO_OFFICE,
  'pdf-to-excel': TO_OFFICE,
  'pdf-to-powerpoint': TO_OFFICE,
  'scan-to-text': READING,
  'searchable-pdf': READING,
  'word-to-pdf': ON_SERVER,
  'excel-to-pdf': ON_SERVER,
  'powerpoint-to-pdf': ON_SERVER,
};

/** Says which limit a job breaks, or null when it fits. job: { files, pages, bytes } */
export function over(slug, job, plan = 'free') {
  const max = limits[slug]?.[plan] ?? {};
  if (max.files && job.files > max.files) return { what: 'files', used: job.files, max: max.files };
  if (max.pages && job.pages > max.pages) return { what: 'pages', used: job.pages, max: max.pages };
  if (max.mb && job.bytes > max.mb * 1024 * 1024) return { what: 'MB', used: Math.ceil(job.bytes / 1024 / 1024), max: max.mb };
  return null;
}

/** "Free up to 200 pages and 100 MB" */
export function describe({ files, pages, mb, perHour }, thing = 'files') {
  return [files && `${files} ${thing}`, pages && `${pages} pages`, mb && `${mb} MB`, perHour && `${perHour} files an hour`].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1');
}
