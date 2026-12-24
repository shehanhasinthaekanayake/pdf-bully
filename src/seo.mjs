// What search engines and visitors read on each tool page. One entry for each tool in tools.mjs.
//
// title: shown in search results, followed by the website name. Keep it under 45 letters.
// description: the text under it. Keep it between 70 and 160 letters.
// heading: the big heading on the page.  how: the heading above the steps.
// about: extra sections, each a heading and a paragraph.  example: a test or a picture, as [heading, HTML], if the page has one.  faq: questions and answers.
// related: the tools linked at the bottom, most useful first.
//
// Only write what the tool really does, and write each page by itself: search engines ignore pages that repeat each other.

import { limits } from './limits.mjs';

const merge = limits['merge-pdf'].free, editing = limits['edit-pdf'].free;

export const seo = {
  'pdf-to-word': {
    title: 'PDF to Word Converter, Free DOCX',
    description: 'Convert a PDF to an editable Word document. Headings, bullet lists, tables and pictures are kept, and the DOCX opens in Word or Google Docs. No sign-up.',
    heading: 'PDF to Word converter', how: 'How to convert a PDF to Word',
    about: [
      ['What the Word file looks like', 'You get a DOCX file with real paragraphs, not a picture of the page. Headings, bullet lists, pictures and tables with lines around the cells are rebuilt, so you can change them as in any other Word document. Letters, reports, CVs and contracts with a simple layout come out best.'],
      ['When you may need to tidy up', 'Numbered lists come out with typed numbers, a table without lines becomes text with gaps, and web links and bold words are not kept. Text in two or three columns becomes one column. Leaflets, posters and pages with text on top of pictures are harder to rebuild, so compare them with the PDF before you send them on.'],
    ],
    faq: [
      ['Can I convert a scanned PDF to Word?', 'Not with this tool, because a scan is a picture with no words in it. Use <a href="/scan-to-text">Scan to text</a> to read the words, then paste them into Word.'],
      ['Can I open the file in Google Docs?', 'Yes. Google Docs, LibreOffice Writer and Apple Pages can all open DOCX files.'],
      ['Do I need Word to change a PDF?', 'No. For a small change, <a href="/edit-pdf">Edit PDF</a> lets you click the words in the PDF and type new ones.'],
    ],
    related: ['word-to-pdf', 'edit-pdf', 'pdf-to-excel', 'scan-to-text', 'compare-pdf', 'pdf-to-powerpoint'],
  },
  'pdf-to-jpg': {
    title: 'PDF to JPG or PNG Converter, Free',
    description: 'Turn every page of a PDF into a JPG or PNG picture. Choose 96, 150 or 300 dpi for screens or printing. Free for everyday files, with no sign-up.',
    heading: 'PDF to JPG converter', how: 'How to convert a PDF to JPG',
    about: [
      ['JPG or PNG?', 'Pick JPG for pages with photos, because the files are smaller. Pick PNG for text, drawings, charts and small print, because letters and lines stay sharper. For a page of text, both files are about the same size.'],
      ['Which sharpness to choose', '96 dpi is enough for a quick look on a screen. 150 dpi suits most uses, such as slides and web pages. 300 dpi is made for printing and gives the largest files.'],
    ],
    faq: [
      ['Does every page become its own picture?', 'Yes. A PDF with one page gives you one picture. Longer PDFs arrive as a ZIP with one picture for each page.'],
      ['Can I convert just one page?', 'Yes. Save that page first with <a href="/extract-pdf-pages">Extract pages</a>, then convert the new PDF.'],
      ['How do I get only the photos out of a PDF?', 'Use <a href="/extract-images">Extract images</a>. It saves the pictures inside the PDF without the text around them.'],
    ],
    related: ['jpg-to-pdf', 'extract-images', 'extract-pdf-pages', 'pdf-to-powerpoint', 'compress-pdf', 'pdf-to-word'],
  },
  'pdf-to-excel': {
    title: 'PDF to Excel Converter, XLSX or CSV',
    description: 'Get the tables out of a PDF and into Excel or CSV. Each table goes on its own sheet, ready to sort and add up. Free for everyday files, no sign-up.',
    heading: 'PDF to Excel converter', how: 'How to convert a PDF to Excel',
    about: [
      ['Tables without the retyping', 'The tool looks for tables on every page and rebuilds their rows and columns. It suits price lists, bank statements, invoices and reports. Each table gets its own sheet, and the text around it is left out.'],
      ['Excel or CSV?', 'Choose Excel (XLSX) if you will work on the numbers in Excel, Google Sheets or LibreOffice Calc. Choose CSV if another program needs plain values, such as accounting software.'],
    ],
    faq: [
      ['Why does it say no tables were found?', 'The PDF may hold only text, or it may be a scan. Try <a href="/pdf-to-word">PDF to Word</a> for text and <a href="/scan-to-text">Scan to text</a> for scans.'],
      ['Are the numbers always right?', 'Check them against the PDF before you use them. Tables without lines, or with merged cells, are the most likely to end up in the wrong column.'],
      ['Can I convert a bank statement?', 'Yes, if you can select its text with your mouse. If the statement has a password, remove it first with <a href="/unlock-pdf">Unlock PDF</a>.'],
    ],
    related: ['excel-to-pdf', 'pdf-to-word', 'check-invoice-totals', 'unlock-pdf', 'scan-to-text', 'extract-pdf-pages'],
  },
  'pdf-to-powerpoint': {
    title: 'PDF to PowerPoint Converter, Free PPTX',
    description: 'Turn a PDF into PowerPoint slides, one slide for each page, with text you can edit. Opens in PowerPoint and Google Slides. Free, with no sign-up.',
    heading: 'PDF to PowerPoint converter', how: 'How to convert a PDF to PowerPoint',
    about: [
      ['What you can change on the slides', 'The words become text boxes, so you can correct, move or delete them. Drawings, colours and other decoration are kept as a picture behind the text, so each slide still looks like the page it came from.'],
      ['Good for old presentations', 'If you only have the PDF of a presentation, this gives you slides to work with again. Pages that are already wide, like slides, give the best result.'],
    ],
    faq: [
      ['Does it work with Google Slides?', 'Yes. Add the PPTX file to Google Drive and open it with Google Slides.'],
      ['What size are the slides?', 'All slides take the size of the first page. If your pages have different sizes, make them equal first with <a href="/change-page-size">Change page size</a>.'],
      ['Do animations come back?', 'No. A PDF does not store animations or videos, so you have to add them again in PowerPoint.'],
    ],
    related: ['powerpoint-to-pdf', 'pdf-to-word', 'pdf-to-jpg', 'extract-images', 'change-page-size', 'edit-pdf'],
  },
  'pdf-to-text': {
    title: 'PDF to Text: Extract Text from a PDF',
    description: 'Copy all the words out of a PDF, or save them as a plain TXT file. Useful for quotes, notes and translation. Free for everyday files, with no sign-up.',
    heading: 'PDF to text converter', how: 'How to extract text from a PDF',
    about: [
      ['When plain text is what you want', 'Copying from a PDF by hand often misses lines or picks up odd spaces. This tool reads every page at once and gives you the words without fonts, colours or pictures. That makes them easy to paste into an email, a note or a translation program.'],
      ['What is left out', 'Pictures and layout are not kept, and tables turn into plain lines. If you need the headings and tables, use PDF to Word instead.'],
    ],
    faq: [
      ['Why does it find no text?', 'The PDF is probably a scan, which is a photo of a page. <a href="/scan-to-text">Scan to text</a> can read those words.'],
      ['Can I copy the text without saving a file?', 'Yes. The text appears on the page with a Copy text button next to it.'],
      ['Can I keep the tables?', 'Not here. <a href="/pdf-to-excel">PDF to Excel</a> saves tables with their rows and columns.'],
    ],
    related: ['scan-to-text', 'pdf-to-word', 'pdf-to-excel', 'searchable-pdf', 'extract-images', 'fix-sinhala-tamil-fonts'],
  },
  'extract-images': {
    title: 'Extract Images from a PDF, Free',
    description: 'Save all the photos and pictures inside a PDF as separate files, at the size they were stored. No screenshots needed. Free, with no sign-up.',
    heading: 'Extract images from a PDF', how: 'How to extract images from a PDF',
    about: [
      ['Better than a screenshot', 'A screenshot is only as sharp as your screen. This tool takes out the picture that is stored in the PDF, so you get all the detail the file holds. It finds the pictures on every page in one go.'],
      ['What counts as a picture', 'Photos, scans and logos saved as pictures can be taken out. Charts and logos that were drawn with lines are not stored as pictures, so save the whole page with PDF to JPG to get those.'],
    ],
    faq: [
      ['Why are my pictures small or blurry?', 'Many programs shrink pictures when they make a PDF. The tool gives you what is in the file and cannot bring back lost detail.'],
      ['How do I save a whole page as a picture?', 'Use <a href="/pdf-to-jpg">PDF to JPG</a>, which turns each page into a JPG or PNG.'],
      ['May I use the pictures I extract?', 'Only if you own them or have permission. Being able to save a picture does not give you the right to publish it.'],
    ],
    related: ['pdf-to-jpg', 'jpg-to-pdf', 'compress-pdf', 'pdf-to-text', 'pdf-to-word', 'extract-pdf-pages'],
  },
  'jpg-to-pdf': {
    title: 'JPG to PDF: Convert Images to PDF',
    description: 'Combine JPG, PNG and WebP pictures into one PDF. Put them in order, choose A4, Letter or the picture size, and add a border. Free, with no sign-up.',
    heading: 'JPG to PDF converter', how: 'How to convert JPG to PDF',
    about: [
      ['Many photos, one file', 'Sending ten photos one by one is awkward. Put receipts, homework, ID copies or photographed pages into a single PDF that opens in the right order. Each picture gets a page of its own.'],
      ['Which page size to choose', 'Choose A4 or US Letter if the PDF will be printed, and add a small or large border if your printer cuts off the edges. Choose the size of each picture if it will only be seen on a screen.'],
    ],
    faq: [
      ['Can I turn PNG files into a PDF too?', 'Yes. JPG, PNG and WebP pictures all work, and you can mix them in the same PDF.'],
      ['Can I use photos from an iPhone?', 'Yes, if they are saved as JPG. Some HEIC photos may not open here, so save those as JPG first.'],
      ['The PDF is too big to email. What can I do?', 'Make it smaller with <a href="/compress-pdf">Compress PDF</a>, which works best on files full of photos.'],
    ],
    related: ['pdf-to-jpg', 'create-pdf', 'compress-pdf', 'merge-pdf', 'searchable-pdf', 'crop-pdf'],
  },
  'word-to-pdf': {
    title: 'Word to PDF Converter, Free DOCX to PDF',
    description: 'Convert a Word document (DOCX) to a PDF that looks the same wherever it is opened. No sign-up and no watermark. Choose your file to start.',
    heading: 'Word to PDF converter', how: 'How to convert Word to PDF',
    about: [
      ['Why send a PDF instead of a Word file', 'A Word document can look different on another computer, with moved pictures and changed page breaks. A PDF keeps the layout fixed, which is why job applications, invoices and school work are often asked for as PDF.'],
      ['Check fonts before you send', 'If your document uses a rare font, a similar one may take its place and some lines may break differently. Look through the PDF once. Common fonts rarely cause trouble.'],
    ],
    faq: [
      ['Can I convert an old .doc file?', 'Open it in Word or Google Docs and save it as .docx first. This tool takes .docx files.'],
      ['Is a watermark added to my PDF?', 'No. The PDF contains only your document.'],
      ['How do I stop others from opening the PDF?', 'Give it a password with <a href="/protect-pdf">Protect PDF</a> after you convert it.'],
    ],
    related: ['pdf-to-word', 'create-pdf', 'excel-to-pdf', 'powerpoint-to-pdf', 'compare-pdf', 'protect-pdf'],
  },
  'excel-to-pdf': {
    title: 'Excel to PDF Converter, Free XLSX to PDF',
    description: 'Convert an Excel spreadsheet (XLSX) to a PDF that is easy to print and share. See how to stop wide sheets from splitting. Free, with no sign-up.',
    heading: 'Excel to PDF converter', how: 'How to convert Excel to PDF',
    about: [
      ['Fit a wide sheet on the page', 'A wide sheet is split over several pages. To avoid that, open Page Layout in Excel before you convert, set the direction to landscape, and set the width to 1 page. You can also set a print area so only the part you need is included.'],
      ['Share numbers without sharing formulas', 'A PDF shows the results but not the formulas behind them. It suits quotes, invoices, timetables and reports that others should read but not change.'],
    ],
    faq: [
      ['Which Excel files can I convert?', 'Files that end in .xlsx. If yours ends in .xls, open it in Excel or Google Sheets and save it as .xlsx first.'],
      ['Can I turn the PDF back into a spreadsheet?', 'Yes. <a href="/pdf-to-excel">PDF to Excel</a> takes the tables out again, but the formulas are gone.'],
      ['Can I put several spreadsheets in one PDF?', 'Convert each one, then join the PDFs with <a href="/merge-pdf">Merge PDF</a>.'],
    ],
    related: ['pdf-to-excel', 'word-to-pdf', 'powerpoint-to-pdf', 'merge-pdf', 'change-page-size', 'header-and-footer'],
  },
  'powerpoint-to-pdf': {
    title: 'PowerPoint to PDF Converter, Free PPTX',
    description: 'Convert PowerPoint slides (PPTX) to a PDF with one slide on each page. Easy to email, print and open without PowerPoint. Free, with no sign-up.',
    heading: 'PowerPoint to PDF converter', how: 'How to convert PowerPoint to PDF',
    about: [
      ['Hidden slides and notes stay out', 'We converted a talk of three slides. One slide was hidden, and all three had notes for the speaker. The PDF had two pages, without the hidden slide and without a word of the notes. If you want people to get those, show the slide first, and copy the notes onto a slide.'],
      ['Look at the fonts once', 'If a font is not free to use, a similar one takes its place. Our slides were written in Calibri. The font that took its place has letters of the same width, so no line broke in a new place. A rare font can move words, so page through the PDF before you send it.'],
      ['Print handouts on less paper', 'After converting, use Several pages per sheet to put 2 or 4 slides on each sheet. It saves paper, and most slides stay easy to read.'],
    ],
    faq: [
      ['What happens to animations and videos?', 'They are left out, because a PDF page does not move. Each slide becomes one still page.'],
      ['Can I convert an old .ppt file?', 'Open it in PowerPoint or Google Slides and save it as .pptx first.'],
      ['How do I make the PDF smaller?', 'Slides with many photos can be large. <a href="/compress-pdf">Compress PDF</a> shrinks the pictures and leaves the text sharp.'],
    ],
    related: ['pdf-to-powerpoint', 'pages-per-sheet', 'word-to-pdf', 'compress-pdf', 'excel-to-pdf', 'merge-pdf'],
  },
  'edit-pdf': {
    title: 'Edit PDF Free: Change Text and Images',
    description: 'A free PDF editor. Click any words or picture to change them, then add text, highlights, shapes, links and signatures. No account and no watermark.',
    heading: 'Free PDF editor', how: 'How to edit a PDF',
    about: [
      ['Change the words that are already there', 'Click a line of text and type. You can fix a date, a price or a spelling mistake, and set the font, size, colour and alignment. Find and replace changes a word wherever it appears.'],
      ['Change the layout', 'Press Layout and the editor finds the headings, text, lists, tables and pictures on the page. Drag one to a new place and the rest makes room. You can put sections side by side, change their width and spacing, or set the page in one, two or three columns.'],
      ['Divide a page into sections', 'Press Divide page to add sections to a blank page or to the empty space on a page. Split a section into parts, drag the lines to change their size, and fill each part with words or a picture. For a table, type the number of columns and rows.'],
      ['Add things and arrange pages', 'Add text boxes, pictures, highlights, drawings, arrows, shapes, website links and your signature. You can also add blank pages or pages from another PDF, and move, copy, turn or delete pages. Undo takes back any step.'],
    ],
    faq: [
      ['Is the PDF editor really free?', `Yes. Everything in it is free for files up to ${editing.pages} pages and ${editing.mb} MB. You do not need an account, and no watermark is added.`],
      ['Can I edit a scanned PDF?', 'A scan is a picture, so its words cannot be clicked. Erase the old words and add new text on top.'],
      ['Does Erase remove private details safely?', 'No. Use <a href="/redact-pdf">Redact PDF</a> for names, account numbers and anything else nobody should get back.'],
      ['Will my changes match the original font?', 'Usually. If the PDF does not hold a letter you type, a similar font is used for that word.'],
      ['Which fonts and languages can I use?', 'Type a name in the Font box to search almost 2,000 free fonts, or type a language such as Arabic, Hindi, Sinhala or Tamil to see fonts made for it. You can also add your own TTF, OTF, WOFF or WOFF2 file. If your font lacks a letter, one that has it is used for that word.'],
    ],
    related: ['create-pdf', 'sign-pdf', 'fill-pdf-form', 'redact-pdf', 'pdf-to-word', 'merge-pdf'],
  },
  'create-pdf': {
    title: 'Create a PDF Online, Free PDF Maker',
    description: 'Make a PDF from scratch. Start with a letter, invoice, CV or flyer, or design your own layout with columns and boxes. Free, with no sign-up.',
    heading: 'Create a PDF from scratch', how: 'How to create a PDF',
    about: [
      ['Design your own layout', 'Press Divide page and split the page into sections: side by side for columns, or above and below for rows. Split any part again, drag the lines between them, or type the exact width in millimetres. Each part can hold a heading, text or a picture, with a colour behind it.'],
      ['Ready-made layouts', 'Start from a letter, invoice, CV, report, flyer, certificate, newsletter, meeting notes, price list or photo page. They fit the page size you choose, from A5 to A3, upright or sideways. Choose the business card size to get a layout for cards.'],
      ['Nothing is fixed', 'A layout is only a start. Every box, line and picture can be moved, resized, copied or deleted, and you can add more pages, each with a different layout.'],
    ],
    faq: [
      ['Is this PDF maker free?', `Yes. It is free for everyone, up to ${editing.pages} pages, with no account and no watermark.`],
      ['Does the invoice add up the prices?', 'No. You type the amounts and the total yourself. For sums, make the invoice in a spreadsheet and use <a href="/excel-to-pdf">Excel to PDF</a>. <a href="/check-invoice-totals">Check invoice totals</a> can look over the finished PDF.'],
      ['Can I use my layout again?', 'Yes. Press Save as a layout. It is kept on the computer or phone you made it with, and is not sent to us. If you clear the website data there, the layout goes too.'],
      ['Can I change the PDF after I saved it?', 'Yes. Open it with <a href="/edit-pdf">Edit PDF</a>, which has the same buttons.'],
    ],
    related: ['edit-pdf', 'jpg-to-pdf', 'word-to-pdf', 'sign-pdf', 'merge-pdf', 'add-page-numbers'],
  },
  'sign-pdf': {
    title: 'Sign PDF: Add Your Signature Free',
    description: 'Sign a PDF by drawing, typing or adding a picture of your signature. Place it anywhere and add the date. No printing, no scanning and no sign-up.',
    heading: 'Sign a PDF', how: 'How to sign a PDF',
    about: [
      ['Three ways to make a signature', 'Draw it with your finger, a pen or a mouse. Type your name and have it written for you. Or use a photo of your signature on white paper. Then drag it to the right place, and add today\'s date next to it if you need to.'],
      ['When a drawn signature is enough', 'Many everyday papers, such as permission slips, rental forms and quotes, are accepted with a signature like this. Some contracts ask for a certified digital signature that proves who signed. This tool does not make those, so ask the other side if you are unsure.'],
    ],
    faq: [
      ['Can I sign a PDF on my phone?', 'Yes. Open this page on your phone, choose the PDF and draw with your finger.'],
      ['Can other people sign the same PDF?', 'Yes, one after the other. Send them the signed PDF and they can add their own signature here. The tool does not send requests to others.'],
      ['How do I stop changes after signing?', 'Any PDF can be changed with the right software. A password from <a href="/protect-pdf">Protect PDF</a> keeps out people who should not open it.'],
    ],
    related: ['fill-pdf-form', 'edit-pdf', 'protect-pdf', 'flatten-pdf', 'word-to-pdf', 'merge-pdf'],
  },
  'compress-pdf': {
    title: 'Compress PDF: Reduce File Size Free',
    description: 'Make a PDF smaller for email or online forms. Choose how strong, or set a limit such as 100 KB or 1 MB. Text stays sharp. Free, with no sign-up.',
    heading: 'Compress a PDF', how: 'How to reduce the size of a PDF',
    about: [
      ['Which setting to choose', 'A little keeps pictures clear enough for printing. Balanced suits email and reading on a screen, and is the best one to try first. As small as possible costs detail you can see. If a form gives you a limit, choose Under a size limit.'],
      ['Why some PDFs hardly shrink', 'Pictures take up most of the space in a large PDF, so scans and photo albums shrink the most. A PDF that is mostly text is already small, and there is little left to remove.'],
    ],
    faq: [
      ['How do I get a PDF under a size limit?', 'Choose Under a size limit and pick the size, for example <a href="/compress-pdf-to-100kb">100 KB</a>. We keep the pictures as clear as that size allows. If it is still too big, cut it into parts with <a href="/split-pdf">Split PDF</a>.'],
      ['Does compressing make the text blurry?', 'No, normal text stays sharp and can still be selected. In a scan the words are part of a picture, so strong compression can make them softer.'],
      ['Is my original changed?', 'No. You get a new file, so you can go back and try another setting.'],
    ],
    related: ['split-pdf', 'merge-pdf', 'black-and-white-pdf', 'jpg-to-pdf', 'delete-pdf-pages', 'extract-images'],
  },
  'fill-pdf-form': {
    title: 'Fill Out a PDF Form Online, Free',
    description: 'Type into the boxes of a PDF form, tick the choices and save it. You can lock your answers so nobody changes them. No printing and no sign-up.',
    heading: 'Fill out a PDF form', how: 'How to fill in a PDF form',
    about: [
      ['No printing, no handwriting', 'Open an application, tax form or school form and fill in its boxes right on the page. Text boxes, tick boxes and lists all work. Save the form when you are done, and send it by email.'],
      ['Lock your answers before you send', 'Tick the lock option if the answers should not be changed afterwards. Leave it off if you want to come back and correct something later.'],
    ],
    faq: [
      ['Why can I not type in my form?', 'Some forms are only a picture of boxes, with nothing to type into. Use <a href="/edit-pdf">Edit PDF</a> to put text on top of those.'],
      ['How do I sign the form?', 'Save the filled form, then add your signature with <a href="/sign-pdf">Sign PDF</a>.'],
      ['Can I fill in a form in my own language?', 'Yes. Type in any language, such as Tamil, Hindi, Arabic or Chinese, and the letters are saved with the form.'],
      ['Can I finish the form later?', 'Yes, if you save it without locking your answers. Open the saved file here again and carry on.'],
    ],
    related: ['sign-pdf', 'edit-pdf', 'flatten-pdf', 'protect-pdf', 'merge-pdf', 'pdf-to-word'],
  },
  'watermark-pdf': {
    title: 'Add a Watermark to a PDF, Free',
    description: 'Put DRAFT, CONFIDENTIAL or your name across every page of a PDF. Set the size, colour, strength and direction, and see a preview first. No sign-up.',
    heading: 'Add a watermark to a PDF', how: 'How to add a watermark to a PDF',
    about: [
      ['Make it clear without hiding the text', 'A light grey at a low strength keeps the page easy to read. Corner to corner is hard to miss, while straight across looks calmer. The preview shows a real page from your file, so you can adjust it before you save.'],
      ['What people use it for', 'Mark a contract as DRAFT until it is agreed, write SAMPLE on work you show to clients, or put a name on copies so you know who received which one.'],
    ],
    faq: [
      ['Can a watermark be removed?', 'Someone with PDF software can take it out. It tells people how to treat the file, but it does not lock it. To limit who can open it, use <a href="/protect-pdf">Protect PDF</a>.'],
      ['Can I use my logo as the watermark?', 'This tool prints text only. To place a logo on a page, add it as a picture in <a href="/edit-pdf">Edit PDF</a>.'],
      ['Can I use another font or language?', 'Yes. Type a font name or a language in the Font box and pick one from the list, or add your own font file. Languages written from right to left, such as Arabic and Hebrew, work too.'],
      ['Is the watermark on every page?', 'Yes, it goes on all pages in the same style.'],
    ],
    related: ['protect-pdf', 'header-and-footer', 'add-page-numbers', 'edit-pdf', 'redact-pdf', 'sign-pdf'],
  },
  'add-page-numbers': {
    title: 'Add Page Numbers to a PDF, Free',
    description: 'Number the pages of a PDF at the top or bottom. Choose 1, Page 1 or 1 of 10, pick the first number and skip the cover. Free, with no sign-up.',
    heading: 'Add page numbers to a PDF', how: 'How to add page numbers to a PDF',
    about: [
      ['Choose the place and the style', 'Put the number at the left, middle or right, at the top or the bottom of the page. Show it as 1, Page 1 or 1 of 10, in small, medium or large text. The preview shows how it will look.'],
      ['Start where you need to', 'If your PDF is the second part of a longer document, set the first number to follow on from part one. If page one is a cover, leave it without a number.'],
    ],
    faq: [
      ['How do I number several PDFs as one document?', 'Join them with <a href="/merge-pdf">Merge PDF</a> first, then add the numbers to the new file.'],
      ['Can I add a title next to the number?', 'Use <a href="/header-and-footer">Header and footer</a> for a title, name or date. You can use both tools on the same PDF.'],
      ['Can I remove the old page numbers?', 'This tool only adds numbers. Remove old ones with <a href="/edit-pdf">Edit PDF</a>, or cut off the edge with <a href="/crop-pdf">Crop PDF</a>.'],
    ],
    related: ['header-and-footer', 'merge-pdf', 'watermark-pdf', 'reorder-pdf-pages', 'edit-pdf', 'crop-pdf'],
  },
  'header-and-footer': {
    title: 'Add a Header and Footer to a PDF',
    description: 'Add a title, company name or date to the top and bottom of every PDF page. Choose left, middle or right and check the preview. Free, no sign-up.',
    heading: 'Add a header and footer to a PDF', how: 'How to add a header or footer to a PDF',
    about: [
      ['The same line on every page', 'Type the text once and it appears on all pages. People use it for company names, project titles, case numbers and the word Confidential. The top and bottom can each have their own text and position.'],
      ['Add the date without typing it', 'Choose where the date should go and it is filled in for you. It can share the page with your own text, for example the title at the top left and the date at the top right.'],
    ],
    faq: [
      ['Can I leave the cover page clean?', 'Yes. Tick the option to leave the first page as it is.'],
      ['How do I add page numbers?', 'Use <a href="/add-page-numbers">Add page numbers</a>, which can show 1, Page 1 or 1 of 10.'],
      ['What if the text covers something?', 'The text is printed on top of the page. If there is no empty edge, make one with a white edge in <a href="/change-page-size">Change page size</a> first.'],
    ],
    related: ['add-page-numbers', 'watermark-pdf', 'change-page-size', 'edit-pdf', 'edit-pdf-details', 'merge-pdf'],
  },
  'crop-pdf': {
    title: 'Crop PDF Pages and Margins, Free',
    description: 'Trim the white margins or unwanted edges of a PDF. Drag a box around the part to keep and crop one page or all of them. Free, with no sign-up.',
    heading: 'Crop a PDF', how: 'How to crop a PDF',
    example: ['Easier to read on a phone', '<figure><img src="/assets/guides/crop.png" width="910" height="394" alt="A rental contract with wide white margins, and the same page after cropping. The words are now about one third larger." loading="lazy"><figcaption>The same page at the same width. After cropping, the words are about a third larger, and nothing had to be zoomed.</figcaption></figure>'],
    about: [
      ['Before you crop a scan', 'Dark edges and the shadow of a book fold go away in the same step. Leave a little white around the words, because some printers cut off the outer few millimetres.'],
      ['One page or every page', 'Draw the box once and use it on the whole PDF, or only on the page you are looking at. If the pages have different layouts, crop them one at a time.'],
    ],
    faq: [
      ['Is the part I cut off gone for good?', 'No, it is hidden and can be brought back with PDF software. Use <a href="/redact-pdf">Redact PDF</a> for anything private.'],
      ['Does cropping make the file smaller?', 'Hardly, because the hidden part is still in the file. <a href="/compress-pdf">Compress PDF</a> is the tool for that.'],
      ['How do I cut a two-page scan into single pages?', '<a href="/split-pages-in-half">Split pages in half</a> does this for the whole file at once.'],
    ],
    related: ['split-pages-in-half', 'change-page-size', 'redact-pdf', 'rotate-pdf', 'compress-pdf', 'edit-pdf'],
  },
  'compare-pdf': {
    title: 'Compare Two PDFs and See Changes',
    description: 'Compare two versions of a PDF and see which words were added or removed, marked in green and red side by side. Free for everyday files, no sign-up.',
    heading: 'Compare two PDF files', how: 'How to compare two PDFs',
    about: [
      ['Find the change nobody mentioned', 'Reading two contracts line by line takes a long time, and small changes are easy to miss. This tool checks the words for you. Removed words are marked in red and added words in green.'],
      ['A report you can send on', 'You also get a PDF of the pages that changed, with the old and the new version next to each other. Pages where nothing changed are left out, so it is quick to read.'],
    ],
    faq: [
      ['Does it notice changed pictures?', 'It marks changes in words. If the words on a page are the same but the page looks different, it tells you which page to check.'],
      ['Can I compare scanned PDFs?', 'Only roughly. Run both through <a href="/searchable-pdf">Make scan searchable</a> first, which reads English, Spanish, French, German and Portuguese. When we compared a typed quotation with a scanned invoice, about 25 words were marked although only a few had changed.'],
      ['Does it work in Sinhala and Tamil?', 'Yes, if the text can be copied out of the PDF as normal letters. We tested <a href="/guides/sinhala-tamil-pdf-tools-tested">which tools work in both languages</a>.'],
      ['Can I compare a Word file with a PDF?', 'Yes, after you turn the Word file into a PDF with <a href="/word-to-pdf">Word to PDF</a>.'],
    ],
    related: ['edit-pdf', 'searchable-pdf', 'word-to-pdf', 'pdf-to-text', 'merge-pdf', 'check-invoice-totals'],
  },
  'black-and-white-pdf': {
    title: 'Convert PDF to Black and White, Free',
    description: 'Turn a colour PDF into grayscale to save coloured ink when you print. Check the preview, then download the new file. Free, with no sign-up.',
    heading: 'Convert a PDF to black and white', how: 'How to make a PDF black and white',
    about: [
      ['Save ink before you print', 'Some printers use coloured ink even for pages that look nearly black. A PDF with only shades of grey avoids that. It also helps when a print shop charges more for colour pages.'],
      ['Check charts and coloured text', 'Two colours that are easy to tell apart, such as red and green, can turn into nearly the same grey. Look at charts and maps in the preview, and add labels if the colours carried a meaning.'],
    ],
    faq: [
      ['Is it pure black and white or grayscale?', 'Grayscale. Colours become shades of grey, so photos still look natural.'],
      ['Can I get the colours back?', 'Not from the new file. Your original is not changed, so keep it if you may need the colours.'],
      ['How else can I save paper and ink?', 'Print 2, 4, 6 or 9 pages on one sheet with <a href="/pages-per-sheet">Several pages per sheet</a>.'],
    ],
    related: ['pages-per-sheet', 'compress-pdf', 'change-page-size', 'find-colour-pages', 'pdf-to-jpg', 'edit-pdf'],
  },
  'flatten-pdf': {
    title: 'Flatten PDF Forms and Notes, Free',
    description: 'Flatten a PDF so form answers, comments and stamps become a fixed part of the page and print the same everywhere. Free, with no sign-up.',
    heading: 'Flatten a PDF', how: 'How to flatten a PDF',
    about: [
      ['What flattening does', 'A filled form has two layers: the page, and the boxes with your answers on top. Flattening joins them. The answers look the same, but they can no longer be clicked and changed as form boxes.'],
      ['When it helps', 'Flatten a form if the answers go missing when someone else opens or prints it, or before you send it to an office that asks for a flat PDF. It also fixes notes and stamps in place.'],
    ],
    faq: [
      ['Can I undo it?', 'No, so keep your original if you may need to fill in the form again.'],
      ['Does flattening protect my PDF?', 'It stops people from changing form answers the easy way, but the page can still be edited. Use <a href="/protect-pdf">Protect PDF</a> to add a password.'],
      ['Why does it say my PDF is already flat?', 'It has no form boxes or notes, so there is nothing to fix in place.'],
    ],
    related: ['fill-pdf-form', 'sign-pdf', 'protect-pdf', 'edit-pdf', 'merge-pdf', 'watermark-pdf'],
  },
  'merge-pdf': {
    title: 'Merge PDF: Combine PDF Files Free',
    description: 'Combine several PDF files into one, in the order you choose. Drag to arrange, press Merge and download. Free for everyday files, with no sign-up.',
    heading: 'Merge PDF files', how: 'How to merge PDF files',
    about: [
      ['One file instead of many', 'Put a cover letter, a CV and certificates into one application, or collect a month of invoices in a single file. One PDF is easier to email, print and find again. The pages keep their size and quality.'],
      ['Get the order right', 'The files are joined from first to last, as shown on the screen. Drag them into place, or use the arrows on a phone. If you need to move single pages afterwards, open the merged file in Reorder pages.'],
      ['What does not come along', 'We merged a 91-page manual with a letter. The pages and the links to websites came through. The list of bookmarks was gone, links from one page to another no longer worked, and a form box was plain text afterwards. So fill in forms before you merge them.'],
    ],
    faq: [
      ['How many PDFs can I combine at once?', `Up to ${merge.files} for free, with up to ${merge.pages} pages in total. The <a href="/pricing">paid plan</a> raises both numbers.`],
      ['Is there a daily limit?', `No, and we do not count your jobs. If you have more than ${merge.files} files, merge the first ones, then add the result to the next group. The last file can have up to ${merge.pages} pages and ${merge.mb} MB.`],
      ['Can I merge pictures or Word files too?', 'Turn them into PDFs first with <a href="/jpg-to-pdf">JPG to PDF</a> or <a href="/word-to-pdf">Word to PDF</a>.'],
      ['Can I merge a PDF that has a password?', 'Yes, once you remove the password with <a href="/unlock-pdf">Unlock PDF</a>.'],
      ['Can I merge only some pages?', 'Pick them first with <a href="/extract-pdf-pages">Extract pages</a>, then merge the new files.'],
    ],
    related: ['split-pdf', 'reorder-pdf-pages', 'compress-pdf', 'jpg-to-pdf', 'mix-pdf', 'add-page-numbers'],
  },
  'split-pdf': {
    title: 'Split PDF into Separate Files, Free',
    description: 'Split a PDF by page range or every few pages. Save each chapter, invoice or page as its own file and download them together. No sign-up.',
    heading: 'Split a PDF', how: 'How to split a PDF',
    about: [
      ['By range or every few pages', 'Use page ranges when the parts have different lengths, such as chapters. Type 1-10, 11-25 and you get two files. Use every few pages when the parts are equal, such as a scan with a two-page invoice for each customer.'],
      ['Turn every page into its own file', 'Choose every few pages and set the number to 1. A PDF with 12 pages then gives you 12 files, together in one ZIP.'],
    ],
    faq: [
      ['How do I save only a few pages as one PDF?', '<a href="/extract-pdf-pages">Extract pages</a> is quicker for that. You click the pages and get one file.'],
      ['Can the ranges overlap?', 'Yes. If you type 1-5, 5-8, page 5 is in both files.'],
      ['Can I join the parts again?', 'Yes, with <a href="/merge-pdf">Merge PDF</a>.'],
    ],
    related: ['extract-pdf-pages', 'merge-pdf', 'delete-pdf-pages', 'split-pages-in-half', 'split-and-name-pdf', 'reorder-pdf-pages'],
  },
  'rotate-pdf': {
    title: 'Rotate PDF Pages and Save, Free',
    description: 'Turn sideways or upside-down PDF pages the right way up and save them for good. Rotate one page or all of them at once. Free, with no sign-up.',
    heading: 'Rotate PDF pages', how: 'How to rotate a PDF and save it',
    about: [
      ['Fix it once, for everyone', 'Many PDF readers only turn the page on your screen, and it is sideways again the next time. Here the rotation is saved in the file, so it opens the right way up for everyone you send it to.'],
      ['One page or the whole file', 'Click a page to turn it a quarter turn, and click again to turn it further. Two clicks fix a page that is upside down. For a scan that is sideways from start to end, turn all pages left or right in one go.'],
    ],
    faq: [
      ['Does rotating lower the quality?', 'No. The page is only turned, so text and pictures stay as they were.'],
      ['Can I straighten a slightly crooked scan?', 'Not here, because pages turn in quarter turns only. <a href="/scan-checker">Scan checker</a> straightens crooked pages.'],
      ['Can I move pages at the same time?', 'Yes. <a href="/reorder-pdf-pages">Reorder pages</a> can turn, move and remove pages together.'],
      ['Do bookmarks and form boxes survive?', 'Yes. We turned the pages of a manual with bookmarks, links and a form box, and all of them still worked.'],
    ],
    related: ['reorder-pdf-pages', 'crop-pdf', 'delete-pdf-pages', 'split-pages-in-half', 'searchable-pdf', 'change-page-size'],
  },
  'reorder-pdf-pages': {
    title: 'Reorder PDF Pages: Drag to Arrange',
    description: 'Rearrange the pages of a PDF by dragging small previews into place. Turn or remove pages at the same time, then save. Free, with no sign-up.',
    heading: 'Reorder PDF pages', how: 'How to rearrange pages in a PDF',
    about: [
      ['See the pages while you sort them', 'Every page is shown as a small picture, so you can spot the one that is out of place. If page 12 of a scan was fed in last, drag it back between 11 and 13.'],
      ['Tidy up in one go', 'Pages scanned in the wrong order often have other problems too. You can turn a sideways page or remove a blank one here, and save everything as one new file.'],
      ['Bookmarks and links', 'We moved one page in a manual with 90 chapters. Every page was there in the new order, and links to websites worked. The bookmarks at the side were gone, and so were links that jump to another page. If your readers need those, move the pages in the program that made the PDF.'],
    ],
    faq: [
      ['Can I add pages from another PDF?', 'Join the two files with <a href="/merge-pdf">Merge PDF</a>, then put the pages in order here.'],
      ['My fronts and backs were scanned separately. What now?', '<a href="/mix-pdf">Mix two PDFs</a> puts them in the right order for you, without moving each page by hand.'],
      ['Do page numbers change when I move pages?', 'No, printed numbers stay as they are. Add the new numbers last with <a href="/add-page-numbers">Add page numbers</a>.'],
    ],
    related: ['delete-pdf-pages', 'rotate-pdf', 'merge-pdf', 'extract-pdf-pages', 'mix-pdf', 'add-page-numbers'],
  },
  'delete-pdf-pages': {
    title: 'Delete Pages from a PDF, Free',
    description: 'Remove blank, extra or unwanted pages from a PDF. Click the pages you do not need and download the rest as a new file. Free, with no sign-up.',
    heading: 'Delete pages from a PDF', how: 'How to delete pages from a PDF',
    about: [
      ['Click what should go', 'All pages are shown as small pictures. Click the blank page, the old price list or the cover you do not want, and it is marked in red. Click it again if you change your mind.'],
      ['Make a file shorter before you share it', 'Leaving out pages others do not need makes a PDF quicker to read and often smaller to send. The pages that stay keep their quality and their order.'],
    ],
    faq: [
      ['Can I get a deleted page back?', 'Yes, from your original file, which is not changed. The new file does not show the deleted pages.'],
      ['I only want to keep two pages. Is there a faster way?', 'Yes. Use <a href="/extract-pdf-pages">Extract pages</a> and click the two pages you want.'],
      ['Can I remove part of a page?', 'Cut off an edge with <a href="/crop-pdf">Crop PDF</a>, or black out private text with <a href="/redact-pdf">Redact PDF</a>.'],
    ],
    related: ['extract-pdf-pages', 'reorder-pdf-pages', 'split-pdf', 'merge-pdf', 'crop-pdf', 'compress-pdf'],
  },
  'extract-pdf-pages': {
    title: 'Extract Pages from a PDF, Free',
    description: 'Pick the pages you want from a PDF and save them as one new file. See each page before you choose. Free for everyday files, with no sign-up.',
    heading: 'Extract pages from a PDF', how: 'How to extract pages from a PDF',
    about: [
      ['Send only what matters', 'We took three pages out of a 91-page manual. The file went from 240 KB to 19 KB, the pages looked the same, and their text could still be selected. Nothing from the other 88 pages was left in it.'],
      ['Extract or split?', 'Extract puts all the pages you pick into one file. Split cuts a PDF into several files. Choose Extract for a selection, and Split for chapters or separate invoices.'],
    ],
    faq: [
      ['Do the pages have to be next to each other?', 'No. Pick any pages, for example 2, 7 and 15.'],
      ['Do bookmarks and links still work?', 'Links to websites do. The bookmark list is not copied, and a link to a page that you left out has nowhere to go.'],
      ['Can I change the order of the pages?', 'They stay in their original order. Change it afterwards with <a href="/reorder-pdf-pages">Reorder pages</a>.'],
      ['Can I save a page as a picture?', 'Yes. Extract the page, then use <a href="/pdf-to-jpg">PDF to JPG</a>.'],
    ],
    related: ['split-pdf', 'delete-pdf-pages', 'merge-pdf', 'pdf-to-jpg', 'reorder-pdf-pages', 'split-and-name-pdf'],
  },
  'change-page-size': {
    title: 'Change PDF Page Size to A4 or Letter',
    description: 'Resize PDF pages to A4, A3, A5, US Letter or US Legal. Everything is scaled to fit, with nothing cut off or stretched. Free, with no sign-up.',
    heading: 'Change PDF page size', how: 'How to resize PDF pages',
    about: [
      ['Print without surprises', 'Europe and most of the world print on A4, while the United States and Canada use Letter. A PDF made for one can lose its edges on the other. Change the size first and the whole page fits on the paper.'],
      ['Make mixed pages match', 'A file put together from scans, photos and forms often has pages of many sizes. This tool makes them all the same, so they print and scroll neatly. You can also set the direction and add a white edge for hole punching.'],
    ],
    faq: [
      ['Will the page look stretched?', 'No. The shape is kept, and any space left over becomes a white edge.'],
      ['Is this the same as making the file smaller?', 'No, this changes the paper size. To reduce the megabytes, use <a href="/compress-pdf">Compress PDF</a>.'],
      ['Can I print two A5 pages on one A4 sheet?', 'Yes, with <a href="/pages-per-sheet">Several pages per sheet</a>. Choose 2 pages and A4.'],
    ],
    related: ['pages-per-sheet', 'crop-pdf', 'rotate-pdf', 'split-pages-in-half', 'header-and-footer', 'merge-pdf'],
  },
  'pages-per-sheet': {
    title: 'Print Multiple PDF Pages per Sheet',
    description: 'Put 2, 4, 6 or 9 PDF pages on one sheet of A4, Letter or other paper. Save paper on handouts and notes, with a preview before you print. Free.',
    heading: 'Put several PDF pages on one sheet', how: 'How to print multiple pages per sheet',
    about: [
      ['How many pages to choose', 'Two pages on a sheet suits most documents, but normal letters become about as small as footnotes. Four suits slides and large print. Six or nine is best for an overview, because the text gets very small. The preview shows the first sheet.'],
      ['The same result on every printer', 'Print windows differ, and some printers have no option for this. Here the pages are arranged in the PDF itself, so it prints the same way at home, at work or in a copy shop.'],
    ],
    faq: [
      ['Can I use this to print slides as handouts?', 'Yes. Turn them into a PDF with <a href="/powerpoint-to-pdf">PowerPoint to PDF</a>, then put 2 or 4 on each sheet with a line around them.'],
      ['Does it make a folded booklet?', 'No. The pages stay in reading order on each sheet, and are not rearranged for folding.'],
      ['Which paper sizes can I use?', 'A3, A4, A5, US Letter and US Legal.'],
    ],
    related: ['change-page-size', 'black-and-white-pdf', 'powerpoint-to-pdf', 'split-pages-in-half', 'mix-pdf', 'find-colour-pages'],
  },
  'split-pages-in-half': {
    title: 'Split Scanned PDF Pages in Half, Free',
    description: 'Turn a scanned book with two pages side by side into single pages. Cuts every page of the PDF down the middle in one go. Free, with no sign-up.',
    heading: 'Split PDF pages in half', how: 'How to split double pages into single pages',
    about: [
      ['From book spread to single pages', 'Scanning an open book gives you two pages in one picture. They are hard to read on a phone and print too small. This tool cuts each spread in two and puts the halves in reading order.'],
      ['Works in both directions', 'Cut left and right for books, or top and bottom for pages scanned one above the other. For books that read from right to left, such as Arabic or Hebrew, choose the right half first.'],
    ],
    faq: [
      ['What if the first page is a single cover?', 'Tick the option to leave the first page whole, and the cut starts on page two.'],
      ['The cut is not in the right place. What can I do?', 'The cut goes through the exact middle. Trim uneven edges with <a href="/crop-pdf">Crop PDF</a> until the fold is in the centre, then split again.'],
      ['Can I make the book searchable afterwards?', 'Yes, if it is in English, Spanish, French, German or Portuguese. Run the new file through <a href="/searchable-pdf">Make scan searchable</a>.'],
    ],
    related: ['crop-pdf', 'searchable-pdf', 'split-pdf', 'rotate-pdf', 'pages-per-sheet', 'scan-to-text'],
  },
  'mix-pdf': {
    title: 'Mix Two PDFs: Alternate Pages, Free',
    description: 'Scanned the front and back sides separately? Put the pages of two PDFs in turn, even if the backs are in reverse order. Free, with no sign-up.',
    heading: 'Mix two PDFs page by page', how: 'How to combine front and back scans',
    about: [
      ['For scanners that read one side', 'Scan all the front sides, turn the stack over and scan the backs. You then have pages 1, 3, 5 in one PDF and 2, 4, 6 in the other. This tool takes a page from each in turn, so the document is complete again.'],
      ['Backs in reverse order', 'When you turn over the whole stack, the last back side is scanned first. Choose Back to front and the pages still end up in the right place. You do not need to sort the paper again.'],
    ],
    faq: [
      ['How is this different from merging?', '<a href="/merge-pdf">Merge PDF</a> puts one whole file after the other. Mixing takes one page from each in turn.'],
      ['What if one PDF has more pages?', 'The extra pages go at the end, and you are told how many there are. Check that no page was missed while scanning.'],
      ['How do I fix a single page that is wrong?', 'Move it into place with <a href="/reorder-pdf-pages">Reorder pages</a>.'],
    ],
    related: ['merge-pdf', 'reorder-pdf-pages', 'searchable-pdf', 'find-missing-pages', 'split-pages-in-half', 'delete-pdf-pages'],
  },
  'split-and-name-pdf': {
    title: 'Split Payslips and Name Each File, Free',
    description: 'Split one PDF of payslips, certificates or invoices into a file for each person, named from the name on the page. Free, with no sign-up.',
    heading: 'Split a PDF and name each file', how: 'How to split payslips by employee name',
    about: [
      ['No more renaming by hand', 'Payroll programs often give you one long PDF with everybody in it. An ordinary splitter leaves you with page-1, page-2 and page-3. Here you draw one box round the name, and each file is called after the person on that page.'],
      ['Payslips with more than one page', 'Pages that follow each other with the same name stay together in one file. So do pages without a name, such as the second page of a long payslip. You see the full list first, and you can correct any name.'],
      ['Also for certificates, invoices and letters', 'It works whenever something different is printed in the same place on every page: a student, an invoice number, a customer or an account number.'],
    ],
    faq: [
      ['Can I add the month to every file name?', 'Yes. Type it once, for example March 2026, and it goes at the end of every name.'],
      ['What happens when two people have the same name?', 'If their pages follow each other they would share a file. Draw the box round the staff number instead, or choose a new file on every page. Equal names then get a number at the end.'],
      ['Can it read names in Sinhala and Tamil?', 'Yes, from a normal PDF. In our test all six names came out right. A scan in those languages does not work, because it cannot be made searchable here yet.'],
      ['How do I send each person a locked file?', 'After splitting, put a password on a file with <a href="/protect-pdf">Protect PDF</a>.'],
    ],
    related: ['split-pdf', 'extract-pdf-pages', 'protect-pdf', 'check-invoice-totals', 'find-missing-pages', 'searchable-pdf'],
  },
  'find-colour-pages': {
    title: 'Find Color Pages in a PDF, Free',
    description: 'See which pages of a PDF have colour, work out the printing cost, and split it into a colour file and a black and white file. No sign-up needed.',
    heading: 'Find the colour pages in a PDF', how: 'How to separate color and black and white pages',
    about: [
      ['Pay for colour only where you need it', 'Print shops charge much more for a colour page. In a thesis or report, often only a few pages have a chart or photo. This tool finds them, so you can print the rest in black and white.'],
      ['Know the price before you go', 'Type what your shop asks for each kind of page. You see the cost of the whole job, and how much you save compared with printing everything in colour.'],
      ['Printing on both sides', 'A sheet goes through one printer only. Tick the box for both sides, and when one side has colour, the other side goes with it. The two piles can then be put together again in order.'],
    ],
    faq: [
      ['A small coloured logo is on every page. What now?', 'Under What counts as colour, choose More than a small logo. Pages with only a little colour then go in the black and white file.'],
      ['Can I decide about a page myself?', 'Yes. Press the page and it moves to the other file. The cost changes too.'],
      ['How do I make the whole PDF black and white?', 'Use <a href="/black-and-white-pdf">Black and white PDF</a>, which takes the colour out of every page.'],
    ],
    related: ['black-and-white-pdf', 'pages-per-sheet', 'extract-pdf-pages', 'split-pdf', 'change-page-size', 'find-missing-pages'],
  },
  'fix-sinhala-tamil-fonts': {
    title: 'FM Abhaya and Bamini PDF to Unicode',
    description: 'Convert Sinhala and Tamil PDFs in old fonts such as FM Abhaya, DL Manel and Bamini to Unicode text you can copy, search and edit. Free.',
    heading: 'Convert old Sinhala and Tamil PDFs to Unicode', how: 'How to convert an FM Abhaya or Bamini PDF',
    about: [
      ['Why the text turns into nonsense', 'Before phones and computers had Sinhala and Tamil letters, fonts such as FM Abhaya and Bamini drew them over English ones. The page looks right, but copied text comes out as something like Y%S ,xldj. This tool turns it back into real letters.'],
      ['Where you find these files', 'Older school papers, circulars, gazettes, books and newspapers in Sri Lanka often use these fonts. After converting, you can search the text, translate it, or use it in Word and on websites.'],
      ['English stays English', 'Many documents mix old fonts with normal ones. Each font in the PDF is looked at separately, so an English heading is left as it is.'],
    ],
    faq: [
      ['Which fonts can it convert?', 'Sinhala fonts of the FM family, such as FM Abhaya, and of the DL family, such as DL Manel, and Bamini for Tamil. The font is recognised by its name, or you can choose the kind yourself.'],
      ['Why is a letter wrong here and there?', 'Fonts of the same family do not always agree on every rare letter or sign. Read the text once, above all names and numbers.'],
      ['My PDF is a photo of a page. Can I use this?', 'No, a photo has no letters to convert. <a href="/scan-to-text">Scan to text</a> can read Sinhala and Tamil from pictures.'],
    ],
    related: ['pdf-to-text', 'scan-to-text', 'pdf-to-word', 'searchable-pdf', 'find-missing-pages', 'check-invoice-totals'],
  },
  'find-missing-pages': {
    title: 'Find Missing Pages in a Scanned PDF',
    description: 'Check a scan for skipped page numbers, repeated pages, and pages that are upside down or empty, before you send it. Free, with no sign-up.',
    heading: 'Find missing pages in a PDF', how: 'How to check a scan for missing pages',
    about: [
      ['For long scans', 'Scanners sometimes pull two sheets at once, and then two pages are gone without a warning. This tool reads the printed page numbers and tells you where the count jumps, for example from 41 to 44.'],
      ['More than missing pages', 'It also shows pages that were scanned twice, pages in the wrong place, and pages that are upside down, on their side or empty. Each one is shown as a small picture, so you can judge for yourself.'],
      ['Check while you still have the paper', 'A gap is easy to fix on the day you scan, and hard to fix a month later, when the folder is back in the archive.'],
    ],
    faq: [
      ['What if the pages have no numbers?', 'Then a missing page cannot be found. Repeated, turned and empty pages are still checked.'],
      ['How do I put a missing page back?', 'Scan it, add it with <a href="/merge-pdf">Merge PDF</a>, and move it to its place with <a href="/reorder-pdf-pages">Reorder pages</a>.'],
      ['Can it turn the pages for me?', 'Yes. When pages are upside down or on their side, you can save a copy with all of them the right way up.'],
    ],
    related: ['searchable-pdf', 'mix-pdf', 'delete-pdf-pages', 'rotate-pdf', 'reorder-pdf-pages', 'find-colour-pages'],
  },
  'check-invoice-totals': {
    title: 'Check Invoice Totals in a PDF, Free',
    description: 'Add up an invoice or quotation again. It checks quantity times price, subtotal, tax, discount and total, and marks the wrong sums in red.',
    heading: 'Check the totals in an invoice', how: 'How to check the sums in an invoice',
    about: [
      ['Mistakes happen in typed invoices', 'When an invoice is made in Word, or a line is changed at the last minute, the total may not be changed with it. This tool does every sum again and shows where the numbers do not agree.'],
      ['What it checks', 'Quantity times price on every line, the sum of the amounts, tax and discount percentages, and the final total. When a sum is wrong, you see the number we expected and the difference.'],
      ['Before you pay, and before you send', 'Check a quotation from a supplier before you sign it, or your own invoice before a customer finds the mistake.'],
    ],
    faq: [
      ['Can I rely on it completely?', 'Use it as a second pair of eyes. A special discount or an unusual layout can look like a mistake, so check each mark yourself. You also see how many sums were found.'],
      ['Does it work with rupees and other money?', 'Yes. It reads amounts with Rs., LKR, $, €, £ and others, and with commas or points.'],
      ['What does it not find?', 'A wrong price or quantity, if the sums on the page still add up. Compare the invoice with the quotation for that. We show <a href="/guides/check-invoice-against-quotation">how to do it in two minutes</a>.'],
      ['Does it work in Sinhala and Tamil?', 'Yes, it knows words such as එකතුව, වට්ටම, மொத்தம் and வரி. A scan in those languages does not work yet, because it cannot be made searchable.'],
      ['Can I check a whole list of numbers in Excel?', 'Yes. Get the table out with <a href="/pdf-to-excel">PDF to Excel</a> and add it up there.'],
    ],
    related: ['pdf-to-excel', 'compare-pdf', 'split-and-name-pdf', 'edit-pdf', 'searchable-pdf', 'fix-sinhala-tamil-fonts'],
  },
  'scan-to-text': {
    title: 'OCR: Scanned PDF to Text, Free',
    description: 'Read the words in a scanned PDF with OCR and copy or save them as text. Works in 8 languages, such as English, Spanish, Hindi, Sinhala and Tamil.',
    heading: 'Scanned PDF to text (OCR)', how: 'How to get text from a scanned PDF',
    about: [
      ['What OCR does', 'A scan is a photo of a page, so you cannot select its words. OCR, short for optical character recognition, looks at the shapes and works out which letters they are. You get text you can copy, search and correct.'],
      ['Languages it can read', 'English, Spanish, French, German, Portuguese, Hindi, Sinhala and Tamil. Choose the language of the page, because it helps to tell similar letters apart.'],
      ['How to get fewer mistakes', 'Use a straight, sharp scan with dark text on a light background. Turn sideways pages first. Check names, dates and amounts in the result, because one wrong digit is easy to miss.'],
    ],
    faq: [
      ['Can it read handwriting?', 'Usually not. It is made for printed text.'],
      ['Can I keep the page and make it searchable?', 'Yes. <a href="/searchable-pdf">Make scan searchable</a> keeps the look of the page and adds text you can search.'],
      ['Can it read a photo of a page?', 'Yes. Turn the photo into a PDF with <a href="/jpg-to-pdf">JPG to PDF</a> first.'],
    ],
    related: ['searchable-pdf', 'pdf-to-text', 'rotate-pdf', 'fix-sinhala-tamil-fonts', 'pdf-to-word', 'scan-checker'],
  },
  'searchable-pdf': {
    title: 'Make a Scanned PDF Searchable (OCR)',
    description: 'Add text to a scanned PDF with OCR, so you can search it and copy from it. The pages look the same as before. Free for short scans, no sign-up.',
    heading: 'Make a scanned PDF searchable', how: 'How to make a scanned PDF searchable',
    about: [
      ['Find a word in seconds', 'You cannot search a normal scan, however many pages it has. This tool reads the page and puts matching text on top of it, unseen. Then you can press Ctrl+F or Command+F to find a word, and copy a paragraph.'],
      ['The page itself does not change', 'Stamps, signatures and handwriting stay as they were scanned. That makes it a good choice for records, old letters and receipts you want to keep and find again.'],
    ],
    faq: [
      ['Which languages work?', 'English, Spanish, French, German and Portuguese. For Hindi, Sinhala and Tamil, use <a href="/scan-to-text">Scan to text</a>.'],
      ['Can I change the words afterwards?', 'The added text is for searching and copying. To change what is on the page, erase it and type over it in <a href="/edit-pdf">Edit PDF</a>.'],
      ['Why are some words not found?', 'Faint, tilted or blurry print can be misread. A sharper scan helps, and so does turning pages the right way up with <a href="/rotate-pdf">Rotate PDF</a>.'],
    ],
    related: ['scan-to-text', 'pdf-to-text', 'rotate-pdf', 'split-pages-in-half', 'scan-checker', 'find-missing-pages'],
  },
  'protect-pdf': {
    title: 'Password Protect a PDF, Free',
    description: 'Lock a PDF with a password so only the people you choose can open it. Works with common PDF readers. Free for everyday files, with no sign-up.',
    heading: 'Password protect a PDF', how: 'How to password protect a PDF',
    about: [
      ['Before you email something private', 'Payslips, medical letters and contracts can end up in the wrong inbox. With a password, the file cannot be opened without it. Send the password another way, for example by phone, and not in the same email.'],
      ['What a stranger sees', 'We locked a manual and tried to open it without the password in two free programs. Both refused, and no word of the text could be found inside the file. What anyone can still see is the name of the file, so do not call it Payslip Kamala Perera.pdf.'],
      ['Choose a password that holds', 'A long password is better than a clever short one. Four or more random words are easy to say on the phone and hard to guess. Avoid birthdays, names and phone numbers.'],
    ],
    faq: [
      ['I forgot the password. Can you help?', 'No. Nobody can open the file without it, including us. Keep an unlocked copy somewhere safe.'],
      ['Can I remove the password later?', 'Yes, if you know it. Use <a href="/unlock-pdf">Unlock PDF</a>.'],
      ['Can I allow opening but block printing?', 'No. Anyone who has the password can read, print and copy the file.'],
    ],
    related: ['unlock-pdf', 'redact-pdf', 'edit-pdf-details', 'sign-pdf', 'watermark-pdf', 'flatten-pdf'],
  },
  'unlock-pdf': {
    title: 'Unlock PDF: Remove a Known Password',
    description: 'Remove the password from a PDF you are allowed to open. Type it once and save a copy that opens without asking. Free, with no sign-up.',
    heading: 'Unlock a PDF', how: 'How to remove a password from a PDF',
    about: [
      ['Stop typing the same password', 'Bank statements and payslips often arrive locked, and you need the password each time you open them. Type it here once and save a copy that opens straight away. Keep that copy in a safe place.'],
      ['Get a locked PDF ready for other tools', 'A locked PDF cannot be merged, split or changed. Unlock it first, do the work, then add a password again if you need one.'],
    ],
    faq: [
      ['Can you open a PDF if I forgot the password?', 'No. This tool cannot guess or break passwords. Ask the person or company that sent you the file.'],
      ['Is it legal to unlock a PDF?', 'It is fine for your own files and for files you are allowed to open. Do not use it to get around limits set by someone else.'],
      ['How do I lock the file again?', 'Use <a href="/protect-pdf">Protect PDF</a> with a new password.'],
    ],
    related: ['protect-pdf', 'merge-pdf', 'edit-pdf', 'pdf-to-excel', 'pdf-to-word', 'split-pdf'],
  },
  'redact-pdf': {
    title: 'Redact PDF: Black Out Text for Good',
    description: 'Black out names, account numbers and other private text in a PDF. The hidden words are removed, not just covered. Free, with no sign-up.',
    heading: 'Redact a PDF', how: 'How to redact a PDF',
    about: [
      ['Why a black box is not enough', 'If you draw a black shape over text in most programs, the words are still underneath. Anyone can copy them out. This tool turns each page you mark into a new picture with the boxes in it, so the words under them are gone.'],
      ['Check these before you share', 'Look for the same name in headers, footers and signatures, not only in the main text. The title and author stored in the file can also give something away. Clear those with Edit file details.'],
    ],
    faq: [
      ['Can someone remove the black boxes?', 'No. The text and pictures under them are no longer in the new file.'],
      ['Should I check files I redacted here earlier?', 'If you made them before 24 December 2026 and the PDF had more than one page, please redact the original again. Some of those files still held a hidden copy of the old page. We fixed it and wrote down <a href="/blog/our-redaction-tool-failed">what went wrong</a>.'],
      ['Why can I not select text on a redacted page?', 'Pages with a black box become pictures. Pages you did not mark stay as they were.'],
      ['Can I still search the redacted pages?', 'Yes, after you run the file through <a href="/searchable-pdf">Make scan searchable</a>. It reads only what can still be seen, in five languages. Sinhala, Tamil and Hindi are not among them yet.'],
    ],
    related: ['edit-pdf-details', 'protect-pdf', 'edit-pdf', 'delete-pdf-pages', 'pdf-safety-check', 'searchable-pdf'],
  },
  'edit-pdf-details': {
    title: 'Edit or Remove PDF Metadata, Free',
    description: 'Change or clear the title, author, subject and keywords stored in a PDF. Remove your name before you share the file. Free, with no sign-up.',
    heading: 'Edit PDF metadata', how: 'How to change or remove PDF metadata',
    about: [
      ['Details you may not know are there', 'Many programs store your name, the title and the dates in every PDF you make. This is called metadata. Anyone can see it by opening the properties of the file, even if it is nowhere on the page.'],
      ['Set a proper title', 'PDF readers and search engines often show the title of a PDF instead of its file name. Replace something like Document1 with a clear title before you publish the file.'],
    ],
    faq: [
      ['How do I remove everything at once?', 'Press Clear all. It empties the title, author, subject and keywords, and also removes the dates and the name of the program that made the PDF.'],
      ['Does this hide names written on the page?', 'No, it only changes the stored details. Use <a href="/redact-pdf">Redact PDF</a> for text on the page.'],
      ['Does it change the file name?', 'No. Rename the file after you download it, as you would with any other file.'],
    ],
    related: ['redact-pdf', 'protect-pdf', 'edit-pdf', 'header-and-footer', 'pdf-safety-check', 'watermark-pdf'],
  },
  'pdf-safety-check': {
    title: 'Is My PDF Safe to Send? Free Check',
    description: 'Check a PDF before you share it. Finds words hidden under black boxes, stored names, comments, attached files and empty pages. No sign-up.',
    heading: 'Is my PDF safe to send?', how: 'How to check a PDF before you send it',
    about: [
      ['It finds words that only look hidden', 'A black box drawn over a name covers it, but the name often stays in the file and can be copied out. The check compares the words in the PDF with what can be seen on each page. If a word is there but nobody can see it, you are told which word and on which page.'],
      ['It also looks behind the pages', 'A PDF can carry your name, an old title, comments from colleagues, attached files, and photos that hold the place where they were taken. Cropped pages may still contain the words that were cut off. Each of these is listed with a link to a tool that helps.'],
      ['What it cannot promise', 'A clean list means that none of these things were found. It does not mean that the file holds nothing private. A photo under a box, or a name you can plainly read on the page, is for you to notice.'],
    ],
    faq: [
      ['What does it mean when words can still be copied?', 'Someone can select the page, copy it and paste those words into a note. Use <a href="/redact-pdf">Redact PDF</a> on the original to remove them for good, then check the new file here.'],
      ['Does it change my PDF?', 'No. It only gives you a list. You decide what to fix.'],
      ['Why does it find hidden words in a normal file?', 'Some programs leave white words on a white page, for example as a label for their own use. They are usually harmless, but read them before you send the file.'],
    ],
    related: ['redact-pdf', 'edit-pdf-details', 'protect-pdf', 'flatten-pdf', 'compare-pdf', 'scan-checker'],
  },
  'scan-checker': {
    title: 'Check and Straighten a Scanned PDF, Free',
    description: 'Find crooked, dark or blurry pages in a scan before you send it or read its text. Straighten crooked pages with one click. Free, with no sign-up.',
    heading: 'Check a scanned PDF', how: 'How to check a scan',
    about: [
      ['Know before you send it', 'A scan can look fine as a small picture and still be hard to read. This tool measures every page: how crooked it is, how sharp it is, and whether a shadow makes part of it too dark. You see at once which pages to scan again, while the paper is still on the desk.'],
      ['Why straight pages matter', 'We tested the same letter at different angles. Tilted by three degrees, almost half of the words were read wrongly by our scan reader, although a person would hardly notice the tilt. Straighten the pages here first, then turn them into text.'],
    ],
    faq: [
      ['Can it repair a dark or blurry page?', 'No. Detail that is missing from the scan cannot be brought back. Scan the page again with better light, or hold the phone still.'],
      ['What happens when a page is straightened?', 'The picture of the page is turned back and saved in a new PDF with the same page size. The other pages stay as they were.'],
      ['Can I check photos of pages?', 'Yes. Put them into one PDF with <a href="/jpg-to-pdf">JPG to PDF</a> first, then check that file.'],
    ],
    related: ['scan-to-text', 'searchable-pdf', 'rotate-pdf', 'crop-pdf', 'jpg-to-pdf', 'pdf-safety-check'],
  },
};
