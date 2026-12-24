import { groups, tools } from './tools.mjs';
import { describe, limits, price } from './limits.mjs';
import { settings, BUILT_FOR } from './settings.mjs';
import { seo } from './seo.mjs';
import { logo } from './logo.mjs';
import { guides, TESTED } from './guides.mjs';
import { posts } from './blog.mjs';
import { letters, LANGUAGES } from './letters.mjs';
import { jobs, articles, CHECKED } from './landing.mjs';
import { spanish, spanishHome, spanishTool } from './spanish.mjs';

const { siteName: site, planName: plan } = settings;
const uploads = tools.filter((t) => t.upload), local = tools.length - uploads.length;

// What each page may talk to. Tools that work in the browser cannot send anything in the background,
// so the browser itself enforces "never uploaded". See "Adding ads later" in README.md before changing it.
const rules = (connect) => `connect-src ${connect}; form-action 'none'; object-src 'none'; base-uri 'none'`;
// Google Analytics, from settings.mjs. The tag runs on every page, so its addresses are allowed on every page.
export const analyticsId = settings.analytics.measurementId.trim().toUpperCase();
if (analyticsId && !/^G-[A-Z0-9]{4,}$/.test(analyticsId)) throw new Error('analytics.measurementId in src/settings.mjs should look like G-ABC123XYZ4.');
const GA = 'https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com';
const NOTHING = rules(analyticsId ? GA : "'none'"), OWN_SERVER = rules(analyticsId ? `'self' ${GA}` : "'self'"), PADDLE = rules(analyticsId ? `'self' https://*.paddle.com ${GA}` : "'self' https://*.paddle.com");
const tracker = analyticsId ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${analyticsId}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${analyticsId}');</script>
` : '';

const icon = (t) => `<svg class="icon" viewBox="0 0 32 32" aria-hidden="true">${t.icon}</svg>`;

// Google AdSense, from settings.mjs. Google's code loads in src/js/ads.js, and never for people on the paid plan.
export const publisher = settings.adsense.publisherId.trim().replace(/^ca-/, '');
const unit = settings.adsense.adUnit.trim();
if (publisher && !/^pub-\d{16}$/.test(publisher)) throw new Error('adsense.publisherId in src/settings.mjs should look like pub-1234567890123456.');
if (unit && !/^\d{10}$/.test(unit)) throw new Error('adsense.adUnit in src/settings.mjs should be a 10-digit number.');
if (unit && !publisher) throw new Error('adsense.adUnit in src/settings.mjs also needs adsense.publisherId.');
const ads = !!(settings.adSpace && publisher && unit);
// Google's ads use addresses that change, so pages with an ad cannot list who they may talk to.
const WITH_ADS = "object-src 'none'; base-uri 'none'";
// Nothing shows until ads are on, because Google does not approve websites that look unfinished.
const ad = () => (ads ? `<aside class="ad" aria-label="Advertisement"><p>Advertisement</p><div class="adspace" data-client="ca-${publisher}" data-unit="${unit}"></div></aside>\n` : '');

// Facts about the page for search engines, in the form they ask for (schema.org).
const facts = (...list) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': list }).replaceAll('<', '\\u003c')}</script>\n`;
const maker = { '@type': 'Organization', '@id': `${BUILT_FOR}/#maker`, name: settings.legalName || site, url: `${BUILT_FOR}/`, logo: `${BUILT_FOR}/assets/share/logo.png` };

// Links to the blog, once it is online.
const blogLink = settings.blogOnline ? '<a href="/blog">Blog</a>' : '';
const head = (lang) => `<header class="top"><a class="brand" href="${lang === 'es' ? '/es' : '/'}">${logo}${site}</a>${lang === 'es'
  ? '<nav aria-label="Principal"><a href="/es">Herramientas</a><a href="/" lang="en" hreflang="en">English</a></nav>'
  : `<nav aria-label="Main"><a href="/">All tools</a><a href="/letters">Letters</a><a href="/guides">Guides</a>${blogLink}<a href="/pricing">Pricing</a><a href="/account">Account</a></nav>`}</header>`;
const foot = (lang) => (lang === 'es'
  ? '<footer class="foot"><p>Gratis para archivos corrientes. Sin registro.</p><nav aria-label="Sitio"><a href="/es">Herramientas</a><a href="/privacy" hreflang="en">Privacidad (en inglés)</a><a href="/terms" hreflang="en">Condiciones (en inglés)</a><a href="/contact" hreflang="en">Contacto (en inglés)</a></nav></footer>'
  : `<footer class="foot"><p>Free for everyday files. No sign-up.</p><nav aria-label="Site"><a href="/letters">Letters</a><a href="/guides">Guides</a>${blogLink}<a href="/compare">Compare</a><a href="/redaction-test">Redaction test</a><a href="/embed">For your website</a><a href="/es" lang="es" hreflang="es">Español</a><a href="/about">About</a><a href="/contact">Contact</a><a href="/pricing">Pricing</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="/refunds">Refunds</a><a href="/assets/licences.txt">Licences</a></nav></footer>`);

const layout = ({ title, description, body, scripts = '', csp = NOTHING, path = '', picture = 'home', data = '', hidden = false, kind = 'website', lang = 'en', twin = null }) => `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
${tracker}${publisher ? `<meta name="google-adsense-account" content="ca-${publisher}">\n` : ''}<title>${title}</title>
<meta name="description" content="${description}">
${hidden ? '<meta name="robots" content="noindex">\n' : ''}${path ? `<link rel="canonical" href="${BUILT_FOR}${path}">\n<meta property="og:url" content="${BUILT_FOR}${path}">\n` : ''}${twin ? `<link rel="alternate" hreflang="en" href="${BUILT_FOR}${twin.en}">\n<link rel="alternate" hreflang="es" href="${BUILT_FOR}${twin.es}">\n<link rel="alternate" hreflang="x-default" href="${BUILT_FOR}${twin.en}">\n` : ''}<meta property="og:site_name" content="${site}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:type" content="${kind}">
<meta property="og:image" content="${BUILT_FOR}/assets/share/${picture}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
${data}<link rel="icon" href="/assets/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/share/phone-icon.png">
<link rel="stylesheet" href="/assets/site.css">
</head>
<body>
${head(lang)}
${body}
${foot(lang)}
${scripts}</body>
</html>
`;

