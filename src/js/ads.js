// The one advertisement on a page. Runs once we know the visitor's plan, so people who pay never load Google's code.
export function showAd(paid) {
  const box = document.querySelector('.ad'), space = box?.querySelector('.adspace');
  box?.toggleAttribute('hidden', paid);
  // Not on your own computer, so testing the website does not count as visits to your own ads.
  if (paid || !space?.dataset.unit || space.firstChild || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return;
  const ad = document.createElement('ins');
  ad.className = 'adsbygoogle';
  ad.dataset.adClient = space.dataset.client;
  ad.dataset.adSlot = space.dataset.unit;
  space.append(ad);
  (window.adsbygoogle ??= []).push({});
  const code = document.createElement('script');
  code.async = true;
  code.crossOrigin = 'anonymous';
  code.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${space.dataset.client}`;
  document.head.append(code);
}

/** For pages without a tool: asks for the visitor's plan first, then shows the ad. */
export function adAfterPlan() {
  const s = document.createElement('script');
  s.src = '/api/plan.js';
  s.onload = () => showAd(!!window.pdfToolsPlan?.paid);
  document.head.append(s);
}
