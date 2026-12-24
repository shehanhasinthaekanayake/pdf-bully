// Opens WOFF2 font files. Loaded only when a visitor adds one. Bundled into assets/woff2.js.
import unpack from 'wawoff2/decompress.js';

window.pdfToolsWoff2 = unpack;
