// The guides at /guides. The figures come from tests run with the tools on this website, on made-up letters,
// tables and forms. If a tool changes, run the test again before you keep its numbers here.
//
// title: shown in search results. Keep it under 45 letters.  description: 70 to 160 letters.
// tools: the tools linked at the bottom. The first ones also link back to the guide.
// body: HTML, starting after the first paragraph (intro).
//
// Only add a guide that tells people something they cannot read everywhere else.

const table = (caption, head, rows) => `<div class="scroll"><table class="limits"><caption>${caption}</caption><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${first}</th>${rest.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const picture = (file, width, height, alt, caption) => `<figure><img src="/assets/guides/${file}.png" width="${width}" height="${height}" alt="${alt}" loading="lazy"><figcaption>${caption}</figcaption></figure>`;

export const guides = [
  {
    slug: 'make-a-pdf-smaller', title: 'How to Make a PDF Smaller Without Ruining It', tools: ['compress-pdf', 'black-and-white-pdf', 'split-pdf', 'jpg-to-pdf'],
    description: 'We shrank scans, a photo and a text PDF at every setting, then checked how many words could still be read. See the sizes and pick the right one.',
    short: 'Sizes before and after, and whether the words survive.',
    intro: 'A five-page scan went from 2.8 MB to 236 KB in our test. A six-page letter would not shrink at all. The difference is what is inside the file, and you can usually tell before you start.',
    body: `<h2>Find out why your PDF is big</h2>
<p>Try to select a sentence in the PDF with your mouse. If you can pick out single words, the page holds real text, which takes up very little room. Our six-page letter was only 41 KB. If the whole page is selected as one block, or nothing is, the page is a picture. Pictures are what make a PDF big.</p>
<p>So a large PDF is nearly always one of three things: a scan, a file full of photos, or a report with a few very large pictures in it. All three can be made smaller. A long PDF of plain text cannot, because there is nothing in it to shrink.</p>
<h2>What each setting did</h2>
${table('Size of the file after Compress PDF', ['File', 'Before', 'A little', 'Balanced', 'As small as possible'], [
    ['Five-page colour scan, 300 dpi', '2.8 MB', '1.2 MB', '526 KB', '236 KB'],
    ['One-page scan, 200 dpi', '265 KB', '235 KB', '112 KB', '45 KB'],
    ['One photo, 4000 by 3000 dots', '3.1 MB', '544 KB', '174 KB', '66 KB'],
    ['Report with text and pictures', '100 KB', '81 KB', '74 KB', '67 KB'],
    ['Six pages of plain text', '41 KB', 'No change', 'No change', 'No change']])}
<p>The scans were made by turning a typed letter into pictures, so your own files will give other numbers. Paper with creases, stains or a coloured background stays larger than ours did.</p>
<h2>Can you still read it?</h2>
<p>Size is only half of the question. We took a scanned letter of 228 words, shrank it, and then had <a href="/scan-to-text">Scan to text</a> read it. After Balanced it still read all 228 words. After As small as possible it read 225. Three lost words may not matter in a school notice, but they do in a contract.</p>
${picture('compressed', 1600, 413, 'The same three lines of a letter, original, Balanced and As small as possible. The last one has grey specks around the letters.', 'The same corner of the page at three sizes. The specks around the letters on the right are the price of the smallest file.')}
<h2>Which setting to choose</h2>
<ul><li><strong>Sending by email or filling in an online application:</strong> start with Balanced. It made our scans 58 to 82% smaller with no lost words.</li>
<li><strong>Printing, or photos that people will look at closely:</strong> use A little.</li>
<li><strong>A strict size limit you cannot meet any other way:</strong> use As small as possible, then zoom in on the smallest print before you send it.</li></ul>
<p>Always start from the original. Shrinking a file that was already shrunk loses detail twice and saves little.</p>
<h2>Meeting the limit of an online form</h2>
<p>Forms for jobs, schools and visas often allow only 100 KB to 2 MB. This is how many scanned pages fit, worked out from our five-page scan. Pages with photos or a coloured background take more room.</p>
${table('Scanned pages that fit under a limit', ['Limit', 'Balanced', 'As small as possible'], [['100 KB', 'None', '2'], ['200 KB', '1', '4'], ['500 KB', '4', '10'], ['1 MB', '9', '21'], ['2 MB', '19', '43']])}
<p>You can also let the tool find the setting. Choose Under a size limit and pick the size. We tried that with scans that have some paper grain, and counted the words that survived at <a href="/compress-pdf-to-100kb">100 KB</a>, <a href="/compress-pdf-to-200kb">200 KB</a> and <a href="/compress-pdf-to-1mb">1 MB</a>. With grain, fewer pages fit than the table says.</p>
<p>If you are over the limit, count your pages first. Two pages that nobody asked for cost more than any setting can save. A form that wants a photo of you and not a document usually wants a JPG, so read that line twice.</p>
<h2>If it is still too big</h2>
<p>Many email services refuse messages above about 20 to 25 MB, and files grow by roughly a third while they are being sent, so aim for 15 MB or less. If Balanced does not get you there, <a href="/split-pdf">split the PDF</a> and send two messages, or <a href="/delete-pdf-pages">delete pages</a> the other person does not need. Blank backs of scanned pages are a common one.</p>
<p>Next time you scan, choose 200 dpi instead of 300. Our 300 dpi page was about twice as big as the 200 dpi one, and after Balanced both ended up at about 110 KB with every word still readable.</p>`,
  },
  {
    slug: 'scan-text-accuracy', title: 'How to Get Accurate Text from a Scan', tools: ['scan-to-text', 'searchable-pdf', 'scan-checker', 'rotate-pdf', 'crop-pdf'],
    description: 'We scanned the same letter 23 ways to see what makes text reading fail. A small tilt did far more harm than low quality. See the results.',
    short: 'A small tilt does more harm than a poor scan.',
    intro: 'If the words come out as nonsense, most people blame the quality of the scan. We made 23 pictures of letters, changed one thing at a time and counted the words that came out right. The biggest problem was not quality. It was a page lying slightly crooked.',
    body: `<h2>Straight pages matter most</h2>
<p>Our letter has 228 words. Lying straight, or tilted by one degree, every word was read correctly. At three degrees almost half were wrong, and at five degrees four out of five were.</p>
${picture('tilt', 1600, 667, 'Four copies of a letter. Straight, 228 of 228 words. Tilted 2 degrees, 210. Tilted 3 degrees, 126. Tilted 5 degrees, 45.', 'Three degrees is easy to miss by eye, but it cost almost half of the words.')}
${table('Words read correctly, out of 228, at 200 dpi', ['How the page lay', 'Words right'], [['Straight', '228'], ['Tilted 1 degree', '228'], ['Tilted 2 degrees', '210'], ['Tilted 3 degrees', '126'], ['Tilted 5 degrees', '45'], ['Tilted 20 degrees', 'None'], ['On its side', '173'], ['Upside down', '4']])}
<p>A page on its side or upside down is easy to fix with <a href="/rotate-pdf">Rotate PDF</a>, which turns pages by a quarter at a time. A small tilt needs a <a href="/scan-checker">scan checker</a>, or a new scan. Push the paper against the edge of the scanner glass. With a phone, hold it flat above the page and line up the edge of the paper with the edge of the screen.</p>
<h2>Straightening the page brought the words back</h2>
<p>We put two of the crooked pages through our <a href="/scan-checker">Scan checker</a>, pressed Straighten, and read them again.</p>
${table('Words read correctly, out of 228', ['Page', 'As scanned', 'After straightening'], [['Tilted 3 degrees', '126', '228'], ['Tilted 5 degrees', '45', '228']])}
<p>So a crooked scan is not lost. If the paper is no longer there, straighten the file before you read its text. A dark or blurry page is different, because the detail is missing and only a new scan helps.</p>
<h2>You need less sharpness than you think</h2>
${table('Words read correctly, out of 228, by sharpness of the scan', ['Sharpness', 'Normal print (11 point)', 'Small print (8 point)'], [['50 dpi', '206', 'Not tested'], ['72 dpi', '220', 'Not tested'], ['100 dpi', '224', '216'], ['150 dpi', '228', '228'], ['200 dpi', '228', '228'], ['300 dpi', '228', '228']])}
<p>From 150 dpi on, nothing was lost, even in small print. Going to 300 dpi made the file larger and the result no better. We would still choose 200 dpi, because real paper is never as clean as our test page.</p>
<h2>Light matters, faint print less so</h2>
<p>We darkened one side of the page, like the shadow of a hand or a phone. That alone cost 39 words. Pale grey print on a white page, on the other hand, was read without a mistake. So was a picture saved at very low JPG quality.</p>
<p>If you use a phone, stand so that the light comes from the side and your shadow falls off the page. A window in daytime works better than a lamp straight above you.</p>
<h2>A short routine that works</h2>
<ol><li>Flatten the paper and scan it straight, at 200 dpi.</li>
<li>Turn any page that is on its side.</li>
<li>If the picture shows the table around the paper, <a href="/crop-pdf">crop</a> it away.</li>
<li>Choose the right language. The tool reads one language at a time.</li>
<li>Read through the names, dates and amounts yourself. A wrong letter in a word is easy to spot, but a wrong digit looks just like a right one.</li></ol>
<h2>What this test does not show</h2>
<p>We used clean, typed English pages that were turned into pictures. Handwriting, stamps, creases, old typewriters and other languages are harder. Use our numbers to see which problems matter most, not as a promise for your page.</p>`,
  },
  {
    slug: 'hide-text-in-a-pdf', title: 'How to Black Out Text in a PDF Safely', tools: ['redact-pdf', 'pdf-safety-check', 'edit-pdf-details', 'searchable-pdf'],
    description: 'We covered an account number with a black box, then copied it straight back out. See why that happens and how to remove private text for good.',
    short: 'We copied a hidden account number back out. Here is how to stop that.',
    intro: 'We made a bank statement with a made-up account number, put a black rectangle over the number and then copied the text out of the file. The number was still there, complete.',
    body: `<h2>What we saw</h2>
