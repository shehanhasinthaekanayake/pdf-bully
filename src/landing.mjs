// Pages for one job, and comparisons with other PDF programs.
//
// jobs: a page with a tool on it. tool: which one. size: the limit already chosen in Compress PDF, in bytes.
// articles: a page to read. Prices and limits of others were read on their own websites on the date in CHECKED.
// Before you change that date, open each page in "sources" again and correct what has changed.
// example: a test or a picture at the top, as [heading, HTML]. Pictures are in src/guides. Run the test again if the tool changes.
// title: under 50 letters. description: 70 to 160 letters.
import { limits } from './limits.mjs';

export const CHECKED = '24 December 2026';
const redact = limits['redact-pdf'].free, merge = limits['merge-pdf'].free, compress = limits['compress-pdf'].free;
const table = (caption, head, rows) => `<div class="scroll"><table class="limits"><caption>${caption}</caption><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${first}</th>${rest.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

export const jobs = [
  {
    path: 'compress-pdf-to-100kb', tool: 'compress-pdf', size: 100e3,
    title: 'Compress a PDF to 100 KB, Free', heading: 'Compress a PDF to 100 KB',
    description: 'Get a PDF under 100 KB for an application form or exam portal. The limit is already set. Free, with no sign-up, and your file is not uploaded.',
    intro: 'Choose your PDF and press Compress. The 100 KB limit is already set.',
    example: ['How many pages fit? We tried it', `<p>We made scans of a typed letter, with a little paper grain, and put them through this page. Then we had <a href="/scan-to-text">Scan to text</a> read the result.</p>${table('Scanned letter pages at 200 dpi, squeezed under 100 KB', ['Pages', 'Before', 'Words that could still be read'], [['1', '682 KB', '385 of 388'], ['2', '1.4 MB', '646 of 768'], ['3', '2.0 MB', '690 of 1,151'], ['5', '3.4 MB', '166 of 1,919']])}
<p>So 100 KB is really a limit for one page. Two pages lose about one word in six, and the small print goes first.</p><figure><img src="/assets/guides/fit-100kb.png" width="1648" height="324" alt="The same lines from four files of 100 KB. Clear with 1 page, a little soft with 2, blurred with 3, and hardly readable with 5." loading="lazy"><figcaption>The same lines when 1, 2, 3 or 5 pages have to share 100 KB.</figcaption></figure>`],
    about: [
      ['If you have more than one page', 'Send only the page they ask for. <a href="/extract-pdf-pages">Extract pages</a> takes it out. If they need all of it, ask whether you may send several files, or a link.'],
      ['Scanning again rarely helps', 'We scanned the three pages again in grey, at 150 dpi and on clean white paper. About the same number of words was lost. What counts is the number of pages, not the settings of the scanner.'],
      ['Why the result is a little under the limit', 'Some websites count 100 KB as 100,000 bytes and others as 102,400. We aim below the smaller number, so the file passes both.'],
    ],
    faq: [
      ['What if my PDF cannot get that small?', 'You get the smallest version we could make, and we tell you its size. Then remove pages, or split the file if the form takes more than one.'],
      ['Will the text stay sharp?', 'Typed text does. Text in a scan is part of a picture, so it gets softer the more it is squeezed. Always read the new file before you send it.'],
    ],
  },
  {
    path: 'compress-pdf-to-200kb', tool: 'compress-pdf', size: 200e3,
    title: 'Compress a PDF to 200 KB, Free', heading: 'Compress a PDF to 200 KB',
    description: 'Make a PDF smaller than 200 KB for job, visa and college forms. The limit is already set. Free, with no sign-up, and your file is not uploaded.',
    intro: 'Choose your PDF and press Compress. The 200 KB limit is already set.',
    example: ['How many pages fit? We tried it', `<p>These are scans of a typed letter with 8 and 11 point text. After each run we counted the words that <a href="/scan-to-text">Scan to text</a> could still read.</p>${table('Scanned letter pages at 200 dpi, squeezed under 200 KB', ['Pages', 'Before', 'Words that could still be read'], [['1', '682 KB', '387 of 388'], ['2', '1.4 MB', '762 of 768'], ['3', '2.0 MB', '1,087 of 1,151'], ['5', '3.4 MB', '1,155 of 1,919']])}