// Other words people type for the same thing, used by the search on the front page.
const words = {
  'jpg-to-pdf': 'image photo picture png webp heic convert', 'pdf-to-jpg': 'image photo picture png convert', 'pdf-to-word': 'doc docx edit convert', 'pdf-to-excel': 'xls xlsx csv table spreadsheet convert',
  'pdf-to-powerpoint': 'ppt pptx slides convert', 'word-to-pdf': 'doc docx convert', 'excel-to-pdf': 'xls xlsx spreadsheet convert', 'powerpoint-to-pdf': 'ppt pptx slides convert', 'merge-pdf': 'join combine', 'split-pdf': 'separate cut',
  'compress-pdf': 'reduce size smaller shrink', 'scan-to-text': 'ocr read', 'searchable-pdf': 'ocr', 'sign-pdf': 'signature esign', 'edit-pdf': 'editor change text words layout columns move sections annotate highlight type draw shapes arrow link erase find replace', 'protect-pdf': 'password lock encrypt', 'unlock-pdf': 'password remove decrypt',
  'create-pdf': 'make new blank write design layout template letter invoice cv resume flyer certificate newsletter report menu',
  'redact-pdf': 'black out hide censor', 'pdf-to-text': 'txt copy', 'extract-images': 'pictures photos', 'fill-pdf-form': 'fillable', 'reorder-pdf-pages': 'organize organise move arrange', 'rotate-pdf': 'turn', 'crop-pdf': 'trim margins', 'watermark-pdf': 'stamp',
  'pdf-safety-check': 'safe private hidden metadata privacy inspect', 'scan-checker': 'straighten deskew crooked tilt blurry quality',
  'compare-pdf': 'difference changes versions check', 'black-and-white-pdf': 'grayscale greyscale gray grey colour color ink', 'pages-per-sheet': 'n-up 2 4 up print booklet', 'change-page-size': 'resize a4 a3 a5 letter legal paper scale',
  'header-and-footer': 'title date company name top bottom', 'split-pages-in-half': 'book spread cut double middle', 'mix-pdf': 'alternate interleave front back duplex scan', 'edit-pdf-details': 'metadata properties author title remove',
  'split-and-name-pdf': 'payslip payslips salary certificate invoice rename separate employee', 'find-colour-pages': 'color print cost price separate black white', 'fix-sinhala-tamil-fonts': 'unicode fm abhaya bamini dl manel legacy convert copy',
  'find-missing-pages': 'scan skipped repeated duplicate upside down number order check', 'check-invoice-totals': 'sum add up quotation bill math amount wrong calculate',
};
const questions = () => [
  ['What happens to my files?', 'They stay yours. We do not read them, and we keep a copy only if you save a PDF to your account. The <a href="/privacy">privacy policy</a> has the details.'],
  ['What does it cost?', `Nothing for everyday files. Edit PDF and Create PDF are free for everyone. The other tools have a free limit on pages or size, and for bigger jobs there is <a href="/pricing">${plan}</a>.`],
  ['Do I need an account?', `Not for the free tools. You need one only to save PDFs in your account, which is free, or to buy <a href="/pricing">${plan}</a>.`],
  ['Does it work on a phone?', 'Yes. Very large files work better on a computer.'],
];

const asked = (list) => list.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('');
const card = (t) => `<a href="/${t.slug}">${icon(t)}<span><strong>${t.name}</strong><span>${t.short}</span></span></a>`;

const guideCard = (g) => `<li><a href="/guides/${g.slug}"><strong>${g.title}</strong><span>${g.short}</span></a></li>`;
const guideList = (list) => `<ul class="guides">${list.map(guideCard).join('')}</ul>`;

/** The two editors, shown big at the top of the front page. */
const editArt = `<svg viewBox="0 0 300 210" aria-hidden="true"><rect class="paper" x="52" y="14" width="170" height="220" rx="5"/><path class="head" d="M72 42h96"/><path class="line" d="M72 64h128M72 78h112"/><rect class="hit" x="66" y="94" width="142" height="34" rx="2"/><text x="75" y="118">Your words</text><path class="caret" d="M174 101v20"/><circle class="knob" cx="66" cy="94" r="5"/><circle class="knob" cx="208" cy="128" r="5"/><path class="line" d="M72 148h128M72 162h84"/><rect class="photo" x="72" y="178" width="60" height="50" rx="3"/><path class="line" d="M144 184h56M144 198h40"/><path class="pencil" d="m216 74 9-24 34-34 15 15-34 34z"/><path class="tip" d="m216 74 9-24 15 15z"/></svg>`;
const createArt = `<svg viewBox="0 0 300 210" aria-hidden="true"><rect class="paper" x="52" y="14" width="170" height="220" rx="5"/><rect class="part one" x="66" y="28" width="142" height="44" rx="3"/><text x="78" y="57">Title</text><rect class="part" x="66" y="82" width="66" height="60" rx="3"/><path class="hill" d="m72 134 18-24 14 16 8-9 14 17z"/><circle class="sun" cx="114" cy="98" r="6"/><rect class="part" x="142" y="82" width="66" height="60" rx="3"/><path class="line" d="M151 97h48M151 110h48M151 123h32"/><rect class="part" x="66" y="152" width="142" height="80" rx="3"/><path class="line" d="M78 170h118M78 184h100"/><circle class="plus" cx="238" cy="58" r="24"/><path class="cross" d="M238 47v22M227 58h22"/></svg>`;
const bigTwo = `<div class="big">
<a class="make edit" href="/edit-pdf">${editArt}<span class="say"><strong>Edit PDF</strong><span>Click any words or picture to change them. Add text, sign, highlight or erase.</span><span class="go">Edit a PDF</span></span></a>
<a class="make create" href="/create-pdf">${createArt}<span class="say"><strong>Create PDF</strong><span>Start from a ready-made layout or a blank page, and design it your way.</span><span class="go">Make a new PDF</span></span></a></div>`;