${table('The same line of the statement, three ways', ['File', 'What you see', 'What can be copied out'], [['Original', 'Account number: 8801 2245 9173', 'Account number: 8801 2245 9173'], ['Black rectangle drawn on top', 'Account number: and a black bar', 'Account number: 8801 2245 9173'], ['After Redact PDF', 'Account number: and a black bar', 'Nothing']])}
<p>A PDF is built in layers. A shape drawn over a word sits on top of it, like tape over a printed page. The word below is not touched, so select all and copy is enough to get it back. No special program is needed. The same goes for black highlighting, and for white boxes used to rub something out.</p>
<h2>What proper redaction does</h2>
<p><a href="/redact-pdf">Redact PDF</a> turns each page you mark into a new picture with the black boxes as part of it. There is no text left under the boxes, because there is no text left on that page at all. We also ran the finished page through a scan reader. It found the name and the balance, which we had left visible, and nothing where the number had been.</p>
<p>If you made a file with it before 24 December 2026, and the PDF had more than one page, redact the original again. Some of those files kept a <a href="/blog/our-redaction-tool-failed">hidden copy of the old page</a>.</p>
<p>Redacting has two effects you should expect. You can no longer select words on that page, and the file gets larger. Our one-page statement grew from 1 KB to 56 KB. If people need to search the page, use <a href="/searchable-pdf">Make scan searchable</a> afterwards. It can only add words that are still visible.</p>
<h2>What people forget</h2>
<ul><li><strong>The same detail in a second place.</strong> A name on page 1 is often repeated in the footer, the signature, the file name or an attached letter. Search for it before you start.</li>
<li><strong>The details stored with the file.</strong> Our statement also carried the title "Statement for Kamala Perera". Redacting the page removed it in our test, but clear these yourself with <a href="/edit-pdf-details">Edit file details</a> to be sure.</li>
<li><strong>Cropped edges.</strong> We cropped a letter so that its first lines were gone. All 97 words outside the new edge were still in the file. Cropping changes what is shown, not what is stored.</li>
<li><strong>The length of the box.</strong> A box exactly as wide as a short name helps people guess it. Make boxes a bit wider than the words, and all the same width in a list.</li>
<li><strong>What is left around it.</strong> "The head of the Kandy office, who joined in March" can name a person as clearly as the name does.</li></ul>
<h2>Test it before you send it</h2>
<p>Our <a href="/pdf-safety-check">PDF safety check</a> looks for words that are in the file but cannot be seen on the page, and shows you which they are. You can also test it by hand:</p>
<ol><li>Open the new file, not the original.</li><li>Press Ctrl and A, then Ctrl and C (Cmd on a Mac), and paste into an empty note.</li><li>Search the note for the words you removed.</li><li>Look at every page once more, at full size.</li></ol>
<p>Keep the original in a safe place and give the new file a clearly different name. Sending the wrong one of the two is the most ordinary mistake of all.</p>`,
  },
  {
    slug: 'pdf-to-word-what-changes', title: 'PDF to Word: What Changes, What Stays', tools: ['pdf-to-word', 'edit-pdf', 'scan-to-text', 'compare-pdf'],
    description: 'We converted test pages with lists, tables, columns, links and footers to Word, and noted what came through and what you will have to put back.',
    short: 'Lists, tables, columns and links, checked one by one.',
    intro: 'A PDF does not know what a paragraph is. It only stores letters and where to put them, so any program that makes a Word file from it has to work out the rest. We converted small test pages, each with one kind of layout, to see what works.',
    body: `${table('What happened to each part', ['In the PDF', 'In the Word file'], [
    ['Headings', 'Real Word headings, so they show up in the navigation pane'],
    ['Paragraphs', 'Flowing text, not one line at a time'],
    ['Bullet lists', 'Real bullet lists'],
    ['Numbered lists', 'The numbers come through as typed text, so they do not change when you add a line'],
    ['Table with lines', 'A real Word table'],
    ['Table without lines', 'Lines of text with gaps between the values, not a table'],
    ['Two columns', 'One column, in the right reading order'],
    ['Links', 'The words stay, but the web address behind them does not'],
    ['Footer repeated on each page', 'Left out'],
    ['Bold and italic words', 'Came out as normal text in our test'],
    ['Page breaks', 'Kept'],
    ['A paragraph in Sinhala', 'Kept as text you can edit']])}
<h2>Tables without lines are the main surprise</h2>
<p>We made the same price list twice, once with lines around the cells and once without. The first became a proper table. The second became text with gaps in it. To a person both look like tables, but without lines there is little to show where a cell ends.</p>
<p>To fix it in Word, select those lines, choose Insert, Table, Convert Text to Table, and separate the text at tabs. For anything longer than a few rows, <a href="/pdf-to-excel">PDF to Excel</a> is a better start.</p>
<h2>Five minutes of tidying up</h2>
<ol><li>Check the numbers in lists. If you will add or remove items, select the list and turn on Word's own numbering.</li>
<li>Put links back. The old words are still coloured, so they are easy to find.</li>
<li>Add the footer and page numbers again with Insert, Footer. They were left out on purpose, or they would sit in the middle of your text as soon as you edit it.</li>
<li>Make headings or key words bold again where it matters.</li>
<li>Compare the amounts and dates with the PDF, side by side.</li></ol>
<h2>When you should not convert at all</h2>
<p>If you only want to correct a date or a name, conversion makes more work than it saves. <a href="/edit-pdf">Edit PDF</a> lets you change words on the page and leaves everything else where it is.</p>
<p>If the other person will send the document back with changes, ask for the original Word file first. It takes one message, and no conversion is as good. And if you cannot select any words in the PDF, it is a scan. Use <a href="/scan-to-text">Scan to text</a> for those.</p>
<h2>Checking your work</h2>
<p>Once you have finished in Word, save the document as a PDF and run it through <a href="/compare-pdf">Compare PDFs</a> together with the original. Every word that went missing on the way shows up in red.</p>`,
  },
  {
    slug: 'pdf-table-to-excel', title: 'Getting PDF Tables into Excel Correctly', tools: ['pdf-to-excel', 'pdf-to-word', 'unlock-pdf'],
    description: 'Eight test tables, from bank statements to phone lists, converted to Excel. See which came out perfectly, which broke, and how to fix the rest.',
    short: 'Eight test tables, and which ones broke.',
    intro: 'We made eight small tables that look like the ones people really have: a bank statement, a list with phone numbers, a table with merged headings, and so on. Then we converted each one and checked every cell.',
    body: `${table('How each table came out', ['Table', 'Result'], [
    ['Lines around every cell', 'All cells right'],
    ['Lines, numbers on the right', 'All cells right'],
    ['Lines, with a merged heading above', 'All cells right'],
    ['Lines, with text that wraps inside a cell', 'All cells right, with the wrapped text joined'],
    ['Lines, 60 rows over two pages', 'Joined into one table'],
    ['Codes, phone numbers, percentages and prices', 'All cells right'],
    ['No lines', 'Heading row lost, and the date ended up in the same cell as the description'],
    ['No lines, with text that wraps', 'Values right, but each entry was split over two rows']])}