<p>Two pages are safe. Three are readable, but about one word in 18 was read wrongly. With five, two words in five are gone.</p><figure><img src="/assets/guides/fit-200kb.png" width="1648" height="324" alt="The same lines from four files of 200 KB. Clear with 1 and 2 pages, a little soft with 3, blurred with 5." loading="lazy"><figcaption>The same lines when 1, 2, 3 or 5 pages have to share 200 KB.</figcaption></figure>`],
    about: [
      ['Good for certificates and ID copies', 'A certificate of two pages, or both sides of an ID card, is about what this limit is made for. To put both sides into one file first, use <a href="/jpg-to-pdf">JPG to PDF</a>.'],
      ['Check the small print', 'Open the new file and zoom in on the ID number, the stamp and the signature. Those are the parts an office rejects when they are blurred.'],
      ['Black out what they do not need', 'Many forms ask for a document but not for every number on it. Use <a href="/redact-pdf">Redact PDF</a> before you compress, not after.'],
    ],
    faq: [
      ['Is it better to start from the original?', 'Yes. Compressing a file that was already compressed loses more detail each time. Go back to the first scan if you still have it.'],
      ['Can I choose another size?', 'Yes. The list also has 300 KB, 500 KB and 1, 2, 5 and 10 MB.'],
    ],
  },
  {
    path: 'compress-pdf-to-1mb', tool: 'compress-pdf', size: 1e6,
    title: 'Compress a PDF to 1 MB, Free', heading: 'Compress a PDF to 1 MB',
    description: 'Shrink a PDF to less than 1 MB for email and online forms, and keep the pictures as clear as the limit allows. Free, with no sign-up.',
    intro: 'Choose your PDF and press Compress. The 1 MB limit is already set, and the pictures stay as clear as it allows.',
    example: ['Ten scanned pages, tried out', '<p>We put a scan of ten letter pages through this page. It went from 6.8 MB to 954 KB, and <a href="/scan-to-text">Scan to text</a> could still read 3,802 of its 3,832 words. That is as sharp as one page at 100 KB. With 20 pages, expect them to look like two pages at 100 KB, where about one word in six was lost.</p><p>Photos need more room than letters, so count on fewer pages if yours are full of them.</p>'],
    about: [
      ['How we get there', 'We start with the gentlest setting and only squeeze harder if the file is still too big. So a file that is only a little over the limit loses very little.'],
      ['When most of the size is not pictures', 'Fonts and drawings also take space, and this tool leaves them alone. A plan or a map exported from a design program may hardly shrink.'],
      ['Sending more than one file', 'If the limit is for each file, cut the PDF into parts with <a href="/split-pdf">Split PDF</a>. The pages keep their full quality.'],
    ],
    faq: [
      ['How large may my PDF be?', `Up to ${compress.pages} pages and ${compress.mb} MB for free.`],
      ['Why is my result much smaller than 1 MB?', 'Quality goes down in steps, and we stop at a step that fits. The one before it would have been too big.'],
    ],
  },
  {
    path: 'redact-bank-statement', tool: 'redact-pdf',
    title: 'Redact a Bank Statement PDF, Free', heading: 'Redact a bank statement',
    description: 'Black out account numbers and payments on a bank statement before you send it. The words are removed for good, and your file is not uploaded.',
    intro: 'Black out what a landlord, lender or office does not need to see. The words under the boxes are removed for good.',
    example: ['A made-up statement, before and after', '<figure><img src="/assets/guides/redact-bank.png" width="1510" height="508" alt="A bank statement before and after. The account number, the name of a clinic and the name of a person are blacked out. The salary is still visible." loading="lazy"><figcaption>This is enough for a landlord who wants to see your salary. The clinic and the person you paid are none of their business.</figcaption></figure>'],
    about: [
      ['What to black out', 'The full account number, except the last four digits if they need to match it. Card numbers, the names of people you paid, and payments that show your health, religion or politics.'],
      ['What to leave visible', 'Usually your name, the bank, the dates and the lines they asked for, such as your salary or rent. If you hide too much, they may refuse the statement. Ask first what they need.'],
      ['Tell them that you did it', 'Write "blacked out by me for privacy" in the email. A bank or visa office may only accept a complete statement, and an honest note avoids the suspicion that you changed the figures.'],
      ['Look on every page', 'The account number is often repeated at the top of each page and in the payment slip at the end. Page through the whole statement before you press Redact.'],
    ],
    faq: [
      ['Can the bank or anyone else see what was under the box?', 'No. Each page with a box is saved as a new picture, so the numbers are no longer in the file.'],
      ['Is it safe to use for my real statement?', 'Your PDF is opened on your own computer and is not sent to us. To see that for yourself, black out something in a file that is not private, turn off your internet, and then do your real one. It still works.'],
    ],
  },
  {
    path: 'redact-court-documents', tool: 'redact-pdf',
    title: 'Redact Court Documents in PDF, Free', heading: 'Redact court documents',
    description: 'Black out names, birth dates and numbers in a court filing so they cannot be copied out again. Free, and your file is not uploaded.',
    intro: 'Black out private details in a filing, so that they cannot be copied out of the file later.',
    example: ['A made-up filing, with one mistake', '<figure><img src="/assets/guides/redact-court.png" width="1510" height="508" alt="A court filing before and after. The day of birth, most of a social security number, the name of a child and part of an account number are blacked out. The small line at the bottom still shows the full account number." loading="lazy"><figcaption>Did you see it? Point 3 is done, but the small note under it still shows the whole account number. Repeats like this are easy to miss. (A court under Rule 5.2 would want the initials of the child in place of the box.)</figcaption></figure>'],
    about: [
      ['What courts often ask you to hide', 'In federal courts in the United States, Rule 5.2 allows only the last four digits of a social security, taxpayer or financial account number, the year of birth, and the initials of a child. Other courts have their own lists, so check the local rules.'],
      ['The mistake that ends up in the news', 'Someone draws a black rectangle in a text program, and a reader copies the words from under it. This tool replaces the whole page with a picture, so there are no words left to copy.'],
      ['Before you file', 'Search the document for each name, because it may also be in a footnote, an exhibit or the file name. Clear the author and title with <a href="/edit-pdf-details">Edit file details</a>. Keep the full version in your own records.'],
      ['Searchable text', 'Some courts want a filing that can be searched. Run the redacted file through <a href="/searchable-pdf">Make scan searchable</a>. It can only read what is still visible.'],
    ],
    faq: [
      ['Does this make my filing meet the rules?', 'It removes what you mark. Which details must go is decided by the court, so read its rules or ask your lawyer.'],
      ['How large may the document be?', `Up to ${redact.pages} pages and ${redact.mb} MB for free. Cut a longer one into parts with <a href="/split-pdf">Split PDF</a>.`],
    ],
  },
  {
    path: 'redact-medical-records', tool: 'redact-pdf',
    title: 'Redact Medical Records in PDF, Free', heading: 'Redact medical records',
    description: 'Black out names, patient numbers and results in a medical PDF before you share it. Nothing is left under the boxes. Your file is not uploaded.',
    intro: 'Black out names, numbers and results before you share a medical document.',
    example: ['A made-up letter for an employer', '<figure><img src="/assets/guides/redact-medical.png" width="1510" height="508" alt="A hospital letter before and after. The barcode, name, birth date, patient number and diagnosis are blacked out. The dates of the stay and the time off work are visible." loading="lazy"><figcaption>The employer sees how long the person is off work, and not why. The barcode is covered too, because it can hold the patient number.</figcaption></figure>'],
    about: [
      ['What can identify a patient', 'More than the name. The patient number, birth date, address, phone, the exact dates of a stay, the name of a small clinic and a rare diagnosis can each point to one person, above all together.'],
      ['Sharing with an employer or insurer', 'Often they only need to know that you were unfit for work, and from when to when. Ask whether a short certificate is enough before you send a full report.'],
      ['Barcodes and stickers', 'Hospital labels have a barcode or QR code that holds the patient number. Cover it as well. It can be read with a phone.'],
      ['Pictures from scans', 'X-ray and ultrasound pictures often have the name printed in a corner. Look at each picture at full size.'],
    ],
    faq: [
      ['Does it make a document anonymous?', 'Only as far as you mark it. The tool removes what is under your boxes, but it does not know what else could identify someone.'],
      ['Is this tool certified for hospitals?', 'No. Your file stays on your computer, but if you work for a clinic, follow its rules on which programs you may use.'],
    ],
  },
];

const ours = ['PDF Bully', 'Free', 'No, except in 3 of our 45 tools', 'No daily limit'];
export const articles = [
  {
    path: 'adobe-acrobat-alternative', tools: ['edit-pdf', 'redact-pdf', 'compare-pdf', 'sign-pdf', 'pdf-to-word', 'merge-pdf'],
    title: 'Free Adobe Acrobat Alternative', heading: 'A free alternative to Adobe Acrobat',
    description: 'Which Acrobat jobs you can do for free, which ones you still need Acrobat for, and what it costs. An honest list, with prices we checked.',
    intro: 'If you need to change, sign or black out a PDF a few times a year, you probably do not need a subscription. If you work with PDFs all day, you may. This page helps you decide.',
    sources: ['https://www.adobe.com/acrobat/plans.html'],
    body: `${table(`What Adobe charges for one person in the United States, paid monthly on a yearly contract`, ['Plan', 'Price', 'Worth knowing'], [
      ['Acrobat Standard', '$14.99 a month', 'Edits and converts. Does not redact or compare'],
      ['Acrobat Pro', '$19.99 a month', 'Adds redaction and comparing two versions'],
      ['Acrobat Studio', '$24.99 a month', 'Adds the AI assistant and design tools'],
    ])}
