// The PDF Bully logo: a bull whose head is a page with a folded corner. Drawn in a 64x64 box.
// After changing it, run "npm run share" to make the pictures again, then "npm run build".
const INK = '#14263a', YELLOW = '#ffd84a';
const bull = (muzzle) => `<path fill="${INK}" d="M17 27C8 27 2 19 3 5c4 7 7 11 14 12zM47 27c9 0 15-8 14-22-4 7-7 11-14 12z"/><path fill="${INK}" d="M19 8h20l9 9v33H16V11a3 3 0 0 1 3-3z"/><path fill="${muzzle}" d="m39 8 9 9h-6a3 3 0 0 1-3-3z"/><path fill="#fff" d="m20.5 26.5 9.5 3a4.8 4.8 0 0 1-9.5 0zM43.5 26.5l-9.5 3a4.8 4.8 0 0 0 9.5 0z"/><rect x="11" y="38" width="42" height="21" rx="10.5" fill="${muzzle}"/><ellipse cx="24.5" cy="48" rx="3" ry="3.6" fill="${INK}"/><ellipse cx="39.5" cy="48" rx="3" ry="3.6" fill="${INK}"/>`;

// Beside the name, on a light background.
export const logo = `<svg viewBox="0 0 64 64" aria-hidden="true">${bull(YELLOW)}</svg>`;
// The browser tab and phone home screen. The yellow tile keeps it clear on dark backgrounds.
export const tile = (corner = 14, size = 0.84) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${corner}" fill="${YELLOW}"/><g transform="translate(${+(32 - 32 * size).toFixed(2)} ${+(32 - 31.5 * size).toFixed(2)}) scale(${size})">${bull('#fff')}</g></svg>`;