export function home() {
  const section = (g) => `<section class="group" id="${g.id}" aria-labelledby="g-${g.id}"><h2 id="g-${g.id}">${g.title}</h2><ul>${tools.filter((t) => t.group === g.id)
    .map((t) => `<li data-words="${words[t.slug] ?? ''}">${card(t)}</li>`).join('')}</ul></section>`;
  return layout({
    path: '/', twin: { en: '/', es: '/es' },
    data: facts({ '@type': 'WebSite', '@id': `${BUILT_FOR}/#site`, name: site, url: `${BUILT_FOR}/`, inLanguage: 'en', publisher: { '@id': maker['@id'] } }, maker),
    // No advertisement here: this page is mostly links, and Google does not allow ads on those.
    title: `${site}: free PDF editor, PDF creator and tools`,
    description: `Edit the words and pictures in a PDF or create a new one, free and with no sign-up. ${tools.length} tools to convert, sign, merge and compress too.`,
    body: `<main class="home"><div class="hero lead"><h1>Edit and create PDFs, <mark>free</mark></h1><p>No sign-up needed.</p></div>
${bigTwo}
<div class="hero more"><h2>${tools.length} free PDF tools</h2><p>Convert, sign, merge, compress and more.</p>
<search><label for="find">What do you want to do?</label><input id="find" type="search" placeholder="Try &quot;word&quot;, &quot;merge&quot; or &quot;sign&quot;" autocomplete="off"></search></div>
<nav class="jump" aria-label="Kinds of tools">${groups.map((g) => `<a href="#${g.id}">${g.title}</a>`).join('')}</nav>
<p id="none" class="notice" role="status" hidden></p>
${groups.map(section).join('\n')}
<section class="group reading" aria-labelledby="g-letters"><h2 id="g-letters">Letters</h2><div><p>Fill in a few boxes and save a finished letter as a PDF, in English, Sinhala or Tamil.</p><ul class="guides">${letters.map((l) => `<li><a href="/letters#${l.id}"><strong>${l.en.name}</strong><span lang="si">${l.si.name}</span><span lang="ta">${l.ta.name}</span></a></li>`).join('')}</ul></div></section>
<section class="group reading" aria-labelledby="g-guides"><h2 id="g-guides">Guides</h2><div><p>We test our own tools and write down what we find.</p>${guideList(guides.slice(0, 4))}<p><a href="/guides">See all ${guides.length} guides</a></p></div></section>
<section class="group faq" aria-labelledby="g-faq"><h2 id="g-faq">Questions</h2><div>${asked(questions())}</div></section></main>`,
    scripts: '<script src="/assets/home.js"></script>\n',
  });
}

/** A test or a picture, as wide as the page. example: [heading, HTML]. */
const example = (page) => (page.example ? `<section class="wide"><h2>${page.example[0]}</h2>${page.example[1]}</section>` : '');

export function toolPage(t) {
  const page = seo[t.slug], address = `${BUILT_FOR}/${t.slug}`;
  const group = groups.find((g) => g.id === t.group);
  const free = describe(limits[t.slug].free, t.slug === 'jpg-to-pdf' ? 'pictures' : 'files');
  const reading = guides.filter((g) => g.tools.slice(0, 3).includes(t.slug));
  const everyone = JSON.stringify(limits[t.slug].free) === JSON.stringify(limits[t.slug].paid);
  // The editor answers this itself, because nobody has to pay for more.
  const faq = everyone ? page.faq : [...page.faq, [`Is ${t.name} free?`, `Yes, up to ${free}, with no account. For bigger jobs there is <a href="/pricing">${plan}</a>.`]];
  const es = spanish.find((s) => s.tool === t.slug), more = jobs.filter((j) => j.tool === t.slug);
  return layout({
    path: `/${t.slug}`, twin: es && { en: `/${t.slug}`, es: `/es/${es.path}` },
    title: `${page.title} | ${site}`,
    description: page.description,
    picture: t.slug,
    data: facts(
      { '@type': 'WebApplication', name: page.heading, url: address, description: page.description, image: `${BUILT_FOR}/assets/share/${t.slug}.png`, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', inLanguage: 'en', isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' }, publisher: { '@id': maker['@id'] } },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'All tools', item: `${BUILT_FOR}/` }, { '@type': 'ListItem', position: 2, name: t.name, item: address }] },
      maker),
    csp: ads ? WITH_ADS : t.upload ? OWN_SERVER : NOTHING,
    body: `<main class="tool"><nav class="crumbs" aria-label="You are here"><a href="/">All tools</a> <span aria-hidden="true">/</span> <a href="/#${group.id}">${group.title}</a></nav><h1>${page.heading}</h1><p class="intro">${t.intro}</p>
<div id="app" data-tool="${t.slug}"><noscript><p class="error">This tool needs JavaScript. Turn it on in your browser and refresh.</p></noscript></div>
<div class="help"><section><h2>${page.how}</h2><ol>${t.steps.map((s) => `<li>${s}</li>`).join('')}</ol></section>
<section><h2>Good to know</h2><ul>${t.notes.map((s) => `<li>${s}</li>`).join('')}</ul></section>
${page.about.map(([h, p]) => `<section><h2>${h}</h2><p>${p}</p></section>`).join('\n')}${example(page)}
${reading.length ? `<section class="read"><h2>${reading.length > 1 ? 'Guides' : 'Guide'}</h2>${guideList(reading)}</section>` : ''}${more.length ? `<section class="read"><h2>For one job</h2><ul class="guides">${more.map(jobCard).join('')}</ul></section>` : ''}</div>
${ad()}<section class="group faq" aria-labelledby="faq"><h2 id="faq">Questions</h2><div>${asked(faq)}</div></section>
<nav class="group" aria-labelledby="related"><h2 id="related">Related tools</h2><ul>${page.related.map((slug) => `<li>${card(tools.find((o) => o.slug === slug))}</li>`).join('')}</ul></nav></main>`,
    scripts: '<script src="/assets/app.js"></script>\n',
  });
}

// ---------- pages for one job, comparisons, the redaction test and tools for other websites (landing.mjs) ----------