<p>The pattern is clear. Lines around the cells make the difference, and nothing else came close.</p>
<h2>Numbers, and things that only look like numbers</h2>
<p>These details decide whether you can add up a column, so we looked at how the values are stored in the Excel file.</p>
<ul><li><strong>45,000.00</strong> became a number, so sums work at once.</li>
<li><strong>(2,000.00)</strong> became minus 2000. Accountants write negative amounts in brackets, and this is easy to miss.</li>
<li><strong>12%</strong> and <strong>$19.99</strong> became numbers too.</li>
<li><strong>00417</strong> and <strong>0771234567</strong> kept their zeros. They are stored as text, which is what you want for codes and phone numbers.</li>
<li><strong>01/12/2026</strong> stayed text. That date means 1 December in some countries and 12 January in others, so it is left for you to decide.</li></ul>
<p>To turn a column of dates into real dates, select it in Excel, choose Data, Text to Columns, press Next twice, pick Date and choose the order, such as DMY.</p>
<h2>Excel or CSV?</h2>
<p>Choose Excel unless another program needs CSV. A CSV file holds only plain characters. If you open one in Excel by double-clicking it, Excel guesses again and usually removes the zero at the start of a phone number.</p>
<h2>Fixing a table without lines</h2>
<ol><li>Type the heading row again if it is missing.</li>
<li>If the date and the description share a cell, insert an empty column to the right, then use Data, Text to Columns with a space as the separator. Check descriptions with several words afterwards.</li>
<li>If entries were split over two rows, look for rows with no amount. Their text belongs to the row below.</li></ol>
<p>For a bank statement, first see if your bank offers a CSV or Excel download. It is always better than converting.</p>
<h2>Prove that nothing is missing</h2>
<p>Add up a column and compare the result with the total printed in the PDF. For a bank statement, take the opening balance, add what came in and subtract what went out. If you reach the closing balance, every amount made it across.</p>`,
  },
  {
    slug: 'compare-two-versions-of-a-contract', title: 'How to Compare Two Versions of a Contract', tools: ['compare-pdf', 'searchable-pdf', 'sign-pdf'],
    description: 'We hid nine kinds of change in a rental agreement to see which a comparison finds. A dropped word was caught. One thing was missed. See the results.',
    short: 'Nine hidden changes, and the one that got away.',
    intro: 'Someone sends back your contract and says that only the date was changed. Reading both versions again is slow, and eyes skip small words. We tested whether a comparison can be trusted to do it for you.',
    body: `<h2>The test</h2>
<p>We wrote a short rental agreement and saved copies of it. One was identical, and each of the others had a single change. Then we compared each copy with the first version.</p>
${table('What the comparison said', ['What was different', 'Found?'], [
    ['Rent changed from 45,000 to 46,000', 'Yes'],
    ['Start moved from 1 March to 1 May', 'Yes'],
    ['Notice changed from two months to three', 'Yes'],
    ['"May not keep animals" became "may keep animals"', 'Yes'],
    ['One comma added', 'Yes'],
    ['A new sentence about the deposit', 'Yes'],
    ['Same words, larger letters', 'Yes, as a change in how the page looks'],
    ['Logo in another colour', 'Yes, as a change in how the page looks'],
    ['A thin line drawn next to a sentence', 'No'],
    ['Nothing', 'Correctly said that there were no changes']])}
${picture('compare', 1600, 547, 'Two versions of a rental agreement side by side. Removed words are red on the left and new words are green on the right.', 'Five changes at once. The word "not" is easy to miss when you read, and hard to miss in red.')}
<h2>How to read the result</h2>
<p>Red words are only in the older version. Green words are only in the newer one. A changed amount shows up as both. In the picture, the word "The" is also marked green, although it did not really change. A new sentence was added that begins with the same word, so either one could be the new one. When you see a single odd word like this, read the whole line.</p>
<p>Some pages are reported as looking different while the words are the same. Open those pages in both files. It is often harmless, such as a new font, but it can also be a new signature, a stamp or another picture.</p>
<h2>What a comparison cannot do</h2>
<ul><li><strong>Tiny marks can be missed.</strong> The thin line in our test was too small to notice. Changes to words were all found.</li>
<li><strong>Scans have no words to compare.</strong> Run both through <a href="/searchable-pdf">Make scan searchable</a> first, and expect a few false alarms where a letter was misread.</li>
<li><strong>It does not know what matters.</strong> One comma and a new payment date look equally important. You still have to read each change.</li></ul>
<h2>Before you sign</h2>
<ol><li>Compare the version you agreed on with the one you are about to sign, not with the one before it.</li>
<li>Put the older file first, so that red and green mean what you expect.</li>
<li>Check that both have the same number of pages, including attachments.</li>
<li>Sign, then keep the signed copy and the comparison together.</li></ol>
<p>For an agreement with a lot of money in it, use the list of changes as a starting point for your lawyer, not instead of one.</p>`,
  },
  {
    slug: 'which-dpi-to-choose', title: 'Which DPI to Choose: 96, 150 or 300?', tools: ['pdf-to-jpg', 'extract-images', 'jpg-to-pdf', 'compress-pdf'],
    description: 'One page saved as JPG and PNG at 96, 150 and 300 dpi, side by side, with the size of each file and a simple sum for finding the dpi you need.',
    short: 'The same page at three settings, side by side.',
    intro: 'Dpi means dots per inch. More dots give a sharper picture and a larger file. We saved the same typed A4 page at each setting so that you can see what you get for the extra size.',
    body: `${picture('sharpness', 1600, 413, 'The start of a letter at 96, 150 and 300 dpi. The letters have rough edges at 96 and are smooth at 300.', 'The same words, enlarged by the same amount. At normal size the difference is much smaller.')}
${table('One typed A4 page', ['Setting', 'Dots across and down', 'JPG', 'PNG'], [['Screen (96 dpi)', '795 by 1124', '107 KB', '93 KB'], ['Good (150 dpi)', '1241 by 1756', '207 KB', '209 KB'], ['Print (300 dpi)', '2483 by 3512', '549 KB', '547 KB']])}
<h2>JPG or PNG? A result we did not expect</h2>
<p>People often say that JPG files are smaller. For our page of text they were not. PNG was slightly smaller at 96 dpi and practically the same at the other two, and it does not leave faint smudges around the letters. For pages of text, tables or line drawings, choose PNG.</p>
<p>For pages full of photos, choose JPG. PNG keeps every dot exactly as it is, and a photo has millions of slightly different ones, so those files become very large.</p>
<h2>Work out what you need</h2>
<p>Ask how wide the picture will be shown, and divide. An A4 page is 8.27 inches wide.</p>
<ul><li><strong>Full width on a normal laptop screen, about 1400 dots:</strong> 1400 divided by 8.27 is 169, so 150 dpi is close enough.</li>
<li><strong>In a chat message on a phone:</strong> 150 dpi. Chat apps often shrink pictures anyway, and small print suffers first.</li>
<li><strong>Printed at the same size as the original:</strong> 300 dpi. At arm's length, few people can see more than that.</li>
<li><strong>A quarter of the page, printed as a full page:</strong> even 300 dpi is only just enough, because you are doubling the width and height. You get 150 dots per inch on paper.</li></ul>
<h2>Why 300 dpi is not always better</h2>
<p>Going from 150 to 300 dpi doubles the dots in both directions, so there are four times as many. Our files became about two and a half times as large. For a report of 40 pages that means roughly 21 MB instead of 8 MB, and too much for many email services.</p>
<p>More dots also cannot add detail that was never there. If the PDF holds a small, blurry photo, 300 dpi gives you a larger, equally blurry photo. To get the photo itself, at the size it was stored, use <a href="/extract-images">Extract images</a>.</p>
<h2>Do you need a picture at all?</h2>
<p>A picture of a page cannot be searched, copied from or read aloud for people who do not see well. If a website or a form accepts PDF, send the PDF. Pictures are right for slides, social media, and places that take nothing else.</p>`,
  },
  {
    slug: 'print-pdf-on-less-paper', title: 'Print a PDF on Less Paper, Still Readable', tools: ['pages-per-sheet', 'black-and-white-pdf', 'delete-pdf-pages', 'crop-pdf'],
    description: 'Two or four pages on a sheet saves paper, but how small do the letters get? We measured it, so you can check your file before you print.',
    short: 'How small the letters get with 2 or 4 pages on a sheet.',
    intro: 'Putting several pages on one sheet is the quickest way to save paper. It also makes the letters smaller, and by more than most people expect. We measured how much.',
    body: `<h2>What happens to the size of the letters</h2>