<p>That is $180 to $300 a year. If you cancel a yearly contract after the first 14 days, Adobe says a fee of up to half the remaining months applies.</p>
<h2>What Adobe gives you for free</h2>
<p>Adobe's own Acrobat Reader is free and good. It opens and prints PDFs, and lets you add comments, fill in forms and sign. If that is all you need, use it and close this page. The paid plans start when you want to change the text, convert the file or remove something from it.</p>
<h2>What you can do here instead</h2>
${table('Jobs that people buy Acrobat for', ['Job', 'Here', 'Limit for free'], [
      ['Change text and pictures', '<a href="/edit-pdf">Edit PDF</a>', 'Same for everyone, nothing to buy'],
      ['Black out private text', '<a href="/redact-pdf">Redact PDF</a>', `${redact.pages} pages`],
      ['Compare two versions', '<a href="/compare-pdf">Compare PDFs</a>', `${limits['compare-pdf'].free.pages} pages`],
      ['PDF to Word', '<a href="/pdf-to-word">PDF to Word</a>', `${limits['pdf-to-word'].free.pages} pages`],
      ['Join and split files', '<a href="/merge-pdf">Merge</a> and <a href="/split-pdf">Split</a>', `Merge ${merge.pages} pages, Split ${limits['split-pdf'].free.pages} pages`],
      ['Make a scan searchable', '<a href="/searchable-pdf">Make scan searchable</a>', `${limits['searchable-pdf'].free.pages} pages`],
    ])}
