// The blog at /blog. A post tells what happened to us or what we found out. How to do something belongs in guides.mjs.
// Visitors only see the blog once blogOnline in settings.mjs is true. On your own computer it always works.
//
// date: the day it goes online, as year-month-day. Newest post first.
// title: shown in search results. 25 to 45 letters.  description: 70 to 160 letters.
// tools: the tools linked at the bottom. The first one also gives the picture shown when someone shares the link.
// body: HTML, starting after the first paragraph (intro). Pictures go in src/blog.
//
// Only write a post when you have something of your own to tell. Many general posts can harm the whole website on Google.

const table = (caption, head, rows) => `<div class="scroll"><table class="limits"><caption>${caption}</caption><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${first}</th>${rest.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const picture = (file, width, height, alt, caption) => `<figure><img src="/assets/blog/${file}.png" width="${width}" height="${height}" alt="${alt}" loading="lazy"><figcaption>${caption}</figcaption></figure>`;

export const posts = [
  {
    slug: 'our-redaction-tool-failed', date: '2026-12-24', title: 'Our Redaction Tool Failed Our Own Test', tools: ['redact-pdf', 'delete-pdf-pages', 'split-pdf', 'pdf-safety-check'],
    description: 'We blacked out a page with our own tool and found the old page still inside the file. What went wrong, who should check their files, and what we changed.',
    short: 'The page looked right. The old one was still inside the file.',
    intro: 'Redact PDF has one job: what you black out must be gone. In December 2026 we found that in many files it was not. The page looked right, but a complete copy of the old page was still stored in the file.',
    body: `<p><strong>If you used <a href="/redact-pdf">Redact PDF</a>, <a href="/delete-pdf-pages">Delete pages</a> or <a href="/split-pdf">Split PDF</a> on our website before 24 December 2026 to remove something private, please do it again from your original file.</strong> This matters for PDFs with more than one page.</p>
<h2>What went wrong</h2>
<p>To redact a page, our tool makes a picture of it with the black boxes on top, and puts that picture in place of the page. The other pages are copied into the new file as they are.</p>
<p>The copying was the problem. Pages in a PDF can point at each other. If page 2 has a link that says "back to page 1", then page 2 needs page 1 to be complete. So the copy of page 2 brought the old page 1 along, with every word on it. No page showed it, and you could not have seen it by looking through the file. Someone with the right software could still have taken it out.</p>
<h2>How often it happened</h2>
<p>We made 11 small PDFs. Each has a secret number on page 1. In ten of them, page 2 is connected to page 1 in a different way. Then we ran the old version of our tool on all of them, and searched every part of the new files for the number.</p>
${table('Was the secret number still in the file?', ['How page 2 was connected to page 1', 'Before', 'Now'], [
    ['Not connected at all', 'Gone', 'Gone'],
    ['A link to page 1, made in two ways', 'Still there', 'Gone'],
    ['Form boxes that belong together', 'Still there', 'Gone'],
    ['A button that hides a box on page 1', 'Still there', 'Gone'],
    ['A shared list of pictures, stored in two ways', 'Still there', 'Gone'],
    ['An article that runs over both pages', 'Still there', 'Gone'],
    ['The reading order for screen readers', 'Still there', 'Gone'],
    ['Notes left by the program that made the PDF', 'Still there', 'Gone'],
    ['A digital signature', 'Still there', 'Gone'],
  ])}