<p>We took an eight-page A4 document in 11 point letters, a common size for letters and reports, and put two and then four pages on each side.</p>
${table('Eight A4 pages printed on A4', ['Pages on each side', 'Sides', 'Sheets, printed on both sides', '11 point letters become'], [['1', '8', '4', '11 point'], ['2', '4', '2', '7.2 point'], ['4', '2', '1', '5 point']])}
<p>For comparison, the footnotes in a printed book are usually about 8 point. So two pages on a side is like reading footnotes. Most people can do it, but not for an hour. At 5 point you are down to the small print on a medicine box.</p>
<h2>Check your own file first</h2>
<p>With two pages on a side, letters keep about 66% of their size. With four, they keep about 46%. This tells you which files are suitable.</p>
${table('Size of the letters after printing', ['Letters in the PDF', 'Two on a side', 'Four on a side'], [['10 point', '6.6 point', '4.6 point'], ['12 point', '7.9 point', '5.5 point'], ['14 point', '9.2 point', '6.4 point'], ['18 point', '11.9 point', '8.2 point'], ['24 point', '15.8 point', '11 point']])}
<p>Slides usually have letters of 18 point or more, so four on a side works well and leaves you with a handy set of notes. Reports and contracts are better with two. Forms that people have to fill in by hand should stay at one, because the boxes shrink too.</p>
<h2>Four ways to save more</h2>
<ol><li><strong>Remove pages first.</strong> Covers, blank pages and long appendices rarely need to be on paper. <a href="/delete-pdf-pages">Delete pages</a> takes a minute.</li>
<li><strong>Print on both sides.</strong> This halves the paper without making anything smaller, so do it before you reach for two pages on a side.</li>
<li><strong>Cut off wide margins.</strong> If you <a href="/crop-pdf">crop</a> the white edges before you put pages together, the letters come out larger. In our test with two on a side, they went from 7.2 to 8.7 point.</li>
<li><strong>Take out the colour.</strong> Many printers mix coloured ink even for dark grey or blue text. <a href="/black-and-white-pdf">Black and white PDF</a> makes sure there is no colour left to print.</li></ol>
<h2>Before you print fifty copies</h2>
<p>Print one sheet and give it to the person with the weakest eyes in the room. When you print, choose Actual size or 100% in the print window. If Fit to page is on, the printer may shrink everything a second time.</p>`,
  },
  {
    slug: 'hidden-details-in-a-pdf', title: 'What Your PDF Says About You', tools: ['edit-pdf-details', 'pdf-safety-check', 'redact-pdf', 'protect-pdf'],
    description: 'A PDF can carry your name, an old title and the time you made it. We tested which tools remove these details and which pass them on unnoticed.',
    short: 'Names, old titles and dates that travel with the file.',
    intro: 'We gave a letter the title "Salary review 2026 DRAFT", an author and the keyword "confidential". None of it shows on the page. Then we changed the file in several ways, to see whether those details would still be there when someone else receives it.',
    body: `<h2>What is stored</h2>
<p>Next to its pages, a PDF can hold a title, an author, a subject, keywords, the program that made it, and the date and time. Office programs often fill in the author from the name on your computer, and the title from the first version of the document, which may be years old.</p>
<p>Even a plain page saved from Chrome said more than we expected. It named the exact version of Chrome, said that the computer runs Windows, and gave the time to the second.</p>
<h2>Which changes remove it</h2>
${table('Were the title and author still in the file?', ['What we did', 'Title and author', 'Date it was first made'], [
    ['Added page numbers', 'Still there', 'Still there'], ['Added a watermark', 'Still there', 'Still there'], ['Made it black and white', 'Still there', 'Still there'], ['Took out one page', 'Still there', 'Still there'],
    ['Added a password, then removed it', 'Still there', 'Still there'],
    ['Merged it with another PDF', 'Gone', 'Replaced by today'], ['Put two pages on each sheet', 'Gone', 'Replaced by today'],
    ['Pressed Clear all in Edit file details', 'Gone', 'Gone']])}
<p>The first group is what catches people out. You take one harmless page from a long report, and the title of the whole report goes with it. Some changes happen to remove the details, but only one does it on purpose. These results are for the tools on this website. Other programs may behave differently.</p>
<h2>How to look, and how to clear it</h2>
<ol><li>Open the PDF in Adobe Reader and press Ctrl and D (Cmd and D on a Mac). In other programs, look for Properties.</li>
<li>Read the title, author and keywords as if you were the person receiving it.</li>
<li>Open the file in <a href="/edit-pdf-details">Edit file details</a>. Change the title to something sensible, or press Clear all.</li>
<li>Do this last. If you change the file afterwards, new details can be added.</li></ol>
<h2>When you should keep it</h2>
<p>A clear title is useful. PDF readers often show it at the top of the window, search engines may use it, and programs that read pages aloud announce it. For a price list or a report on your website, set a good title and your company name. Clear everything for job applications, complaints, tenders, and any file you made by changing one for another customer.</p>
<h2>Details are not the only thing</h2>
<p>Clearing them does not touch what is on the pages. Comments, names in the footer and initials next to changes stay. To remove words from a page, see <a href="/guides/hide-text-in-a-pdf">how to black out text safely</a>. And look at the file name. "Quote_Perera_final_LOWER PRICE" has given away more than any hidden field.</p>`,
  },
  {
    slug: 'merge-pdfs-in-the-right-order', title: 'Merging PDFs: What Gets Lost, What to Do', tools: ['merge-pdf', 'flatten-pdf', 'fill-pdf-form', 'add-page-numbers', 'change-page-size'],
    description: 'We merged a report, a form and a US Letter page, then looked for what was missing. See what gets lost, and the order of steps that avoids it.',
    short: 'What disappeared, and the order of steps that avoids it.',
    intro: 'Joining files is easy. The trouble comes later, when somebody tries to fill in a form that no longer works. We joined three different PDFs and checked what came through.',
    body: `<h2>What came through</h2>
<p>Our three files were a report with a bookmark and links, a form with three boxes to fill in, and a single page in US Letter size.</p>
${table('After merging', ['Part', 'Result'], [['All pages, in the chosen order', 'Kept'], ['Size of each page', 'Kept, so the sizes stay mixed'], ['Links on the pages', 'Still there'], ['Bookmarks in the side list', 'Lost'], ['Boxes of the form', 'No longer work as a form'], ['Title and author', 'Lost'], ['File with a password', 'Not accepted until it is unlocked']])}
<p>Bookmarks and forms belong to the whole file and not to one page, which is why they are the first to go. Click any links that jump to another page of the same document, to make sure that they still go to the right place.</p>
<h2>The order that avoids trouble</h2>
<ol><li><strong>Unlock</strong> files that have a password, if you are allowed to. <a href="/unlock-pdf">Unlock PDF</a> needs the password.</li>
<li><strong>Fill in</strong> forms with <a href="/fill-pdf-form">Fill PDF form</a>, while the boxes still work.</li>
<li><strong>Lock the answers</strong> with <a href="/flatten-pdf">Flatten PDF</a>. This turns them into normal text on the page. In our test, no form boxes were left afterwards, so there was nothing to lose.</li>
<li><strong>Merge</strong> the files.</li>
<li><strong>Make pages one size</strong> with <a href="/change-page-size">Change page size</a>, if the result will be printed.</li>
<li><strong>Add page numbers</strong> now, and not before. Otherwise you have several pages called 1.</li>
<li><strong>Make it smaller</strong>, if it holds scans.</li>
<li><strong>Add a password</strong> last. Everything else needs a file without one.</li></ol>
<h2>Why mixed page sizes matter</h2>
<p>A4 is 210 by 297 mm, and US Letter is 216 by 279 mm. They look alike on a screen. On paper, a Letter page printed on A4 may lose a strip at the side, or the printer may stop and ask for other paper. If part of your file comes from the United States or Canada and part from elsewhere, check this first.</p>
<h2>Order the files before you add them</h2>
<p>For an application or a claim, put the letter first, then the form, then the proof in the same order as the form mentions it. Give your files names like 01-letter, 02-form and 03-receipts. They are then easy to keep in order, and you notice at once when number 04 is missing.</p>
<h2>A last look</h2>
<p>Add up the pages of the separate files and compare the sum with the merged one. Scroll through once for pages that lie on their side. Then keep the separate files until the other person has confirmed that they received everything.</p>`,
  },
  {
    slug: 'send-id-copy-safely', title: 'How to Send a Copy of Your ID Safely', tools: ['watermark-pdf', 'pdf-to-jpg', 'redact-pdf', 'jpg-to-pdf', 'protect-pdf'],
    description: 'We wrote a purpose across a sample ID card, then took the clean card back out of the PDF. See the extra step that makes the mark stay.',
    short: 'A mark across the card can come off. One extra step stops that.',
    intro: 'Landlords, banks and employers ask for a copy of your identity card, and many people write the purpose across it so that nobody can use the copy for something else. That is a good habit. But when we did this to a sample card, we could take the clean card back out of the PDF in seconds.',
    body: `<h2>What went wrong</h2>
