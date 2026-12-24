# PDF Bully

A Node.js website with 45 PDF tools and a page that writes letters. 42 work in the visitor's browser and never upload the file. Word, Excel and PowerPoint to PDF run on the server, which deletes each file as soon as it is converted.

The live website is [pdfbully.com](https://pdfbully.com).

## Licence

Copyright 2026 Super QA Pvt Ltd. The source is available under the [PolyForm Shield License 1.0.0](LICENSE.md). In short, and without replacing the licence text:

- You may read, use, change and share the code, also at work.
- You may not use it to provide a product that competes with PDF Bully, even a free one.
- Pass on the licence and its "Required Notice" line with every copy.

This is source-available, not open source. The licence covers the code, not the brand: the name "PDF Bully" and the bull logo may not be used for your own version, so change `siteName` in `src/settings.mjs` and the logo in `src/logo.mjs`. Software by others keeps its own licence, see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Run it

You need Node.js 22 or newer. Open a terminal in this folder:

```
npm install
npm run build
npm start
```

Then open http://localhost:8420. After the first build, double-clicking `Open website.bat` on Windows starts it too. To rebuild while you change things, use `npm run dev`.

`npm run dev` rebuilds and restarts each time you save a file in `src` or `server`. `npm run build` only builds. `npm test` runs the checks (it also needs Google Chrome, with `CHROME` set to its path, and the Poppler command-line tools).

## Where things are

| What | File |
|---|---|
| Free and paid limits, planned price | `src/limits.mjs` |
| Website name, your legal name, email, country, refund days, ad space on or off | `src/settings.mjs` |
| Paddle keys, website address, port | `.env` (copy `.env.example`) |
| List of tools and their text | `src/tools.mjs` |
| Search titles, descriptions, help text, questions and related tools | `src/seo.mjs` |
| Letters in English, Sinhala and Tamil | `src/letters.mjs` |
| Ready-made layouts and page sizes of Create PDF | `src/layouts.mjs` |
| Guides, with their test results | `src/guides.mjs`, pictures in `src/guides` |
| Blog posts | `src/blog.mjs`, pictures in `src/blog` |
| Pages, including about, contact, terms, privacy and refunds | `src/pages.mjs` |
| Colours and layout | `src/site.css` |
| Server, Office conversion, payments | `server` |

Change files in `src`, not `site`, because `site` is rebuilt each time. After changing limits, build and restart. Edit PDF and Create PDF have the same limits for everyone, so they are completely free.

## Fonts and languages

The tools that write on a PDF have a Font box. Visitors can search 1,934 free fonts from the Google Fonts collection by name or language, or add their own font file. All of the listed fonts have a licence that allows this (SIL Open Font License, Apache 2.0 or Ubuntu Font Licence).

The website fetches a font from Google the first time somebody uses it and keeps it in `data/fonts`, so the visitor never connects to Google. The first use of a font needs the internet. The folder stops growing at 2 GB. You can delete it at any time.

To add fonts that Google has released since, run `npm run fonts` and then `npm run build`.

## Word, Excel and PowerPoint to PDF

Install [LibreOffice](https://www.libreoffice.org/download) (free), then restart the website. Without it these three tools say they are not available, and everything else works. Files with macros or with links to outside pictures and data are refused.

## Customer accounts

The free tools need no account. A customer must create one, with an email address and a password, before they can buy. The website does not send emails, so it does not check that the address is real, and a customer who forgets their password has to write to you. Make sure the message comes from the address of the account, then run:

```
npm run account -- password customer@example.com
```

It prints a new password to send them. To delete an account when a customer asks, use `remove` instead of `password`.

Customers can save PDFs from Edit PDF and Create PDF to their account. The list is in the database and the files are in `data/saved`, one folder for each account. How many and how much each account may keep is `saving` in `src/limits.mjs`. They share the disk of the server: saving stops when less than 2 GB is free. Deleting an account with `remove` also deletes its PDFs.

## Database

Accounts, logins, payments and the list of saved PDFs are in Postgres. `DATABASE_URL` in `.env` says where. Use a separate database for trying things out, so that it never touches customers. The website makes its tables itself. If the database cannot be reached, the tools go on, and accounts and payments say they are not available.

If your database only lets your server in, set `DATABASE_TUNNEL=user@your-server` in `.env` on your own computer. The website then goes through that server over SSH, with the key in `DATABASE_TUNNEL_KEY`.

The tests start their own Postgres and throw it away afterwards. They need the Postgres programs on the computer, but no database and no password.

## Google login

The "Continue with Google" button appears once these steps are done:

1. In the [Google Cloud console](https://console.cloud.google.com/auth/branding), create a project and fill in the name of the website and your email address. Choose external users.
2. Under [Clients](https://console.cloud.google.com/auth/clients), create a client of the type "Web application".
3. Under "Authorised redirect URIs", add `http://localhost:8420/api/account/google/back`. When the website is online, also add `https://your-domain/api/account/google/back`. They must match exactly.
4. Copy the client ID and client secret into `.env` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, and restart the website. Google shows the secret only once.
5. While the app is in testing, only the test users you list in the console can log in. Publish it before customers use it.

If someone logs in with a Gmail or Google Workspace address that already has an account with a password, Google becomes the way to log in and the old password stops working. This keeps out anyone who made an account with an address that is not theirs. If they were already logged in, both ways keep working.

## Paddle

1. In [Paddle's sandbox](https://sandbox-vendors.paddle.com), create a product with a price for 12 months, a price for 30 days, or both.
2. Copy `.env.example` to `.env` and fill in the values. The file explains where each one is.
3. In Paddle's Checkout settings, set the default payment link to `http://localhost:8420/pricing`.
4. Restart the website and open Pricing. It shows "Test mode". Pay with one of Paddle's test cards.

A one-time price gives 30 days or 12 months. A repeating price lasts until the customer cancels, which they do on the Pricing page.

The server asks Paddle whether each payment is real before it turns on the plan, and checks again every day. The plan belongs to the customer's account, so it is on wherever they log in.

Paddle's notices (webhooks) need a public address, so they only work once the website is online. Until then, refunds and cancellations are noticed at the daily check.

To take real money, Paddle has to approve your website address. It must be online with your legal name in the terms. Then set `PADDLE_ENV=live` and replace every Paddle value with the live one.

Accounts, payments and the list of saved PDFs are in the database. The saved PDFs themselves are in `data`. Never put `.env` or `data` online.

## Put it online

Use a small Linux server with 2 to 4 GB of memory, Node.js 22 and LibreOffice (`apt install libreoffice fonts-noto`). Hosting that only serves files, or that has no LibreOffice, cannot run the three Office tools.

Set `SITE_URL=https://your-domain` and `BEHIND_PROXY=1`, run `npm start` as a service under its own user, and put Caddy or Nginx in front for HTTPS. The proxy must add the visitor's address to `X-Forwarded-For` and allow uploads of 40 MB. As an extra safeguard, block that user from making outside connections except to `api.paddle.com`, `fonts.googleapis.com` and `fonts.gstatic.com`.

The website makes `/sitemap.xml` and `/robots.txt` by itself.

## Google and other search engines

Every tool page has its own title, description, help text, questions and related tools, all in `src/seo.mjs`. `npm test` checks that no two pages share a title or description, that the lengths fit, and that every link works.

When the website is online:

1. Set `SITE_URL` in `.env` to the final address. Every page uses it to tell Google its real address, so without it the pages point to localhost.
2. Add the website to [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters), and give both the address of `/sitemap.xml`.
3. Send `www` and `http` addresses to the final one in Caddy or Nginx, so each page has one address.

After adding or renaming a tool, add it to `src/seo.mjs`, run `npm run share` to make the picture shown when someone shares its link, then `npm run build`.

The logo is in `src/logo.mjs`. After changing it, run `npm run share` and then `npm run build`.

## Limits in the browser

The 42 browser tools check their limits in the browser, so a technical visitor could get around them. That costs you nothing, because their own device does the work. The limits on the three Office tools are checked on the server.

## Create PDF

The Layout tool of the editor finds the headings, text, lists, tables and pictures on a page and lets the visitor move them. `src/js/arrange.js` decides what belongs together and where it goes, and `src/js/studio.js` turns that into ordinary changes, so undo and saving work the same way.

Create PDF opens the same editor as Edit PDF (`src/js/studio.js`), started from a layout instead of a file. The first screen is in `src/js/create.js`. Dividing a page into sections and parts is the Divide page tool of the editor: `src/js/parts.js` keeps the sections, and `src/js/studio.js` draws and fills them. To add a ready-made layout, copy one in `src/layouts.mjs` and change it. Layouts that visitors save stay in their own browser.

## Letters

The letters at `/letters` come from `src/letters.mjs`. Ask someone fluent to read the Sinhala and Tamil ones, then set `lettersChecked: true` in `src/settings.mjs` and build. Until then, visitors to the live website only get English, while you see all three on your own computer.

## Guides

The guides at `/guides` give Google and visitors something they cannot read elsewhere: results of tests run with this website's own tools. Read them yourself before the website goes online, and correct anything you do not agree with. When you change a tool, check that the guide about it is still true. Add new ones in `src/guides.mjs`. A few good guides with your own tests or pictures are worth more than many general ones, and Google may treat a large number of general ones as spam.

## Blog

The blog at `/blog` tells what happened to you or what you found out. Guides explain how to do something. The posts are in `src/blog.mjs`.

Visitors cannot open the blog until you turn it on. On your own computer you can always read it at `http://localhost:8420/blog`. To put it online:

1. Read each post, and correct anything you do not agree with.
2. Set `date` of each post to the day it goes online.
3. Set `blogOnline: true` in `src/settings.mjs`, run `npm run build` and put the website online. This also adds Blog to the menu, the footer and the list for search engines.

To add a post, copy one in `src/blog.mjs` and put it at the top. When you change a post later, add `changed: '2027-01-31'` to it with the day. A few posts with something of your own to tell are worth more than many general ones.

## Google AdSense

Before you apply, install LibreOffice where the website runs, so that no tool says it is not available, and set `SITE_URL`. Google can still say no, and does not publish how much content it wants.

AdSense is built in but switched off until you fill in `adsense` in `src/settings.mjs`. The website must be online on your own domain first, because Google reviews the live website.

1. Sign up at [AdSense](https://adsense.google.com) and add your domain. Copy your publisher ID (`pub-` and 16 digits) into `publisherId`, run `npm run build` and put the website online. This adds the `google-adsense-account` tag to every page and makes `/ads.txt`, so Google can check the website. No ads show yet.
2. In AdSense, under Privacy & messaging, turn on Google's consent message for European visitors. Google requires one for the EEA, the UK and Switzerland.
3. Leave Auto ads off, or Google may put ads next to buttons and on other pages.
4. Once approved, create a display ad, copy its 10-digit `data-ad-slot` number into `adUnit`, change `legalDate`, build and put online again. The privacy page changes by itself.

The ad shows on each tool page and each guide, in the box marked "Advertisement". The front page and other pages have none, because Google does not allow ads on pages that are mostly links. Until `adUnit` is filled in, no box shows. People on the paid plan never load Google's code. It is also off on localhost, so testing the website does not count as visits to your own ads.

Each page has a rule (`rules` in `src/pages.mjs`) that stops it sending anything in the background. Google's ads cannot work with it, so it is loosened on pages with an ad once `adUnit` is filled in. The tools still do not upload files, but the browser no longer enforces it, and Google's code runs on the pages where people open their files.

## Other people's software

All parts may be used on a website that earns money: pdf-lib, docx, PptxGenJS, write-excel-file, JSZip and fflate (MIT), HarfBuzz, bidi-js and wawoff2 (MIT), pdf.js and Tesseract (Apache 2.0), LibreOffice (MPL 2.0, installed separately) and fonts under the SIL Open Font License. The build writes the licence texts to `site/assets/licences.txt`, linked from every page. `THIRD-PARTY-NOTICES.md` covers the parts that are in this repository. Keep that file and link.