<p>Ten of the 11 files failed. We chose these connections because we expected trouble, so this does not mean that ten out of 11 real files were affected. But links, forms and shared pictures are common in contracts and reports.</p>
<p>Deleting a page and splitting a PDF use the same way of copying. They failed on the same ten files.</p>
<h2>Why we had not noticed</h2>
<p>We had tested with simple files. We looked at the page, tried to copy the words from it, and found nothing. That test is worth doing, but it only covers what is on the pages. It says nothing about parts of the file that no page shows.</p>
<h2>What we changed</h2>
<ul><li>When pages are copied, everything that leads back to a removed page is now cut off.</li>
<li>Before Redact PDF gives you the file, it has to be able to follow every connection. If it cannot read a part, it stops and gives you no file at all. No file is better than one that only looks safe.</li>
<li>The 11 files are now part of the checks we run when we change the tools.</li></ul>
<h2>Test the program you use</h2>
<p>We cannot promise that no other kind of connection exists. That is why we made the test public. The <a href="/redaction-test">redaction test</a> gives you a two-page PDF with three made-up numbers. Black them out in any program, ours or another one, and the page tells you whether they are still in the file.</p>
<p>For how to choose what to black out, and what people forget, see our guide on <a href="/guides/hide-text-in-a-pdf">blacking out text safely</a>.</p>`,
  },
  {
    slug: 'does-this-pdf-site-upload-my-file', date: '2026-12-24', title: 'How to Tell if a PDF Site Uploads Your File', tools: ['merge-pdf', 'pdf-to-jpg', 'pdf-to-word', 'word-to-pdf'],
    description: 'Two checks you can do on any PDF website, with no special software: switch off the internet, or watch what the page sends. We tried both on our own tools.',
    short: 'Two checks for any website, tried on our own first.',
    intro: 'Many PDF websites, ours included, say that your file stays on your computer. You do not have to believe any of us. There are two ways to check, and the easier one takes about a minute.',
    body: `<h2>Check 1: switch off the internet</h2>
<p>A website cannot send your file anywhere while you are offline. If the tool still works, it is doing the work on your computer.</p>
<ol><li>Open the tool and run it once with a file that is not private.</li>
<li>Switch off the Wi-Fi, or pull out the cable. On a phone, use flight mode.</li>
<li>Without refreshing the page, run the tool on a second file.</li></ol>
<p>Do not skip the first step. We did, and our own <a href="/merge-pdf">Merge PDF</a> stopped with "Part of this page did not load". The page fetches the part that reads PDFs only when you choose your first file. After one run with the internet on, it worked without.</p>
${table('Our tools, with the internet switched off after the first file', ['Tool', 'Second file'], [
    ['Merge PDF', 'Worked'], ['PDF to JPG', 'Worked'], ['PDF to Word', 'Worked'], ['PDF to text', 'Worked'], ['Black and white PDF', 'Worked'], ['Scan to text', 'Worked'], ['Word to PDF', 'Did not work. It needs our server.'],
  ])}
<p>If a tool fails even after a first run, that does not prove that it sends your file. It may only be missing another part of its own program. Use the second check to find out.</p>
<h2>Check 2: watch what the page sends</h2>
<p>This works in Chrome, Edge and Firefox on a computer.</p>
<ol><li>Open the tool and press F12. On a Mac, press Cmd, Option and I. A panel opens.</li>
<li>Choose the Network tab in that panel.</li>
<li>Run the tool with a file that is not private, and about 1 MB or larger, so that it stands out.</li>
<li>Look at the Method column. If you do not see it, right-click a column heading and turn it on. GET means that the page fetched something. POST or PUT means that it sent something.</li>
<li>Click a POST or PUT line and find Content-Length under the request headers. That is how many bytes were sent. If it is about the size of your file, it was your file.</li></ol>
<p>We recorded two of our tools like this:</p>
${table('What the page asked for after we chose a file', ['Tool', 'Fetched', 'Sent'], [
    ['Merge PDF, two files', 'The part of our program that reads PDFs', 'Nothing'],
    ['Word to PDF, a file of 213,264 bytes', 'Nothing before the file went out', '213,264 bytes, the whole file'],
  ])}