<p>We made a picture of an invented card, put it in a PDF and used <a href="/watermark-pdf">Add watermark</a> to write "Only for the flat at 12 Lake Road, December 2026" across the page. It looked right. Then we saved the pictures inside the PDF with <a href="/extract-images">Extract images</a>.</p>
${picture('id-mark', 1600, 640, 'Left, a sample identity card with a purpose written across it. Right, the same card taken out of the PDF, with no writing on it.', 'Left: a page with a mark. Right: the picture we took out of the same file. The card is invented.')}
<p>The picture that came out was exactly the one we had put in, down to the last byte. The reason is that a watermark is a separate layer. It lies on top of the picture and does not change it. This is true of PDFs in general, not only of files made here.</p>
<h2>The step that makes it stay</h2>
<p>Turn the finished page into a picture, and then turn that picture back into a PDF. Now the writing and the card are one image. We took the pictures out again, and this time the writing was still across the card.</p>
<ol><li>Put the scan or photo of your card in a PDF with <a href="/jpg-to-pdf">JPG to PDF</a>.</li>
<li>Add the text with <a href="/watermark-pdf">Add watermark</a>. Raise the strength until you can read it easily.</li>
<li>Save the page with <a href="/pdf-to-jpg">PDF to JPG</a>. The normal setting, 150 dpi, is enough to read a card.</li>
<li>Turn that picture into a PDF again, and send this one. Ours grew from 75 KB to 108 KB, which no one will notice.</li></ol>
<h2>What to write, and where</h2>
<p>Name the purpose, the receiver and the month. "Copy" alone says nothing. "For the rental of 12 Lake Road, December 2026" makes the copy much harder to use for anything else, and shows you where it came from if it ever turns up.</p>
<p>Look at where the text lands. In our first try the line ran partly across an empty corner of the page. Text beside the card can simply be cropped away. It should run through the photo or the number, while leaving both readable.</p>
<h2>Leave out what they did not ask for</h2>
<p>A landlord may need your name and photo but not your parents' names. Ask which parts are needed, and black out the others with <a href="/redact-pdf">Redact PDF</a>. We blacked out part of the sample card and took the picture out afterwards. The black area was part of the picture, with nothing left under it.</p>
<p>The same goes for bank statements. If someone wants proof of your address, the list of what you bought is none of their business. If they want proof of your income, black out the other lines.</p>
${table('What each step protects against', ['Step', 'Helps against', 'Does not help against'], [['Purpose written across, saved as a picture', 'Someone using the copy for something else', 'Someone reading the details'], ['Blacking out', 'Someone reading that part', 'Misuse of the parts you left'], ['Password', 'A stranger who opens the wrong email', 'The person you gave the password to']])}
<h2>Send it with a password</h2>
<p>An email can stay in someone's inbox for years. <a href="/protect-pdf">Protect PDF</a> locks the file, so that a person who finds it later cannot open it. Send the password another way, such as in a phone call. A password in the same email protects nothing.</p>
<h2>What this cannot do</h2>
<p>No mark is perfect. A patient person with a photo program can paint out thin grey text, which is why it should cross the details that matter. And no step brings back a copy you have already sent. If a request for your ID feels odd, call the company on a number you looked up yourself before you send anything.</p>`,
  },
  {
    slug: 'can-someone-copy-my-signature', title: 'Can Someone Copy My Signature from a PDF?', tools: ['sign-pdf', 'flatten-pdf', 'pdf-to-jpg', 'edit-pdf'],
    description: 'We signed a letter and tried to take the signature back out of the file. Flattening and a password did not stop it. See what did, and its price.',
    short: 'We tried four ways to protect a signature. Only one helped.',
    intro: 'Yes, quite easily. When you place a signature on a PDF, it is usually stored as a small picture. We signed a letter with our own tool and then tried to get that picture back, after four different ways of protecting it.',
    body: `<h2>What we tried</h2>
<p>We typed a name as a signature with <a href="/sign-pdf">Sign PDF</a> and saved the letter. Then we looked for the pictures inside the file.</p>
${table('Could we take the signature out of the finished file?', ['What we did after signing', 'Clean signature came out?'], [['Nothing', 'Yes'], ['Flatten PDF', 'Yes. There was nothing to flatten'], ['Protect PDF with a password, then open it with that password', 'Yes'], ['Turn the page into a picture and back into a PDF', 'No. Only the whole page came out']])}
<p>In the first three cases we got the signature alone, with nothing behind it, ready to be placed on any other page. A password keeps strangers out, but the person who is meant to read the letter has the password.</p>
<h2>The one that helped</h2>
<p>When the page is one picture, the signature is part of the paper. Somebody can still cut it out by hand, but then they also get the lines, dots and letters around it, just as with a photocopy. That is about the best that any signature you can see will ever give you.</p>
<ol><li>Sign the document with <a href="/sign-pdf">Sign PDF</a>.</li>
<li>Save the signed page with <a href="/pdf-to-jpg">PDF to JPG</a> at 150 dpi.</li>
<li>Make a PDF from the picture with <a href="/jpg-to-pdf">JPG to PDF</a>. Choose A4 as the page size, so that it prints correctly.</li>
<li>If the document has more pages, delete the old signature page and put the new one in its place with <a href="/merge-pdf">Merge PDF</a> and <a href="/reorder-pdf-pages">Reorder pages</a>.</li></ol>
<p>It helps to let the signature touch the text, such as your printed name or the line it stands on. A signature on empty white paper is the easiest to lift, even from a picture.</p>
<h2>What it costs</h2>
<p>Our letter grew from 51 KB to 214 KB, and its text could no longer be selected or searched. It was still perfectly clear. When we ran <a href="/scan-to-text">Scan to text</a> on it, all 228 words were read correctly. So this is fine for a page or two, but do not do it to a contract of eighty pages. Change only the page you signed.</p>
<h2>How much does it matter?</h2>
<p>Think about what you are used to on paper. Anyone who ever got a signed letter from you can scan it. A drawn signature has never been a secret. What gives it weight is everything around it: the emails, the date, the witness, and that both sides behave as if there is an agreement.</p>
<p>So keep the proof as well as the page:</p>
<ul><li>Send the signed file from your own email address and keep that email.</li>
<li>Keep your own copy of exactly what you signed. If a different version ever appears, <a href="/compare-pdf">Compare PDFs</a> shows what was changed.</li>
<li>Write the date next to your signature, so the signature belongs to one day.</li>
<li>Never send your signature alone as a picture, even to a colleague who offers to "just add it".</li></ul>
<h2>When a drawn signature is not enough</h2>
<p>There is another kind, called a digital signature. It does not depend on how it looks. It is a seal made with a certificate, and it breaks when a single letter of the file is changed. Our tool does not make those. Some banks, courts and government offices accept only that kind, or only ink on paper, so ask before you send something important.</p>`,
  },
  {
    slug: 'cv-and-certificates-in-one-pdf', title: 'How to Put a CV and Certificates in One PDF', tools: ['merge-pdf', 'jpg-to-pdf', 'compress-pdf', 'add-page-numbers', 'reorder-pdf-pages'],
    description: 'We built a job application from a CV, three scans and a phone photo. See the size at each step, the page that came out a metre wide, and the fix.',
    short: 'From five files to one, small enough to send.',
    intro: 'A job advertisement asks for one PDF, and you have a CV, a few scanned certificates and a photo from your phone. We put together a set like that to see where it goes wrong. Two things did: one page was over a metre wide, and the file was too big for many online forms.',
    body: `<h2>The page that was a metre wide</h2>
<p>Our last certificate was a phone photo of 4000 by 3000 dots. When we turned it into a PDF with the page size "Same as each picture", the page came out 106 by 79 centimetres. On the screen it looked normal. In one file with A4 pages, it would jump to a different size as you scroll, and a printer has to guess what to do with it.</p>
<p>The fix is one choice. In <a href="/jpg-to-pdf">JPG to PDF</a>, set the page size to A4 before you press Make PDF. If you already have a file with odd sizes, <a href="/change-page-size">Change page size</a> puts every page on A4.</p>
<h2>How big it got, and how small</h2>
<p>The finished set had six pages: a two-page CV, three certificates scanned at 300 dpi, and the photo.</p>
${table('Size of the whole application', ['Step', 'Size'], [['After Merge PDF', '2.3 MB'], ['Compress PDF, A little', '1 MB'], ['Compress PDF, Balanced', '456 KB'], ['Compress PDF, As small as possible', '219 KB']])}
<p>Balanced is the one to start with. It brought the set under 500 KB, a limit that job forms often use. Check the form for its own limit first, because some allow 5 MB and then there is no reason to lose quality.</p>
<h2>Keep the CV as text</h2>
<p>Do not print your CV and scan it, and do not send it as a photo. We tried a CV made of pictures. It looked the same, but not one word could be copied from it. A person can read that, but a search for "accounting" will not find you, and some employers let a program sort the CVs first.</p>
<p>Save the CV as a PDF from the program you wrote it in, or use <a href="/word-to-pdf">Word to PDF</a>. Joining and shrinking did no harm here. After both, all of the text in our CV could still be copied.</p>
<h2>Step by step</h2>
<ol><li>Save your CV as a PDF.</li>
<li>Scan the certificates straight, at 200 dpi. Ours were 300, which only made the file bigger. The <a href="/scan-checker">Scan checker</a> tells you if a page is crooked or too dark.</li>
<li>Turn the photos into a PDF with the page size A4. Crop away the table around the paper first.</li>
<li>Join everything with <a href="/merge-pdf">Merge PDF</a>. Drag the files into the right order before you press the button.</li>
<li>Turn any page that lies on its side with <a href="/rotate-pdf">Rotate PDF</a>.</li>
<li>Shrink the file last. If you shrink each part first and the whole again, the pictures suffer twice.</li></ol>
<h2>An order that works</h2>
<p>Put the letter first if they asked for one, then the CV, and then the certificates in the same order as the CV mentions them. Someone who reads about your diploma can then find it without searching. With more than about eight pages, <a href="/add-page-numbers">page numbers</a> help, and you can write "certificate on page 6" in the CV.</p>
<p>Leave out what they did not ask for. A copy of your identity card does not belong in a first application. If they insist, read <a href="/guides/send-id-copy-safely">how to send a copy of your ID safely</a>.</p>
<h2>Before you send it</h2>
<ul><li>Name the file after yourself and the job, such as Kamala-Perera-Accountant.pdf. A folder with forty files called CV.pdf helps nobody.</li>
<li>Clear the old title. A CV made from a friend's file can still carry the friend's name. <a href="/edit-pdf-details">Edit file details</a> shows it.</li>
<li>Open the finished file on a phone and look at every page once. That is where it may be read first.</li></ul>`,
  },
  {
    slug: 'sinhala-tamil-pdf-copy-problem', title: 'Sinhala or Tamil PDF Copies as Nonsense?', tools: ['fix-sinhala-tamil-fonts', 'scan-to-text', 'pdf-to-text'],
    description: 'Why Sinhala and Tamil text from some PDFs turns into English letters when you copy it, how to test your file, and how much can be rescued.',
    short: 'Why it happens, and how much of the text can be rescued.',
    intro: 'You copy a paragraph from a Sinhala or Tamil PDF, paste it, and get a row of English letters that mean nothing. The file is not broken and neither is your computer. We rebuilt the problem to see what happens, and then tested how much of the text can be rescued.',
    body: `<h2>Two kinds of Sinhala and Tamil text</h2>