<p>There is nothing to install and no account. For most of these jobs your file is not uploaded either. It is opened on your own computer, also when it is a contract or a bank statement.</p>
<h2>When you still need Acrobat</h2>
<ul><li><strong>Certified digital signatures.</strong> We add a picture of your signature. Some contracts need a signature with a certificate behind it.</li>
<li><strong>Sending a document out to be signed</strong> and following who has signed. We do not do that.</li>
<li><strong>Print shops.</strong> Checks for colours, bleed and PDF/X are Acrobat's home ground.</li>
<li><strong>Building forms</strong> with calculations. We can fill in a form, but not build one like that.</li>
<li><strong>Large scans every day.</strong> Reading hundreds of scanned pages is faster in a program on your computer.</li></ul>
<h2>Try it before you cancel</h2>
<p>Take the last three PDFs you used Acrobat for, and do the same jobs here. Compare the results side by side. If one of them comes out worse, you know what you are paying for, and that is a good reason to keep it.</p>`,
  },
  {
    path: 'compare/ilovepdf', tools: ['redact-pdf', 'merge-pdf', 'compress-pdf', 'edit-pdf'],
    title: 'PDF Bully or iLovePDF? A Fair Look', heading: 'PDF Bully or iLovePDF?',
    description: 'Where iLovePDF is the better choice, where PDF Bully is, and what each one does with your file. Written by PDF Bully, with sources.',
    intro: 'We make PDF Bully, so read this with that in mind. We have tried to say plainly where iLovePDF is better.',
    sources: ['https://www.ilovepdf.com/pricing'],
    body: `${table('The main differences', ['', 'PDF Bully', 'iLovePDF'], [
      ['Is your file uploaded?', ours[2], 'Files are processed on its servers, over an encrypted connection'],
      ['Free use', 'No daily limit. Each job has a limit on pages or size', 'A limited number of documents, and limited tools'],
      ['Paid plan', 'Optional, for bigger files', 'Premium at $4 a month, billed as $48 a year. The price can differ by country'],
      ['Phone and computer apps', 'No, only the website', 'Yes, for both'],
      ['Sending documents for signing', 'No', 'Yes, with a record of who signed'],
      ['Security certificate', 'No', 'ISO 27001'],
    ])}