const jobCard = (j) => `<li><a href="/${j.path}"><strong>${j.heading}</strong><span>${j.intro}</span></a></li>`;
const crumbs = (...list) => ({ '@type': 'BreadcrumbList', itemListElement: list.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${BUILT_FOR}${path}` })) });

export function jobPage(j) {
  const t = tools.find((o) => o.slug === j.tool), path = `/${j.path}`;
  const related = [j.tool, ...seo[j.tool].related.slice(0, 5)];
  return layout({
    path, title: `${j.title} | ${site}`, description: j.description, picture: j.tool,
    data: facts({ '@type': 'WebApplication', name: j.heading, url: BUILT_FOR + path, description: j.description, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', inLanguage: 'en', isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' }, publisher: { '@id': maker['@id'] } },
      crumbs(['All tools', '/'], [t.name, `/${t.slug}`], [j.heading, path]), maker),
    csp: ads ? WITH_ADS : NOTHING,
    body: `<main class="tool"><nav class="crumbs" aria-label="You are here"><a href="/">All tools</a> <span aria-hidden="true">/</span> <a href="/${t.slug}">${t.name}</a></nav><h1>${j.heading}</h1><p class="intro">${j.intro}</p>
<div id="app" data-tool="${j.tool}"${j.size ? ` data-size="${j.size}"` : ''}><noscript><p class="error">This tool needs JavaScript. Turn it on in your browser and refresh.</p></noscript></div>
<div class="help">${example(j)}${j.about.map(([q, a]) => `<section><h2>${q}</h2><p>${a}</p></section>`).join('\n')}</div>
${ad()}<section class="group faq" aria-labelledby="faq"><h2 id="faq">Questions</h2><div>${asked(j.faq)}</div></section>
<nav class="group" aria-labelledby="related"><h2 id="related">Related tools</h2><ul>${related.map((slug) => `<li>${card(tools.find((o) => o.slug === slug))}</li>`).join('')}</ul></nav></main>`,
    scripts: '<script src="/assets/app.js"></script>\n',
  });
}

export function articlePage(a) {
  const path = `/${a.path}`;
  return layout({
    path, kind: 'article', title: `${a.title} | ${site}`, description: a.description, picture: a.tools[0],
    data: facts({ '@type': 'Article', headline: a.heading, description: a.description, url: BUILT_FOR + path, mainEntityOfPage: BUILT_FOR + path, image: `${BUILT_FOR}/assets/share/${a.tools[0]}.png`, inLanguage: 'en', author: { '@id': maker['@id'] }, publisher: { '@id': maker['@id'] } },
      crumbs(['Compare', '/compare'], [a.heading, path]), maker),
    body: `<main class="tool guide"><nav class="crumbs" aria-label="You are here"><a href="/compare">Compare</a></nav><article><h1>${a.heading}</h1><p class="intro">${a.intro}</p>
<p class="small">By ${settings.legalName || site}, who make ${site}. Prices and features of others were read on their websites on ${CHECKED} and can change: ${a.sources.map((s) => `<a href="${s}" rel="nofollow">${new URL(s).host.replace('www.', '')}</a>`).join(', ')}. The names belong to their owners, who have nothing to do with this page.</p>
${a.body}<p>Something wrong or out of date? <a href="/contact">Tell us</a> and we will correct it.</p></article>
<nav class="group" aria-labelledby="used"><h2 id="used">Tools on this page</h2><ul>${a.tools.map((slug) => `<li>${card(tools.find((t) => t.slug === slug))}</li>`).join('')}</ul></nav></main>`,
  });
}

export const comparePage = () => layout({
  path: '/compare', title: `Compare PDF programs honestly | ${site}`,
  description: `How ${site} differs from Adobe Acrobat, iLovePDF, Smallpdf and Sejda, and when one of them is the better choice for you.`,
  data: facts({ '@type': 'CollectionPage', name: 'Compare PDF programs', url: `${BUILT_FOR}/compare`, inLanguage: 'en', publisher: { '@id': maker['@id'] } }, maker),
  body: `<main class="tool"><h1>Compare PDF programs</h1><p class="intro">We make ${site}, so we are not neutral. Each page says where the other one is better, and links to where we read it.</p>
<ul class="guides">${articles.map((a) => `<li><a href="/${a.path}"><strong>${a.heading}</strong><span>${a.description}</span></a></li>`).join('')}</ul></main>`,
});

export const leakTestPage = () => layout({
  path: '/redaction-test', title: `Redaction Test: Is It Really Gone? | ${site}`, picture: 'redact-pdf',
  description: 'Test any PDF program: black out three numbers in our sample file, then see whether they can still be recovered from it. Free, nothing is uploaded.',
  data: facts({ '@type': 'WebApplication', name: 'Redaction test', url: `${BUILT_FOR}/redaction-test`, applicationCategory: 'SecurityApplication', operatingSystem: 'Any', inLanguage: 'en', isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' }, publisher: { '@id': maker['@id'] } }, maker),
  body: `<main class="tool"><h1>Can your redacted text be recovered?</h1><p class="intro">A black box can hide words without removing them. Test the program you use, with a made-up file, before you trust it with a real one.</p>
<div id="leak-test"><noscript><p class="error">This page needs JavaScript. Turn it on in your browser and refresh.</p></noscript></div>
<div class="help"><section><h2>What we look for</h2><p>We open every part of the file, also the parts that no page shows, and search for the three numbers. That is more than copying the text from the page, which misses most of these leaks.</p></section>
<section><h2>Why there are two pages</h2><p>Page 2 has a link back to page 1, shares its list of pictures, and has a form box in the same group. Real contracts and reports do this all the time. If a program only cleans page 1, those connections can carry the old page 1 along, unseen.</p></section>
<section><h2>We failed this test ourselves</h2><p>In December 2026 we tested our own <a href="/redact-pdf">Redact PDF</a> this way. In simple files it was fine. In files with connections like these, the old page was still inside. We corrected it on 24 December 2026, and now check for it each time we change the tool. If you used it on a PDF with several pages before that date, redact the original again.</p></section>
<section><h2>What a clean result means</h2><p>That we did not find the numbers in this one file. It is a good sign, not a guarantee for every PDF. A program could also store them in a way we do not recognise. Look at the page as well, to see that the boxes are in the right place.</p></section>
<section><h2>If the numbers are still there</h2><p>Check first that you saved a new file and picked that one. Some programs mark the areas in one step and remove the text in a second one, often called Apply. If they are still there after that, use another program for private files.</p></section>
<section><h2>Use this test in your own article</h2><p>You are welcome to. Name the program, its version and the date, and link to this page so that readers can repeat it. Tell the maker before you publish a leak, so they can correct it.</p></section></div>
<nav class="group" aria-labelledby="related"><h2 id="related">Related tools</h2><ul>${['redact-pdf', 'pdf-safety-check', 'edit-pdf-details', 'flatten-pdf'].map((slug) => `<li>${card(tools.find((t) => t.slug === slug))}</li>`).join('')}</ul></nav></main>`,
  scripts: '<script src="/assets/leak-test.js"></script>\n',
});

// Tools that other websites may show inside their own pages. No analytics and no ads in these.
export const EMBEDS = ['merge-pdf', 'compress-pdf', 'split-pdf', 'jpg-to-pdf', 'pdf-to-jpg', 'redact-pdf', 'sign-pdf'];
export const embedTool = (slug) => {
  const t = tools.find((o) => o.slug === slug);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${rules("'none'")}">
<meta name="robots" content="noindex">
<base target="_blank">
<title>${t.name} by ${site}</title>
<link rel="stylesheet" href="/assets/site.css">
</head>
<body class="embed">
<main class="tool"><h1>${t.name}</h1><div id="app" data-tool="${slug}"><noscript><p class="error">This tool needs JavaScript.</p></noscript></div>
<p class="small">Your file stays on your computer. Made by <a href="${BUILT_FOR}/${slug}">${site}</a>.</p></main>
<script src="/assets/app.js"></script>
</body>
</html>
`;
};
const snippet = (slug) => { const t = tools.find((o) => o.slug === slug); return `<iframe src="${BUILT_FOR}/embed/${slug}" title="${t.name}" width="100%" height="700" style="border:0" allow="clipboard-write" loading="lazy"></iframe>`; };
export const embedPage = () => layout({
  path: '/embed', title: `Free PDF tools for your website | ${site}`,
  description: 'Add a free PDF tool to your school, office or company website with one line of code. Files stay on the visitor\u2019s computer.',
  data: facts({ '@type': 'WebPage', name: 'PDF tools for your website', url: `${BUILT_FOR}/embed`, inLanguage: 'en', publisher: { '@id': maker['@id'] } }, maker),
  body: `<main class="tool"><h1>Put a PDF tool on your website</h1><p class="intro">Copy one line of code into your page. Your visitors can then merge, shrink or sign a PDF without leaving it. It is free.</p>
<div class="help"><section><h2>Good uses</h2><ul><li>A school or university, next to the form for handing in work as one PDF</li><li>An office that only accepts small files, next to the upload box</li><li>A law firm or HR team that asks people to black out details first</li></ul></section>
<section><h2>What to know</h2><ul><li>The files stay on the visitor\u2019s computer. Neither you nor we receive them.</li><li>There are no advertisements and no visitor counting in these tools.</li><li>They have the same free limits as our own website.</li><li>A small line below the tool links to ${site}. Please leave it there.</li></ul></section></div>
<h2 class="gap">Choose a tool</h2>
${EMBEDS.map((slug) => `<section class="code"><h3>${tools.find((t) => t.slug === slug).name}</h3><p><a href="/embed/${slug}">See how it looks</a></p><pre tabindex="0"><code>${snippet(slug).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')}</code></pre></section>`).join('\n')}</main>`,
});

// ---------- Spanish (spanish.mjs) ----------
export const spanishPages = () => Object.fromEntries([['es', spanishHome({ layout, site, facts, maker, icon, tools })], ...spanish.map((s) => [`es/${s.path}`, spanishTool(s, { layout, site, facts, maker, icon, tools, csp: ads ? WITH_ADS : NOTHING })])]);

export function plansPage() {
  const same = tools.filter((t) => JSON.stringify(limits[t.slug].free) === JSON.stringify(limits[t.slug].paid));
  const thing = (t) => (t.slug === 'jpg-to-pdf' ? 'pictures' : 'files');
  const rows = groups.map((g) => `<tbody><tr><th colspan="3" scope="colgroup">${g.title}</th></tr>${tools.filter((t) => t.group === g.id)
    .map((t) => `<tr><th scope="row"><a href="/${t.slug}">${t.name}</a></th><td>${describe(limits[t.slug].free, thing(t))}</td><td>${describe(limits[t.slug].paid, thing(t))}</td></tr>`).join('')}</tbody>`).join('');
  return layout({
    path: '/pricing', title: `Pricing | ${site}`, csp: PADDLE,
    description: `All ${tools.length} tools are free for everyday files. ${plan} raises the limits${ads ? ' and removes the advertisement' : ' for bigger files'}.`,
    body: `<main class="tool"><h1>Free for everyday files. ${plan} for big ones.</h1><p class="intro">Every tool is free up to the limits below. ${plan} raises the limits on ${same.length ? 'the other' : 'all'} ${tools.length - same.length} tools${ads ? ' and removes the advertisement' : ''}.${same.length ? ` ${same.map((t) => t.name).join(', ').replace(/, ([^,]*)$/, ' and $1')} ${same.length > 1 ? 'are' : 'is'} free for everyone, with nothing extra to buy.` : ''}</p>
<div id="plans" data-plan="${plan}" data-month="${price.month}" data-year="${price.year}" data-currency="${price.currency}"><noscript><p class="error">This page needs JavaScript. Turn it on in your browser and refresh.</p></noscript></div>
<h2 class="gap">Limits for each job</h2>
<div class="scroll"><table class="limits"><thead><tr><th scope="col">Tool</th><th scope="col">Free</th><th scope="col">${plan}</th></tr></thead>${rows}</table></div>
<p class="small">Very large files can still be too much for a phone or an older computer. Try your file with a free tool first.</p></main>`,
    scripts: '<script src="/assets/plans.js"></script>\n',
  });
}

export const lettersPage = () => layout({
  path: '/letters', title: `Letters in Sinhala, Tamil and English | ${site}`,
  description: 'Write a leave request, resignation, school absence note, complaint or service letter request in Sinhala, Tamil or English, and save it as a PDF.',
  data: facts({ '@type': 'WebApplication', name: 'Letters in Sinhala, Tamil and English', url: `${BUILT_FOR}/letters`, applicationCategory: 'BusinessApplication', operatingSystem: 'Any', inLanguage: LANGUAGES.map(([l]) => l), isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' }, publisher: { '@id': maker['@id'] } }, maker),
  body: `<main class="tool"><h1>Letters in Sinhala, Tamil and English</h1><p class="intro">Choose a letter and a language, fill in the boxes, and save the letter as a PDF. It is free, with no account.</p>
<div id="letters" data-checked="${settings.lettersChecked}"><noscript><p class="error">This page needs JavaScript. Turn it on in your browser and refresh.</p></noscript></div>
<div class="help"><section><h2>How it works</h2><ol><li>Choose the language and the letter.</li><li>Type your details in the same language as the letter.</li><li>Check the letter on the page, then press Save as PDF.</li><li>Print and sign it, or add your signature with <a href="/sign-pdf">Sign PDF</a>.</li></ol></section>
<section><h2>Good to know</h2><ul><li>What you type is not sent to us or saved. When you close the page, it is gone.</li><li>If you leave a box empty, the letter has dots there, so you can fill it in by hand.</li><li>Sinhala and Tamil letters are saved as sharp pictures of the text. They print well, but the words cannot be selected.</li></ul></section>
<section><h2>Leave requests and absence notes</h2><p>Give the first and the last day, not only the number of days, because a weekend or holiday in between makes the number unclear. For leave from work, name the person who covers for you. It is usually the first thing a manager asks. For a school, write the full name of the child and the class, as the office may have several children with the same name.</p></section>
<section><h2>Resignations</h2><p>Look up the notice period in your contract before you choose your last day. Keep the letter short and polite. You do not have to give a reason, and a complaint belongs in a separate letter. Ask for a signed copy with the date on which they received it.</p></section>
<section><h2>Complaints</h2><p>Describe one problem, with dates. Then ask for one clear thing, such as a repair, a replacement or your money back. A letter that only says how annoyed you are is easy to answer with an apology. Attach a copy of the bill and keep the original. You can put both into one file with <a href="/merge-pdf">Merge PDF</a>.</p></section>
<section><h2>Service letters</h2><p>Say what you need the letter for. A bank often wants the salary in it, while a new employer wants the job title and dates. If you mention this, you are less likely to have to ask twice.</p></section></div>
<nav class="group" aria-labelledby="related"><h2 id="related">Related tools</h2><ul>${['sign-pdf', 'merge-pdf', 'jpg-to-pdf', 'edit-pdf'].map((slug) => `<li>${card(tools.find((t) => t.slug === slug))}</li>`).join('')}</ul></nav></main>`,
  scripts: '<script src="/assets/letters.js"></script>\n',
});

export const guidesPage = () => layout({
  path: '/guides', title: `PDF guides with real test results | ${site}`,
  description: `${guides.length} guides about scans, file size, contracts, tables and private details. Each one is based on tests we ran with our own tools.`,
  data: facts({ '@type': 'CollectionPage', name: 'PDF guides', url: `${BUILT_FOR}/guides`, inLanguage: 'en', publisher: { '@id': maker['@id'] } }, maker),
  body: `<main class="tool"><h1>PDF guides</h1><p class="intro">Each guide answers one question with a test. We make sample files, run them through our tools, and show what worked and what did not.</p>
${guideList(guides)}
<section class="legal"><section><h2>How we test</h2><p>We use made-up letters, tables and contracts, change one thing at a time, and write down the result. We also say where a tool fell short. You can read more <a href="/about">about us</a>, or <a href="/contact">tell us</a> what we should test next.</p></section></section></main>`,
});

export function guidePage(g) {
  const address = `${BUILT_FOR}/guides/${g.slug}`, others = guides.filter((o) => o !== g), at = guides.indexOf(g);
  const next = [0, 1, 2].map((n) => others[(at + n) % others.length]);
  return layout({
    path: `/guides/${g.slug}`, kind: 'article', title: `${g.title} | ${site}`, description: g.description, picture: g.tools[0],
    data: facts(
      { '@type': 'Article', headline: g.title, description: g.description, url: address, mainEntityOfPage: address, image: `${BUILT_FOR}/assets/share/${g.tools[0]}.png`, inLanguage: 'en', author: { '@id': maker['@id'] }, publisher: { '@id': maker['@id'] } },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Guides', item: `${BUILT_FOR}/guides` }, { '@type': 'ListItem', position: 2, name: g.title, item: address }] },
      maker),
    csp: ads ? WITH_ADS : NOTHING,
    body: `<main class="tool guide"><nav class="crumbs" aria-label="You are here"><a href="/guides">Guides</a></nav><article><h1>${g.title}</h1><p class="intro">${g.intro}</p>
<p class="small">By ${settings.legalName || site}. Tested in ${TESTED}. <a href="/about">How we test</a></p>
${g.body}</article>
${ad()}<nav class="group" aria-labelledby="used"><h2 id="used">Tools in this guide</h2><ul>${g.tools.map((slug) => `<li>${card(tools.find((t) => t.slug === slug))}</li>`).join('')}</ul></nav>
<nav class="group" aria-labelledby="more"><h2 id="more">More guides</h2>${guideList(next)}</nav></main>`,
    scripts: ads ? '<script src="/assets/guide.js"></script>\n' : '',
  });
}

// ---------- the blog (blog.mjs) ----------

const longDate = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const day = (p) => `<time datetime="${p.date}">${longDate(p.date)}</time>`;
const postList = (list) => `<ul class="guides posts">${list.map((p) => `<li><a href="/blog/${p.slug}"><strong>${p.title}</strong><span>${p.short}</span><span>${day(p)}</span></a></li>`).join('')}</ul>`;

export const blogPage = () => layout({
  path: '/blog', hidden: !settings.blogOnline, title: `Blog: what we test and get wrong | ${site}`,
  description: `Notes from the people who make ${site}: what we tested, what went wrong with our own tools, and what we changed because of it.`,
  data: facts({ '@type': 'Blog', name: `${site} blog`, url: `${BUILT_FOR}/blog`, inLanguage: 'en', publisher: { '@id': maker['@id'] } }, maker),
  body: `<main class="tool"><h1>Blog</h1><p class="intro">What we find out while making ${site}, including what goes wrong. To learn how to do something, see the <a href="/guides">guides</a>.</p>
${postList(posts)}</main>`,
});

export function postPage(p) {
  const path = `/blog/${p.slug}`, others = posts.filter((o) => o !== p).slice(0, 3);
  return layout({
    path, kind: 'article', hidden: !settings.blogOnline, title: `${p.title} | ${site}`, description: p.description, picture: p.tools[0],
    data: facts(
      { '@type': 'BlogPosting', headline: p.title, description: p.description, datePublished: p.date, dateModified: p.changed ?? p.date, url: BUILT_FOR + path, mainEntityOfPage: BUILT_FOR + path, image: `${BUILT_FOR}/assets/share/${p.tools[0]}.png`, inLanguage: 'en', author: { '@id': maker['@id'] }, publisher: { '@id': maker['@id'] } },
      crumbs(['Blog', '/blog'], [p.title, path]), maker),
    body: `<main class="tool guide"><nav class="crumbs" aria-label="You are here"><a href="/blog">Blog</a></nav><article><h1>${p.title}</h1><p class="intro">${p.intro}</p>
<p class="small">By ${settings.legalName || site}, ${day(p)}.${p.changed ? ` Last changed ${longDate(p.changed)}.` : ''} <a href="/about">How we test and write</a></p>
${p.body}
<p>Is something wrong here? <a href="/contact">Tell us</a> and we will correct it.</p></article>
<nav class="group" aria-labelledby="used"><h2 id="used">Tools in this post</h2><ul>${p.tools.map((slug) => `<li>${card(tools.find((t) => t.slug === slug))}</li>`).join('')}</ul></nav>
${others.length ? `<nav class="group" aria-labelledby="more"><h2 id="more">More posts</h2>${postList(others)}</nav>` : ''}</main>`,
  });
}

export const accountPage = () => layout({
  path: '/account', hidden: true, title: `Your account | ${site}`, csp: OWN_SERVER,
  description: `Log in or create an account to save your PDFs or to use ${plan}.`,
  body: `<main class="tool"><h1>Your account</h1><p class="intro">Save your PDFs here and open them again later. The tools also work without an account.</p>
<div id="account" data-plan="${plan}" data-mail="${settings.contactEmail}"><noscript><p class="error">This page needs JavaScript. Turn it on in your browser and refresh.</p></noscript></div></main>`,
  scripts: '<script src="/assets/account.js"></script>\n',
});

const missing = (what) => `<mark>[${what}: add it in src/settings.mjs]</mark>`;
const who = settings.legalName || missing('your legal name');
const mail = settings.contactEmail ? `<a href="mailto:${settings.contactEmail}">${settings.contactEmail}</a>` : missing('your contact email');
const names = uploads.map((t) => t.name).join(', ').replace(/, ([^,]*)$/, ' and $1');

const legal = (path, title, description, sections) => layout({
  path,
  title: `${title} | ${site}`, description,
  body: `<main class="tool legal"><h1>${title}</h1><p class="intro">Last changed ${settings.legalDate}.</p>${sections.map(([h, ...ps]) => `<section><h2>${h}</h2>${ps.map((p) => `<p>${p}</p>`).join('')}</section>`).join('\n')}</main>`,
});

const page = (path, title, description, intro, sections) => layout({
  path, title: `${title} | ${site}`, description, data: facts(maker),
  body: `<main class="tool legal"><h1>${title}</h1><p class="intro">${intro}</p>${sections.map(([h, ...ps]) => `<section><h2>${h}</h2>${ps.map((p) => `<p>${p}</p>`).join('')}</section>`).join('\n')}</main>`,
});

export const about = () => page('/about', 'About us', `Who runs ${site}, how it pays for itself, and how we test the tools and write the guides.`,
  `${site} is a set of ${tools.length} tools for everyday work with PDF files, made by ${who} in ${settings.country || missing('your country')}.`, [
  ['What we want it to be', `Most people need a PDF tool for two minutes, a few times a year. They should not have to make an account for that. So every tool opens straight away and is free up to a limit that fits everyday files. <a href="/edit-pdf">Edit PDF</a> and <a href="/create-pdf">Create PDF</a> have the same limits for everyone.`],
  ['How it pays for itself', `Some people work with very large files. They can buy <a href="/pricing">${plan}</a>, which raises the limits.${ads ? ' Advertisements on some pages pay for the rest. People on ' + plan + ' do not see them.' : ''}`],
  ['How we test', 'For our <a href="/guides">guides</a>, we make sample files such as letters, bank statements and rental agreements. All names and numbers in them are made up. We run them through the tools on this website, change one thing at a time, and count what came out right. When a tool gets something wrong, the guide says so.', 'Our samples are clean and simple, so real files can turn out differently. That is why the guides also explain how to check your own result.'],
  ['How we write', 'We use AI tools to help run the tests and write the guides. The figures come from real tests, not from other websites. If you find a mistake, <a href="/contact">tell us</a> and we will correct it.'],
  ['Your files', 'We do not read your files, and we keep a copy only if you save a PDF to your account. The <a href="/privacy">privacy policy</a> explains this for each kind of tool.'],
]);

export const contact = () => page('/contact', 'Contact', `How to reach the people behind ${site} with a question, a problem or an idea.`,
  `Write to ${mail}. You can write in English.`, [
  ['If a tool does not work', 'Tell us which tool you used, what you expected, what happened instead, and whether you were on a phone or a computer. Please do not send us private documents. A description is enough to start with.'],
  [`Questions about ${plan}`, `Write from the email address of your account, so that we can find it. For your money back, see the <a href="/refunds">refund policy</a>. You can cancel a plan yourself on the <a href="/pricing">Pricing</a> page.`],
  ['Your details', 'You can ask to see, correct or delete what we hold about you. The <a href="/privacy">privacy policy</a> lists what that is.'],
  ['Mistakes and ideas', 'If something in a <a href="/guides">guide</a> is wrong, or you want us to test something, we would like to know.'],
  ['Who we are', `${who}, ${settings.country || missing('your country')}. More on the <a href="/about">About</a> page.`],
]);

export const terms = () => legal('/terms', 'Terms of use', `The rules for using ${site}.`, [
  ['Who we are', `${site} is run by ${who}. Contact: ${mail}.`],
  ['What you get', `${tools.length} tools for converting, editing and arranging PDF files. They are free up to the limits on the <a href="/pricing">Pricing</a> page. ${plan} is a paid plan with higher limits${ads ? ' and no advertisement' : ''}.`],
  ['Your files', 'Your files stay yours. Use the tools only with files you have the right to use, and only remove a password from a file if you are allowed to open it.', 'Do not send files meant to harm or overload the service, and do not use automatic programs to send files.'],
  ['Check the result', 'Converted files can differ from the original. Keep your original, and check the result before you rely on it, above all for contracts, accounts and anything you have redacted.'],
  ['Payment', 'Our order process is conducted by our online reseller Paddle.com. Paddle.com is the Merchant of Record for all our orders. Paddle provides all customer service inquiries and handles returns.', 'The price, any tax, and whether the plan renews are shown before you pay. A plan that renews keeps going until you cancel it on the Pricing page, and you keep it until the end of the time you paid for.', `You need an account to buy ${plan}. The plan works wherever you log in. Your account is for you alone, so keep your password to yourself. We may stop an account that is shared widely.`],
  ['Refunds', `See the <a href="/refunds">refund policy</a>.`],
  ['Changes and faults', 'We may change, pause or remove tools. If we close the service, we refund the unused part of paid plans.', 'The service comes as it is, without a promise that it is free of faults. As far as the law allows, we are not responsible for lost data or lost income, and our total responsibility is limited to what you paid us in the last 12 months. Nothing here takes away rights that the law gives you as a consumer.'],
  ['Law', `These terms follow the law of ${settings.country || missing('your country')}, along with any consumer rights of the country you live in.`],
]);

export const privacy = () => legal('/privacy', 'Privacy policy', `What ${site} does with your files and details.`, [
  ['Who is responsible', `${who}. Contact: ${mail}.`],
  ['Your files in most tools', `With ${local} of our ${tools.length} tools, your file is never sent to us, and we cannot see it. The only exception is a PDF you choose to save to your account.`],
  ['PDFs you save to your account', 'When you press Save to my account in <a href="/edit-pdf">Edit PDF</a> or <a href="/create-pdf">Create PDF</a>, we store that PDF, its name, its size and the day you saved it. Only someone who is logged in to your account can open it on this website. We do not read it, share it or use it for anything else. It stays until you delete it on the <a href="/account">Account</a> page or ask us to delete your account. Then we remove it from our website straight away. While you log in, the PDF waits in your browser for up to an hour.'],
  [`Your files in ${names}`, 'These tools send your file to us so we can convert it. We delete it as soon as we finish, even if it could not be converted. We do not read it, keep a copy, share it or note its name.'],
  ['Fonts', 'When you choose a font, or type in a language that needs one, we send that font to you. We learn which font it is, but not what you type. The fonts come from the Google Fonts collection. Our own computer collects them, so Google does not learn about you or your files. We count how many fonts you ask for in an hour, by your internet address, and do not store it permanently.',
    'A font file you add yourself is never sent to us. Your browser remembers it for your next visit until you press Remove next to its name or clear your browsing data.'],
  ['Hourly limits', 'When you send us a file, we note your internet address and how many files you sent in the last hour. When you create an account, log in, change your password or pay, we note your internet address and how often you tried, and for an account also the email address. We use this only to apply hourly limits and to stop people guessing passwords, and we do not store it permanently.'],
  ['Your account', `You need an account only to save PDFs in it or to buy ${plan}. We store your email address, the day you made the account, and when each login ends. If you use a password, we keep it only in a scrambled form that we cannot read. If you choose to log in with Google, Google tells us your email address and the number of your Google account, and we store both. We do not get your Google password or see anything else in your Google account. Google handles the login under its own <a href="https://policies.google.com/privacy">privacy policy</a>. We use these details to log you in, to connect your saved PDFs and your payment to you, and to answer you when you write to us. We keep them until you ask us to delete your account.`],
  ['Payments', 'When you buy a plan, we give Paddle the email address and number of your account. Paddle takes payments and handles your name, email and card details under its own <a href="https://www.paddle.com/legal/privacy">privacy policy</a>. We never see your card number. To keep your plan working, we store the payment number, the customer number Paddle gives us, your plan and its end date, together with your account.'],
  ['Cookies', `${ads ? 'If you use the free tools, we do not give you any cookies ourselves, but Google does, to show advertisements.' : analyticsId ? 'If you use the free tools without logging in, we do not give you any cookies ourselves, but Google Analytics does, to count visits.' : 'If you use the free tools without logging in, we do not give you any cookies.'} When you log in, we save one cookie that keeps you logged in for up to 60 days, or until you log out. If you log in with Google, we also save a cookie for up to 10 minutes while you are on Google\'s page. While you pay, we also save a small note about your payment on the phone or computer you use, and remove it once your plan is on. Logging in and paying need them to work.`, 'If you save a layout in <a href="/create-pdf">Create PDF</a>, it is kept on the phone or computer you use, with any words and pictures you left in it. It is not sent to us. You can delete it there at any time.'],
  ...(analyticsId ? [['Analytics', 'We use Google Analytics to count visits and see which pages and tools people use. It sets cookies and receives details such as your internet address, what kind of device and browser you use, the page you came from and what you click. We see only totals and trends, not who you are. Google handles these details under its <a href="https://policies.google.com/privacy">privacy policy</a>. You can stop Google Analytics with the <a href="https://tools.google.com/dlpage/gaoptout">opt-out browser add-on</a>, or by blocking cookies in your browser.']] : []),
  ads ? ['Advertising', 'Google shows advertisements on the tool pages and the guides. Google and other advertising companies use cookies to choose advertisements based on your visits to this and other websites. They also receive details such as your internet address and the page you are on.',
    'You can turn off personalised advertisements in <a href="https://www.google.com/settings/ads">Google Ads Settings</a>, or for many companies at <a href="https://www.aboutads.info/choices/">aboutads.info</a>. Google explains <a href="https://policies.google.com/technologies/partner-sites">how it uses these details</a>.',
    `People on ${plan} see no advertisements, and we do not load any advertising for them.`]
    : ['Advertising', `We have signed up with Google AdSense${publisher ? '' : ' soon'}, but no advertisements show on this website at the moment. This page will be changed before any do.`],
  ['Your rights', `You can ask to see, correct or delete what we hold about you. Write to ${mail}.`],
]);

export const refunds = () => legal('/refunds', 'Refund policy', `How refunds work for ${plan}.`, [
  [`${settings.refundDays} days to change your mind`, `You can get a full refund within ${settings.refundDays} days of any payment. You do not have to give a reason.`],
  ['How to ask', `Use the link in your Paddle receipt or go to <a href="https://paddle.net">paddle.net</a>. You can also write to ${mail} with the email address you paid with.`],
  ['What happens next', `Paddle sends the money back to the way you paid. Your ${plan} access ends when the refund is approved, and the free tools keep working.`],
  ['Cancelling a plan that renews', 'Cancel at any time on the <a href="/pricing">Pricing</a> page. You are not charged again, and you keep the plan until the end of the time you paid for.'],
]);

export const lost = () => layout({
  title: `Page not found | ${site}`, description: 'This page does not exist.',
  body: '<main class="tool"><h1>This page does not exist</h1><p class="intro">The address may be old or mistyped.</p><p><a href="/">See all tools</a></p></main>',
});