<p>Today, every Sinhala and Tamil letter has its own code, the same on all phones and computers. This system is called Unicode. Before it became common, people used special fonts instead. In those fonts, the key for the English letter "a" simply draws a Sinhala or Tamil shape. On paper the result is the same. In the file, there is still an "a".</p>
<p>We made a small font of the old kind and wrote one line with it. On the page we saw Sinhala. When we copied it, we got this: <strong>fkcb gmh dlnj eaci</strong>. We did the same with Tamil shapes and got the very same English letters.</p>
<p>A PDF always shows the right shapes, because it carries its font with it. The moment you copy the text, the font stays behind and only the letters come along.</p>
<h2>Newer files copy without a mistake</h2>
<p>Then we made two PDFs in Unicode, with several short letters in each, and took the text out with <a href="/pdf-to-text">PDF to text</a>.</p>
${table('Words that came out right', ['How the text was taken', 'Sinhala', 'Tamil'], [['Unicode PDF, with PDF to text', '165 of 165', '131 of 131'], ['Scan of a page in Nirmala UI, the font Windows uses', '157 of 202', '163 of 173'], ['Scan of the same words in Noto Sans', '201 of 202', '173 of 173']])}
<p>So Sinhala and Tamil are not the problem. The age and the font of the file are.</p>
<h2>Test your file in one minute</h2>
<ol><li>Open it with <a href="/pdf-to-text">PDF to text</a>.</li>
<li>If you see proper Sinhala or Tamil, copy it and you are done.</li>
<li>If you see English letters and signs without meaning, the file probably uses an old font.</li>
<li>If it says that no text was found, the PDF is a scan.</li></ol>
<h2>An old font: turn the letters back</h2>
<p>If the file uses an old font, nothing has to be guessed. Each English letter stands for one Sinhala or Tamil shape, so it can be changed back by a list. <a href="/fix-sinhala-tamil-fonts">Fix old Sinhala and Tamil PDFs</a> does this for the FM and DL fonts in Sinhala, and for Bamini in Tamil. We gave it <strong>Y%S ,xldj</strong>, written in the FM way, and got ශ්‍රී ලංකාව back. If the tool does not recognise the font by itself, choose the kind from the list and look at the sample below it. It should read as proper words.</p>
<p>Fonts of the same family do not always agree on rare letters, so read the result once. If your file uses a font that is not on the list, treat it like a scan.</p>
<h2>A scan: read the shapes</h2>
<p>A scan has no letters at all, only a picture. <a href="/scan-to-text">Scan to text</a> looks at the shapes, as a person would. Choose Sinhala or Tamil as the language first, because the tool looks for one language at a time.</p>
<p>How well this goes depends on the font. In Nirmala UI, the font Windows uses, more than one Sinhala word in five was wrong, and about one Tamil word in 17. In Noto Sans, a free font from Google, nearly every word was right. Both pages were clean and scanned at 200 dpi.</p>
<p>The mistakes repeat, which makes them quick to fix:</p>
<ul><li>In Sinhala, ත was often read as න, so පන්තිය became පන්නිය.</li>
<li>ව was sometimes read as ච, so රුවන් became රුචන්.</li>
<li>In Tamil, கி was often read as தி, so கேட்டுக்கொள்கிறேன் became கேட்டுக்கொள்திறேன்.</li>
<li>In one scan the date 31.03.2027 was read as 31.03.2012.</li></ul>
<p>Use Find and Replace for the first three. The last is the dangerous one. A wrong word looks wrong, but a wrong date looks fine, so compare every number with the original page. We tested more tools in <a href="/guides/sinhala-tamil-pdf-tools-tested">which PDF tools work in Sinhala and Tamil</a>.</p>
<h2>Do not pass the problem on</h2>
<p>When you write something new, use a Unicode keyboard, which every current phone and computer has. Your text can then be searched, copied and read aloud, and the next person will not need this page.</p>
<h2>What we did not test</h2>
<p>Our pages were clean and printed in one modern font. Old newspapers, typewriters, bold headings and handwriting are harder, so expect more mistakes there.</p>`,
  },
  {
    slug: 'print-pdf-without-colour', title: 'Print a PDF in Grey and Keep It Clear', tools: ['black-and-white-pdf', 'find-colour-pages', 'pages-per-sheet'],
    description: 'Red, green and blue turn into almost the same grey. We measured eight colours, so you can see which charts and words disappear in black and white.',
    short: 'Red, green and blue become almost the same grey.',
    intro: 'Colour pages usually cost several times more at a print shop, so printing in black and white is an easy way to save. Most text does not mind. Charts and light colours do, and we measured which ones.',
    body: `<h2>What happens to each colour</h2>
<p>We put eight common chart colours in a PDF, ran it through <a href="/black-and-white-pdf">Black and white PDF</a> and measured the grey that came out.</p>
${picture('grey', 1600, 560, 'Eight colour bars and the grey each one becomes. Red, green and blue end up as nearly the same dark grey.', 'The same eight bars before and after. Red, blue and green can hardly be told apart.')}
${table('How dark each colour becomes, from 0 (white) to 100 (black)', ['Colour', 'Darkness'], [['Red', '64'], ['Blue', '61'], ['Green', '56'], ['Purple', '51'], ['Orange', '40'], ['Pink', '37'], ['Light blue', '25'], ['Yellow', '19']])}
<p>Red, green and blue are the colours people choose first, because they look so different on a screen. In grey they are only 8 points apart. A line chart with one line in each is impossible to read, and so is a sentence like "see the figures in red".</p>
<h2>Words that vanish</h2>
<p>We also wrote a few words in bright yellow. They were hard to see in colour, and they were almost gone in grey. Look out for light text such as orange headings, pale blue notes and grey footnotes. Dark blue links are fine. They only lose their colour, not their contrast.</p>
<p>White words on a coloured bar depend on the bar. On red, green, blue or purple they stay clear. On orange or pink they get weak, and on yellow they disappear.</p>
<h2>Look before you print</h2>
<ol><li>Open the file in <a href="/black-and-white-pdf">Black and white PDF</a>. It shows the first page in grey before you save anything.</li>
<li>Save it and scroll through all pages. Stop at every chart, map and photo.</li>
<li>Ask yourself of each chart: can I tell which line is which without knowing the colours?</li></ol>
<p>In our test the text could still be selected and searched afterwards, and the file did not get bigger.</p>
<h2>Pay for colour only where you need it</h2>
<p>If three pages of forty need colour, do not print forty in colour. A shop may count a page as a colour page even if the only colour on it is a small logo or a blue link.</p>
<ol><li>Open the file in the <a href="/find-colour-pages">Colour page finder</a>. It marks the pages that have colour.</li>
<li>Type in the prices of your shop, and it works out the cost both ways.</li>
<li>Look at the marked pages. Press the ones that would be fine in grey, such as those with only a logo, to move them to the other file.</li>
<li>Press Save as two files, and print one in colour and the other in black and white.</li>
<li>Put the colour pages back in their places.</li></ol>
<p>If you print on both sides, tick the box for that. Pages 5 and 6 share a sheet, so they have to go into the same file, even if only one of them needs colour.</p>
<h2>If the chart is yours</h2>
<p>Fix it at the source and it will work on any printer. Give the lines different patterns, such as solid, dashed and dotted. Write the name next to each line instead of using a colour key. If you want to keep colours, choose ones that also differ in darkness. From our list, red, orange and yellow are 64, 40 and 19, so they stay apart even on an old office printer.</p>
<h2>Black and white, or the printer setting?</h2>
<p>Your print window probably has a black and white option too, and for a single letter that is quicker. Changing the file first is better when somebody else prints it, because you have already seen the result and nobody can forget the setting. To save paper as well, read <a href="/guides/print-pdf-on-less-paper">how small the letters get with several pages on a sheet</a>.</p>
<p>Our grey values come from the file. Paper, toner and the printer change them a little, so print one test page before you print fifty.</p>`,
  },
  {
    slug: 'black-out-text-methods-tested', title: 'Ten Ways to Black Out a PDF, Tested', tools: ['redact-pdf', 'extract-images', 'pdf-safety-check', 'pdf-to-jpg'],
    description: 'We hid the same account number in ten ways and then tried to get it back. Eight of them failed. See which ones, and what to do if you already sent the file.',
    short: 'We hid one number ten ways. Eight gave it back.',
    intro: 'We took a loan agreement with a made-up account number and hid the number in ten different ways. All ten files looked fine on the screen. In eight of them, the number was easy to get back.',
    body: `<h2>The results</h2>