<h2>Choose iLovePDF if</h2>
<ul><li>you want an app on your phone or computer</li><li>you collect signatures from other people</li><li>your company needs a supplier with a security certificate, team accounts or a contract</li><li>you want to chain several steps and run them on many files</li></ul>
<p>It is a mature service, and it says that it handles 16.5 million documents a day. For those needs, it is the better choice.</p>
<h2>Choose PDF Bully if</h2>
<ul><li>the file is private and you would rather not send it anywhere</li><li>you do a few jobs in a row and do not want to be told to wait</li><li>you need to <a href="/redact-pdf">black out text</a> and want to <a href="/redaction-test">test the result yourself</a></li></ul>
<h2>How to check the privacy claim</h2>
<p>You do not have to believe us. Open <a href="/merge-pdf">Merge PDF</a>, merge two files that are not private, and turn off your internet. Then merge two others without refreshing the page. It still works, because nothing has to be sent. Our blog has <a href="/blog/does-this-pdf-site-upload-my-file">a second check</a> for any PDF website. Word, Excel and PowerPoint to PDF are the exception. Those three do upload your file, and we delete it as soon as it is converted.</p>`,
  },
  {
    path: 'compare/smallpdf', tools: ['compress-pdf', 'pdf-to-word', 'redact-pdf', 'merge-pdf'],
    title: 'PDF Bully or Smallpdf? A Fair Look', heading: 'PDF Bully or Smallpdf?',
    description: 'What Smallpdf offers for free, what it limits, and when PDF Bully is the better or worse choice. Written by PDF Bully, with sources.',
    intro: 'We make PDF Bully, so we are not neutral. Here is what we would tell a friend who asked.',
    sources: ['https://smallpdf.com/pricing'],
    body: `${table('The main differences', ['', 'PDF Bully', 'Smallpdf'], [
      ['Is your file uploaded?', ours[2], 'Files are processed online, over an encrypted connection'],
      ['Free use', 'No daily limit. Each job has a limit on pages or size', 'Most tools have a daily download limit'],
      ['Changing the text of a PDF', 'Free for everyone', 'Listed as part of Pro'],
      ['Strong compression', 'Free, or <a href="/compress-pdf-to-1mb">to an exact size</a>', 'Listed as part of Pro'],
      ['Asking questions about a PDF with AI', 'No', 'Yes, limited for free'],
      ['Phone and Windows apps', 'No, only the website', 'Yes'],
      ['Security certificate', 'No', 'ISO/IEC 27001'],
    ])}
<h2>Choose Smallpdf if</h2>
<ul><li>you want to summarise, translate or ask questions about long documents</li><li>you want an app, storage and signing in one subscription</li><li>you work in a team that shares one bill</li></ul>
<h2>Choose PDF Bully if</h2>
<ul><li>you want to change text or compress strongly without a subscription</li><li>you have more than a few files to do today</li><li>you do not want the file to leave your computer</li></ul>
<h2>The same file in both</h2>
<p>For PDF to Word, results depend on the document more than on the website. Tables, columns and unusual fonts are where converters differ. Try one typical page in both and keep the one that needs less tidying up. We wrote down <a href="/guides/pdf-to-word-what-changes">what our own converter changes</a>, including what it gets wrong.</p>`,
  },
  {
    path: 'compare/sejda', tools: ['edit-pdf', 'split-pdf', 'redact-pdf', 'merge-pdf'],
    title: 'PDF Bully or Sejda? A Fair Look', heading: 'PDF Bully or Sejda?',
    description: 'Both let you edit a PDF for free. The difference is in the limits, the desktop app and where your file goes. Written by PDF Bully, with sources.',
    intro: 'Sejda and PDF Bully are more alike than most. Both let you edit a PDF for free, without an account. We make one of them, so check what we say.',
    sources: ['https://www.sejda.com/upgrade'],
    body: `${table('The main differences', ['', 'PDF Bully', 'Sejda'], [
      ['Is your file uploaded?', ours[2], 'On the website, yes. In Sejda Desktop, no'],
      ['Free use', 'No daily or hourly limit. Each job has a limit on pages or size', 'Page and hourly limits, and limits for each tool'],
      ['Paid plan', 'Optional, for bigger files', '$5 for a week, $7.50 a month, or $63 a year with the desktop program'],
      ['Program to install', 'No', 'Yes, Sejda Desktop'],
      ['Reading scans when you pay', `Up to ${limits['scan-to-text'].paid.pages} pages`, 'Up to 100 pages'],
    ])}
<h2>Choose Sejda if</h2>
<ul><li>you want a program that works with no internet at all, on many files at once</li><li>you need it for one week and would rather pay once than subscribe</li></ul>
<h2>Choose PDF Bully if</h2>
<ul><li>you are on a computer where you cannot install anything, and the file is private</li><li>you have reached the hourly limit</li></ul>
<h2>Private files in both</h2>
<p>Sejda says openly that its website processes files on its servers, and that its desktop program does not. That is a clear answer, and the desktop program is a good choice for private files. Our tools open the file on your own computer without a program to install, except for Word, Excel and PowerPoint to PDF.</p>
<p>If you use either one to black out text, try the <a href="/redaction-test">redaction test</a> first. It takes two minutes, and it works with any program.</p>`,
  },
];
