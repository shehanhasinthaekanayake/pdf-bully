// Facts about you and the website. Fill these in before the website goes online,
// then run "npm run build". Limits and planned prices are in limits.mjs.

// The pages are built with this address. The server swaps it for SITE_URL from .env, so do not change it.
export const BUILT_FOR = 'http://localhost:8420';

export const settings = {
  siteName: 'PDF Bully',
  planName: 'Plus',

  // Shown on the Terms, Privacy and Refunds pages. Paddle checks for the legal name,
  // so use your own full name, or the registered name of your business.
  legalName: '',
  contactEmail: '',
  country: '', // the country whose law applies to the Terms

  refundDays: 14,
  legalDate: '24 December 2026', // change this when you change the Terms, Privacy or Refunds page

  // Set this to true once a fluent reader has checked the Sinhala and Tamil letters in src/letters.mjs.
  // Until then the letters page offers English only when the website is online.
  lettersChecked: false,

  // The blog at /blog. While this is false, visitors to the live website cannot open it and nothing links to it.
  // On your own computer you can always read it at http://localhost:8420/blog. See "Blog" in README.md.
  blogOnline: true,

  // The one advertisement space on each tool page and each guide. Set to false to remove it.
  adSpace: true,

  // Google AdSense. Empty means no Google code runs. See "Google AdSense" in README.md.
  // Fill in publisherId first (it lets Google check the website), and adUnit once Google has approved it.
  adsense: {
    publisherId: '', // looks like pub-1234567890123456
    adUnit: '', // the 10-digit number (data-ad-slot) of a display ad
  },

  // Google Analytics. Empty means no Google code runs for it. The measurement ID looks like G-ABC123XYZ4.
  analytics: {
    measurementId: '',
  },
};