${table('Could we get the hidden number back?', ['How it was hidden', 'Did it come back?', 'How'], [['Black highlighter in Word, then saved as PDF', 'Yes', 'Select all, copy, paste'], ['White letters in Word, then saved as PDF', 'Yes', 'Select all, copy, paste'], ['A black shape drawn over it in a PDF program', 'Yes', 'Select all, copy, paste'], ['A black box added as a comment', 'Yes', 'Select all, copy, paste'], ['The same comment, then flattened', 'Yes', 'Select all, copy, paste'], ['A black shape, then saved again as a new PDF by another program', 'Yes', 'Select all, copy, paste'], ['A black shape on a scan that was made searchable', 'Yes', 'Select all, copy, paste'], ['A black shape on a plain scan', 'Yes', 'Taking the picture out of the PDF'], ['A black shape, then the page turned into a JPG', 'No', 'Nothing left to copy'], ['<a href="/redact-pdf">Redact PDF</a>', 'No', 'Nothing left to copy']])}
<p>You need no special skills for the first seven. Open the file, press Ctrl and A, then Ctrl and C (Cmd on a Mac), and paste into an empty note. The box stays behind and the words come along.</p>
<h2>The one that surprises people: a plain scan</h2>
<p>A scan has no letters to copy, so a black box on top of it feels safe. Copying gave us nothing. But the scan is still stored in the file as one whole picture, and the box is a separate thing lying on it. We ran the file through <a href="/extract-images">Extract images</a>, which saves the pictures from a PDF. Out came the scan without the box.</p>
${picture('under-scan-box', 1290, 304, 'On the left, a page with a black box over the account number. On the right, the picture taken out of the same file, with the number 7740 118 2296 readable.', 'The same file. The box was never part of the picture.')}
<p>This is also the case that our own <a href="/pdf-safety-check">PDF safety check</a> did not notice. It found the hidden number in the seven files above it in the table, because it looks for words that are in the file but not on the page. A picture under a box has no words, so it said nothing. If your file is a scan, a clean result there is not enough.</p>
<h2>Why flattening and saving again did not help</h2>
<p>Both are common advice. Flattening turns a comment into a fixed part of the page, so nobody can click it and press Delete. It does nothing to what lies below. Saving the file again with another program copied everything, also the words that could not be seen.</p>
<p>Printing on paper and scanning the paper is different. The new scan only holds what the scanner saw. We did not count it as one of the ten, because it needs paper, but it works if the black is really black. Hold the sheet against a window first. Marker pen often lets the print shine through.</p>
<h2>The two that worked</h2>
<p>Both have the same idea: make a new picture of the page, with the box in it, and throw the old page away.</p>
<ul><li><strong>Redact PDF does this for the pages you mark</strong> and leaves the other pages alone. Before it gives you the file, it checks that nothing on the other pages still leads to the old one.</li>
<li><strong>By hand,</strong> draw your boxes with any program, save the pages with <a href="/pdf-to-jpg">PDF to JPG</a>, and make a new PDF from those pictures with <a href="/jpg-to-pdf">JPG to PDF</a>. Send the new one, not the one with the boxes.</li></ul>
<p>The price is that the text on those pages can no longer be selected or searched, by you or by anyone else.</p>
<h2>If you already sent a file like this</h2>
<ol><li>Test your copy with select, copy and paste. For a scan, try Extract images.</li>
<li>If the number comes back, tell the person you sent it to, and ask them to delete the file. Send a proper one.</li>
<li>If it was a bank or card number, tell the bank. If it was a password, change it. You cannot know who has opened the file.</li>
<li>Look at other files you made in the same way. It is rarely only one.</li></ol>
<h2>What we did not test</h2>
<p>We used one page with one short number. We did not test blurred or pixelated text, and we would not trust it, because short numbers can sometimes be worked out from the pattern. Long documents have other traps, such as the same name in a footer or in the details of the file. Our guide on <a href="/guides/hide-text-in-a-pdf">blacking out text safely</a> goes through those.</p>`,
  },
  {
    slug: 'check-invoice-against-quotation', title: 'Check an Invoice Against Its Quotation', tools: ['compare-pdf', 'check-invoice-totals', 'searchable-pdf'],
    description: 'An invoice can add up and still be wrong. We compared a quotation with eight invoices, and show what a normal result looks like and what should stop you.',
    short: 'Find a changed price or bank account in two minutes.',
    intro: 'Most wrong invoices add up perfectly. The price is too high, a line is there twice, or the bank account is a different one. You only see it next to the quotation, and a computer is better at that than tired eyes.',
    body: `<h2>What we tried</h2>
<p>We wrote a quotation for 12 office chairs, 8 desk lamps and delivery, with a total of 80,181.00. Then we made eight invoices from the same supplier. One is right. The other seven each have one change, and in every one of them the sums are correct.</p>
<p>First we gave them to <a href="/check-invoice-totals">Check the totals</a>, which adds up an invoice again. It said "All sums are right" eight times. That is true, and it is no help here. Then we put the quotation and each invoice into <a href="/compare-pdf">Compare PDFs</a>, which marks every word that is different.</p>
<h2>What Compare PDFs found</h2>
${table('The quotation next to eight invoices', ['The invoice', 'Words marked in the quotation', 'Words marked in the invoice'], [['Right', '3', '3'], ['Bank account with other digits', '4', '4'], ['Grey chairs in place of black ones', '4', '4'], ['VAT taken before the discount', '5', '5'], ['VAT of 20% in place of 18%', '6', '6'], ['The lamps listed twice', '7', '12'], ['Price of 5,400 for a chair in place of 4,500', '9', '9'], ['21 chairs in place of 12', '9', '9']])}
<p>Every change was marked. The first row is the one to remember. Even a correct invoice gets three marks, because the word Quotation has become Invoice, and the number and the date are new. Those three are fine. Anything else needs a reason.</p>
${picture('invoice-compare', 1380, 440, 'A quotation and an invoice side by side. Marked are the title, the number, the date, the price of the chairs, and every amount that depends on it.', 'The invoice with the wrong price. Start at the top: the price is the cause, and the amounts below it only follow.')}
<h2>How to do it</h2>
<ol><li>Find the quotation you accepted, not the first one they sent.</li>
<li>Open <a href="/compare-pdf">Compare PDFs</a>. Choose the quotation first and the invoice second.</li>
<li>Skip the title, the number and the date. Read every other mark, from the top down.</li>
<li>Run the invoice through <a href="/check-invoice-totals">Check the totals</a> as well. The two find different mistakes.</li>
<li>If the bank account is marked, stop. Call the supplier on a number you already have, not the one on the invoice.</li></ol>
<p>The bank account matters most. A changed account number is how invoice fraud usually works: a real invoice is caught on the way and sent on with another account. In our test it was one mark more than on a correct invoice, and by eye you would have read past it.</p>
<h2>Next month, compare it with the last invoice</h2>
<p>For rent, cleaning or internet there is often no quotation. Use last month's invoice in its place. The number and the dates will be marked. A price that went up without a word will be marked too.</p>
<h2>When it does not work</h2>
<p><strong>Two different layouts.</strong> We also compared the invoices with our own purchase order, which looks nothing like them. The correct invoice got 19 and 45 marks, and the one with 21 chairs got 19 and 45 as well. When everything is marked, the marks tell you nothing. In that case, put the two next to each other and tick off quantity, price, discount and tax for each line.</p>
<p><strong>Scans.</strong> We scanned an invoice, made it searchable and compared it with the typed quotation. About 25 words were marked on each side, though only a few had changed. The words of a scan do not always come out in the same order as typed text. Ask for the invoice as a normal PDF. For the sums, a scan is fine: after <a href="/searchable-pdf">Make scan searchable</a>, Check the totals still found a total with two digits swapped.</p>
<p><strong>What neither tool knows.</strong> Whether 12 chairs arrived, and whether this invoice was paid last week. Keep a list of paid invoice numbers for that.</p>
<p>We tested the other side of this, mistakes in the sums themselves, in <a href="/blog/twelve-wrong-invoices">12 wrong invoices</a>.</p>`,
  },
  {
    slug: 'numbers-in-scanned-pdfs', title: 'Can You Trust the Numbers in a Scanned PDF?', tools: ['scan-to-text', 'searchable-pdf', 'check-invoice-totals', 'pdf-to-excel'],
    description: 'We scanned a bank statement with 160 numbers in it and read it back in many ways. See when every number is right, and how to catch the ones that are not.',
    short: '160 numbers, scanned in many ways, and how to catch the wrong ones.',
    intro: 'A wrong letter in a word looks wrong. A wrong digit in a number looks fine. So before you copy amounts out of a scan, it helps to know when they can be trusted. We counted.',
    body: `<h2>The test</h2>
