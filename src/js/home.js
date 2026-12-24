// The front page: finds tools as you type.
const box = document.querySelector('#find'), none = document.querySelector('#none');
const cards = [...document.querySelectorAll('.group:not(.reading) li')].map((el) => ({ el, link: el.querySelector('a'), text: `${el.textContent} ${el.dataset.words}`.toLowerCase() }));
const groups = [...document.querySelectorAll('.group:not(.faq, .reading)')], rest = document.querySelectorAll('.jump, .faq, .reading');

function find() {
  const parts = box.value.toLowerCase().split(/\s+/).filter((w) => w && !['to', 'a', 'the', 'my'].includes(w));
  for (const c of cards) c.el.hidden = !parts.every((w) => c.text.includes(w));
  for (const g of groups) g.hidden = !g.querySelector('li:not([hidden])');
  for (const r of rest) r.classList.toggle('away', parts.length > 0);
  none.hidden = groups.some((g) => !g.hidden);
  none.textContent = none.hidden ? '' : `No tool matches "${box.value.trim()}". Try a shorter word.`;
}
box.addEventListener('input', find);
box.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !box.value.trim()) return;
  const shown = cards.filter((c) => !c.el.hidden);
  // The closest name wins, so "merge" opens Merge PDF.
  (shown.find((c) => c.link.querySelector('strong').textContent.toLowerCase().startsWith(box.value.trim().toLowerCase())) ?? shown[0])?.link.click();
});
if (box.value) find();