<p>So yes, one of our tools does upload. Word, Excel and PowerPoint to PDF need a program that does not run inside a web page. Those files go to our server, are converted, and are then deleted. The other 42 of our 45 tools work on your computer.</p>
<p>You may also see small requests to Google on our pages. That is Google Analytics, which counts visits. We left it out of the recording above. The <a href="/privacy">privacy policy</a> says what it receives.</p>
<h2>What these checks cannot tell you</h2>
<ul><li><strong>What happens after an upload.</strong> A website can say that it deletes your file after an hour. Nobody outside can check that. You have to decide whether you trust the company.</li>
<li><strong>What happens later.</strong> A dishonest page could wait until you are online again. If the file is very private, close the tab before you switch the internet back on. For the most private files, use a program installed on your computer.</li>
<li><strong>What happens next month.</strong> Websites change. Check again now and then if you use one for private files.</li></ul>
<h2>An upload is not always wrong</h2>
<p>For a menu or a school essay, it hardly matters. For a passport, a payslip or a medical letter, it does. Decide by the file, not by the website: if you would not hand it to a stranger to copy, spend the minute on check 1.</p>`,
  },
  {
    slug: 'twelve-wrong-invoices', date: '2026-12-24', title: 'We Made 12 Wrong Invoices to Test Our Checker', tools: ['check-invoice-totals', 'compare-pdf', 'pdf-to-excel'],
    description: 'Our invoice checker marked six of 12 mistakes and called the other six invoices right. See which ones it missed, and what you still have to check yourself.',
    short: 'It caught six. The other six are the interesting ones.',
    intro: 'We wrote one correct invoice, then made 12 copies with one mistake in each. Our own checker marked six of them. It told us that all sums were right on the other six, and in a way it was correct.',
    body: `<h2>The invoice</h2>
<p>It is a made-up bill for 12 office chairs, 8 desk lamps and delivery, with a 10% discount and 18% VAT. The correct total is 80,181.00. We ran each copy through <a href="/check-invoice-totals">Check the totals</a>, which adds up an invoice again and marks sums that do not fit.</p>
<h2>What it marked</h2>
${table('Six mistakes that were found', ['The mistake', 'What was marked'], [
    ['45,000 for the chairs in place of 54,000', 'The chairs, and the subtotal'],
    ['Subtotal too high by 1,000', 'The subtotal'],
    ['"Discount 10%" printed, but only 5% taken off', 'The discount, the VAT and the total'],
    ['Delivery left out of the subtotal', 'The subtotal'],
    ['Two digits swapped in the total', 'The total'],
    ['Total too high by 0.10', 'The total'],
  ])}
${picture('marked-invoice', 1130, 500, 'An invoice with a red box around the amount for the office chairs and another around the subtotal', 'The first copy. One wrong number leads to two marks, because the subtotal no longer fits the lines above it.')}
<p>When several sums are marked, start with the one at the top. The ones below it are often right and only look wrong because of it.</p>
<h2>What it missed</h2>
${table('Six mistakes that were not found', ['The mistake', 'Too much on the bill'], [
    ['Price of 5,400 for a chair in place of 4,500', '11,469.60'],
    ['21 chairs in place of 12', '43,011.00'],
    ['The lamps listed twice', '19,116.00'],
    ['VAT of 20% in place of 18%', '1,359.00'],
    ['VAT worked out before the discount', '1,359.00'],
    ['Total too high by 0.01', '0.01'],
  ])}
<p>The last one is on purpose. Many invoices are off by a cent because of rounding, and marking them all would hide the real mistakes.</p>
<p>The other five have something in common: every sum on the page is right. 21 times 4,500 really is 94,500. The invoice just does not match what you ordered. No program can see that from the invoice alone.</p>
<p>VAT before or after the discount is a special case. The checker accepts both, because it does not know the rules where you live or what was agreed.</p>
<h2>The mistakes that cost the most</h2>
<p>None of the mistakes in the first table moved the total by more than 4,000. The largest one in the second table adds 43,011.00, more than half of the correct total. An invoice that adds up looks trustworthy, which is why these get paid.</p>
<p>So use both kinds of check. Let a tool do the sums, then put the invoice next to your order and compare these yourself. If you have a quotation with the same layout, <a href="/guides/check-invoice-against-quotation">Compare PDFs can mark the differences for you</a>.</p>
<ol><li>The quantity on each line, with what you ordered and what arrived.</li>
<li>The price of each item, with the quotation.</li>
<li>Whether any line appears twice, also on last month's invoice.</li>
<li>The tax rate, and whether the discount was taken off first.</li>
<li>The bank account, with the one you paid last time. If it changed, call them on a number you already have.</li></ol>
<h2>What this test does not show</h2>
<p>Our invoice had a clean layout, with the quantity, price and amount in straight columns. Unusual layouts can be read wrongly, and then a correct sum may be marked or a wrong one passed over. A scan has to be made <a href="/searchable-pdf">searchable</a> first.</p>`,
  },
];