<p>We made a bank statement with 40 lines. Each line has a date, a six-digit reference, an amount and the balance, so 160 numbers in all. We turned it into scans with a slightly yellow, grainy paper, and read each one with <a href="/scan-to-text">Scan to text</a>. A number only counts if every digit, comma and point is right.</p>
${table('Numbers read correctly, out of 160', ['The scan', 'Correct'], [['300 dpi', '160'], ['200 dpi', '160'], ['150 dpi', '160'], ['120 dpi', '158'], ['100 dpi', '143'], ['Small print (7.5 point), 150 dpi', '160'], ['Small print (7.5 point), 100 dpi', '110'], ['A table with lines around every cell, 200 dpi', '160'], ['Tilted by 2 degrees, 200 dpi', '159'], ['Out of focus, 200 dpi', '1'], ['Dark, grainy photocopy, 200 dpi', '4']])}
<p>So the answer is nearly yes or no. From a sharp scan at 150 dpi or more, the numbers were right. Below that, they go wrong quickly, and for a blurred page or a poor photocopy you may as well type them.</p>
<h2>What the mistakes look like</h2>
<p>These are from the scan at 100 dpi:</p>
${table('Four of the 17 mistakes', ['On the paper', 'What was read'], [['598334', '558334'], ['1,729.30', '1,728.30'], ['233,585.78', '233,685.78'], ['196,578.23', '186,578.23']])}
<p>Nothing about 558334 tells you that it is wrong. A 9 became a 5 or an 8, a 5 became a 6. In two other cases a comma turned into a point, which matters when you paste the number into a spreadsheet.</p>
${picture('scan-digits', 1190, 392, 'The same seven lines of a bank statement, scanned at 100 dpi and at 200 dpi. The left one is a little softer.', 'You can read both without trouble. The left one gave 17 wrong numbers, the right one none.')}
<h2>How to find out what your scan is</h2>
<p>Run one page through Scan to text and pick five long numbers from different parts of it. If all five are right, the page is probably good. If one is wrong, scan again at 200 dpi before you do anything else. Trying to repair a poor scan by hand takes longer than making a new one.</p>
<h2>Let the numbers check each other</h2>
<p>You do not have to compare every digit with the paper. Most papers with many numbers have a built-in check:</p>
<ul><li><strong>Bank statements.</strong> The old balance plus or minus the amount gives the new balance. Copy the text into a spreadsheet and let it work out each line. In the scan at 100 dpi, 13 of the 17 mistakes were in amounts and balances, and this shows every one of them.</li>
<li><strong>Invoices.</strong> Quantity times price gives the amount, and the amounts give the total. Make the scan <a href="/searchable-pdf">searchable</a> and let <a href="/check-invoice-totals">Check the totals</a> do it.</li>
<li><strong>Lists with a total.</strong> Add up the column. If the sum fits, the digits are almost certainly right.</li></ul>
<p>The other four mistakes were in reference numbers. Nothing adds up there, so those are the ones to compare with the paper, digit by digit. The same goes for account numbers, ID numbers, phone numbers and dates.</p>
<h2>Tables with lines used to fail</h2>
<p>While testing we found that our own tool gave nonsense for a table with a line around every cell. Not one of the 160 numbers was right, although the scan was sharp. The lines confused it. It now takes them off its working copy before reading, and all 160 come out. If you tried a scan like that here before January 2027 and gave up, try it again.</p>
<h2>What this test does not show</h2>
<p>Our numbers were printed in a clean, common font. Receipts from a shop till, numbers written by hand and stamped dates are harder, and we would check all of those. For what a crooked page does to ordinary text, see <a href="/guides/scan-text-accuracy">why a scan comes out as nonsense</a>. It suffers more than our table did.</p>`,
  },
  {
    slug: 'sinhala-tamil-pdf-tools-tested', title: 'Which PDF Tools Work in Sinhala and Tamil?', tools: ['compare-pdf', 'split-and-name-pdf', 'pdf-to-word', 'scan-to-text', 'check-invoice-totals'],
    description: 'We ran letters, payslips and bills in Sinhala and Tamil through our PDF tools and counted the words that came out right. See what works and what does not.',
    short: 'Seven tools tried on Sinhala and Tamil files, and one that does not work.',
    intro: 'Most PDF tools are tried out in English, and nobody says what happens in other languages. So we took five letters, a set of payslips and a bill, wrote them in Sinhala and in Tamil, and put them through our own tools.',
    body: `<h2>The results</h2>
<p>All files used normal, modern letters (Unicode), as Word, Google Docs and phones make them today. The letters had 202 words in Sinhala and 173 in Tamil.</p>
${table('Our tools, with files in Sinhala and Tamil', ['Tool', 'Sinhala', 'Tamil'], [['<a href="/pdf-to-text">PDF to text</a>, words right', '202 of 202', '173 of 173'], ['<a href="/pdf-to-word">PDF to Word</a>, words right', '202 of 202', '173 of 173'], ['<a href="/pdf-to-excel">PDF to Excel</a>, headings and items', '8 of 8', '8 of 8'], ['<a href="/compare-pdf">Compare PDFs</a>, three changes', 'All found', 'All found'], ['<a href="/split-and-name-pdf">Split and name payslips</a>, names', '3 of 3', '3 of 3'], ['<a href="/check-invoice-totals">Check the totals</a>, one wrong total', 'Found', 'Found'], ['<a href="/scan-to-text">Scan to text</a>, words right', '157 to 201 of 202', '163 to 173 of 173'], ['<a href="/searchable-pdf">Make scan searchable</a>', 'Not possible yet', 'Not possible yet']])}
<p>So with a normal PDF, you can work in both languages as you would in English. It gets harder with scans, and with files made in old fonts.</p>
<h2>Compare two versions of a contract</h2>
<p>We changed one date in two places and added a name. All of it was marked. In Tamil, the colour sits a little to the side of the changed word, so read the words around a mark too.</p>
${picture('tamil-compare', 1380, 470, 'Two versions of a Tamil letter side by side. The changed dates are marked in red and green, and an added name is marked in green.', 'A Tamil letter with a changed date and an added name.')}
<h2>Payslips named by person</h2>
<p>Many offices in Sri Lanka get one long PDF from the payroll program. We drew a box around the name on the first page, and each file was named after its person, such as කමලා පෙරේරා and ரவி செல்வம். The names work as file names on current phones and computers. If you send the files to an old system that only takes English letters, use the staff number in place of the name.</p>
<h2>Bills and quotations</h2>
<p>Check the totals knows the usual words in both languages, such as එකතුව, වට්ටම, බදු, மொத்தம், தள்ளுபடி and வரி. We gave it a bill with a total that was 1,000 too high. It marked the total and showed the right one.</p>
<h2>Copying Tamil from Word files</h2>
<p>We made the same Tamil letter into a PDF from a Word file and took the text out with another free program. Only 129 of 173 words were right. It had put spaces inside words, so அம்மா became அம் மா. You hardly see it, but a search for the word finds nothing. PDF to text gave all 173 words. If text you copied from a Tamil PDF cannot be found with search, look for spaces like these.</p>
<h2>Scans</h2>
<p>Choose the right language before you start, because the tool reads one language at a time. Then look at the font, because it matters more than anything else, above all in Sinhala:</p>
${table('Words read correctly from a scan', ['The scan', 'Sinhala, out of 202', 'Tamil, out of 173'], [['Nirmala UI, the font Windows uses, 200 dpi', '157', '163'], ['Noto Serif, 200 dpi', '186', '171'], ['Noto Sans, 200 dpi', '201', '173'], ['Noto Sans, 100 dpi', '197', '173'], ['Noto Sans, tilted by 3 degrees, 200 dpi', '193', '165']])}
<p>So for a page typed on a Windows computer, expect to correct more than one Sinhala word in five. The usual mistake is ත read as න, so පන්තිය became පන්නිය. In Tamil, கி was read as தி. The same words go wrong again and again, so Find and Replace saves time. And in two scans the date 31.03.2027 came out wrong, once as 31.03.2012. Always check dates and amounts yourself.</p>
<p>Make scan searchable cannot do Sinhala or Tamil yet. That also means that a scanned payslip or bill in these languages cannot be split by name or checked for wrong sums. If you can, ask for the file as a normal PDF.</p>
<h2>If the text comes out as English letters</h2>
<p>Then the file was made with an old font, such as FM Abhaya or Bamini, and none of the results above apply. Turn it into normal text first. We explain it in <a href="/guides/sinhala-tamil-pdf-copy-problem">why a Sinhala or Tamil PDF copies as nonsense</a>.</p>
<h2>What we did not test</h2>
<p>We used short, typed documents in common fonts. Handwriting, newspapers and old books are harder. We also only tested our own tools in full, so we cannot say how others do. The quickest way to find out is to try one page, and to search the result for a word you can see.</p>`,
  },
];
export const TESTED = 'December 2026';
